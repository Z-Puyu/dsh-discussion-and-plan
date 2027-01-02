/**
 * 讨论区的最小数据层：一个工作区一个 store.json。
 * 领域函数直接修改传入的 state；文件读写由 readState / mutateState 负责。
 */
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export const STORE_RELATIVE = join('.dsh', 'discussion', 'store.json')
export const MAX_STORE_BYTES = 2 * 1024 * 1024
const MAX_TITLE = 200
const MAX_CONTENT = 400 * 1024
const MAX_BODY = 5000
const MAX_QUOTE = 4000

export class DiscussionError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'DiscussionError'
    this.code = code
  }
}

const corrupt = () => new DiscussionError('STORE_CORRUPT', '讨论区数据文件已损坏或版本不受支持；原文件保持不动。')

export function emptyState() {
  return { version: 1, seq: 0, drafts: [], sessionDrafts: {}, autoOpen: {} }
}

function normalizeComment(raw) {
  if (raw === null || typeof raw !== 'object') throw corrupt()
  if (typeof raw.id !== 'string' || typeof raw.quote !== 'string' || typeof raw.body !== 'string') throw corrupt()
  return {
    id: raw.id,
    anchor: raw.anchor === 'document' ? 'document' : 'text',
    quote: raw.quote,
    before: typeof raw.before === 'string' ? raw.before : '',
    after: typeof raw.after === 'string' ? raw.after : '',
    body: raw.body,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    resolvedAt: typeof raw.resolvedAt === 'number' ? raw.resolvedAt : null,
    note: typeof raw.note === 'string' ? raw.note : null,
  }
}

function normalizeDraft(raw) {
  if (raw === null || typeof raw !== 'object') throw corrupt()
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string' || typeof raw.content !== 'string') throw corrupt()
  if (!Array.isArray(raw.comments)) throw corrupt()
  const agentSeen = {}
  if (raw.agentSeen !== null && typeof raw.agentSeen === 'object' && !Array.isArray(raw.agentSeen)) {
    for (const [sessionId, rev] of Object.entries(raw.agentSeen)) {
      if (Number.isInteger(rev) && rev >= 0) agentSeen[sessionId] = rev
    }
  }
  return {
    id: raw.id,
    title: raw.title,
    content: raw.content,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
    contentRev: Number.isInteger(raw.contentRev) && raw.contentRev >= 0 ? raw.contentRev : (raw.content === '' ? 0 : 1),
    agentSeen,
    comments: raw.comments.map(normalizeComment),
  }
}

/** 把读入的 JSON 规范化为已知结构；不认识的内容视为损坏，不静默修补。 */
export function normalizeState(raw) {
  if (raw === null || typeof raw !== 'object' || raw.version !== 1) throw corrupt()
  if (!Number.isInteger(raw.seq) || raw.seq < 0 || !Array.isArray(raw.drafts)) throw corrupt()
  const sessionDrafts = {}
  if (raw.sessionDrafts !== null && typeof raw.sessionDrafts === 'object' && !Array.isArray(raw.sessionDrafts)) {
    for (const [key, value] of Object.entries(raw.sessionDrafts)) {
      if (Array.isArray(value)) sessionDrafts[key] = value.filter(id => typeof id === 'string')
    }
  }
  const autoOpen = {}
  if (raw.autoOpen !== undefined) {
    if (raw.autoOpen === null || typeof raw.autoOpen !== 'object' || Array.isArray(raw.autoOpen)) throw corrupt()
    for (const [sessionId, event] of Object.entries(raw.autoOpen)) {
      if (event === null || typeof event !== 'object' || typeof event.draftId !== 'string' || typeof event.seq !== 'number') throw corrupt()
      autoOpen[sessionId] = { seq: event.seq, draftId: event.draftId }
    }
  }
  return { version: 1, seq: raw.seq, drafts: raw.drafts.map(normalizeDraft), sessionDrafts, autoOpen }
}

export function storeFile(workspacePath) {
  return join(workspacePath, STORE_RELATIVE)
}

export async function readState(workspacePath) {
  const file = storeFile(workspacePath)
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return emptyState()
    throw error
  }
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    throw corrupt()
  }
  return normalizeState(raw)
}

const readCache = new Map()

/**
 * 只读路径用的读盘缓存：文件 mtime 与大小不变时复用上一次的状态，避免每个 step 反复解析整份 store。
 * 返回值是共享对象，调用方不得修改；写入路径仍走 readState。
 */
export async function readStateCached(workspacePath) {
  const file = storeFile(workspacePath)
  let info
  try {
    info = await stat(file)
  } catch (error) {
    if (error && error.code === 'ENOENT') return emptyState()
    throw error
  }
  const key = `${info.mtimeMs}:${info.size}`
  const hit = readCache.get(file)
  if (hit !== undefined && hit.key === key) return hit.state
  const state = await readState(workspacePath)
  readCache.set(file, { key, state })
  return state
}

export async function saveState(workspacePath, state) {
  const file = storeFile(workspacePath)
  const text = JSON.stringify(state, null, 2)
  if (Buffer.byteLength(text, 'utf8') > MAX_STORE_BYTES) {
    throw new DiscussionError('STORE_TOO_LARGE', '讨论区数据超过 2 MB，本次未保存。')
  }
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    await writeFile(tmp, text, 'utf8')
    try {
      await rename(tmp, file)
    } catch (error) {
      if (error && (error.code === 'EPERM' || error.code === 'EEXIST' || error.code === 'ENOTEMPTY')) {
        await rm(file, { force: true })
        await rename(tmp, file)
      } else {
        throw error
      }
    }
  } finally {
    readCache.delete(file)
    await rm(tmp, { force: true }).catch(() => {})
  }
}

const queues = new Map()

/** 同一工作区的写操作串行执行：读最新状态 → 修改 → 原子保存。 */
export function mutateState(workspacePath, mutate) {
  const file = storeFile(workspacePath)
  const previous = queues.get(file) ?? Promise.resolve()
  const task = previous.then(async () => {
    const state = await readState(workspacePath)
    const result = await mutate(state)
    await saveState(workspacePath, state)
    return result
  })
  const guarded = task.catch(() => {})
  queues.set(file, guarded)
  guarded.finally(() => {
    if (queues.get(file) === guarded) queues.delete(file)
  })
  return task
}

function cleanTitle(value) {
  if (typeof value !== 'string') throw new DiscussionError('INVALID_INPUT', 'title 必须是字符串。')
  const title = value.trim()
  if (title === '') throw new DiscussionError('INVALID_INPUT', '草稿标题不能为空。')
  if (title.length > MAX_TITLE) throw new DiscussionError('INVALID_INPUT', `草稿标题不能超过 ${MAX_TITLE} 个字符。`)
  return title
}

function cleanContent(value) {
  if (typeof value !== 'string') throw new DiscussionError('INVALID_INPUT', 'content 必须是字符串。')
  if (Buffer.byteLength(value, 'utf8') > MAX_CONTENT) throw new DiscussionError('INVALID_INPUT', '草稿正文过长。')
  return value
}

function newId(prefix, exists) {
  for (let i = 0; i < 32; i++) {
    const id = `${prefix}${randomBytes(4).toString('hex')}`
    if (!exists(id)) return id
  }
  throw new DiscussionError('ID_EXHAUSTED', '无法生成新的唯一标识，请重试。')
}

function editPreview(text) {
  return JSON.stringify(text.length > 60 ? `${text.slice(0, 60)}…` : text)
}

/** 把一组「旧文→新文」依次作用在正文上；每条旧文必须在当时正文中恰好出现一次，否则整体报错。 */
function applyEdits(content, edits) {
  if (!Array.isArray(edits) || edits.length === 0) throw new DiscussionError('INVALID_INPUT', 'edits 必须是非空数组。')
  let text = content
  edits.forEach((edit, index) => {
    if (edit === null || typeof edit !== 'object' || typeof edit.old !== 'string' || typeof edit.new !== 'string') {
      throw new DiscussionError('INVALID_INPUT', `第 ${index + 1} 条 edits 必须同时给出字符串 old 与 new。`)
    }
    if (edit.old === '') throw new DiscussionError('INVALID_INPUT', `第 ${index + 1} 条 edits 的 old 不能为空。`)
    const at = text.indexOf(edit.old)
    if (at === -1) {
      throw new DiscussionError('EDIT_NOT_FOUND', `第 ${index + 1} 条 edits 的 old 在正文中找不到：${editPreview(edit.old)}。本次未写入，请先 discussion_read 核对最新正文。`)
    }
    if (text.indexOf(edit.old, at + 1) !== -1) {
      throw new DiscussionError('EDIT_NOT_UNIQUE', `第 ${index + 1} 条 edits 的 old 在正文中出现不止一次：${editPreview(edit.old)}。本次未写入，请带上更多上下文使其唯一。`)
    }
    text = text.slice(0, at) + edit.new + text.slice(at + edit.old.length)
  })
  return text
}

function candidates(drafts) {
  return drafts.map(d => `${d.title}（${d.id}）`).join('、')
}

/** 按 id 或标题定位草稿；省略 ref 时优先本会话最近涉及的草稿。 */
export function resolveDraft(state, ref, sessionId) {
  if (typeof ref === 'string' && ref.trim() !== '') {
    const key = ref.trim()
    const byId = state.drafts.find(d => d.id === key)
    if (byId) return byId
    const exact = state.drafts.filter(d => d.title === key)
    if (exact.length === 1) return exact[0]
    if (exact.length > 1) throw new DiscussionError('AMBIGUOUS_REF', `标题「${key}」对应多份草稿：${candidates(exact)}。请改用草稿 id。`)
    const folded = state.drafts.filter(d => d.title.toLocaleLowerCase() === key.toLocaleLowerCase())
    if (folded.length === 1) return folded[0]
    if (folded.length > 1) throw new DiscussionError('AMBIGUOUS_REF', `标题「${key}」对应多份草稿：${candidates(folded)}。请改用草稿 id。`)
    const all = state.drafts.length === 0 ? '当前工作区还没有草稿。' : `可用的草稿：${candidates(state.drafts)}。`
    throw new DiscussionError('DRAFT_NOT_FOUND', `找不到草稿「${key}」。${all}`)
  }
  if (typeof sessionId === 'string' && sessionId !== '') {
    for (const id of state.sessionDrafts[sessionId] ?? []) {
      const draft = state.drafts.find(d => d.id === id)
      if (draft) return draft
    }
  }
  if (state.drafts.length === 1) return state.drafts[0]
  if (state.drafts.length === 0) throw new DiscussionError('NO_DRAFTS', '当前工作区还没有讨论草稿。')
  throw new DiscussionError('AMBIGUOUS_REF', `有多份草稿，请用 ref 指明草稿 id 或标题：${candidates(state.drafts)}。`)
}

/** 把草稿记到会话的涉及列表最前；返回是否真的发生了变化。 */
export function touchSession(state, sessionId, draftId) {
  if (typeof sessionId !== 'string' || sessionId === '') return false
  const current = state.sessionDrafts[sessionId] ?? []
  if (current[0] === draftId) return false
  state.sessionDrafts[sessionId] = [draftId, ...current.filter(id => id !== draftId)]
  return true
}

function moveToFront(state, draft) {
  const index = state.drafts.indexOf(draft)
  if (index > 0) {
    state.drafts.splice(index, 1)
    state.drafts.unshift(draft)
  }
}

export function createDraft(state, { title, content = '', sessionId }) {
  const clean = cleanTitle(title)
  const body = cleanContent(content)
  const id = newId('d-', candidate => state.drafts.some(d => d.id === candidate))
  const contentRev = body === '' ? 0 : 1
  const agentSeen = typeof sessionId === 'string' && sessionId !== '' ? { [sessionId]: contentRev } : {}
  const draft = { id, title: clean, content: body, updatedAt: Date.now(), contentRev, agentSeen, comments: [] }
  state.drafts.unshift(draft)
  touchSession(state, sessionId, id)
  state.seq += 1
  state.autoOpen[sessionId] = { seq: state.seq, draftId: id }
  return draft
}

export function markAgentSeen(draft, sessionId) {
  if (typeof sessionId === 'string' && sessionId !== '') draft.agentSeen[sessionId] = draft.contentRev
}

export function updateDraft(state, { ref, sessionId, title, content, edits, by = 'agent', expectedRev, force = false }) {
  const draft = resolveDraft(state, ref, sessionId)
  const hasTitle = typeof title === 'string'
  const hasContent = typeof content === 'string'
  const hasEdits = edits !== undefined
  if (!hasTitle && !hasContent && !hasEdits) throw new DiscussionError('INVALID_INPUT', 'title、content 和 edits 至少要提供一个。')
  if (hasContent && hasEdits) throw new DiscussionError('INVALID_INPUT', 'content 与 edits 不能同时提供。')
  const nextTitle = hasTitle ? cleanTitle(title) : draft.title
  const nextContent = hasEdits ? cleanContent(applyEdits(draft.content, edits)) : hasContent ? cleanContent(content) : draft.content
  const contentChanged = (hasContent || hasEdits) && nextContent !== draft.content
  // 用户手动保存无实际改动时幂等返回最新草稿，让前端对齐版本而不报冲突。
  if (by === 'user' && !contentChanged && !hasTitle) return { draft, changed: false }
  if (by === 'user' && typeof expectedRev === 'number' && draft.contentRev !== expectedRev && !force) {
    const conflict = new DiscussionError('DRAFT_CONFLICT', '草稿正文在你编辑期间已被更新，请先查看最新版本。')
    conflict.draft = draft
    throw conflict
  }
  let changed = false
  if (hasTitle && nextTitle !== draft.title) {
    draft.title = nextTitle
    changed = true
  }
  if (contentChanged) {
    draft.content = nextContent
    draft.contentRev += 1
    changed = true
  }
  if (!changed) return { draft, changed: false }
  draft.updatedAt = Date.now()
  if (by === 'user') {
    // 用户手动保存：不置顶、不触发自动弹出，也不推进模型的已读版本。
    touchSession(state, sessionId, draft.id)
    state.seq += 1
  } else {
    moveToFront(state, draft)
    touchSession(state, sessionId, draft.id)
    state.seq += 1
    if (typeof sessionId === 'string' && sessionId !== '') state.autoOpen[sessionId] = { seq: state.seq, draftId: draft.id }
    markAgentSeen(draft, sessionId)
  }
  return { draft, changed: true }
}

export function listOpenComments(state, { ref, sessionId }) {
  const draft = resolveDraft(state, ref, sessionId)
  return { draft, comments: draft.comments.filter(c => c.resolvedAt === null) }
}

function cleanCommentBody(value) {
  if (typeof value !== 'string' || value.trim() === '') throw new DiscussionError('INVALID_INPUT', '批注内容不能为空。')
  const body = value.trim()
  if (body.length > MAX_BODY) throw new DiscussionError('INVALID_INPUT', `批注内容不能超过 ${MAX_BODY} 个字符。`)
  return body
}

function commentTarget(state, draftId, commentId) {
  const draft = state.drafts.find(d => d.id === draftId)
  if (!draft) throw new DiscussionError('DRAFT_NOT_FOUND', '找不到要批注的草稿，可能已被更新，请重新选择草稿。')
  if (typeof commentId !== 'string' || commentId === '') throw new DiscussionError('INVALID_INPUT', '缺少批注 id。')
  const comment = draft.comments.find(c => c.id === commentId)
  if (!comment) throw new DiscussionError('COMMENT_NOT_FOUND', '找不到这条批注，可能已被更新，请刷新后再试。')
  return { draft, comment }
}

export function addComment(state, { sessionId, draftId, anchor = 'text', quote, before = '', after = '', body }) {
  const draft = state.drafts.find(d => d.id === draftId)
  if (!draft) throw new DiscussionError('DRAFT_NOT_FOUND', '找不到要批注的草稿，可能已被更新，请重新选择草稿。')
  if (anchor !== 'text' && anchor !== 'document') throw new DiscussionError('INVALID_INPUT', 'anchor 只能是 text 或 document。')
  let storedQuote = ''
  let storedBefore = ''
  let storedAfter = ''
  if (anchor === 'text') {
    if (typeof quote !== 'string' || quote.trim() === '') throw new DiscussionError('INVALID_INPUT', '批注必须关联一段选中的文字。')
    if (quote.length > MAX_QUOTE) throw new DiscussionError('INVALID_INPUT', '选中的文字过长，请选择短一些的段落。')
    storedQuote = quote
    storedBefore = String(before ?? '').slice(-200)
    storedAfter = String(after ?? '').slice(0, 200)
  }
  const cleanBody = cleanCommentBody(body)
  const comment = {
    id: newId('c-', candidate => draft.comments.some(c => c.id === candidate)),
    anchor,
    quote: storedQuote,
    before: storedBefore,
    after: storedAfter,
    body: cleanBody,
    createdAt: Date.now(),
    resolvedAt: null,
    note: null,
  }
  draft.comments.push(comment)
  touchSession(state, sessionId, draft.id)
  state.seq += 1
  return { draft, comment }
}

/** 用户修改未解决批注的正文：不改草稿更新时间与顺序，也不产生自动打开事件。 */
export function editComment(state, { sessionId, draftId, commentId, body }) {
  const { draft, comment } = commentTarget(state, draftId, commentId)
  if (comment.resolvedAt !== null) throw new DiscussionError('COMMENT_RESOLVED', '这条批注已经解决，不能再编辑。')
  const cleanBody = cleanCommentBody(body)
  if (cleanBody === comment.body) return { draft, comment, changed: false }
  comment.body = cleanBody
  touchSession(state, sessionId, draft.id)
  state.seq += 1
  return { draft, comment, changed: true }
}

/** 用户在界面上解决一条批注；已经解决时幂等返回。 */
export function resolveComment(state, { sessionId, draftId, commentId }) {
  const { draft, comment } = commentTarget(state, draftId, commentId)
  if (comment.resolvedAt !== null) return { draft, comment, changed: false }
  comment.resolvedAt = Date.now()
  comment.note = null
  touchSession(state, sessionId, draft.id)
  state.seq += 1
  return { draft, comment, changed: true }
}

/** 撤销“已解决”：恢复为未解决并清空处理说明。 */
export function reopenComment(state, { sessionId, draftId, commentId }) {
  const { draft, comment } = commentTarget(state, draftId, commentId)
  if (comment.resolvedAt === null) return { draft, comment, changed: false }
  comment.resolvedAt = null
  comment.note = null
  touchSession(state, sessionId, draft.id)
  state.seq += 1
  return { draft, comment, changed: true }
}

export function touchDraft(state, { sessionId, draftId }) {
  const draft = state.drafts.find(d => d.id === draftId)
  if (!draft) throw new DiscussionError('DRAFT_NOT_FOUND', '找不到草稿。')
  const changed = touchSession(state, sessionId, draft.id)
  if (changed) state.seq += 1
  return { draft, changed }
}

/** 浏览器成功在会话中打开草稿后确认该会话的自动打开事件；只清掉匹配的那一条。 */
export function ackAutoOpen(state, { sessionId, seq }) {
  const event = state.autoOpen[sessionId]
  if (!event) return false
  if (typeof seq === 'number' && event.seq !== seq) return false
  delete state.autoOpen[sessionId]
  state.seq += 1
  return true
}

export function resolveComments(state, { ref, sessionId, commentIds, note }) {
  const draft = resolveDraft(state, ref, sessionId)
  if (!Array.isArray(commentIds) || commentIds.length === 0) {
    throw new DiscussionError('INVALID_INPUT', 'comment_ids 必须是非空的批注 id 数组。')
  }
  const resolved = []
  const already = []
  const missing = []
  const text = typeof note === 'string' ? note.trim().slice(0, 1000) : ''
  const now = Date.now()
  for (const id of new Set(commentIds)) {
    const comment = typeof id === 'string' ? draft.comments.find(c => c.id === id) : undefined
    if (!comment) {
      missing.push(String(id))
      continue
    }
    if (comment.resolvedAt !== null) {
      already.push(comment.id)
      continue
    }
    comment.resolvedAt = now
    comment.note = text === '' ? null : text
    resolved.push(comment.id)
  }
  if (resolved.length > 0) {
    touchSession(state, sessionId, draft.id)
    state.seq += 1
  }
  return { draft, resolved, already, missing }
}

/** 发给浏览器的快照：只带当前会话的涉及列表，草稿与批注完整。 */
export function clientState(state, sessionId) {
  return {
    seq: state.seq,
    drafts: state.drafts,
    sessionDraftIds: (state.sessionDrafts[sessionId] ?? []).filter(id => state.drafts.some(d => d.id === id)),
    autoOpen: state.autoOpen[sessionId] ?? null,
  }
}
