/**
 * 浏览器半部与 Host 之间的最小数据通道：/discussion/state、/comment、/touch 等。
 */
import { DiscussionError } from './store.js'

export const PREFIX = '/discussion'
const MAX_BODY = 512 * 1024

function isLoopback(req) {
  const address = req.socket?.remoteAddress
  if (address === undefined) return true
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1' || address.startsWith('127.')
}

function isSameOrigin(req) {
  const origin = req.headers.origin
  if (typeof origin !== 'string' || origin === '') return true
  const host = req.headers.host
  if (typeof host !== 'string' || host === '') return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

function send(res, status, payload) {
  if (res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false
    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY) {
        tooLarge = true
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) {
        reject(new DiscussionError('INVALID_INPUT', '请求体过大。'))
        return
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        const parsed = raw.trim() === '' ? {} : JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new DiscussionError('INVALID_INPUT', '请求体必须是 JSON 对象。'))
          return
        }
        resolve(parsed)
      } catch {
        reject(new DiscussionError('INVALID_INPUT', '请求体不是合法的 JSON。'))
      }
    })
    req.on('error', error => reject(error))
  })
}

function statusOf(error) {
  switch (error?.code) {
    case 'INVALID_INPUT':
    case 'WORKSPACE_UNRESOLVED':
    case 'AMBIGUOUS_REF':
      return 400
    case 'DRAFT_NOT_FOUND':
    case 'NO_DRAFTS':
    case 'COMMENT_NOT_FOUND':
    case 'VISUAL_NOT_FOUND':
      return 404
    case 'COMMENT_RESOLVED':
    case 'DRAFT_CONFLICT':
      return 409
    case 'STORE_TOO_LARGE':
    case 'VISUAL_TOO_LARGE':
      return 413
    default:
      return 500
  }
}

export function registerHttp(webServer, service) {
  return webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: async (req, res) => {
      try {
        if (!isLoopback(req) || !isSameOrigin(req)) {
          send(res, 403, { ok: false, error: { code: 'FORBIDDEN', message: '只接受本机同源请求。' } })
          return
        }
        const url = new URL(req.url ?? '/', 'http://localhost')
        const route = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) || '/' : url.pathname

        if (req.method === 'GET' && route === '/state') {
          const sessionId = url.searchParams.get('sessionId') ?? ''
          if (sessionId === '') {
            send(res, 400, { ok: false, error: { code: 'INVALID_INPUT', message: '缺少 sessionId。' } })
            return
          }
          send(res, 200, { ok: true, value: await service.state({ sessionId }) })
          return
        }

        if (req.method === 'GET' && route === '/visual') {
          const sessionId = url.searchParams.get('sessionId') ?? ''
          if (sessionId === '') {
            send(res, 400, { ok: false, error: { code: 'INVALID_INPUT', message: '缺少 sessionId。' } })
            return
          }
          const draftId = url.searchParams.get('draftId') ?? ''
          const path = url.searchParams.get('path') ?? ''
          const value = await service.readVisual({ sessionId }, { ...(draftId === '' ? {} : { draftId }), path })
          send(res, 200, { ok: true, value })
          return
        }

        if (req.method === 'POST' && route === '/comment') {
          const body = await readJson(req)
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
          if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少 sessionId。')
          const value = await service.addComment({ sessionId }, {
            draftId: body.draftId,
            anchor: body.anchor,
            quote: body.quote,
            before: body.before,
            after: body.after,
            body: body.body,
          })
          send(res, 200, { ok: true, value })
          return
        }

        if (req.method === 'POST' && (route === '/comment/edit' || route === '/comment/resolve' || route === '/comment/reopen')) {
          const body = await readJson(req)
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
          if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少 sessionId。')
          const data = { draftId: body.draftId, commentId: body.commentId, body: body.body }
          const value = route === '/comment/edit'
            ? await service.editComment({ sessionId }, data)
            : route === '/comment/resolve'
              ? await service.resolveComment({ sessionId }, data)
              : await service.reopenComment({ sessionId }, data)
          send(res, 200, { ok: true, value })
          return
        }

        if (req.method === 'POST' && route === '/touch') {
          const body = await readJson(req)
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
          if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少 sessionId。')
          if (typeof body.draftId !== 'string' || body.draftId === '') throw new DiscussionError('INVALID_INPUT', '缺少 draftId。')
          send(res, 200, { ok: true, value: await service.touch({ sessionId }, { draftId: body.draftId }) })
          return
        }

        if (req.method === 'POST' && route === '/ack') {
          const body = await readJson(req)
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
          if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少 sessionId。')
          send(res, 200, { ok: true, value: await service.ack({ sessionId }, { seq: typeof body.seq === 'number' ? body.seq : undefined }) })
          return
        }

        if (req.method === 'POST' && route === '/draft/update') {
          const body = await readJson(req)
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
          if (sessionId === '') throw new DiscussionError('INVALID_INPUT', '缺少 sessionId。')
          const value = await service.saveUserDraft({ sessionId }, {
            draftId: body.draftId,
            content: body.content,
            baseRev: body.baseRev,
            force: body.force === true,
          })
          send(res, 200, { ok: true, value })
          return
        }

        send(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '没有这个讨论区接口。' } })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const extra = error && error.draft && typeof error.draft === 'object' ? { draft: error.draft } : {}
        send(res, statusOf(error), { ok: false, error: { code: error?.code ?? 'INTERNAL_ERROR', message, ...extra } })
      }
    },
  })
}
