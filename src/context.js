/**
 * 讨论草稿注入：把当前会话最近活跃草稿相对模型上次已读版本的变化（行级 diff）与未解决批注
 * 作为插件自己的一条快照消息推给模型；无变化时不追加新消息。快照真正写进会话历史后才把已注入状态记为已见。
 */
import { createHash, randomUUID } from 'node:crypto'
import { hostLanguage } from './language.js'

export const CONTEXT_NAME = 'discussion-plan:draft'
/** 注入消息的来源标识：界面显示为「上下文注入 · discussion-plan」，已读回执按它识别。 */
export const CONTEXT_KIND = 'discussion-plan'
/** 单次注入里正文 diff 的字符上限；超过时只发一句提示。 */
export const MAX_DIFF_CHARS = 4000
// 回执只认本模块渲染出的这一行；正文里出现同样字样的概率可忽略。state 是注入时草稿状态的指纹。
const MARKER = /^\[discussion-plan:draft=(\S+) rev=(\d+)(?: state=([0-9a-f]+))?\]$/m

const LABEL = {
  zh: {
    titleOnly: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}）的标题已更新，正文版本 ${draft.contentRev}，正文未变。`,
    headerDiff: (draft, fromRev) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。以下是相对你上次已读版本（正文版本 ${fromRev}）的正文变化（行级 diff，§ 行标明所在小节）。需要完整正文时调用 discussion_read。`,
    headerLarge: (draft, fromRev) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文相对你上次已读版本（正文版本 ${fromRev}）改动过大，未附 diff；请调用 discussion_read 读取最新完整正文。`,
    headerUnknown: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文自你上次已读后已有变化，或你的上下文里没有可对比的旧版本；未附 diff，请调用 discussion_read 读取最新完整正文。`,
    headerComments: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文未变（仍为你已读的版本）；未解决批注有变化，以下是当前全部未解决批注。`,
    writeBack: '需要改写正文时，先调用 discussion_read 取当前完整正文，保留用户的手动编辑，再调用 discussion_update：局部修改用 edits，大范围重写才用 content。',
    comments: (n) => `未解决批注（${n} 条）：`,
    noComments: '未解决批注：0 条（目前没有未解决的批注）。',
    comment: (c) => c.anchor === 'document' ? '文档级批注' : `针对「${c.quote}」的批注`,
    colon: '：',
    resolveHint: '处理完的批注用 discussion_resolve_comments 标记为已解决并附简短说明；未处理或仍有分歧的保持未解决。',
  },
  en: {
    titleOnly: (draft) => `The title of discussion draft “${draft.title}” (id: ${draft.id}) has been updated; body revision ${draft.contentRev}, body unchanged.`,
    headerDiff: (draft, fromRev) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. Below are the body changes since the revision you last read (body revision ${fromRev}) as a line-level diff; lines starting with § name the enclosing section. Call discussion_read when you need the full body.`,
    headerLarge: (draft, fromRev) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body changed substantially since the revision you last read (body revision ${fromRev}); no diff is attached. Call discussion_read to get the latest full body.`,
    headerUnknown: (draft) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body has changed since you last read it, or your context has no earlier version to compare against; no diff is attached. Call discussion_read to get the latest full body.`,
    headerComments: (draft) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body is unchanged (still the revision you read); unresolved annotations changed. Below are all current unresolved annotations.`,
    writeBack: "When you write the body back, first call discussion_read for the current full body, keep the user's manual edits on top of it, and then call discussion_update: use edits for local changes and content only for large rewrites.",
    comments: (n) => `Unresolved annotations (${n}):`,
    noComments: 'Unresolved annotations: 0 (none right now).',
    comment: (c) => c.anchor === 'document' ? 'Document-level annotation' : `Annotation on “${c.quote}”`,
    colon: ': ',
    resolveHint: 'After handling an annotation, mark it resolved with discussion_resolve_comments and a short note; keep unresolved or disputed annotations open.',
  },
}

/** 未解决批注集合的指纹：新增、编辑、解决、重开都会改变它。 */
export function commentsDigest(draft) {
  const open = draft.comments.filter(c => c.resolvedAt === null)
  const payload = open.map(c => [c.id, c.anchor, c.quote, c.before ?? '', c.after ?? '', c.body])
  return createHash('sha1').update(JSON.stringify(payload)).digest('hex')
}

/** 注入状态的指纹：正文版本、标题与未解决批注集合。回执带回它，确认写进历史的就是这一份状态。 */
export function stateKeyOf(draft) {
  return createHash('sha1').update(JSON.stringify([draft.contentRev, draft.title, commentsDigest(draft)])).digest('hex').slice(0, 16)
}

/**
 * 渲染一次草稿变化通知；每条通知都带当前全部未解决批注。change.kind：
 * - diff：行级 diff（带小节标注）；large：改动过大，只发一句提示；unknown：没有可对比的旧版本，只发一句提示；
 * - comments：只有未解决批注变化；title：只有标题变化。
 */
export function renderDraftChange(draft, change, language = 'zh') {
  const copy = LABEL[language === 'en' ? 'en' : 'zh']
  const marker = `[discussion-plan:draft=${draft.id} rev=${draft.contentRev} state=${stateKeyOf(draft)}]`
  const open = draft.comments.filter(c => c.resolvedAt === null)
  const lines = []
  if (change.kind === 'diff') lines.push(copy.headerDiff(draft, change.baseRev), '', '```diff', change.diff, '```', '')
  else if (change.kind === 'large') lines.push(copy.headerLarge(draft, change.baseRev), '')
  else if (change.kind === 'unknown') lines.push(copy.headerUnknown(draft), '')
  else if (change.kind === 'comments') lines.push(copy.headerComments(draft), '')
  else if (change.kind === 'title') lines.push(copy.titleOnly(draft), '')
  if (open.length === 0) {
    lines.push(copy.noComments)
  } else {
    lines.push(copy.comments(open.length))
    open.forEach((c, i) => lines.push(`${i + 1}. [${c.id}] ${copy.comment(c)}${copy.colon}${c.body}`))
    lines.push(copy.resolveHint)
  }
  lines.push('', copy.writeBack, '', marker)
  return lines.join('\n')
}

/** 从注入文本里取出草稿 id、版本与状态指纹；没有标记时返回 null。 */
export function parseDraftContextAck(text) {
  const match = MARKER.exec(typeof text === 'string' ? text : '')
  if (match === null) return null
  return { draftId: match[1], rev: Number(match[2]), ...(match[3] === undefined ? {} : { state: match[3] }) }
}

/** 会话历史里出现的本插件快照消息若带着草稿条目，返回其中的草稿与版本。 */
function ackFromEvent(event) {
  if (event?.type !== 'user/message') return null
  const source = event.data?.source
  if (source?.kind !== CONTEXT_KIND || source?.form !== 'snapshot' || !Array.isArray(source.sections)) return null
  const section = source.sections.find(item => item?.name === CONTEXT_NAME)
  return section === undefined ? null : parseDraftContextAck(section.text)
}

/**
 * 注册注入与已读回执：每个 step 检查草稿有无变化，有变化才追加一条本插件的快照消息，
 * 它不进入 runtime-context 联合快照，宿主不会因草稿而重发其它未变的动态上下文。
 * shortcut: 旧快照被压缩替换后若草稿没有变化不会重发，模型靠 discussion_read 取回；需要压缩后自动重发时再从会话历史判断。
 * 返回清理函数。
 */
export function registerDraftContext(ctx, service) {
  const offPreStep = ctx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    const messages = Array.isArray(decision.messages) ? decision.messages : []
    // 本步没有要投递的消息时不注入，避免凭空唤醒一个本该结束的 turn。
    if (messages.length === 0) return decision
    let text = ''
    try {
      text = await service.contextText({ agent }, hostLanguage(ctx))
    } catch {
      text = ''
    }
    if (text === '') return decision
    return {
      ...decision,
      messages: [...messages, {
        id: `discussion-draft-${randomUUID()}`,
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: CONTEXT_KIND, form: 'snapshot', sections: [{ name: CONTEXT_NAME, text }] },
      }],
    }
  })
  const offSession = ctx.on('session/event', (session, event) => {
    const ack = ackFromEvent(event)
    if (ack === null) return
    const cwd = session?.header?.cwd
    Promise.resolve(service.acknowledge({ sessionId: session.id, ...(typeof cwd === 'string' && cwd !== '' ? { cwd } : {}) }, ack))
      .catch(error => ctx.logger?.warn?.('discussion-plan: failed to record injected draft as seen: %o', error))
  })
  return () => {
    if (typeof offSession === 'function') offSession()
    if (typeof offPreStep === 'function') offPreStep()
  }
}
