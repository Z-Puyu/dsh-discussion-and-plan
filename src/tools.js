/**
 * 暴露给模型的 5 个工具。没有 list 工具：同一会话通常只讨论一个话题，
 * 换会话继续时由用户写明草稿 id 或标题；正文与批注分开读取。
 */
import { DiscussionError } from './store.js'
import { hostLanguage, watchHostLanguage } from './language.js'

const TEXT_OUTPUT = {
  schema: { type: 'string' },
  render(_args, value) {
    return [{ type: 'text', text: typeof value === 'string' ? value : String(value ?? '') }]
  },
}

function defineTool(name, description, properties, run) {
  const required = []
  const clean = {}
  for (const [key, spec] of Object.entries(properties)) {
    const { required: isRequired, ...rest } = spec
    if (isRequired === true) required.push(key)
    clean[key] = rest
  }
  return {
    name,
    description,
    parameters: {
      type: 'object',
      properties: clean,
      ...(required.length > 0 ? { required } : {}),
      additionalProperties: false,
    },
    output: TEXT_OUTPUT,
    async execute(args, exec) {
      return run(args !== null && typeof args === 'object' ? args : {}, exec)
    },
  }
}

const TOOL_TEXT = {
  zh: {
    ref: '草稿 id 或标题。省略时使用本会话最近涉及的草稿；没有则使用工作区唯一的草稿，仍有多个时必须指明。用户消息里的「讨论草稿《标题》（id：d-xxxx）」是草稿引用，把其中的 id 作为 ref。',
    create: {
      description: '在当前工作区创建一份新的讨论草稿，并自动在本次会话的右侧边栏打开讨论区。适用于用户要求先讨论、权衡或制定计划时。返回草稿的 id 与标题；后续请用 id 或标题引用。',
      title: '草稿标题，简洁说明讨论主题。',
      content: '初始 Markdown 正文；刚开始可以只写目标与范围，之后再补充。',
    },
    read: {
      description: '读取一份讨论草稿的正文与基本信息（标题、id、更新时间）。不返回批注；要看未解决批注请单独调用 discussion_list_comments。每轮讨论开始先读正文。',
    },
    update: {
      description: '更新讨论草稿的标题或正文，并自动刷新/打开本次会话右侧的讨论区。content 会整体替换正文；更新前先调用 discussion_read，把修改后的完整 Markdown 正文写回。',
      title: '新的草稿标题；省略表示标题不变。',
      content: '更新后的完整 Markdown 正文；省略表示正文不变。',
    },
    listComments: {
      description: '列出一份讨论草稿中尚未解决的批注（id、选中的原文、批注内容）。每轮讨论开始应先读取草稿正文，再用本工具查看未解决批注；已解决的批注不会返回。批注可能引用一段原文，也可能是文档级批注（anchor 为 document），后者请当作对整份草稿的意见处理。',
    },
    resolveComments: {
      description: '把一份讨论草稿中指定且未解决的批注标记为已解决，可附一句给用户的处理说明。只改批注状态，不改正文；标记后这些批注不再出现在未解决列表中。',
      commentIds: '要标记为已解决的批注 id，可一次传多个。',
      note: '给用户的简短处理说明，会显示在已解决批注中。',
    },
  },
  en: {
    ref: 'Draft id or title. When omitted, uses the draft most recently involved in this session; if there is none, uses the workspace\'s only draft. If several remain, you must specify it. A user message such as `Discussion draft “Title” (id: d-xxxx)` cites a draft; use its id as ref.',
    create: {
      description: 'Create a new discussion draft in the current workspace and automatically open the Discussion area in this session\'s right sidebar. Use when the user wants to discuss, weigh trade-offs, or make a plan first. Returns the draft id and title; refer to it by id or title afterwards.',
      title: 'Draft title; keep it brief and specific to the topic.',
      content: 'Initial Markdown body; you can start with only the goal and scope, then expand it later.',
    },
    read: {
      description: 'Read a discussion draft\'s body and basic information (title, id, last updated). Does not return annotations; call discussion_list_comments separately to see unresolved ones. Read the body at the start of each discussion round.',
    },
    update: {
      description: 'Update a discussion draft\'s title or body and automatically refresh or open the Discussion area in this session\'s right sidebar. content replaces the whole body; call discussion_read first and write the complete updated Markdown body back.',
      title: 'New draft title; omit to keep the title unchanged.',
      content: 'Complete updated Markdown body; omit to keep the body unchanged.',
    },
    listComments: {
      description: 'List the unresolved annotations on a discussion draft (id, quoted text, annotation body). At the start of each discussion round, read the draft body first, then use this tool to view unresolved annotations; resolved annotations are not returned. An annotation may quote a passage or be document-level (anchor is document); treat the latter as feedback on the whole draft.',
    },
    resolveComments: {
      description: 'Mark selected unresolved annotations on a discussion draft as resolved, optionally with a short note for the user. Changes only annotation status, not the draft body; resolved annotations no longer appear in the unresolved list.',
      commentIds: 'Annotation ids to mark as resolved; multiple ids may be passed at once.',
      note: 'Short note to the user explaining how the annotation was handled; it appears on the resolved annotation.',
    },
  },
}

function when(ms) {
  return typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : '未知'
}

function renderRead(draft) {
  const lines = [
    `讨论草稿《${draft.title}》`,
    `id: ${draft.id}`,
    `更新时间: ${when(draft.updatedAt)}`,
    '',
    draft.content.trim() === '' ? '（正文为空）' : draft.content,
  ]
  return lines.join('\n')
}

export function buildTools(service, language = 'zh') {
  const copy = TOOL_TEXT[language === 'en' ? 'en' : 'zh']
  return [
    defineTool(
      'discussion_create',
      copy.create.description,
      {
        title: { type: 'string', description: copy.create.title, required: true },
        content: { type: 'string', description: copy.create.content },
      },
      async (args, exec) => {
        const draft = await service.create({ agent: exec?.agent, signal: exec?.signal }, { title: args.title, content: args.content ?? '' })
        return [
          `已创建讨论草稿《${draft.title}》，id: ${draft.id}。`,
          '它已在本次会话的右侧讨论区打开，并会出现在右上角会话面板的「讨论草稿」里。',
          `请记住 id：后续调用 discussion_read / discussion_update / discussion_list_comments / discussion_resolve_comments 时，把 ref 设为 ${draft.id}。`,
        ].join('\n')
      },
    ),
    defineTool(
      'discussion_read',
      copy.read.description,
      {
        ref: { type: 'string', description: copy.ref },
      },
      async (args, exec) => renderRead(await service.read({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref })),
    ),
    defineTool(
      'discussion_update',
      copy.update.description,
      {
        ref: { type: 'string', description: copy.ref },
        title: { type: 'string', description: copy.update.title },
        content: { type: 'string', description: copy.update.content },
      },
      async (args, exec) => {
        const { draft, changed } = await service.update({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref, title: args.title, content: args.content })
        if (!changed) return `讨论草稿《${draft.title}》（id: ${draft.id}）没有变化，未改写任何内容。`
        return `已更新讨论草稿《${draft.title}》（id: ${draft.id}）。最新内容已刷新到本次会话的右侧讨论区。`
      },
    ),
    defineTool(
      'discussion_list_comments',
      copy.listComments.description,
      {
        ref: { type: 'string', description: copy.ref },
      },
      async (args, exec) => {
        const { draft, comments } = await service.listComments({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref })
        if (comments.length === 0) return `草稿《${draft.title}》（id: ${draft.id}）目前没有未解决的批注。`
        const lines = [
          `草稿《${draft.title}》（id: ${draft.id}）有 ${comments.length} 条未解决批注：`,
          ...comments.map((c, i) => `${i + 1}. [${c.id}] ${c.anchor === 'document' ? '文档级批注' : `针对「${c.quote}」的批注`}：${c.body}`),
          '逐条处理并更新草稿后，把已经处理的批注用 discussion_resolve_comments 标记为已解决并附简短说明；未处理或仍有分歧的保持未解决。',
        ]
        return lines.join('\n')
      },
    ),
    defineTool(
      'discussion_resolve_comments',
      copy.resolveComments.description,
      {
        ref: { type: 'string', description: copy.ref },
        comment_ids: {
          type: 'array',
          items: { type: 'string' },
          description: copy.resolveComments.commentIds,
          required: true,
        },
        note: { type: 'string', description: copy.resolveComments.note },
      },
      async (args, exec) => {
        if (!Array.isArray(args.comment_ids)) throw new DiscussionError('INVALID_INPUT', 'comment_ids 必须是批注 id 数组。')
        const { resolved, already, missing } = await service.resolveComments(
          { agent: exec?.agent, signal: exec?.signal },
          { ref: args.ref, commentIds: args.comment_ids, note: args.note },
        )
        const parts = [`已解决 ${resolved.length} 条批注${resolved.length > 0 ? `：${resolved.join('、')}` : ''}。`]
        if (already.length > 0) parts.push(`原本就已解决：${already.join('、')}。`)
        if (missing.length > 0) parts.push(`未找到：${missing.join('、')}。请先用 discussion_list_comments 核对未解决批注的 id。`)
        return parts.join('\n')
      },
    ),
  ]
}

export function registerTools(ctx, service) {
  let language = hostLanguage(ctx)
  let disposers = []
  const unregister = () => {
    for (const dispose of disposers.splice(0).reverse()) {
      if (typeof dispose === 'function') dispose()
    }
  }
  const register = () => {
    disposers = buildTools(service, language).map(tool => ctx.tools.register(tool))
  }
  register()
  ctx.effect(() => () => unregister(), 'discussion-plan: tools')
  ctx.effect(() => watchHostLanguage(ctx, () => {
    language = hostLanguage(ctx)
    unregister()
    register()
  }), 'discussion-plan: tool language')
}
