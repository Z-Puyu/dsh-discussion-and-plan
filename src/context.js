/**
 * 讨论草稿注入：把当前会话最近活跃草稿的最新正文与未解决批注作为动态上下文推给模型。
 * 快照真正写进会话历史后才把该版本记为本会话已读，防覆盖保护仍然有效。
 */
import { hostLanguage } from './language.js'

export const CONTEXT_NAME = 'discussion-plan:draft'
// 回执只认本模块渲染出的这一行；正文里出现同样字样的概率可忽略。
const MARKER = /^\[discussion-plan:draft=(\S+) rev=(\d+)\]$/m

const LABEL = {
  zh: {
    header: (draft) => `讨论草稿《${draft.title}》（id: ${draft.id}），正文版本 ${draft.contentRev}。下面是最新完整正文和未解决批注，以这份内容为准；用户可能刚刚手动改过正文。`,
    empty: '（正文为空）',
    writeBack: '需要改写正文时，在这份全文的基础上保留用户的手动编辑，再调用 discussion_update。',
    comments: (n) => `未解决批注（${n} 条）：`,
    noComments: '未解决批注：0 条（目前没有未解决的批注）。',
    comment: (c) => c.anchor === 'document' ? '文档级批注' : `针对「${c.quote}」的批注`,
    colon: '：',
    resolveHint: '处理完的批注用 discussion_resolve_comments 标记为已解决并附简短说明；未处理或仍有分歧的保持未解决。',
  },
  en: {
    header: (draft) => `Discussion draft “${draft.title}” (id: ${draft.id}), body revision ${draft.contentRev}. Below are the latest full body and unresolved annotations; treat them as current — the user may have just edited the body manually.`,
    empty: '(Empty body)',
    writeBack: "When you write the body back, keep the user's manual edits on top of this full text and call discussion_update.",
    comments: (n) => `Unresolved annotations (${n}):`,
    noComments: 'Unresolved annotations: 0 (none right now).',
    comment: (c) => c.anchor === 'document' ? 'Document-level annotation' : `Annotation on “${c.quote}”`,
    colon: ': ',
    resolveHint: 'After handling an annotation, mark it resolved with discussion_resolve_comments and a short note; keep unresolved or disputed annotations open.',
  },
}

/** 渲染一份草稿的注入文本；同一份草稿在相同版本下必须得到完全相同的字符串。 */
export function renderDraftContext(draft, language = 'zh') {
  const copy = LABEL[language === 'en' ? 'en' : 'zh']
  const open = draft.comments.filter(c => c.resolvedAt === null)
  const lines = [copy.header(draft), '', draft.content.trim() === '' ? copy.empty : draft.content, '']
  if (open.length === 0) {
    lines.push(copy.noComments)
  } else {
    lines.push(copy.comments(open.length))
    open.forEach((c, i) => lines.push(`${i + 1}. [${c.id}] ${copy.comment(c)}${copy.colon}${c.body}`))
    lines.push(copy.resolveHint)
  }
  lines.push(copy.writeBack, '', `[discussion-plan:draft=${draft.id} rev=${draft.contentRev}]`)
  return lines.join('\n')
}

/** 从注入文本里取出草稿 id 与版本；没有标记时返回 null。 */
export function parseDraftContextAck(text) {
  const match = MARKER.exec(typeof text === 'string' ? text : '')
  return match === null ? null : { draftId: match[1], rev: Number(match[2]) }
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
