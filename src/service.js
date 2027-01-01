/**
 * 讨论区业务入口：工具与浏览器路由共用，不各自实现规则。
 */
import { DiscussionError, ackAutoOpen, addComment, clientState, createDraft, editComment, markAgentSeen, mutateState, readState, reopenComment, resolveComment, resolveComments, resolveDraft, touchDraft, updateDraft } from './store.js'
import { renderDraftContext } from './context.js'
import { unifiedDiff } from './diff.js'
import { resolveWorkspace } from './workspace.js'
import { readVisualFile, visualBaseDir } from './visual.js'

const MAX_SNAPSHOTS = 64

function snapshotKey(workspacePath, draftId, sessionId) {
  return `${workspacePath}\n${draftId}\n${sessionId}`
}

export class DiscussionService {
  constructor(ctx) {
    this.ctx = ctx
    this.seenSnapshots = new Map()
  }

  rememberSnapshot(key, rev, content) {
    if (this.seenSnapshots.has(key)) this.seenSnapshots.delete(key)
    this.seenSnapshots.set(key, { rev, content })
    while (this.seenSnapshots.size > MAX_SNAPSHOTS) {
      const oldest = this.seenSnapshots.keys().next().value
      this.seenSnapshots.delete(oldest)
    }
  }

  async locate(input) {
    const workspace = await resolveWorkspace(this.ctx, input)
    const sessionId = typeof input.sessionId === 'string' && input.sessionId !== ''
      ? input.sessionId
      : (typeof input.agent?.session?.id === 'string' ? input.agent.session.id : '')
    if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少会话信息。')
    return { workspace, sessionId }
  }

  async state(input) {
    const { workspace, sessionId } = await this.locate(input)
    const state = await readState(workspace.path)
    return { workspace: { title: workspace.title, path: workspace.path }, ...clientState(state, sessionId) }
  }

  /** 模型每轮读取：正文未变不返回正文，变了返回最新全文与可选 diff；同时给出当前未解决批注。 */
  async read(input, { ref, full = false } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => {
      const draft = resolveDraft(state, ref, sessionId)
      const seenRev = draft.agentSeen[sessionId]
      const bodyChanged = seenRev === undefined || seenRev !== draft.contentRev
      const key = snapshotKey(workspace.path, draft.id, sessionId)
      const prev = this.seenSnapshots.get(key)
      const diff = (bodyChanged && full !== true && prev && prev.rev === seenRev)
        ? unifiedDiff(prev.content, draft.content)
        : null
      markAgentSeen(draft, sessionId)
      touchDraft(state, { sessionId, draftId: draft.id })
      this.rememberSnapshot(key, draft.contentRev, draft.content)
      return {
        draft,
        comments: draft.comments.filter(c => c.resolvedAt === null),
        bodyChanged,
        fullRequested: full === true,
        diff,
      }
    })
  }

  /** 渲染注入给模型的草稿上下文：本会话最近活跃的那份草稿；没有可用草稿时为空串。只读。 */
  async contextText(input, language = 'zh') {
    const { workspace, sessionId } = await this.locate(input)
    const state = await readState(workspace.path)
    let draft
    try {
      draft = resolveDraft(state, undefined, sessionId)
    } catch {
      return ''
    }
    return renderDraftContext(draft, language)
  }

  /**
   * 注入的快照写进会话历史后，才把这个版本记为本会话已读。
   * 版本已过期（用户又改了正文）或已记过时不改动，返回是否推进。
   */
  async acknowledge(input, { draftId, rev } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => {
      const draft = state.drafts.find(d => d.id === draftId)
      if (!draft || draft.contentRev !== rev || draft.agentSeen[sessionId] === rev) return false
      markAgentSeen(draft, sessionId)
      touchDraft(state, { sessionId, draftId: draft.id })
      this.rememberSnapshot(snapshotKey(workspace.path, draft.id, sessionId), draft.contentRev, draft.content)
      return true
    })
  }

  async create(input, { title, content } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const draft = await mutateState(workspace.path, state => createDraft(state, { title, content: content ?? '', sessionId }))
    this.rememberSnapshot(snapshotKey(workspace.path, draft.id, sessionId), draft.contentRev, draft.content)
    return draft
  }

  async update(input, { ref, title, content } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const result = await mutateState(workspace.path, state => {
      const draft = resolveDraft(state, ref, sessionId)
      if (typeof content === 'string' && (draft.agentSeen[sessionId] ?? -1) !== draft.contentRev) {
        throw new DiscussionError('DRAFT_UNREAD_CHANGES', '草稿正文在你上次读取后被手动修改过。请先调用 discussion_read 获取最新完整正文，保留用户改动后再更新。')
      }
      return updateDraft(state, {
        ref,
        sessionId,
        ...(typeof title === 'string' ? { title } : {}),
        ...(typeof content === 'string' ? { content } : {}),
      })
    })
    if (result.changed) {
      this.rememberSnapshot(snapshotKey(workspace.path, result.draft.id, sessionId), result.draft.contentRev, result.draft.content)
    }
    return result
  }

  /** 浏览器手动保存正文：乐观锁校验基准版本，不推进模型已读版本。 */
  async saveUserDraft(input, { draftId, content, baseRev, force = false } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    if (typeof draftId !== 'string' || draftId === '') throw new DiscussionError('INVALID_INPUT', '缺少 draftId。')
    if (typeof content !== 'string') throw new DiscussionError('INVALID_INPUT', 'content 必须是字符串。')
    if (force !== true && typeof baseRev !== 'number') throw new DiscussionError('INVALID_INPUT', '缺少基准版本 baseRev。')
    const result = await mutateState(workspace.path, state => updateDraft(state, {
      ref: draftId,
      sessionId,
      content,
      by: 'user',
      expectedRev: typeof baseRev === 'number' ? baseRev : undefined,
      force: force === true,
    }))
    return { draft: result.draft, changed: result.changed, state: await this.state({ sessionId }) }
  }

  async listComments(input, { ref } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => {
      const draft = resolveDraft(state, ref, sessionId)
      touchDraft(state, { sessionId, draftId: draft.id })
      return { draft, comments: draft.comments.filter(c => c.resolvedAt === null) }
    })
  }

  async resolveComments(input, { ref, commentIds, note } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => resolveComments(state, { ref, sessionId, commentIds, note }))
  }

  async addComment(input, data = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const result = await mutateState(workspace.path, state => addComment(state, {
      sessionId,
      draftId: data.draftId,
      anchor: data.anchor,
      quote: data.quote,
      before: data.before,
      after: data.after,
      body: data.body,
    }))
    return { comment: result.comment, state: await this.state({ sessionId }) }
  }

  async editComment(input, { draftId, commentId, body } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const result = await mutateState(workspace.path, state => editComment(state, { sessionId, draftId, commentId, body }))
    return { comment: result.comment, state: await this.state({ sessionId }) }
  }

  async resolveComment(input, { draftId, commentId } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const result = await mutateState(workspace.path, state => resolveComment(state, { sessionId, draftId, commentId }))
    return { comment: result.comment, state: await this.state({ sessionId }) }
  }

  async reopenComment(input, { draftId, commentId } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    const result = await mutateState(workspace.path, state => reopenComment(state, { sessionId, draftId, commentId }))
    return { comment: result.comment, state: await this.state({ sessionId }) }
  }

  async touch(input, { draftId } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    await mutateState(workspace.path, state => touchDraft(state, { sessionId, draftId }))
    return this.state({ sessionId })
  }

  async ack(input, { seq } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    await mutateState(workspace.path, state => ackAutoOpen(state, { sessionId, seq }))
    return this.state({ sessionId })
  }

  /** 读取一份草稿（或聊天共享目录）里的可视化 HTML。 */
  async readVisual(input, { draftId, path } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    if (typeof draftId === 'string' && draftId !== '') {
      const state = await readState(workspace.path)
      const draft = resolveDraft(state, draftId, sessionId)
      return readVisualFile(visualBaseDir(workspace.path, { draftId: draft.id }), path)
    }
    return readVisualFile(visualBaseDir(workspace.path), path)
  }
}
