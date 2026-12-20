/**
 * 可视化文件：工作区 .dsh/discussion/visuals 下的 HTML 片段。
 * 草稿里的放在 drafts/<草稿 id>/，聊天消息里的放在共享的 shared/ 目录。
 */
import { readFile, realpath, stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { DiscussionError } from './store.js'

export const VISUALS_RELATIVE = join('.dsh', 'discussion', 'visuals')
export const SHARED_VISUALS = 'shared'
export const MAX_VISUAL_BYTES = 1024 * 1024
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** 校验围栏里写的相对路径：若干安全路径段，最后一段是以 .html 结尾的文件名。 */
export function visualRelativePath(raw) {
  if (typeof raw !== 'string') return null
  const value = raw.trim().replace(/\\/g, '/')
  if (value === '' || value.length > 240) return null
  if (value.startsWith('/') || /^[A-Za-z]:/.test(value) || value.includes('\0')) return null
  const parts = value.split('/')
  if (parts.length > 8) return null
  for (const part of parts) {
    if (part.length > 120 || !SEGMENT.test(part)) return null
  }
  const name = parts[parts.length - 1]
  if (name.length <= 5 || !/\.html$/i.test(name)) return null
  return parts.join('/')
}

function notFound() {
  return new DiscussionError('VISUAL_NOT_FOUND', '找不到这份可视化文件。')
}

/** 读取 baseDir 下的一个 .html 文件；路径必须留在该目录内（含符号链接解析后）。 */
export async function readVisualFile(baseDir, relative) {
  const safe = visualRelativePath(relative)
  if (safe === null) throw new DiscussionError('INVALID_INPUT', '可视化文件路径不合法，只接受 .html 文件的相对路径。')
  const root = resolve(baseDir)
  const file = resolve(root, ...safe.split('/'))
  if (!file.startsWith(root + sep)) throw new DiscussionError('INVALID_INPUT', '可视化文件路径不合法。')
  let info
  try {
    info = await stat(file)
  } catch (error) {
    if (error && error.code === 'ENOENT') throw notFound()
    throw error
  }
  if (!info.isFile()) throw notFound()
  if (info.size > MAX_VISUAL_BYTES) throw new DiscussionError('VISUAL_TOO_LARGE', '可视化文件超过 1 MB，未读取。')
  let realRoot
  let realFile
  try {
    realRoot = await realpath(root)
    realFile = await realpath(file)
  } catch (error) {
    if (error && error.code === 'ENOENT') throw notFound()
    throw error
  }
  if (!realFile.startsWith(realRoot + sep)) throw new DiscussionError('INVALID_INPUT', '可视化文件路径不合法。')
  const html = await readFile(realFile, 'utf8')
  if (Buffer.byteLength(html, 'utf8') > MAX_VISUAL_BYTES) throw new DiscussionError('VISUAL_TOO_LARGE', '可视化文件超过 1 MB，未读取。')
  return { path: safe, html }
}

/** 草稿与聊天消息各自的可视化目录。 */
export function visualBaseDir(workspacePath, { draftId } = {}) {
  if (typeof draftId === 'string' && draftId !== '') return join(workspacePath, VISUALS_RELATIVE, 'drafts', draftId)
  return join(workspacePath, VISUALS_RELATIVE, SHARED_VISUALS)
}
