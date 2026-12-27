/**
 * 会话 → 工作区解析。优先用 DSH 自己的工作区注册表；注册表没有时退回会话目录。
 */
import { realpath } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { DiscussionError } from './store.js'

function safeGet(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : undefined
  } catch {
    return undefined
  }
}

function cwdOf(value) {
  if (typeof value === 'string' && value !== '') return value
  return undefined
}

function findSessionCwd(ctx, sessionId) {
  const sessions = safeGet(ctx, 'sessions')
  if (!sessions || typeof sessionId !== 'string') return undefined
  try {
    const direct = typeof sessions.get === 'function' ? sessions.get(sessionId) : undefined
    const found = cwdOf(direct?.header?.cwd) ?? cwdOf(direct?.cwd)
    if (found) return found
  } catch {
    /* 继续尝试列表 */
  }
  try {
    const list = typeof sessions.list === 'function' ? sessions.list() : []
    for (const session of list) {
      const id = session?.id ?? session?.header?.id ?? session?.sessionId
      if (id === sessionId) {
        const found = cwdOf(session?.header?.cwd) ?? cwdOf(session?.cwd)
        if (found) return found
      }
    }
  } catch {
    /* 没有会话服务时交给调用方处理 */
  }
  return undefined
}

async function canonical(path) {
  try {
    return await realpath(path)
  } catch {
    return resolve(path)
  }
}

function mainDirectory(registry, workspace) {
  const environmentId = workspace?.defaultEnvironmentId
  if (typeof environmentId !== 'string' || environmentId === '') return undefined
  try {
    const directory = registry?.environments?.mainDirectory?.(environmentId)
    return typeof directory === 'string' && directory !== '' ? directory : undefined
  } catch {
    return undefined
  }
}

function workspaceResult(registry, match) {
  const path = mainDirectory(registry, match)
  if (path === undefined) return undefined
  return { id: match.id ?? null, path, title: match.title || basename(path) || path }
}

/**
 * @param {any} ctx 插件上下文（或带 get 的测试替身）
 * @param {{ sessionId?: string, agent?: any, signal?: AbortSignal, cwd?: string }} [input]
 * @returns {Promise<{ id: string | null, path: string, title: string }>}
 */
export async function resolveWorkspace(ctx, input = {}) {
  const agent = input.agent
  const sessionId = typeof input.sessionId === 'string' && input.sessionId !== ''
    ? input.sessionId
    : (typeof agent?.session?.id === 'string' ? agent.session.id : undefined)
  const registry = safeGet(ctx, 'workspaceRegistry')

  if (registry && typeof registry.list === 'function' && sessionId) {
    try {
      const workspaces = await registry.list()
      if (Array.isArray(workspaces)) {
        const match = workspaces.find(ws => Array.isArray(ws.sessionIds) && ws.sessionIds.includes(sessionId))
        const result = match ? workspaceResult(registry, match) : undefined
        if (result) return result
      }
    } catch {
      /* 注册表暂不可用时退到目录 */
    }
  }

  let cwd = typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : undefined
  if (!cwd && agent) {
    const wd = safeGet(ctx, 'workingDirectory')
    if (wd && typeof wd.ensure === 'function') {
      try {
        cwd = cwdOf(await wd.ensure(agent, input.signal))
      } catch {
        /* 工作目录服务不可用时读会话 header */
      }
    }
    if (!cwd) cwd = cwdOf(agent?.session?.header?.cwd)
  }
  if (!cwd && sessionId) cwd = findSessionCwd(ctx, sessionId)
  if (!cwd) {
    throw new DiscussionError('WORKSPACE_UNRESOLVED', '无法确定当前会话所属的工作区。请在一个工作区的会话中打开讨论区后重试。')
  }

  if (registry && typeof registry.resolveByPath === 'function') {
    try {
      const match = await registry.resolveByPath(cwd)
      const result = match ? workspaceResult(registry, match) : undefined
      if (result) return result
    } catch {
      /* 未登记的工作目录直接使用自身 */
    }
  }

  const path = await canonical(cwd)
  return { id: null, path, title: basename(path) || path }
}
