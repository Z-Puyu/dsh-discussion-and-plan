import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { DiscussionService } from '../src/service.js'
import {
  DiscussionError,
  ackAutoOpen,
  addComment,
  createDraft,
  emptyState,
  listOpenComments,
  mutateState,
  readState,
  resolveComments,
  resolveDraft,
  STORE_RELATIVE,
  touchDraft,
  updateDraft,
} from '../src/store.js'
import { buildTools } from '../src/tools.js'

const S1 = 'session-1'
const S2 = 'session-2'

test('createDraft 记录会话、更新序号并产生自动打开事件', () => {
  const state = emptyState()
  const draft = createDraft(state, { title: '  讨论目标  ', content: '# 标题\n正文', sessionId: S1 })
  assert.match(draft.id, /^d-[0-9a-f]{8}$/)
  assert.equal(draft.title, '讨论目标')
  assert.equal(state.seq, 1)
  assert.deepEqual(state.sessionDrafts[S1], [draft.id])
  assert.deepEqual(state.autoOpen[S1], { seq: 1, draftId: draft.id })
  assert.equal(state.autoOpen[S2], undefined)
  assert.equal(state.drafts[0], draft)
})

test('自动打开事件按会话独立保存，确认只清掉对应会话的事件', () => {
  const state = emptyState()
  const a = createDraft(state, { title: 'A 的草稿', sessionId: S1 })
  const b = createDraft(state, { title: 'B 的草稿', sessionId: S2 })
  assert.deepEqual(state.autoOpen[S1], { seq: 1, draftId: a.id })
  assert.deepEqual(state.autoOpen[S2], { seq: 2, draftId: b.id })
  assert.equal(ackAutoOpen(state, { sessionId: S1, seq: 999 }), false)
  assert.equal(ackAutoOpen(state, { sessionId: S1, seq: 1 }), true)
  assert.equal(state.autoOpen[S1], undefined)
  assert.deepEqual(state.autoOpen[S2], { seq: 2, draftId: b.id })
  assert.equal(state.seq, 3)
  assert.equal(ackAutoOpen(state, { sessionId: S1, seq: 1 }), false)
})

test('按 id、标题或本会话最近涉及解析草稿；歧义时列出候选', () => {
  const state = emptyState()
  const a = createDraft(state, { title: '方案 A', sessionId: S1 })
  const b = createDraft(state, { title: '方案 B', sessionId: S2 })
  assert.equal(resolveDraft(state, a.id, S2), a)
  assert.equal(resolveDraft(state, '方案 B', S1), b)
  assert.equal(resolveDraft(state, ' 方案 a ', S2), a)
  assert.equal(resolveDraft(state, undefined, S1), a)
  assert.equal(resolveDraft(state, undefined, S2), b)
  assert.throws(() => resolveDraft(state, undefined, 'other'), error => error.code === 'AMBIGUOUS_REF' && error.message.includes(a.id) && error.message.includes(b.id))
  assert.throws(() => resolveDraft(state, '不存在', S1), error => error.code === 'DRAFT_NOT_FOUND')
  createDraft(state, { title: '方案 A', sessionId: S2 })
  assert.throws(() => resolveDraft(state, '方案 A', S1), error => error.code === 'AMBIGUOUS_REF')
})

test('唯一草稿可在任意会话省略 ref；空工作区报 NO_DRAFTS', () => {
  const state = emptyState()
  assert.throws(() => resolveDraft(state, undefined, S1), error => error.code === 'NO_DRAFTS')
  const only = createDraft(state, { title: '唯一的草稿', sessionId: S1 })
  assert.equal(resolveDraft(state, undefined, 'brand-new-session'), only)
})

test('updateDraft 更新、置顶并触发自动打开；无变化不增加 seq', () => {
  const state = emptyState()
  const a = createDraft(state, { title: 'A', content: 'v1', sessionId: S1 })
  const b = createDraft(state, { title: 'B', content: 'x', sessionId: S1 })
  assert.equal(state.seq, 2)
  const result = updateDraft(state, { ref: a.id, content: 'v2', sessionId: S2 })
  assert.equal(result.changed, true)
  assert.equal(a.content, 'v2')
  assert.equal(state.seq, 3)
  assert.equal(state.drafts[0], a)
  assert.deepEqual(state.sessionDrafts[S2], [a.id])
  assert.deepEqual(state.autoOpen[S2], { seq: 3, draftId: a.id })
  const unchanged = updateDraft(state, { ref: a.id, title: 'A', content: 'v2', sessionId: S2 })
  assert.equal(unchanged.changed, false)
  assert.equal(state.seq, 3)
  assert.equal(state.autoOpen[S2].seq, 3)
  assert.ok(b)
  assert.throws(() => updateDraft(state, { ref: a.id, sessionId: S1 }), error => error.code === 'INVALID_INPUT')
  assert.throws(() => updateDraft(state, { ref: a.id, title: '  ', sessionId: S1 }), error => error.code === 'INVALID_INPUT')
})

test('批注：添加记录涉及但不自动打开；解决后默认隐藏并保留说明', () => {
  const state = emptyState()
  const draft = createDraft(state, { title: '批注测试', content: '第一段\n第二段', sessionId: S1 })
  const autoSeq = state.autoOpen[S1].seq
  const { comment } = addComment(state, { sessionId: S2, draftId: draft.id, quote: '第一段', before: '', after: '\n第二段', body: '  请补充细节  ' })
  assert.equal(comment.body, '请补充细节')
  assert.equal(comment.resolvedAt, null)
  assert.equal(state.autoOpen[S1].seq, autoSeq)
  assert.equal(state.autoOpen[S2], undefined)
  assert.deepEqual(state.sessionDrafts[S2], [draft.id])
  assert.equal(listOpenComments(state, { ref: draft.id, sessionId: S1 }).comments.length, 1)

  const seqBeforeResolve = state.seq
  const result = resolveComments(state, { ref: draft.id, sessionId: S1, commentIds: [comment.id, 'c-missing'], note: '已写入范围' })
  assert.deepEqual(result.resolved, [comment.id])
  assert.deepEqual(result.missing, ['c-missing'])
  assert.equal(state.seq, seqBeforeResolve + 1)
  assert.equal(state.autoOpen[S1].seq, autoSeq)
  assert.equal(comment.note, '已写入范围')
  assert.equal(listOpenComments(state, { ref: draft.id, sessionId: S1 }).comments.length, 0)
  const again = resolveComments(state, { ref: draft.id, sessionId: S1, commentIds: [comment.id] })
  assert.deepEqual(again.resolved, [])
  assert.deepEqual(again.already, [comment.id])
  assert.equal(state.seq, seqBeforeResolve + 1)
  assert.throws(() => addComment(state, { sessionId: S1, draftId: draft.id, quote: 'x', body: '   ' }), error => error.code === 'INVALID_INPUT')
  assert.throws(() => addComment(state, { sessionId: S1, draftId: draft.id, quote: '', body: 'x' }), error => error.code === 'INVALID_INPUT')
  assert.throws(() => addComment(state, { sessionId: S1, draftId: 'd-none', quote: 'x', body: 'y' }), error => error.code === 'DRAFT_NOT_FOUND')
})

test('touchDraft 只在会话涉及列表变化时增加 seq', () => {
  const state = emptyState()
  const a = createDraft(state, { title: 'A', sessionId: S1 })
  const b = createDraft(state, { title: 'B', sessionId: S1 })
  const seq = state.seq
  assert.equal(touchDraft(state, { sessionId: S1, draftId: b.id }).changed, false)
  assert.equal(state.seq, seq)
  assert.equal(touchDraft(state, { sessionId: S1, draftId: a.id }).changed, true)
  assert.deepEqual(state.sessionDrafts[S1], [a.id, b.id])
  assert.equal(state.seq, seq + 1)
  assert.equal(touchDraft(state, { sessionId: S2, draftId: a.id }).changed, true)
  assert.deepEqual(state.sessionDrafts[S2], [a.id])
})

test('文件存储：跨实例持久化、工作区隔离、坏文件不覆盖', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-store-'))
  try {
    const ws1 = join(root, 'ws1')
    const ws2 = join(root, 'ws2')
    await mkdir(ws1, { recursive: true })
    await mkdir(ws2, { recursive: true })
    assert.deepEqual(await readState(ws1), emptyState())
    const draft = await mutateState(ws1, state => createDraft(state, { title: '持久化', content: 'hello', sessionId: S1 }))
    await mutateState(ws1, state => addComment(state, { sessionId: S1, draftId: state.drafts[0].id, quote: 'hello', body: '批注' }))
    const loaded = await readState(ws1)
    assert.equal(loaded.drafts[0].id, draft.id)
    assert.equal(loaded.drafts[0].comments[0].body, '批注')
    assert.equal((await readState(ws2)).drafts.length, 0)

    const file = join(ws1, STORE_RELATIVE)
    const original = await readFile(file, 'utf8')
    await writeFile(file, '{ broken', 'utf8')
    await assert.rejects(() => readState(ws1), error => error.code === 'STORE_CORRUPT')
    await assert.rejects(() => mutateState(ws1, state => createDraft(state, { title: 'X', sessionId: S1 })), error => error.code === 'STORE_CORRUPT')
    assert.equal(await readFile(file, 'utf8'), '{ broken')
    await writeFile(file, original, 'utf8')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('同一工作区串行写入不丢更新；超大文件拒绝保存', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-queue-'))
  try {
    await Promise.all(Array.from({ length: 8 }, (_, i) => mutateState(root, state => createDraft(state, { title: `草稿 ${i}`, sessionId: S1 }))))
    const state = await readState(root)
    assert.equal(state.drafts.length, 8)
    assert.equal(state.seq, 8)
    await assert.rejects(
      () => mutateState(root, s => { createDraft(s, { title: '巨大', content: 'x'.repeat(2 * 1024 * 1024 + 10), sessionId: S1 }) }),
      error => error.code === 'INVALID_INPUT' || error.code === 'STORE_TOO_LARGE',
    )
    const after = await readState(root)
    assert.equal(after.drafts.length, 8)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

function fakeContext(workspaces) {
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return {
          list: () => workspaces,
          resolveByPath: async path => workspaces.find(ws => ws.path === path),
        }
      }
      if (name === 'workingDirectory') return { ensure: async agent => agent.session.header.cwd }
      return undefined
    },
  }
}

test('服务：同工作区不同会话共享草稿，不同工作区隔离；工具没有 list', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-service-'))
  try {
    const wsA = join(root, 'A')
    const wsB = join(root, 'B')
    await mkdir(wsA, { recursive: true })
    await mkdir(wsB, { recursive: true })
    const registry = [
      { id: 'w-a', path: wsA, title: '工作区 A', sessionIds: [S1, S2] },
      { id: 'w-b', path: wsB, title: '工作区 B', sessionIds: ['session-3'] },
    ]
    const service = new DiscussionService(fakeContext(registry))
    const tools = buildTools(service)
    assert.deepEqual(tools.map(t => t.name), ['discussion_create', 'discussion_read', 'discussion_update', 'discussion_list_comments', 'discussion_resolve_comments'])
    const agentA = { session: { id: S1, header: { cwd: wsA } } }
    const created = await tools[0].execute({ title: 'A 的讨论', content: '目标：验证共享' }, { agent: agentA })
    assert.match(created, /已创建讨论草稿《A 的讨论》/)
    const stateForS2 = await service.state({ sessionId: S2 })
    assert.equal(stateForS2.workspace.title, '工作区 A')
    assert.equal(stateForS2.drafts.length, 1)
    assert.deepEqual(stateForS2.sessionDraftIds, [])
    assert.equal(stateForS2.drafts[0].content, '目标：验证共享')

    const read = await tools[1].execute({}, { agent: { session: { id: S2 } } })
    assert.match(read, /目标：验证共享/)
    assert.doesNotMatch(read, /批注/)
    assert.ok((await service.state({ sessionId: S2 })).sessionDraftIds.includes((await service.state({ sessionId: S1 })).drafts[0].id))
    const updated = await tools[2].execute({ content: '目标：验证共享\n\n决定：采用精简数据' }, { agent: { session: { id: S2 } } })
    assert.match(updated, /已更新讨论草稿/)
    const afterUpdate = await service.state({ sessionId: S1 })
    assert.ok(afterUpdate.drafts[0].content.includes('决定'))
    const stateForS2AfterUpdate = await service.state({ sessionId: S2 })
    assert.equal(stateForS2AfterUpdate.autoOpen.draftId, afterUpdate.drafts[0].id)
    // S1 自己的创建事件不会被 S2 的更新覆盖，等 S1 的客户端确认后才消失。
    assert.equal(afterUpdate.autoOpen.draftId, afterUpdate.drafts[0].id)
    assert.equal(afterUpdate.autoOpen.seq, 1)

    const commentResult = await service.addComment({ sessionId: S1 }, { draftId: afterUpdate.drafts[0].id, quote: '决定：采用精简数据', before: '', after: '', body: '补充理由' })
    assert.equal(commentResult.state.drafts[0].comments.length, 1)
    const comments = await tools[3].execute({ ref: 'A 的讨论' }, { agent: { session: { id: S1 } } })
    assert.match(comments, /补充理由/)
    const commentId = commentResult.comment.id
    const resolved = await tools[4].execute({ ref: 'A 的讨论', comment_ids: [commentId], note: '已补充' }, { agent: { session: { id: S1 } } })
    assert.match(resolved, /已解决 1 条批注/)
    const none = await tools[3].execute({}, { agent: { session: { id: S1 } } })
    assert.match(none, /没有未解决的批注/)

    const other = await service.state({ sessionId: 'session-3' })
    assert.equal(other.workspace.title, '工作区 B')
    assert.equal(other.drafts.length, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('无法解析工作区时明确报错', async () => {
  const service = new DiscussionService({ get: () => undefined })
  await assert.rejects(() => service.state({ sessionId: 'nobody' }), error => error.code === 'WORKSPACE_UNRESOLVED')
})

test('DiscussionError 携带 code', () => {
  const error = new DiscussionError('X', '消息')
  assert.equal(error.code, 'X')
  assert.equal(error.message, '消息')
})
