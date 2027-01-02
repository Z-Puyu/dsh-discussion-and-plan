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
      description: '读取草稿正文与当前未解决批注。草稿有变化时，系统只把相对你上次已读版本的行级 diff（或一句改动过大的提示）与当前全部未解决批注注入上下文，不注入全文；需要完整正文时调用本工具，例如注入提示调用 discussion_read、查看别的草稿、上下文压缩后取回全文或用户明确要求时。调用时同时读取草稿正文与当前未解决批注：正文自你上次读取或写入后未变化时不重复返回正文；若用户手动修改过正文，会返回变更 diff 和最新完整正文。',
      full: '可选。设为 true 时无论正文是否变化都返回当前完整正文（用于上下文缺少全文时对齐底稿）。',
    },
    update: {
      description: '更新讨论草稿的标题或正文，并自动刷新/打开本次会话右侧的讨论区。改局部用 edits：每条给出要替换的 old 原文和改后的 new，只输出改动片段，不必重写整篇；大范围重写才用 content 整篇替换。请以 discussion_read 返回的最新完整正文（或你上下文中已有的全文）为底稿，并保留用户的手动编辑，注入里只有变化部分，不能当全文用。若自你上次已读版本后用户手动改过正文，本次更新会被拒绝，需先取回最新全文再写。',
      title: '新的草稿标题；省略表示标题不变。',
      content: '更新后的完整 Markdown 正文；省略表示正文不变。与 edits 互斥。',
      edits: '局部替换列表，每项是 { old, new } 两个字符串。old 必须在当前正文里恰好出现一次，new 是替换后的文字（空串表示删除）；按顺序应用。找不到或不唯一时整次更新不写入。与 content 互斥。',
    },
    listComments: {
      description: '列出一份讨论草稿中尚未解决的批注（id、选中的原文、批注内容）。注入的上下文与 discussion_read 已经给出未解决批注；本工具用于单独查看某份草稿的批注。已解决的批注不会返回。批注可能引用一段原文，也可能是文档级批注（anchor 为 document），后者请当作对整份草稿的意见处理。',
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
      description: 'Read the draft body and current unresolved annotations. When the draft changes, the system injects only a line-level diff against the revision you last read (or a one-line notice when the change is too large) and all current unresolved annotations, never the full body. Call this tool when you need the full body: for example when an injection asks you to call discussion_read, to look at another draft, to restore the full text after compaction, or when the user asks. When called, it reads the draft body and current unresolved annotations together: if the body has not changed since your last read or write, the body text is omitted; if the user edited it manually, a change diff and the latest full body are returned. Pass full: true to force the complete body when your context lacks it.',
      full: 'Optional. When true, returns the complete current body regardless of changes (to restore the base text when your context lacks it).',
    },
    update: {
      description: 'Update a discussion draft\'s title or body and automatically refresh or open the Discussion area in this session\'s right sidebar. For local changes use edits: each entry gives the old text to replace and the new text, so you only output the changed passage instead of rewriting the whole body; use content to replace the entire body for large rewrites. Edit from the latest full body returned by discussion_read (or a full text you already have in context) and preserve user edits — injected context carries changes only, never the full body. If the user edited the body since your last seen version, the write is rejected until you retrieve the latest full text and merge it.',
      title: 'New draft title; omit to keep the title unchanged.',
      content: 'Complete updated Markdown body; omit to keep the body unchanged. Mutually exclusive with edits.',
      edits: 'List of local replacements, each { old, new } with two strings. old must occur exactly once in the current body; new is the replacement text (an empty string deletes). Applied in order. If any old is missing or not unique, nothing is written. Mutually exclusive with content.',
    },
    listComments: {
      description: 'List the unresolved annotations on a discussion draft (id, quoted text, annotation body). The injected context and discussion_read already carry unresolved annotations; use this tool to look at annotations of a specific draft on their own. Resolved annotations are not returned. An annotation may quote a passage or be document-level (anchor is document); treat the latter as feedback on the whole draft.',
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

function renderRead({ draft, comments, bodyChanged, fullRequested, diff, fullBody }) {
  const lines = [
    `讨论草稿《${draft.title}》`,
    `id: ${draft.id}`,
    `更新时间: ${when(draft.updatedAt)}`,
    '',
  ]
  if (fullRequested) {
    if (bodyChanged) lines.push('（正文自你上次读取后有变化，以下为你请求的当前完整正文）', '')
    lines.push(draft.content.trim() === '' ? '（正文为空）' : draft.content)
  } else if (bodyChanged) {
    if (diff) lines.push('正文已被手动修改（或在你上次读取后更新），变更 diff 如下（仅帮助理解，权威底稿为下方全文）：', '```diff', diff, '```', '')
    else lines.push('（正文自你上次读取后已变化，变更较长未附 diff；以下是当前完整正文，请在此基础上修改，不要回退用户改动）')
    lines.push('最新完整正文：', '', draft.content.trim() === '' ? '（正文为空）' : draft.content)
  } else if (fullBody) {
    lines.push('你此前只收到过正文变化摘要，还没有当前版本的完整正文；以下是当前完整正文：', '', draft.content.trim() === '' ? '（正文为空）' : draft.content)
  } else {
    lines.push('正文未变化，仍为你上次读取或写入的版本，此处不再重复全文。')
  }
  lines.push('', ...renderCommentBlock(draft, comments))
  return lines.join('\n')
}

function renderCommentBlock(draft, comments, standalone = false) {
  if (comments.length === 0) {
    return [standalone
      ? `草稿《${draft.title}》（id: ${draft.id}）目前没有未解决的批注。`
      : '未解决批注：0 条（目前没有未解决的批注）。']
  }
  return [
    standalone
      ? `草稿《${draft.title}》（id: ${draft.id}）有 ${comments.length} 条未解决批注：`
      : `未解决批注（${comments.length} 条）：`,
    ...comments.map((c, i) => `${i + 1}. [${c.id}] ${c.anchor === 'document' ? '文档级批注' : `针对「${c.quote}」的批注`}：${c.body}`),
    '逐条处理并更新草稿后，把已经处理的批注用 discussion_resolve_comments 标记为已解决并附简短说明；未处理或仍有分歧的保持未解决。',
  ]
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
        full: { type: 'boolean', description: copy.read.full },
      },
      async (args, exec) => renderRead(await service.read({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref, full: args.full === true })),
    ),
    defineTool(
      'discussion_update',
      copy.update.description,
      {
        ref: { type: 'string', description: copy.ref },
        title: { type: 'string', description: copy.update.title },
        content: { type: 'string', description: copy.update.content },
        edits: {
          type: 'array',
          description: copy.update.edits,
          items: {
            type: 'object',
            properties: {
              old: { type: 'string' },
              new: { type: 'string' },
            },
            required: ['old', 'new'],
            additionalProperties: false,
          },
        },
      },
      async (args, exec) => {
        let result
        try {
          result = await service.update({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref, title: args.title, content: args.content, edits: args.edits })
        } catch (error) {
          if (error?.code === 'DRAFT_UNREAD_CHANGES') {
            return `【未写入】${error.message}（用 discussion_read 拿到最新完整正文并合并你的改动后，再重新调用 discussion_update。）`
          }
          throw error
        }
        const { draft, changed } = result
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
        return renderCommentBlock(draft, comments, true).join('\n')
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
