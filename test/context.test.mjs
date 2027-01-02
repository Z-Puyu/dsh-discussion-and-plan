import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { DiscussionService } from '../src/service.js'
import { readState } from '../src/store.js'
import { buildTools } from '../src/tools.js'
import { changedSections, sectionedDiff } from '../src/diff.js'
import { CONTEXT_KIND, CONTEXT_NAME, parseDraftContextAck, registerDraftContext, renderDraftChange } from '../src/context.js'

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

function execFor(ws, sid) {
  return { agent: { session: { id: sid, header: { cwd: ws } } } }
}

function inputFor(ws, sid) {
  return { sessionId: sid, cwd: ws }
}

test('sectionedDiff 标明改动所在小节；changedSections 列出变化小节', () => {
  const before = '# 标题\n\n## 范围\n- 旧一\n- 旧二\n\n## 其他\n保留'
  const after = '# 标题\n\n## 范围\n- 新一\n- 旧二\n- 新三\n\n## 其他\n保留'
  const result = sectionedDiff(before, after)
  assert.ok(result)
  assert.match(result.text, /§ 范围/)
  assert.match(result.text, /-- 旧一/)
  assert.match(result.text, /\+- 新一/)
  assert.match(result.text, /\+- 新三/)
  assert.doesNotMatch(result.text, /保留/)
  assert.deepEqual(result.sections, ['范围'])
  assert.deepEqual(changedSections(before, after), ['范围'])
  assert.equal(sectionedDiff(before, before), null)
  assert.equal(sectionedDiff('a\n'.repeat(500), 'b\n'.repeat(500)), null)
})

test('注入渲染：diff、过大提示、批注、标题各有形态，每条都带全部未解决批注，标记带回状态指纹', () => {
  const draft = {
    id: 'd-12345678', title: '方案', content: '第一段\n第二段', contentRev: 3,
    comments: [
      { id: 'c-1', anchor: 'text', quote: '第一段', body: '补充', resolvedAt: null },
      { id: 'c-2', anchor: 'document', quote: '', body: '整体', resolvedAt: 123 },
    ],
  }
  const diffText = renderDraftChange(draft, { kind: 'diff', baseRev: 2, diff: '§ 范围\n-old\n+new' })
  assert.match(diffText, /id: d-12345678/)
  assert.match(diffText, /正文版本 3/)
  assert.match(diffText, /正文版本 2/)
  assert.match(diffText, /§ 范围/)
  assert.match(diffText, /\[c-1\] 针对「第一段」的批注：补充/)
  assert.doesNotMatch(diffText, /c-2/)
  assert.match(diffText, /discussion_read/)
  assert.equal(diffText, renderDraftChange(draft, { kind: 'diff', baseRev: 2, diff: '§ 范围\n-old\n+new' }))
  const ack = parseDraftContextAck(diffText)
  assert.equal(ack.draftId, 'd-12345678')
  assert.equal(ack.rev, 3)
  assert.match(ack.state, /^[0-9a-f]{16}$/)

  const title = renderDraftChange(draft, { kind: 'title' })
  assert.match(title, /标题已更新/)
  assert.match(title, /《方案》/)
  assert.match(title, /未解决批注（1 条）/)
  assert.match(title, /补充/)
  assert.doesNotMatch(title, /c-2/)
  assert.doesNotMatch(title, /第一段\n第二段/)

  const comments = renderDraftChange(draft, { kind: 'comments' })
  assert.match(comments, /正文未变/)
  assert.match(comments, /未解决批注（1 条）/)
  assert.match(comments, /补充/)
  assert.doesNotMatch(comments, /第一段\n第二段/)

  const large = renderDraftChange(draft, { kind: 'large', baseRev: 2 })
  assert.match(large, /改动过大/)
  assert.match(large, /discussion_read/)
  assert.match(large, /未解决批注（1 条）/)
  assert.match(large, /补充/)
  assert.doesNotMatch(large, /- 范围/)
  assert.doesNotMatch(large, /第一段\n第二段/)

  const unknown = renderDraftChange(draft, { kind: 'unknown' })
  assert.match(unknown, /discussion_read/)
  assert.match(unknown, /未解决批注（1 条）/)
  assert.match(unknown, /补充/)
  assert.doesNotMatch(unknown, /第一段\n第二段/)

  assert.match(renderDraftChange(draft, { kind: 'comments' }, 'en'), /Unresolved annotations \(1\)/)
  assert.match(renderDraftChange(draft, { kind: 'comments' }, 'en'), /\[c-1\] Annotation on “第一段”: 补充/)
})

test('服务：未变不注入，用户改正文给 diff，模型写入后不重发', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-context-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws, { recursive: true })
    const service = new DiscussionService(fakeContext(ws))
    const tools = buildTools(service)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')

    await tools[0].execute({ title: '活跃草稿', content: '## 范围\n- 旧一\n- 旧二' }, execFor(ws, S1))
    const first = (await service.state({ sessionId: S1 })).drafts[0]
    const draftId = first.id
    const rev0 = first.contentRev

    // 模型刚创建的草稿，下一步不注入。
    assert.equal(await service.contextText(inputFor(ws, S1)), '')
    // 另一个会话从未读过正文：只提示读全文，不把正文注入进去。
    const unseen = await service.contextText(inputFor(ws, S2))
    assert.match(unseen, /discussion_read/)
    assert.doesNotMatch(unseen, /旧一/)

    // 用户手动改正文：给相对模型已读版本的行级 diff，标明所在小节。
    const v2 = '## 范围\n- 新一\n- 旧二\n\n## 附录\n- 新三'
    const saved = await service.saveUserDraft({ sessionId: S2 }, { draftId, content: v2, baseRev: rev0 })
    assert.equal(saved.changed, true)
    const changed = await service.contextText(inputFor(ws, S1))
    assert.match(changed, /相对你上次已读版本/)
    assert.match(changed, /§ 范围/)
    assert.match(changed, /-- 旧一/)
    assert.match(changed, /\+- 新一/)
    assert.match(changed, /§ 附录/)
    assert.match(changed, /discussion_read/)
    const ack = parseDraftContextAck(changed)
    assert.equal(ack.draftId, draftId)
    assert.equal(ack.rev, rev0 + 1)

    // 只渲染不推进已读版本，模型直接写仍被拒。
    assert.match(await tools[2].execute({ content: '模型覆盖' }, execFor(ws, S1)), /【未写入】/)

    // 注入快照写进会话后（回执状态匹配）记已见：同一状态不再注入。
    assert.equal(await service.acknowledge(inputFor(ws, S1), ack), true)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')
    assert.equal((await readState(ws)).drafts[0].agentSeen[S1], rev0 + 1)

    // 刚收到 diff 的会话手里没有全文：discussion_read 直接给当前完整正文，而不是“未变化”。
    const fullAfterDiff = await tools[1].execute({}, execFor(ws, S1))
    assert.match(fullAfterDiff, /当前完整正文/)
    assert.match(fullAfterDiff, /新一/)
    assert.match(fullAfterDiff, /附录/)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')

    // 模型自己写入后，下一步不把自己刚写的内容推回来。
    assert.match(await tools[2].execute({ content: '## 范围\n- 新一\n- 旧二' }, execFor(ws, S1)), /已更新讨论草稿/)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')

    // 另一个会话读一次全文后，模型侧看到的状态与该会话对齐。
    assert.match(await tools[1].execute({}, execFor(ws, S2)), /最新完整正文/)
    assert.equal(await service.contextText(inputFor(ws, S2)), '')

    // 只改标题：改动的会话不重发；另一会话收到标题更新提示，带上当前全部未解决批注（此时没有）。
    assert.match(await tools[2].execute({ title: '改过的标题' }, execFor(ws, S1)), /已更新讨论草稿《改过的标题》/)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')
    const titleText = await service.contextText(inputFor(ws, S2))
    assert.match(titleText, /标题已更新/)
    assert.match(titleText, /改过的标题/)
    assert.doesNotMatch(titleText, /新一/)
    assert.match(titleText, /未解决批注：0 条/)
    const titleAck = parseDraftContextAck(titleText)
    assert.equal(await service.acknowledge(inputFor(ws, S2), titleAck), false)
    assert.equal(await service.contextText(inputFor(ws, S2)), '')

    // 用户加批注：正文没变，注入当前全部未解决批注。
    const added = await service.addComment({ sessionId: S2 }, { draftId, anchor: 'text', quote: '新一', body: '再润色一下' })
    const commentsText = await service.contextText(inputFor(ws, S1))
    assert.match(commentsText, /正文未变/)
    assert.match(commentsText, /未解决批注（1 条）/)
    assert.match(commentsText, /再润色一下/)
    assert.doesNotMatch(commentsText, /-- 旧一/)
    const commentsAck = parseDraftContextAck(commentsText)
    assert.equal(await service.acknowledge(inputFor(ws, S1), commentsAck), false)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')

    // 只改标题也带上当前全部未解决批注。
    assert.match(await tools[2].execute({ title: '再改标题' }, execFor(ws, S2)), /已更新讨论草稿《再改标题》/)
    const titleWithComments = await service.contextText(inputFor(ws, S1))
    assert.match(titleWithComments, /标题已更新/)
    assert.match(titleWithComments, /未解决批注（1 条）/)
    assert.match(titleWithComments, /再润色一下/)
    assert.equal(await service.acknowledge(inputFor(ws, S1), parseDraftContextAck(titleWithComments)), false)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')

    // 批注全部解决：新快照写明当前没有未解决批注。
    await service.resolveComment({ sessionId: S2 }, { draftId, commentId: added.comment.id })
    const clearedText = await service.contextText(inputFor(ws, S1))
    assert.match(clearedText, /未解决批注：0 条/)
    assert.doesNotMatch(clearedText, /再润色一下/)
    assert.equal(await service.acknowledge(inputFor(ws, S1), parseDraftContextAck(clearedText)), false)
    assert.equal(await service.contextText(inputFor(ws, S1)), '')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('服务：改动过大时只发一句提示 discussion_read，不带正文片段', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-context-large-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws, { recursive: true })
    const service = new DiscussionService(fakeContext(ws))
    const tools = buildTools(service)
    const pad = Array.from({ length: 300 }, (_, i) => `旧行内容第 ${i} 行，附一段说明文字`).join('\n')
    const next = Array.from({ length: 300 }, (_, i) => `新行内容第 ${i} 行，附一段说明文字`).join('\n')
    await tools[0].execute({ title: '长草稿', content: `## 甲\n${pad}\n\n## 乙\n保留内容` }, execFor(ws, S1))
    const draft = (await service.state({ sessionId: S1 })).drafts[0]
    await service.saveUserDraft({ sessionId: S2 }, { draftId: draft.id, content: `## 甲\n${next}\n\n## 乙\n保留内容`, baseRev: draft.contentRev })
    const text = await service.contextText(inputFor(ws, S1))
    assert.match(text, /改动过大/)
    assert.match(text, /discussion_read/)
    assert.doesNotMatch(text, /- 甲/)
    assert.doesNotMatch(text, /旧行内容第/)
    assert.doesNotMatch(text, /新行内容第/)
    assert.doesNotMatch(text, /保留内容/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('注册注入：pre-step 有变化才追加独立快照；快照写进会话后触发已读并停止重发', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-context-reg-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws, { recursive: true })
    const handlers = new Map()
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
      logger: { warn() {} },
    }
    const service = new DiscussionService(ctx)
    await service.create({ sessionId: S1, cwd: ws }, { title: '注入测试', content: '初稿内容' })
    const draft = (await service.state({ sessionId: S1 })).drafts[0]

    const dispose = registerDraftContext(ctx, service)
    const agent = { session: { id: S2, header: { cwd: ws } } }
    const preStep = handlers.get('agent/pre-step')[0]
    const enter = messages => preStep({ agent }, async () => ({ kind: 'enter', messages }))
    const userMessage = { id: 'm-1', role: 'user', content: [{ type: 'text', text: '用户消息' }], source: { kind: 'user' } }

    // 本步没有要投递的消息时，不凭空追加草稿快照。
    assert.equal((await enter([])).messages.length, 0)

    // 有消息且草稿有变化（S2 未读过正文）：追加一条本插件自己的快照消息，不走 runtime-context。
    const decision = await enter([userMessage])
    assert.equal(decision.kind, 'enter')
    assert.equal(decision.messages.length, 2)
    assert.equal(decision.messages[0], userMessage)
    const injected = decision.messages[1]
    assert.equal(injected.role, 'user')
    assert.equal(injected.source.kind, CONTEXT_KIND)
    assert.equal(injected.source.form, 'snapshot')
    assert.deepEqual(injected.source.sections.map(section => section.name), [CONTEXT_NAME])
    const rendered = injected.source.sections[0].text
    assert.match(rendered, /discussion_read/)
    assert.doesNotMatch(rendered, /初稿内容/)
    assert.deepEqual({ draftId: parseDraftContextAck(rendered).draftId, rev: parseDraftContextAck(rendered).rev }, { draftId: draft.id, rev: draft.contentRev })

    // 快照进入会话历史前不推进已读。
    assert.equal((await readState(ws)).drafts[0].agentSeen[S2], undefined)
    handlers.get('session/event')[0](
      { id: S2, header: { cwd: ws } },
      { type: 'user/message', data: injected },
    )
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal((await readState(ws)).drafts[0].agentSeen[S2], draft.contentRev)
    // 已确认写入的这份状态不再追加新消息。
    assert.equal((await enter([userMessage])).messages.length, 1)
    // 被拒绝的决策原样透传，不注入。
    const rejected = await preStep({ agent }, async () => ({ kind: 'reject' }))
    assert.equal(rejected.kind, 'reject')
    assert.equal(rejected.messages, undefined)
    dispose()
    assert.equal(handlers.get('agent/pre-step').length, 0)
    assert.equal(handlers.get('session/event').length, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
