/**
 * 讨论草稿注入：把当前会话最近活跃草稿相对模型上次已读版本的变化（行级 diff）与未解决批注
 * 作为动态上下文推给模型；无变化时输出空串。快照真正写进会话历史后才把已注入状态记为已见。
 */
import { createHash } from 'node:crypto'
import { hostLanguage } from './language.js'

export const CONTEXT_NAME = 'discussion-plan:draft'
/** 单次注入里正文 diff 的字符上限；超过时降级为变化小节清单并提示 discussion_read。 */
export const MAX_DIFF_CHARS = 4000
// 回执只认本模块渲染出的这一行；正文里出现同样字样的概率可忽略。state 是注入时草稿状态的指纹。
const MARKER = /^\[discussion-plan:draft=(\S+) rev=(\d+)(?: state=([0-9a-f]+))?\]$/m

const LABEL = {
  zh: {
    titleOnly: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}）的标题已更新，正文版本 ${draft.contentRev}，正文未变；需要正文或批注时调用 discussion_read。`,
    headerDiff: (draft, fromRev) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。以下是相对你上次已读版本（正文版本 ${fromRev}）的正文变化（行级 diff，§ 行标明所在小节）。需要完整正文时调用 discussion_read。`,
    headerLarge: (draft, fromRev) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文相对你上次已读版本（正文版本 ${fromRev}）变化较大，未附 diff。发生变化的小节：`,
    readFull: '请调用 discussion_read 读取最新完整正文和未解决批注后再继续。',
    headerUnknown: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文自你上次已读后已有变化，或你的上下文里没有可对比的旧版本；未附 diff，请调用 discussion_read 读取最新完整正文。`,
    headerComments: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。正文未变（仍为你已读的版本）；未解决批注有变化，以下是当前全部未解决批注。`,
    top: '（正文开头）',
    writeBack: '需要改写正文时，先调用 discussion_read 取当前完整正文，保留用户的手动编辑，再调用 discussion_update。',
    comments: (n) => `未解决批注（${n} 条）：`,
    noComments: '未解决批注：0 条（目前没有未解决的批注）。',
    comment: (c) => c.anchor === 'document' ? '文档级批注' : `针对「${c.quote}」的批注`,
    colon: '：',
    resolveHint: '处理完的批注用 discussion_resolve_comments 标记为已解决并附简短说明；未处理或仍有分歧的保持未解决。',
  },
  en: {
    titleOnly: (draft) => `The title of discussion draft “${draft.title}” (id: ${draft.id}) has been updated; body revision ${draft.contentRev}, body unchanged. Call discussion_read when you need the body or annotations.`,
    headerDiff: (draft, fromRev) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. Below are the body changes since the revision you last read (body revision ${fromRev}) as a line-level diff; lines starting with § name the enclosing section. Call discussion_read when you need the full body.`,
    headerLarge: (draft, fromRev) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body changed substantially since the revision you last read (body revision ${fromRev}); no diff is attached. Changed sections:`,
    readFull: 'Call discussion_read to get the latest full body and unresolved annotations before continuing.',
    headerUnknown: (draft) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body has changed since you last read it, or your context has no earlier version to compare against; no diff is attached. Call discussion_read to get the latest full body.`,
    headerComments: (draft) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. The body is unchanged (still the revision you read); unresolved annotations changed. Below are all current unresolved annotations.`,
    top: '(start of body)',
    writeBack: "When you write the body back, first call discussion_read for the current full body, keep the user's manual edits on top of it, and then call discussion_update.",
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
 * 渲染一次草稿变化通知。change.kind：
 * - diff：行级 diff（带小节标注）；large：改动过大，只列变化小节；unknown：没有可对比的旧版本；
 * - comments：只有未解决批注变化；title：只有标题变化（轻量，不带正文与批注）。
 */
export function renderDraftChange(draft, change, language = 'zh') {
  const copy = LABEL[language === 'en' ? 'en' : 'zh']
  const marker = `[discussion-plan:draft=${draft.id} rev=${draft.contentRev} state=${stateKeyOf(draft)}]`
  if (change.kind === 'title') return [copy.titleOnly(draft), '', marker].join('\n')
  const open = draft.comments.filter(c => c.resolvedAt === null)
  const lines = []
  if (change.kind === 'diff') lines.push(copy.headerDiff(draft, change.baseRev), '', '```diff', change.diff, '```', '')
  else if (change.kind === 'large') {
    lines.push(copy.headerLarge(draft, change.baseRev), ...change.sections.map(s => `- ${s === '' ? copy.top : s}`), '', copy.readFull, '')
  } else if (change.kind === 'unknown') lines.push(copy.headerUnknown(draft), '')
  else if (change.kind === 'comments') lines.push(copy.headerComments(draft), '')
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

/** 会话历史里出现的 runtime-context 快照若带着本插件的条目，返回其中的草稿与版本。 */
function ackFromEvent(event) {
  if (event?.type !== 'user/message') return null
  const source = event.data?.source
  if (source?.kind !== 'runtime-context' || source?.form !== 'snapshot' || !Array.isArray(source.sections)) return null
  const section = source.sections.find(item => item?.name === CONTEXT_NAME)
  return section === undefined ? null : parseDraftContextAck(section.text)
}

/**
 * 注册注入与已读回执。`text` 回调是同步的：pre-step 里异步读好状态放进缓存，text 只读缓存。
 * 返回清理函数。
 */
export function registerDraftContext(ctx, service) {
  const cache = new Map()
  const refresh = async (agent) => {
    const sessionId = agent?.session?.id
    if (typeof sessionId !== 'string' || sessionId === '') return
    let text = ''
    try {
      text = await service.contextText({ agent }, hostLanguage(ctx))
    } catch {
      text = ''
    }
    cache.set(sessionId, text)
  }
  const offPreStep = ctx.on('agent/pre-step', async ({ agent }, next) => {
    await refresh(agent)
    return next()
  })
  const offContext = ctx.systemPrompt.context({
    name: CONTEXT_NAME,
    order: 230,
    required: true,
    interpolate: false,
    text: ({ agent }) => agent === undefined ? '' : (cache.get(agent.session?.id) ?? ''),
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
    if (typeof offContext === 'function') offContext()
    if (typeof offPreStep === 'function') offPreStep()
    cache.clear()
  }
}
