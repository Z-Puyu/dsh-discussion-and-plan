/**
 * 不依赖 DOM、CSS 或宿主组件的 Markdown Live Preview 纯工具函数，
 * 供编辑器运行时与 Node 单元测试共同导入。
 */
import { markdownLanguage } from '@codemirror/lang-markdown'
import { javascriptLanguage, jsxLanguage, tsxLanguage, typescriptLanguage } from '@codemirror/lang-javascript'
import { cssLanguage } from '@codemirror/lang-css'
import { htmlLanguage } from '@codemirror/lang-html'

const CODE_LANGUAGES_BY_NAME = {
  js: javascriptLanguage, javascript: javascriptLanguage, mjs: javascriptLanguage, cjs: javascriptLanguage,
  ts: typescriptLanguage, typescript: typescriptLanguage,
  jsx: jsxLanguage, tsx: tsxLanguage,
  css: cssLanguage, html: htmlLanguage, htm: htmlLanguage,
  md: markdownLanguage, markdown: markdownLanguage,
}

/** 仅映射已随 lang-markdown 零增量内联的语言解析器，避免单文件 bundle 膨胀。 */
export function codeLanguageForInfo(info) {
  const word = (String(info ?? '').trim().split(/\s+/)[0] ?? '').toLowerCase()
  return CODE_LANGUAGES_BY_NAME[word] ?? undefined
}

function isAsciiDigit(code) { return code >= 48 && code <= 57 }

/**
 * 自定义 LaTeX 数学语法扩展：
 * - InlineMath：未转义单 $...$，内部非空且首尾非空白，闭合 $ 后不接数字（排除金额）。
 * - DisplayMath：$$...$$ 单行或定界符独占行的多行块；匹配失败零副作用回退段落。
 */
export const mathMarkdownExtension = {
  defineNodes: [
    { name: 'DisplayMath', block: true },
    { name: 'InlineMath' },
    { name: 'MathMark' },
  ],
  parseInline: [{
    name: 'InlineMath',
    after: 'InlineCode',
    parse(cx, next, pos) {
      if (next !== 36 || cx.char(pos + 1) === 36) return -1
      for (let i = pos + 1; i < cx.end; i++) {
        const ch = cx.char(i)
        if (ch === 10) return -1
        if (ch === 92) { i++; continue }
        if (ch === 36) {
          if (cx.char(i + 1) === 36) { i++; continue }
          if (isAsciiDigit(cx.char(i + 1))) return -1
          if (i === pos + 1) return -1
          if (/\s/.test(String.fromCharCode(cx.char(pos + 1))) || /\s/.test(String.fromCharCode(cx.char(i - 1)))) return -1
          cx.addElement(cx.elt('InlineMath', pos, i + 1, [
            cx.elt('MathMark', pos, pos + 1), cx.elt('MathMark', i, i + 1),
          ]))
          return i + 1
        }
      }
      return -1
    },
  }],
  parseBlock: [{
    name: 'DisplayMath',
    before: 'FencedCode',
    parse(cx, line) {
      const from = cx.lineStart + line.pos
      const rest = cx.input.read(from, cx.to)
      let closeEnd = -1
      let advanceLines = 0
      const single = rest.match(/^\$\$([^\n$]+?)\$\$[ \t]*(?=\n|$)/)
      if (single) {
        closeEnd = from + single[0].lastIndexOf('$$') + 2
        advanceLines = 1
      } else {
        const m = rest.match(/^\$\$[ \t]*\n[\s\S]*?\n\$\$[ \t]*(?=\n|$)/)
        if (!m) return false
        closeEnd = from + m[0].lastIndexOf('$$') + 2
        advanceLines = (m[0].match(/\n/g) || []).length + 1
      }
      cx.addElement(cx.elt('DisplayMath', from, closeEnd, [
        cx.elt('MathMark', from, from + 2),
        cx.elt('MathMark', closeEnd - 2, closeEnd),
      ]))
      for (let k = 0; k < advanceLines; k++) {
        if (!cx.nextLine()) break
      }
      return true
    },
  }],
}

export function extractMathTex(raw, displayMode) {
  const text = String(raw ?? '').trim()
  if (displayMode) return (text.startsWith('$$') ? text.slice(2, text.endsWith('$$') ? -2 : undefined) : text).trim()
  return (text.startsWith('$') ? text.slice(1, text.endsWith('$') ? -1 : undefined) : text).trim()
}

/**
 * 把 Markdown 图片地址解析为可加载 URL：
 * http(s) 原样返回；工作区相对路径/绝对路径映射到宿主 /api/file 接口；其它协议与越界路径返回 null。
 */
export function resolveImageSrc(rawUrl, workspacePath, baseUri) {
  const raw = String(rawUrl ?? '').trim().replace(/^<|>$/g, '')
  if (raw === '' || /[\u0000-\u001f\u007f]/.test(raw)) return null
  if (/^https?:\/\//i.test(raw)) return raw
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[A-Za-z]:[\\/]/.test(raw)) return null
  if (raw.startsWith('//')) return null
  const base = typeof baseUri === 'string' && baseUri !== '' ? baseUri : 'http://localhost/'
  if (!/^https?:/i.test(base) && !base.startsWith('dsh-app://app/')) return null

  const cleanPath = raw.split('#')[0].split('?')[0]
  let decoded = cleanPath
  try { decoded = decodeURIComponent(cleanPath) } catch { return null }
  const pushSegments = (out, input, minDepth) => {
    for (const seg of input.replace(/\\/g, '/').split('/')) {
      if (seg === '' || seg === '.') continue
      if (seg === '..') {
        if (out.length <= minDepth) return false
        out.pop()
      } else {
        out.push(seg)
      }
    }
    return true
  }
  const joinAbsolute = (parts, winDrive) => {
    if (parts.length === 0) return null
    return winDrive ? `${winDrive}/${parts.join('/')}` : `/${parts.join('/')}`
  }

  let absPath = null
  const winAbs = decoded.match(/^([A-Za-z]):[\\/](.*)$/)
  if (winAbs) {
    const parts = []
    if (!pushSegments(parts, winAbs[2], 0)) return null
    absPath = joinAbsolute(parts, winAbs[1].toUpperCase() + ':')
  } else if (decoded.startsWith('/')) {
    const parts = []
    if (!pushSegments(parts, decoded, 0)) return null
    absPath = joinAbsolute(parts, null)
  } else {
    const ws = String(workspacePath ?? '').trim()
    if (ws === '') return null
    const wsWin = ws.match(/^([A-Za-z]):[\\/](.*)$/)
    const wsParts = []
    if (wsWin) {
      if (!pushSegments(wsParts, wsWin[2], 0)) return null
    } else if (ws.startsWith('/')) {
      if (!pushSegments(wsParts, ws, 0)) return null
    } else {
      return null
    }
    const floor = wsParts.length
    if (!pushSegments(wsParts, decoded, floor)) return null
    absPath = joinAbsolute(wsParts, wsWin ? wsWin[1].toUpperCase() + ':' : null)
  }
  if (!absPath) return null
  return new URL(`api/file?path=${encodeURIComponent(absPath)}`, base).href
}

export function parseTableAligns(delimLineText) {
  const raw = String(delimLineText ?? '').trim().replace(/^\|/, '').replace(/\|$/, '')
  return raw.split('|').map(part => {
    const cell = part.trim()
    if (cell.startsWith(':') && cell.endsWith(':')) return 'center'
    if (cell.endsWith(':')) return 'right'
    return 'left'
  })
}
