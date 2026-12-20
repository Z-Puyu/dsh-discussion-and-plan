import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { registerHttp } from '../src/http.js'
import { DiscussionService } from '../src/service.js'

function fakeCtx(workspaces) {
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => workspaces, resolveByPath: async path => workspaces.find(ws => ws.path === path) }
      }
      return undefined
    },
  }
}

function makeReq({ method = 'GET', url, body, headers = {} }) {
  const chunks = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')]
  const req = Readable.from(chunks)
  req.method = method
  req.url = url
  req.headers = { host: '127.0.0.1:55488', ...headers }
  req.socket = { remoteAddress: '127.0.0.1' }
  return req
}

function makeRes() {
  const res = {
    status: 0, headers: null, payload: '', writableEnded: false, destroyed: false,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { this.writableEnded = true; this.payload = String(body ?? '') },
  }
  return res
}

test('HTTP 路由：状态、批注、touch、同源校验与错误返回', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsp-http-'))
  try {
    const ws = join(root, 'ws')
    await mkdir(ws)
    const workspaces = [{ id: 'w', path: ws, title: '测试工作区', sessionIds: ['s1', 's2'] }]
    const service = new DiscussionService(fakeCtx(workspaces))
    let route = null
    const dispose = registerHttp({ register(value) { route = value; return () => {} } }, service)
    assert.equal(typeof dispose, 'function')
    assert.equal(route.kind, 'prefix')
    assert.equal(route.path, '/discussion')

    const draft = await service.create({ sessionId: 's1' }, { title: '接口测试', content: '正文内容\n第二行' })
    assert.match(draft.id, /^d-/)

    async function call(options) {
      const res = makeRes()
      await route.handler(makeReq(options), res)
      return { status: res.status, body: JSON.parse(res.payload) }
    }

    let result = await call({ method: 'GET', url: `/discussion/state?sessionId=s1` })
    assert.equal(result.status, 200)
    assert.equal(result.body.ok, true)
    assert.equal(result.body.value.workspace.title, '测试工作区')
    assert.equal(result.body.value.drafts.length, 1)
    assert.deepEqual(result.body.value.sessionDraftIds, [draft.id])
    assert.equal(result.body.value.autoOpen.draftId, draft.id)
    const autoSeq = result.body.value.autoOpen.seq

    result = await call({ method: 'GET', url: `/discussion/state?sessionId=s2` })
    assert.equal(result.body.value.autoOpen, null)

    result = await call({ method: 'POST', url: '/discussion/ack', body: { sessionId: 's1', seq: autoSeq } })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.autoOpen, null)

    result = await call({
      method: 'POST', url: '/discussion/comment',
      body: { sessionId: 's2', draftId: draft.id, quote: '正文内容', before: '', after: '\n第二行', body: '这里需要解释' },
    })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.comment.body, '这里需要解释')
    assert.equal(result.body.value.state.drafts[0].comments.length, 1)
    assert.deepEqual(result.body.value.state.sessionDraftIds, [draft.id])
    const commentId = result.body.value.comment.id

    result = await call({
      method: 'POST', url: '/discussion/comment',
      body: { sessionId: 's2', draftId: draft.id, anchor: 'document', body: '针对全文的意见' },
    })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.comment.anchor, 'document')
    assert.equal(result.body.value.comment.quote, '')
    const docCommentId = result.body.value.comment.id

    result = await call({
      method: 'POST', url: '/discussion/comment/edit',
      body: { sessionId: 's2', draftId: draft.id, commentId, body: '改过的意见' },
    })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.comment.body, '改过的意见')
    assert.equal(result.body.value.state.drafts[0].comments.find(c => c.id === commentId).body, '改过的意见')

    result = await call({
      method: 'POST', url: '/discussion/comment/resolve',
      body: { sessionId: 's2', draftId: draft.id, commentId: docCommentId },
    })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.comment.resolvedAt > 0, true)

    result = await call({
      method: 'POST', url: '/discussion/comment/edit',
      body: { sessionId: 's2', draftId: draft.id, commentId: docCommentId, body: '不能再改' },
    })
    assert.equal(result.status, 409)
    assert.equal(result.body.error.code, 'COMMENT_RESOLVED')

    result = await call({
      method: 'POST', url: '/discussion/comment/resolve',
      body: { sessionId: 's2', draftId: draft.id, commentId: 'c-missing' },
    })
    assert.equal(result.status, 404)
    assert.equal(result.body.error.code, 'COMMENT_NOT_FOUND')

    result = await call({
      method: 'POST', url: '/discussion/comment/reopen',
      body: { sessionId: 's2', draftId: draft.id, commentId: docCommentId },
    })
    assert.equal(result.status, 200)
    assert.equal(result.body.value.comment.resolvedAt, null)

    result = await call({
      method: 'POST', url: '/discussion/comment/edit',
      body: { sessionId: 's2', draftId: draft.id, commentId, body: '' },
    })
    assert.equal(result.status, 400)
    assert.equal(result.body.error.code, 'INVALID_INPUT')

    result = await call({
      method: 'POST', url: '/discussion/comment',
      body: { sessionId: 's2', draftId: draft.id, anchor: 'other', body: 'x' },
    })
    assert.equal(result.status, 400)
    assert.equal(result.body.error.code, 'INVALID_INPUT')

    result = await call({ method: 'POST', url: '/discussion/comment', body: { sessionId: 's1', draftId: draft.id, quote: '', body: '' } })
    assert.equal(result.status, 400)
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.code, 'INVALID_INPUT')

    result = await call({ method: 'POST', url: '/discussion/comment', body: '{ bad json', headers: { 'content-type': 'application/json' } })
    assert.equal(result.status, 400)
    assert.equal(result.body.error.code, 'INVALID_INPUT')

    result = await call({ method: 'GET', url: '/discussion/state?sessionId=s1', headers: { origin: 'https://evil.example' } })
    assert.equal(result.status, 403)

    result = await call({ method: 'GET', url: '/discussion/state' })
    assert.equal(result.status, 400)

    result = await call({ method: 'POST', url: '/discussion/touch', body: { sessionId: 's1', draftId: draft.id } })
    assert.equal(result.status, 200)
    assert.deepEqual(result.body.value.sessionDraftIds, [draft.id])

    result = await call({ method: 'GET', url: '/discussion/nope' })
    assert.equal(result.status, 404)

    await service.resolveComments({ sessionId: 's1' }, { ref: draft.id, commentIds: [commentId], note: '已补充' })
    result = await call({ method: 'GET', url: '/discussion/state?sessionId=s1' })
    assert.equal(result.body.value.drafts[0].comments.find(c => c.id === commentId).resolvedAt > 0, true)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
