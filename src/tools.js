/**
 * 暴露给模型的 5 个工具。没有 list 工具：同一会话通常只讨论一个话题，
 * 换会话继续时由用户写明草稿 id 或标题；正文与批注分开读取。
 */
import { DiscussionError } from './store.js'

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

const REF_DESCRIPTION = '草稿 id 或标题。省略时使用本会话最近涉及的草稿；没有则使用工作区唯一的草稿，仍有多个时必须指明。用户消息里的「讨论草稿《标题》（id：d-xxxx）」是草稿引用，把其中的 id 作为 ref。'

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

export function buildTools(service) {
  return [
    defineTool(
      'discussion_create',
      '在当前工作区创建一份新的讨论草稿，并自动在本次会话的右侧边栏打开讨论区。适用于用户要求先讨论、权衡或制定计划时。返回草稿的 id 与标题；后续请用 id 或标题引用。',
      {
        title: { type: 'string', description: '草稿标题，简洁说明讨论主题。', required: true },
        content: { type: 'string', description: '初始 Markdown 正文；刚开始可以只写目标与范围，之后再补充。' },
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
      '读取一份讨论草稿的正文与基本信息（标题、id、更新时间）。不返回批注；要看未解决批注请单独调用 discussion_list_comments。每轮讨论开始先读正文。',
      {
        ref: { type: 'string', description: REF_DESCRIPTION },
      },
      async (args, exec) => renderRead(await service.read({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref })),
    ),
    defineTool(
      'discussion_update',
      '更新讨论草稿的标题或正文，并自动刷新/打开本次会话右侧的讨论区。content 会整体替换正文；更新前先调用 discussion_read，把修改后的完整 Markdown 正文写回。',
      {
        ref: { type: 'string', description: REF_DESCRIPTION },
        title: { type: 'string', description: '新的草稿标题；省略表示标题不变。' },
        content: { type: 'string', description: '更新后的完整 Markdown 正文；省略表示正文不变。' },
      },
      async (args, exec) => {
        const { draft, changed } = await service.update({ agent: exec?.agent, signal: exec?.signal }, { ref: args.ref, title: args.title, content: args.content })
        if (!changed) return `讨论草稿《${draft.title}》（id: ${draft.id}）没有变化，未改写任何内容。`
        return `已更新讨论草稿《${draft.title}》（id: ${draft.id}）。最新内容已刷新到本次会话的右侧讨论区。`
      },
    ),
    defineTool(
      'discussion_list_comments',
      '列出一份讨论草稿中尚未解决的批注（id、选中的原文、批注内容）。每轮讨论开始应先读取草稿正文，再用本工具查看未解决批注；已解决的批注不会返回。批注可能引用一段原文，也可能是文档级批注（anchor 为 document），后者请当作对整份草稿的意见处理。',
      {
        ref: { type: 'string', description: REF_DESCRIPTION },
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
      '把一份讨论草稿中指定且未解决的批注标记为已解决，可附一句给用户的处理说明。只改批注状态，不改正文；标记后这些批注不再出现在未解决列表中。',
      {
        ref: { type: 'string', description: REF_DESCRIPTION },
        comment_ids: {
          type: 'array',
          items: { type: 'string' },
          description: '要标记为已解决的批注 id，可一次传多个。',
          required: true,
        },
        note: { type: 'string', description: '给用户的简短处理说明，会显示在已解决批注中。' },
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
  for (const tool of buildTools(service)) {
    ctx.effect(() => ctx.tools.register(tool), `discussion-plan: tool ${tool.name}`)
  }
}
