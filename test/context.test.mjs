import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { DiscussionService } from '../src/service.js'
import { readState } from '../src/store.js'
import { buildTools } from '../src/tools.js'
import { CONTEXT_NAME, parseDraftContextAck, registerDraftContext, renderDraftContext } from '../src/context.js'

const S1 = 'session-1'
const S2 = 'session-2'

function fakeContext(ws) {
  const records = [{ id: 'w', title: '工作区', defaultEnvironmentId: 'env-1', sessionIds: [S1, S2] }]
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return {
          list: () => records,
          environments: { mainDirectory: id => (id === 'env-1' ? ws : undefined) },
          resolveByPath: async () => undefined,
        }
      }
      if (name === 'settings') return { describe: () => [{ ns: 'locale', value: { preference: 'zh' } }] }
      return undefined
    },
  }
}

test('注入文本：带标题、版本、全文与未解决批注，可解析回执标记', () => {
  const draft = {
    id: 'd-12345678', title: '方案', content: '第一段\n第二段', contentRev: 3,
    comments: [
      { id: 'c-1', anchor: 'text', quote: '第一段', body: '补充', resolvedAt: null },
      { id: 'c-2', anchor: 'document', quote: '', body: '整体', resolvedAt: 123 },
    ],
  }
  const text = renderDraftContext(draft)
  assert.equal(text, renderDraftContext(draft))
  assert.match(text, /id: d-12345678/)
  assert.match(text, /正文版本 3/)
  assert.match(text, /第一段\n第二段/)
  assert.match(text, /\[c-1\] 针对「第一段」的批注：补充/)
  assert.doesNotMatch(text, /c-2/)
  assert.deepEqual(parseDraftContextAck(text), { draftId: 'd-12345678', rev: 3 })
  assert.equal(parseDraftContextAck('nothing'), null)
  const empty = renderDraftContext({ ...draft, content: '', comments: [] })
  assert.match(empty, /（正文为空）/)
  assert.match(empty, /未解决批注：0 条/)
  assert.match(renderDraftContext(draft, 'en'), /Unresolved annotations \(1\)/)
  assert.match(renderDraftContext(draft, 'en'), /\[c-1\] Annotation on “第一段”: 补充/)
})

test('服务：注入渲染当前会话活跃草稿；回执仅在版本仍是当前版本时记已读', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-context-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws, { recursive: true })
    const service = new DiscussionService(fakeContext(ws))
    const tools = buildTools(service)
    const execFor = sid => ({ agent: { session: { id: sid, header: { cwd: ws } } } })
    assert.equal(await service.contextText({ sessionId: S1, cwd: ws }), '')

    await tools[0].execute({ title: '活跃草稿', content: 'v1' }, execFor(S1))
    const first = (await service.state({ sessionId: S1 })).drafts[0]
    const draftId = first.id
    const rev0 = first.contentRev

    const saved = await service.saveUserDraft({ sessionId: S2 }, { draftId, content: 'v2 用户手改', baseRev: rev0 })
    assert.equal(saved.changed, true)
    await service.addComment({ sessionId: S2 }, { draftId, quote: 'v2 用户手改', body: '再润色一下' })

    const text = await service.contextText({ sessionId: S1, cwd: ws })
    assert.match(text, /v2 用户手改/)
    assert.match(text, /再润色一下/)
    assert.deepEqual(parseDraftContextAck(text), { draftId, rev: rev0 + 1 })
    // 只渲染不推进已读版本，模型直接写仍被拒。
    assert.match(await tools[2].execute({ content: '模型覆盖' }, execFor(S1)), /【未写入】/)

    // 带回执的版本已过期（用户又改过）时不推进。
    assert.equal(await service.acknowledge({ sessionId: S1, cwd: ws }, { draftId, rev: rev0 }), false)
    // 当前版本才推进；重复回执不改动。
    assert.equal(await service.acknowledge({ sessionId: S1, cwd: ws }, { draftId, rev: rev0 + 1 }), true)
    assert.equal(await service.acknowledge({ sessionId: S1, cwd: ws }, { draftId, rev: rev0 + 1 }), false)
    assert.match(await tools[2].execute({ content: 'v3 合并' }, execFor(S1)), /已更新讨论草稿/)

    // 回执同时补上快照基准，之后用户再改，discussion_read 能给出 diff。
    await service.saveUserDraft({ sessionId: S2 }, { draftId, content: 'v4 用户再改', baseRev: rev0 + 2 })
    const after = await tools[1].execute({}, execFor(S1))
    assert.match(after, /-v3 合并/)
    assert.match(after, /\+v4 用户再改/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('注册注入：pre-step 刷新缓存；runtime-context 快照写进会话后触发已读', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-context-reg-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws, { recursive: true })
    const handlers = new Map()
    let definition
    const ctx = {
      ...fakeContext(ws),
      on(name, fn) {
        const list = handlers.get(name) ?? []
        list.push(fn)
        handlers.set(name, list)
        return () => {
          const index = list.indexOf(fn)
          if (index >= 0) list.splice(index, 1)
        }
      },
      systemPrompt: {
        context(def) {
          definition = def
          return () => {}
        },
      },
      logger: { warn() {} },
    }
    const service = new DiscussionService(ctx)
    await service.create({ sessionId: S1, cwd: ws }, { title: '注入测试', content: '初稿内容' })
    const draft = (await service.state({ sessionId: S1 })).drafts[0]

    const dispose = registerDraftContext(ctx, service)
    assert.equal(definition.name, CONTEXT_NAME)
    assert.equal(definition.interpolate, false)
    assert.equal(definition.required, true)
    const agent = { session: { id: S2, header: { cwd: ws } } }
    assert.equal(definition.text({ agent }), '')

    const preStep = handlers.get('agent/pre-step')[0]
    const decision = await preStep({ agent }, async () => ({ kind: 'enter', messages: [] }))
    assert.equal(decision.kind, 'enter')
    const rendered = definition.text({ agent })
    assert.match(rendered, /初稿内容/)
    assert.deepEqual(parseDraftContextAck(rendered), { draftId: draft.id, rev: draft.contentRev })

    // 快照进入会话历史前不推进已读。
    assert.equal((await readState(ws)).drafts[0].agentSeen[S2], undefined)
    handlers.get('session/event')[0](
      { id: S2, header: { cwd: ws } },
      { type: 'user/message', data: { source: { kind: 'runtime-context', form: 'snapshot', sections: [{ name: CONTEXT_NAME, text: rendered }] } } },
    )
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal((await readState(ws)).drafts[0].agentSeen[S2], draft.contentRev)
    dispose()
    assert.equal(handlers.get('agent/pre-step').length, 0)
    assert.equal(handlers.get('session/event').length, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
