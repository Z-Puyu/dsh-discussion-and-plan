/**
 * 讨论区业务入口：工具与浏览器路由共用，不各自实现规则。
 */
import { DiscussionError, ackAutoOpen, addComment, clientState, createDraft, editComment, mutateState, readState, reopenComment, resolveComment, resolveComments, resolveDraft, touchDraft, updateDraft } from './store.js'
import { resolveWorkspace } from './workspace.js'
import { readVisualFile, visualBaseDir } from './visual.js'

export class DiscussionService {
  constructor(ctx) {
    this.ctx = ctx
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

  async read(input, { ref } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => {
      const draft = resolveDraft(state, ref, sessionId)
      touchDraft(state, { sessionId, draftId: draft.id })
      return draft
    })
  }

  async create(input, { title, content } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => createDraft(state, { title, content: content ?? '', sessionId }))
  }

  async update(input, { ref, title, content } = {}) {
    const { workspace, sessionId } = await this.locate(input)
    return mutateState(workspace.path, state => updateDraft(state, {
      ref,
      sessionId,
      ...(typeof title === 'string' ? { title } : {}),
      ...(typeof content === 'string' ? { content } : {}),
    }))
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
