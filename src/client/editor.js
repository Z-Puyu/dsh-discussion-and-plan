/**
 * 基于 CodeMirror 6 的 Obsidian 式 Live Preview 与自动保存编辑器。
 * react、react-dom 与宿主 CodeBlock 来自宿主共享模块表（external），CodeMirror 与 KaTeX 内联打包。
 */
import React from 'react'
import { createPortal } from 'react-dom'
import { Annotation, EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown'
import { classHighlighter } from '@lezer/highlight'
import { CodeBlock } from '@deepseek-ai/dsh-client-ui-primitives/client'
import katex from 'katex'
import katexCssText from 'katex/dist/katex.min.css'
import { codeLanguageForInfo, extractMathTex, mathMarkdownExtension, parseTableAligns, resolveImageSrc } from './markdown-utils.js'

export { codeLanguageForInfo, extractMathTex, mathMarkdownExtension, parseTableAligns, resolveImageSrc } from './markdown-utils.js'

const h = React.createElement
const { useCallback, useEffect, useLayoutEffect, useRef, useState } = React

export const AUTO_SAVE_MS = 800
const externalSyncAnnotation = Annotation.define()

/* ------------------------------------------------------------------ 纯函数 */

/** 公共前后缀裁剪得到最小替换区间；无变化返回 null。 */
export function minimalChanges(before, after) {
  const a = String(before ?? '')
  const b = String(after ?? '')
  if (a === b) return null
  let prefix = 0
  const maxPrefix = Math.min(a.length, b.length)
  while (prefix < maxPrefix && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (suffix < maxPrefix - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++
  return { from: prefix, to: a.length - suffix, insert: b.slice(prefix, b.length - suffix) }
}

/** 把可能重叠的批注高亮区间切分成互不重叠且按位置排序的片段，合并每段的批注 id 与状态。 */
export function mergeCommentRanges(ranges, activeIds, flashId) {
  const items = (ranges ?? []).filter(r => r && Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
  if (items.length === 0) return []
  const cuts = new Set()
  for (const r of items) { cuts.add(r.start); cuts.add(r.end) }
  const points = Array.from(cuts).sort((a, b) => a - b)
  const out = []
  const activeSet = activeIds instanceof Set ? activeIds : new Set(activeIds ?? [])
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]
    const to = points[i + 1]
    if (to <= from) continue
    const ids = []
    let active = false
    let flash = false
    for (const r of items) {
      if (r.start < to && r.end > from) {
        const id = r.id
        if (!ids.includes(id)) ids.push(id)
        if (activeSet.has(id)) active = true
        if (flashId != null && id === flashId) flash = true
      }
    }
    if (ids.length === 0) continue
    const prev = out[out.length - 1]
    if (prev && prev.to === from && prev.ids.join(',') === ids.join(',') && prev.active === active && prev.flash === flash) {
      prev.to = to
    } else {
      out.push({ from, to, ids, active, flash })
    }
  }
  return out
}

/** 去掉常见 Markdown 标记字符并记录每个保留字符在源码中的下标，供旧批注（纯文本 quote）回退定位。 */
export function stripMarkdownForAnchor(source) {
  const text = String(source ?? '')
  const lines = text.split('\n')
  let out = ''
  const map = []
  const pushChar = (ch, index) => { out += ch; map.push(index) }
  const lineStarts = []
  let acc = 0
  for (const l of lines) { lineStarts.push(acc); acc += l.length + 1 }

  let inFence = false
  let fenceChar = ''
  for (let lineNo = 0; lineNo < lines.length; lineNo++) {
    const line = lines[lineNo]
    const lineStart = lineStarts[lineNo]
    const fenceMatch = line.match(/^\s{0,3}(```+|~~~+)/)
    if (fenceMatch) {
      if (!inFence) { inFence = true; fenceChar = fenceMatch[1][0] }
      else if (fenceMatch[1][0] === fenceChar) inFence = false
      continue
    }
    if (inFence) {
      for (let i = 0; i < line.length; i++) pushChar(line[i], lineStart + i)
      continue
    }
    if (line.trim() === '' || /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) continue
    // 表格分隔行跳过
    if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line)) continue

    let i = 0
    // 行首块级标记：标题、引用、列表与任务标记
    const heading = line.match(/^\s{0,3}#{1,6}[ \t]+/)
    if (heading) i = heading[0].length
    const quotePrefix = line.slice(i).match(/^>\s?/)
    if (quotePrefix) i += quotePrefix[0].length
    const listPrefix = line.slice(i).match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
    if (listPrefix) {
      i += listPrefix[1].length + listPrefix[2].length + 1
      const rest = line.slice(i)
      const task = rest.match(/^\[([ xX])\]\s+/)
      if (task) {
        pushChar(task[1].toLowerCase() === 'x' ? '☑' : '☐', lineStart + i)
        i += task[0].length
      }
    }

    // 预计算行内需要跳过的标记区间 [from, to)（相对行首），只跳过标记本身、保留中间文字。
    const skip = []
    const occupied = new Array(line.length).fill(false)
    const addSkip = (from, to) => {
      for (let k = from; k < to; k++) occupied[k] = true
      skip.push([from, to])
    }
    for (const m of line.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      const from = m.index ?? 0
      addSkip(from, from + 1)
      addSkip(from + 1 + m[1].length, from + m[0].length)
    }
    for (const re of [/\*\*[\s\S]+?\*\*/g, /__[\s\S]+?__/g, /~~[\s\S]+?~~/g, /`[^`]+?`/g, /(?<!\*)\*[^*]+?\*(?!\*)/g, /(?<!_)_[^_]+?_(?!_)/g]) {
      for (const m of line.matchAll(re)) {
        const from = m.index ?? 0
        if (occupied.slice(from, from + m[0].length).some(Boolean)) continue
        const mark = m[0].startsWith('**') || m[0].startsWith('__') || m[0].startsWith('~~') ? 2 : 1
        addSkip(from, from + mark)
        addSkip(from + m[0].length - mark, from + m[0].length)
      }
    }
    skip.sort((a, b) => a[0] - b[0])
    let si = 0
    while (i < line.length) {
      if (si < skip.length && i >= skip[si][1]) si++
      if (si < skip.length && i === skip[si][0]) { i = skip[si][1]; continue }
      if (line[i] === '\\' && i + 1 < line.length) {
        pushChar(line[i + 1], lineStart + i + 1)
        i += 2
        continue
      }
      if (line[i] === '|' && (i === 0 || i === line.length - 1 || line[i - 1] === '|')) { i++; continue }
      pushChar(line[i], lineStart + i)
      i++
    }
  }
  return { text: out, map }
}

/** 批注定位：优先在 Markdown 源码中按 quote + 上下文匹配，失败再用纯文本投影回退映射回源码偏移。 */
export function locateInDraft(content, comment, baseLocate) {
  if (!comment || comment.anchor === 'document') return null
  const direct = baseLocate(content, comment)
  if (direct) return direct
  const { text, map } = stripMarkdownForAnchor(content)
  const pos = baseLocate(text, comment)
  if (!pos || pos.start < 0 || pos.end - 1 >= map.length || pos.end <= pos.start) return null
  const from = map[pos.start]
  const to = map[pos.end - 1] + 1
  if (!(to > from) || from < 0 || to > content.length) return null
  return { start: from, end: to }
}

/** 把编辑器视图滚动并选中指定源码区间（供批注“定位”使用）。 */
export function focusSourceRange(view, from, to) {
  if (!view) return false
  view.dispatch({
    selection: { anchor: from, head: to },
    effects: EditorView.scrollIntoView(from, { y: 'center' }),
  })
  return true
}

/* ------------------------------------------------------- KaTeX 样式与渲染 */

function renderMathHtml(tex, displayMode) {
  try {
    return katex.renderToString(tex, { displayMode, throwOnError: false, strict: 'ignore' })
  } catch {
    return ''
  }
}

let katexStyleEl = null
let katexStyleRefs = 0

/** 注入指向插件自有资产路由的 KaTeX CSS（剔除 woff/ttf 后备并改写 woff2 路径），带引用计数。 */
function retainKatexStyles() {
  katexStyleRefs++
  if (!katexStyleEl) {
    const css = katexCssText
      .replace(/,url\(fonts\/[^)]+\.woff\) format\("woff"\),url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/g, '')
      .replace(/url\(fonts\/([^)"']+)\.woff2\)/g, (_m, name) => {
        const url = new URL(`plugins/dsh-discussion-and-plan/assets/katex/fonts/${name}.woff2`, document.baseURI).href
        return `url(${url})`
      })
    katexStyleEl = document.createElement('style')
    katexStyleEl.setAttribute('data-dsp-katex', '')
    katexStyleEl.textContent = css
    document.head.appendChild(katexStyleEl)
  }
  return () => {
    katexStyleRefs = Math.max(0, katexStyleRefs - 1)
    if (katexStyleRefs === 0 && katexStyleEl) {
      katexStyleEl.remove()
      katexStyleEl = null
    }
  }
}



/* --------------------------------------------------------------- Widget 实现 */

/** 点击 widget 后把光标（或源码选区）放回对应源码位置并聚焦，触发 touches 展开源码。 */
function revealSourceAt(view, el, anchor, head = anchor) {
  const base = view.posAtDOM(el, 0)
  if (typeof base !== 'number' || base < 0) return
  view.dispatch({ selection: { anchor: base + anchor, head: base + head } })
  view.focus()
}

class TaskCheckboxWidget extends WidgetType {
  constructor(checked) {
    super()
    this.checked = checked
  }
  eq(other) { return other.checked === this.checked }
  ignoreEvent() { return true }
  toDOM(view) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.className = 'dsp-cm-task-checkbox'
    input.checked = this.checked
    input.setAttribute('aria-label', 'toggle task')
    input.contentEditable = 'false'
    input.addEventListener('mousedown', event => {
      event.preventDefault()
      event.stopPropagation()
    })
    input.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      const pos = view.posAtDOM(input, 0)
      const current = view.state.sliceDoc(pos, pos + 3)
      if (current === '[ ]' || current === '[x]' || current === '[X]') {
        view.dispatch({
          changes: { from: pos, to: pos + 3, insert: current === '[ ]' ? '[x]' : '[ ]' },
          selection: { anchor: pos + 3 },
        })
      }
    })
    return input
  }
}

class VisualBlockWidget extends WidgetType {
  constructor(key, path, bridge) {
    super()
    this.key = key
    this.path = path
    this.bridge = bridge
  }
  eq(other) { return other.key === this.key && other.path === this.path }
  ignoreEvent() { return true }
  get estimatedHeight() { return 380 }
  toDOM() {
    const wrap = document.createElement('div')
    wrap.className = 'dsp-cm-visual-widget'
    wrap.contentEditable = 'false'
    this.bridge.add(this.key, { kind: 'visual', path: this.path }, wrap)
    return wrap
  }
  destroy() {
    this.bridge.remove(this.key)
  }
}

/** 非光标态代码块卡片：通过 bridge 把 DOM 交给 React portal 渲染宿主 CodeBlock。 */
export class CodeFenceWidget extends WidgetType {
  constructor(key, code, lang, bodyOffset, bridge) {
    super()
    this.key = key
    this.code = code
    this.lang = lang
    this.bodyOffset = bodyOffset // 首行代码相对块替换起点的偏移
    this.bridge = bridge
  }
  eq(other) { return other.key === this.key && other.code === this.code && other.lang === this.lang && other.bodyOffset === this.bodyOffset }
  ignoreEvent() { return true }
  get estimatedHeight() { return Math.min(520, this.code.split('\n').length * 19 + 56) }
  toDOM(view) {
    const wrap = document.createElement('div')
    wrap.className = 'dsp-cm-code-widget'
    wrap.dataset.dspCodeWidget = ''
    wrap.contentEditable = 'false'
    wrap.addEventListener('click', event => {
      if (event.target && typeof event.target.closest === 'function' && event.target.closest('button, a')) return
      event.preventDefault()
      let lineOffset = 0
      const pre = wrap.querySelector('pre')
      if (pre) {
        const rect = pre.getBoundingClientRect()
        const style = getComputedStyle(pre)
        const lineHeight = parseFloat(style.lineHeight) || 19
        const padTop = parseFloat(style.paddingTop) || 0
        lineOffset = Math.max(0, Math.floor((event.clientY - rect.top - padTop) / lineHeight))
      }
      // 点击哪一行大致落回对应源码行行首
      const rel = this.bodyOffset + this.code.split('\n').slice(0, lineOffset).reduce((sum, l) => sum + l.length + 1, 0)
      const base = view.posAtDOM(wrap, 0)
      if (typeof base === 'number' && base >= 0) {
        view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, base + rel) } })
        view.focus()
      }
    })
    this.bridge.add(this.key, { kind: 'code', code: this.code, lang: this.lang }, wrap)
    return wrap
  }
  destroy() {
    if (this.bridge) this.bridge.remove(this.key)
  }
}

class BulletWidget extends WidgetType {
  eq() { return true }
  ignoreEvent() { return true }
  toDOM() {
    const span = document.createElement('span')
    span.className = 'dsp-cm-bullet'
    span.textContent = '•'
    return span
  }
}

class HrWidget extends WidgetType {
  eq() { return true }
  ignoreEvent() { return true }
  toDOM() {
    const hr = document.createElement('hr')
    hr.className = 'dsp-cm-hr'
    return hr
  }
}

function extractInlineCode(raw) {
  const m = String(raw ?? '').match(/^(`+)([\s\S]*?)(`+)$/)
  if (!m || m[1].length !== m[3].length) return raw
  let inner = m[2]
  if (inner.length > 1 && inner.startsWith(' ') && inner.endsWith(' ') && /[^ ]/.test(inner)) inner = inner.slice(1, -1)
  return inner
}

let fragmentParser = null

/**
 * 表格单元格行内片段的安全 DOM 渲染（节点偏移直接切相对片段字符串）。
 * 全部文本节点用 textContent/createTextNode，杜绝 XSS。
 */
function renderCellFragment(td, rawCell) {
  if (!fragmentParser) {
    fragmentParser = markdown({ base: markdownLanguage }).language.parser
  }
  const tree = fragmentParser.parse(rawCell)

  const renderRange = (el, node, from, to) => {
    let pos = from
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.from < from || child.to > to) continue
      if (child.from > pos) el.appendChild(document.createTextNode(rawCell.slice(pos, child.from)))
      renderNode(el, child)
      pos = child.to
    }
    if (pos < to) el.appendChild(document.createTextNode(rawCell.slice(pos, to)))
  }

  const renderNode = (el, node) => {
    const slice = rawCell.slice(node.from, node.to)
    switch (node.name) {
      case 'EmphasisMark':
      case 'StrikethroughMark':
      case 'CodeMark':
      case 'LinkMark':
        return
      case 'StrongEmphasis': {
        const strong = document.createElement('strong')
        renderRange(strong, node, node.from, node.to)
        el.appendChild(strong)
        return
      }
      case 'Emphasis': {
        const em = document.createElement('em')
        renderRange(em, node, node.from, node.to)
        el.appendChild(em)
        return
      }
      case 'Strikethrough': {
        const del = document.createElement('del')
        renderRange(del, node, node.from, node.to)
        el.appendChild(del)
        return
      }
      case 'InlineCode': {
        const code = document.createElement('code')
        code.className = 'dsp-cm-inline-code'
        code.textContent = extractInlineCode(slice)
        el.appendChild(code)
        return
      }
      case 'Link':
      case 'Image': {
        const marks = node.getChildren('LinkMark')
        const close = marks.find(m => rawCell.slice(m.from, m.to) === ']')
        const span = document.createElement('span')
        span.className = 'dsp-cm-link-plain'
        if (close) renderRange(span, node, marks[0].to, close.from)
        else span.textContent = slice
        el.appendChild(span)
        return
      }
      case 'Escape':
        el.appendChild(document.createTextNode(slice.slice(1)))
        return
      case 'InlineMath': {
        const span = document.createElement('span')
        span.className = 'dsp-cm-math-inline'
        span.innerHTML = renderMathHtml(extractMathTex(slice, false), false)
        el.appendChild(span)
        return
      }
      default:
        if (node.firstChild) renderRange(el, node, node.from, node.to)
        else el.appendChild(document.createTextNode(slice))
    }
  }

  for (let child = tree.topNode.firstChild; child; child = child.nextSibling) {
    renderNode(td, child)
  }
}

export class TableWidget extends WidgetType {
  constructor(key, raw, model, anchorPos) {
    super()
    this.key = key
    this.raw = raw
    this.model = model // { header: [{from,to}], rows: [[{from,to}]], aligns: [] }
    this.anchorPos = anchorPos // 块替换区间起点（line.from）
  }
  eq(other) { return other.key === this.key && other.raw === this.raw && other.anchorPos === this.anchorPos }
  ignoreEvent() { return true }
  get estimatedHeight() { return (this.model.rows.length + 1) * 34 + 20 }
  toDOM(view) {
    const wrap = document.createElement('div')
    wrap.className = 'dsp-cm-table-widget'
    wrap.dataset.dspTableWidget = ''
    wrap.contentEditable = 'false'
    const scroller = document.createElement('div')
    scroller.className = 'dsp-cm-table-scroll'
    const table = document.createElement('table')
    table.className = 'dsp-cm-table'

    const buildRow = (cells, tagName) => {
      const tr = document.createElement('tr')
      cells.forEach((cell, index) => {
        const td = document.createElement(tagName)
        if (this.model.aligns[index] && this.model.aligns[index] !== 'left') td.style.textAlign = this.model.aligns[index]
        const cellRel = cell.from - this.anchorPos
        renderCellFragment(td, view.state.sliceDoc(cell.from, cell.to))
        td.addEventListener('click', event => {
          event.preventDefault()
          event.stopPropagation()
          const base = view.posAtDOM(wrap, 0)
          if (typeof base === 'number' && base >= 0) {
            view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, base + cellRel) } })
            view.focus()
          }
        })
        tr.appendChild(td)
      })
      return tr
    }

    const thead = document.createElement('thead')
    thead.appendChild(buildRow(this.model.header, 'th'))
    table.appendChild(thead)
    if (this.model.rows.length > 0) {
      const tbody = document.createElement('tbody')
      for (const row of this.model.rows) tbody.appendChild(buildRow(row, 'td'))
      table.appendChild(tbody)
    }
    scroller.appendChild(table)
    wrap.appendChild(scroller)
    return wrap
  }
}

export class ImageWidget extends WidgetType {
  constructor(key, src, alt, relAnchor) {
    super()
    this.key = key
    this.src = src
    this.alt = alt
    this.relAnchor = relAnchor // 相对替换区间起点的偏移
  }
  eq(other) { return other.key === this.key && other.src === this.src && other.alt === this.alt && other.relAnchor === this.relAnchor }
  ignoreEvent() { return true }
  toDOM(view) {
    const wrap = document.createElement('span')
    wrap.className = 'dsp-cm-image-widget'
    wrap.dataset.dspImageWidget = ''
    wrap.contentEditable = 'false'
    wrap.title = this.alt || this.src
    const img = document.createElement('img')
    img.className = 'dsp-cm-image'
    img.src = this.src
    img.alt = this.alt
    img.loading = 'lazy'
    const fallback = document.createElement('span')
    fallback.className = 'dsp-cm-image-fallback'
    fallback.textContent = this.alt ? `🖼 ${this.alt}` : '🖼 图片加载失败'
    img.addEventListener('error', () => wrap.classList.add('dsp-cm-image-failed'))
    wrap.appendChild(img)
    wrap.appendChild(fallback)
    wrap.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      const base = view.posAtDOM(wrap, 0)
      if (typeof base === 'number' && base >= 0) {
        view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, base + this.relAnchor) } })
        view.focus()
      }
    })
    return wrap
  }
}

export class MathWidget extends WidgetType {
  constructor(key, tex, displayMode, relAnchor) {
    super()
    this.key = key
    this.tex = tex
    this.displayMode = displayMode
    this.relAnchor = relAnchor
  }
  eq(other) { return other.key === this.key && other.tex === this.tex && other.displayMode === this.displayMode && other.relAnchor === this.relAnchor }
  ignoreEvent() { return true }
  get estimatedHeight() { return this.displayMode ? 64 : 24 }
  toDOM(view) {
    const wrap = document.createElement(this.displayMode ? 'div' : 'span')
    wrap.className = this.displayMode ? 'dsp-cm-math-widget dsp-cm-math-block' : 'dsp-cm-math-widget dsp-cm-math-inline'
    wrap.dataset.dspMathWidget = this.displayMode ? 'block' : 'inline'
    wrap.contentEditable = 'false'
    wrap.innerHTML = renderMathHtml(this.tex, this.displayMode)
    if (wrap.querySelector('.katex-error')) wrap.classList.add('dsp-cm-math-error')
    wrap.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      const base = view.posAtDOM(wrap, 0)
      if (typeof base === 'number' && base >= 0) {
        view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, base + this.relAnchor) } })
        view.focus()
      }
    })
    return wrap
  }
}

/* ------------------------------------------------------ 装饰构建（Lezer 树） */

const HEADING_CLASS = {
  ATXHeading1: 'dsp-cm-h1', ATXHeading2: 'dsp-cm-h2', ATXHeading3: 'dsp-cm-h3',
  ATXHeading4: 'dsp-cm-h4', ATXHeading5: 'dsp-cm-h5', ATXHeading6: 'dsp-cm-h6',
  SetextHeading1: 'dsp-cm-h1', SetextHeading2: 'dsp-cm-h2',
}

function buildLiveDecorations(state, ctxObj) {
  const { bridge, visualPathFromFence } = ctxObj
  const workspacePath = ctxObj.getWorkspacePath ? ctxObj.getWorkspacePath() : ''
  const t = ctxObj.t ?? (key => key)
  const ranges = []
  const pushReplace = (from, to, spec) => {
    // CM6 插件装饰不允许普通替换跨越换行符；含换行的区间跳过隐藏，保证绝不抛错。
    if (to >= from && !state.sliceDoc(from, to).includes('\n')) {
      ranges.push(Decoration.replace(spec).range(from, to))
    }
  }
  const pushMark = (from, to, cls) => { if (to > from) ranges.push(Decoration.mark({ class: cls }).range(from, to)) }
  const pushLine = line => { ranges.push(Decoration.line({ class: line.cls }).range(line.from)) }

  const hl = state.field(commentHighlightField)
  const keepRanges = []
  for (const r of hl.marks ?? []) keepRanges.push({ from: r.from, to: r.to })
  if (hl.editRange) keepRanges.push(hl.editRange)
  if (hl.focusRange) keepRanges.push(hl.focusRange)

  // 统一展开判断：光标/选区触碰，或与任何批注（含编辑中、聚焦区间）重叠时保持源码展开。
  const touches = (from, to) => {
    if (state.selection.ranges.some(r => (r.empty ? r.from >= from && r.from <= to : r.from < to && r.to > from))) return true
    return keepRanges.some(r => r.from < to && r.to > from)
  }

  const nextSpace = pos => (state.sliceDoc(pos, pos + 1) === ' ' ? 1 : 0)

  syntaxTree(state).iterate({
    enter(node) {
      const name = node.name
      if (name === 'FencedCode') {
        const info = node.node.getChild('CodeInfo')
        const textNode = node.node.getChild('CodeText')
        const langRaw = info ? state.sliceDoc(info.from, info.to).trim() : ''
        const lang = langRaw.split(/\s+/)[0] ?? ''
        const code = textNode ? state.sliceDoc(textNode.from, textNode.to) : ''
        const fromLine = state.doc.lineAt(node.from)
        const toLine = state.doc.lineAt(node.to)
        const path = lang.toLowerCase() === 'visualize' && textNode ? visualPathFromFence(code) : null
        if (path !== null && !touches(node.from, node.to)) {
          ranges.push(Decoration.replace({ widget: new VisualBlockWidget(path, path, bridge), block: true }).range(fromLine.from, toLine.to))
          return false
        }
        if (path === null && !touches(node.from, node.to)
          && state.sliceDoc(fromLine.from, node.from).trim() === '' && toLine.to === node.to) {
          const bodyOffset = fromLine.number < toLine.number ? state.doc.line(fromLine.number + 1).from - fromLine.from : 4
          const key = `code:${fromLine.from}:${lang}`
          ranges.push(Decoration.replace({
            widget: new CodeFenceWidget(key, code, lang, bodyOffset, bridge),
            block: true,
          }).range(fromLine.from, toLine.to))
          return false
        }
        for (let n = fromLine.number; n <= toLine.number; n++) {
          ranges.push(Decoration.line({ class: 'dsp-cm-code-line' }).range(state.doc.line(n).from))
        }
        return false
      }
      if (name === 'DisplayMath') {
        const fromLine = state.doc.lineAt(node.from)
        const toLine = state.doc.lineAt(node.to)
        if (!touches(node.from, node.to) && state.sliceDoc(fromLine.from, node.from).trim() === '' && toLine.to === node.to) {
          const tex = extractMathTex(state.sliceDoc(node.from, node.to), true)
          const key = `math-block:${fromLine.from}:${tex}`
          ranges.push(Decoration.replace({
            widget: new MathWidget(key, tex, true, node.from - fromLine.from + 2),
            block: true,
          }).range(fromLine.from, toLine.to))
          return false
        }
        return false
      }
      if (name === 'InlineMath') {
        if (!touches(node.from, node.to)) {
          const tex = extractMathTex(state.sliceDoc(node.from, node.to), false)
          ranges.push(Decoration.replace({
            widget: new MathWidget(`math-inline:${node.from}:${tex}`, tex, false, 1),
          }).range(node.from, node.to))
        }
        return false
      }
      if (name === 'MathMark') {
        const parent = node.node.parent
        if (parent && !touches(parent.from, parent.to)) pushReplace(node.from, node.to, {})
        return false
      }
      if (name === 'Table') {
        const fromLine = state.doc.lineAt(node.from)
        const toLine = state.doc.lineAt(node.to)
        const topLevel = state.sliceDoc(fromLine.from, node.from).trim() === '' && toLine.to === node.to
        if (topLevel && !touches(node.from, node.to)) {
          const headerNode = node.node.getChild('TableHeader')
          const header = (headerNode ? headerNode.getChildren('TableCell') : []).map(c => ({ from: c.from, to: c.to }))
          const rows = node.node.getChildren('TableRow').map(r => r.getChildren('TableCell').map(c => ({ from: c.from, to: c.to })))
          const aligns = fromLine.number < toLine.number ? parseTableAligns(state.doc.line(fromLine.number + 1).text) : []
          const raw = state.sliceDoc(node.from, node.to)
          ranges.push(Decoration.replace({
            widget: new TableWidget(`table:${fromLine.from}`, raw, { header, rows, aligns }, fromLine.from),
            block: true,
          }).range(fromLine.from, toLine.to))
          return false
        }
        for (let n = fromLine.number; n <= toLine.number; n++) {
          ranges.push(Decoration.line({ class: 'dsp-cm-table-source-line' }).range(state.doc.line(n).from))
        }
        return false
      }
      if (name === 'Image') {
        const urlNode = node.node.getChild('URL')
        const url = urlNode ? state.sliceDoc(urlNode.from, urlNode.to).replace(/^<|>$/g, '') : ''
        const marks = node.node.getChildren('LinkMark')
        const close = marks.find(m => state.sliceDoc(m.from, m.to) === ']')
        const alt = close ? state.sliceDoc(node.from + 2, close.from) : ''
        const src = resolveImageSrc(url, workspacePath, document.baseURI)
        if (src && !touches(node.from, node.to)) {
          ranges.push(Decoration.replace({
            widget: new ImageWidget(`img:${node.from}:${src}`, src, alt, 0),
          }).range(node.from, node.to))
          return false
        }
        return true
      }
      if (HEADING_CLASS[name]) {
        const line = state.doc.lineAt(node.from)
        ranges.push(Decoration.line({ class: HEADING_CLASS[name] }).range(line.from))
        return true
      }
      if (name === 'HeaderMark') {
        const line = state.doc.lineAt(node.from)
        if (!touches(line.from, line.to) && state.sliceDoc(line.from, node.from).trim() === '') {
          if (/^[=+-]+$/.test(state.sliceDoc(node.from, node.to)) && node.to - node.from >= 3) {
            pushLine({ from: line.from, cls: 'dsp-cm-setext-mark-line' })
          }
          pushReplace(node.from, node.to + nextSpace(node.to), {})
        }
        return false
      }
      if (name === 'ListMark') {
        const line = state.doc.lineAt(node.from)
        const item = node.node.parent
        const list = item?.parent
        const isTask = Boolean(item && item.getChild('Task'))
        let depth = 0
        let inQuote = false
        for (let p = list; p; p = p.parent) {
          if (p.name === 'BulletList' || p.name === 'OrderedList') depth++
          else if (p.name === 'Blockquote') inQuote = true
        }
        const level = Math.min(3, Math.max(1, depth || 1))
        pushLine({ from: line.from, cls: `dsp-cm-list-line dsp-cm-list-l${level}` })
        // 非引用块里行首到标记间只有源码空格：把空格并进标记替换区间，交给 CSS 按层级控制缩进
        const canFoldLead = !inQuote && /^ *$/.test(state.sliceDoc(line.from, node.from))
        if (isTask) {
          if (!touches(line.from, line.to)) {
            pushLine({ from: line.from, cls: 'dsp-cm-task-line' })
            const markStart = canFoldLead ? line.from : node.from
            pushReplace(markStart, node.to + (nextSpace(node.to) || (state.sliceDoc(node.to, node.to + 1) === '\t' ? 1 : 0)), {})
          }
        } else if (list?.name === 'BulletList') {
          if (!touches(line.from, line.to)) pushReplace(canFoldLead ? line.from : node.from, node.to, { widget: new BulletWidget() })
        } else {
          pushMark(node.from, node.to, 'dsp-cm-list-number')
        }
        return false
      }
      if (name === 'StrongEmphasis') { pushMark(node.from, node.to, 'dsp-cm-strong'); return true }
      if (name === 'Emphasis') { pushMark(node.from, node.to, 'dsp-cm-em'); return true }
      if (name === 'Strikethrough') { pushMark(node.from, node.to, 'dsp-cm-strike'); return true }
      if (name === 'InlineCode') { pushMark(node.from, node.to, 'dsp-cm-inline-code'); return true }
      if (name === 'EmphasisMark' || name === 'StrikethroughMark') {
        const parent = node.node.parent
        if (parent && !touches(parent.from, parent.to)) pushReplace(node.from, node.to, {})
        return false
      }
      if (name === 'CodeMark') {
        const parent = node.node.parent
        if (parent && parent.name === 'InlineCode' && !touches(parent.from, parent.to)) pushReplace(node.from, node.to, {})
        return false
      }
      if (name === 'Escape') {
        if (!touches(node.from, node.to) && node.to - node.from === 2) pushReplace(node.from, node.from + 1, {})
        return false
      }
      if (name === 'Link') {
        const kids = node.node.getChildren('LinkMark')
        const closeMark = kids.find(k => state.sliceDoc(k.from, k.to) === ']' && state.sliceDoc(k.to, k.to + 1) === '(')
        const urlNode = node.node.getChild('URL')
        const href = urlNode ? state.sliceDoc(urlNode.from, urlNode.to).replace(/^<|>$/g, '') : ''
        const isHttp = /^https?:\/\//i.test(href)
        if (closeMark && kids[0].to < closeMark.from) {
          const from = kids[0].to
          const to = closeMark.from
          if (isHttp) {
            ranges.push(Decoration.mark({
              class: 'dsp-cm-link',
              attributes: {
                'data-dsp-href': href,
                role: 'link',
                title: `${t('link.openHint')}: ${href}`,
              },
            }).range(from, to))
          } else {
            pushMark(from, to, 'dsp-cm-link-plain')
          }
        } else {
          pushMark(node.from, node.to, 'dsp-cm-link-plain')
        }
        if (!touches(node.from, node.to) && closeMark) {
          pushReplace(kids[0].from, kids[0].to, {})
          pushReplace(closeMark.from, node.to, {})
        }
        return true
      }
      if (name === 'QuoteMark') {
        const line = state.doc.lineAt(node.from)
        pushLine({ from: line.from, cls: 'dsp-cm-quote-line' })
        if (!touches(line.from, line.to)) pushReplace(node.from, node.to + nextSpace(node.to), {})
        return false
      }
      if (name === 'TaskMarker') {
        const raw = state.sliceDoc(node.from, node.to)
        pushReplace(node.from, node.to, { widget: new TaskCheckboxWidget(raw.toLowerCase() === '[x]') })
        return false
      }
      if (name === 'HorizontalRule') {
        const line = state.doc.lineAt(node.from)
        if (!touches(line.from, line.to)) {
          pushLine({ from: line.from, cls: 'dsp-cm-hr-line' })
          pushReplace(node.from, node.to, { widget: new HrWidget() })
        }
        return false
      }
      return true
    },
  })
  return Decoration.set(ranges, true)
}

/* ------------------------------------------------------- StateField 与 ViewPlugin */

const setHighlightsEffect = StateEffect.define()

const commentHighlightField = StateField.define({
  create: () => ({ marks: [], editRange: null, focusRange: null }),
  update(value, tr) {
    let next = value
    for (const effect of tr.effects) {
      if (effect.is(setHighlightsEffect)) next = effect.value
    }
    return next
  },
})

function buildHighlightDecorations(state, data) {
  const ranges = []
  for (const r of data.marks) {
    if (r.from < 0 || r.to > state.doc.length || r.to <= r.from) continue
    ranges.push(Decoration.mark({
      class: 'dsp-mark' + (r.active ? ' dsp-mark-active' : '') + (r.flash ? ' dsp-mark-new' : ''),
      attributes: { 'data-comment-ids': r.ids.join(',') },
    }).range(r.from, r.to))
  }
  const single = (range, cls) => {
    if (!range) return
    const from = Math.max(0, Math.min(state.doc.length, range.from))
    const to = Math.max(0, Math.min(state.doc.length, range.to))
    if (to > from) ranges.push(Decoration.mark({ class: cls }).range(from, to))
  }
  single(data.editRange, 'dsp-mark-editing')
  single(data.focusRange, 'dsp-mark-focus')
  return Decoration.set(ranges, true)
}

function createPreviewDecorationsField(ctxObj) {
  // 含 block 级替换的装饰必须经由 StateField + EditorView.decorations.from 提供（ViewPlugin.decorations 不允许 block 装饰）。
  return StateField.define({
    create(state) {
      return buildLiveDecorations(state, ctxObj)
    },
    update(value, tr) {
      const hlChanged = tr.state.field(commentHighlightField) !== tr.startState.field(commentHighlightField)
      if (tr.docChanged || tr.selection !== undefined || hlChanged || syntaxTree(tr.state) !== syntaxTree(tr.startState)) {
        return buildLiveDecorations(tr.state, ctxObj)
      }
      return value
    },
  })
}

function createCommentHighlightPlugin() {
  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.decorations = buildHighlightDecorations(view.state, view.state.field(commentHighlightField))
    }
    update(update) {
      const prev = update.startState.field(commentHighlightField)
      const next = update.state.field(commentHighlightField)
      if (prev !== next || update.docChanged) {
        this.decorations = buildHighlightDecorations(update.view.state, next)
      }
    }
  }, {
    decorations: v => v.decorations,
  })
}

function editorTheme() {
  return EditorView.theme({
    '&': {
      backgroundColor: 'transparent',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 'calc(var(--dsh-content-font-size, 14px) + 1px)',
      height: 'auto',
    },
    '.cm-scroller': {
      overflow: 'visible',
      fontFamily: 'inherit',
      lineHeight: '1.7',
    },
    '.cm-content': {
      padding: '0',
      minHeight: '120px',
      caretColor: 'var(--dsw-alias-brand-primary)',
      fontFamily: 'inherit',
    },
    '.cm-line': {
      padding: '1px 2px',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'var(--dsw-alias-brand-primary)',
      borderLeftWidth: '2px',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-content ::selection': {
      backgroundColor: 'var(--dsw-alias-bg-document-selection, rgba(59, 130, 246, 0.28))',
    },
    '.cm-placeholder': {
      color: 'var(--dsw-alias-label-tertiary)',
      fontStyle: 'normal',
    },
  })
}

/* ------------------------------------------------------------ React 组件 */

/**
 * LivePreviewEditor：常驻挂载 CodeMirror 6，自带防抖自动保存、远端无打扰同步与冲突横幅。
 * props:
 *  viewRef, content, contentRev, onSave, onRefreshRemote, t, lang,
 *  marks（[{start,end,id}] 源码区间）, activeIds, flashId, editRange, focusRange,
 *  VisualCard, sessionId, draftId, workspacePath, visualPathFromFence
 */
export function LivePreviewEditor(props) {
  const {
    viewRef, content, contentRev, onSave, onRefreshRemote, t, VisualCard, sessionId, draftId, workspacePath, visualPathFromFence,
  } = props
  const hostRef = useRef(null)
  const internalViewRef = useRef(null)
  const baseRevRef = useRef(typeof contentRev === 'number' ? contentRev : 0)
  const dirtyRef = useRef(false)
  const saveTimerRef = useRef(null)
  const inFlightRef = useRef(false)
  const pendingSaveRef = useRef(null)
  const conflictRef = useRef(null)
  const unmountedRef = useRef(false)
  const saveFnRef = useRef(null)

  const [saveStatus, setSaveStatus] = useState('idle')
  const [saveError, setSaveError] = useState(null)
  const [conflict, setConflictState] = useState(null)
  const [showRemote, setShowRemote] = useState(false)
  const [widgetEntries, setWidgetEntries] = useState([])
  const widgetMapRef = useRef(new Map())

  const setConflict = useCallback(value => {
    conflictRef.current = value
    setConflictState(value)
  }, [])

  const bridgeRef = useRef(null)
  if (bridgeRef.current === null) {
    const flush = () => {
      const list = Array.from(widgetMapRef.current.values())
      setWidgetEntries(current => {
        if (current.length === list.length && current.every((item, i) => item.key === list[i].key && item.data === list[i].data && item.el === list[i].el)) return current
        return list
      })
    }
    bridgeRef.current = {
      pending: false,
      add(key, data, el) {
        widgetMapRef.current.set(key, { key, data, el })
        this.schedule()
      },
      remove(key) {
        if (!widgetMapRef.current.has(key)) return
        widgetMapRef.current.delete(key)
        this.schedule()
      },
      schedule() {
        if (this.pending) return
        this.pending = true
        queueMicrotask(() => {
          this.pending = false
          flush()
        })
      },
    }
  }

  // 最新 props 供定时器回调读取，避免闭包过期
  const latestPropsRef = useRef(props)
  latestPropsRef.current = props

  const runSave = useCallback(async (force = false) => {
    if (unmountedRef.current) return
    if (inFlightRef.current) {
      pendingSaveRef.current = force ? 'force' : 'normal'
      return
    }
    const view = internalViewRef.current
    if (!view) return
    if (conflictRef.current !== null && !force) return
    if (saveTimerRef.current !== null) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null }

    const textToSave = view.state.doc.toString()
    const base = force && conflictRef.current ? conflictRef.current.remoteRev : baseRevRef.current
    inFlightRef.current = true
    if (!force) dirtyRef.current = true
    setSaveStatus('saving')
    setSaveError(null)
    try {
      const result = await latestPropsRef.current.onSave(textToSave, base, force)
      if (unmountedRef.current) return
      const rev = result?.draft?.contentRev
      if (typeof rev === 'number') baseRevRef.current = rev
      const latestView = internalViewRef.current
      const stillSame = latestView && latestView.state.doc.toString() === textToSave
      if (force || conflictRef.current === null) setConflict(null)
      if (stillSame) {
        dirtyRef.current = false
        setSaveStatus('saved')
        setShowRemote(false)
      } else {
        dirtyRef.current = true
        setSaveStatus('dirty')
        // 请求途中用户又输入了新内容：继续排下一次自动保存
        if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current)
        saveTimerRef.current = setTimeout(() => { void runSave(false) }, AUTO_SAVE_MS)
      }
    } catch (error) {
      if (unmountedRef.current) return
      if (error?.code === 'DRAFT_CONFLICT' || error?.status === 409) {
        const remote = error.draft ?? null
        if (remote && typeof remote.content === 'string') {
          setConflict({ remoteContent: remote.content, remoteRev: remote.contentRev, title: remote.title })
        } else {
          setConflict({ remoteContent: null, remoteRev: typeof base === 'number' ? base : 0, title: '' })
          void latestPropsRef.current.onRefreshRemote?.()
        }
        setSaveStatus('conflict')
      } else {
        setSaveStatus('error')
        setSaveError(error)
      }
    } finally {
      inFlightRef.current = false
      const pending = pendingSaveRef.current
      pendingSaveRef.current = null
      if (pending && conflictRef.current === null && !unmountedRef.current) {
        void runSave(pending === 'force')
      }
    }
  }, [setConflict])

  const scheduleSave = useCallback(() => {
    if (conflictRef.current !== null) {
      // 冲突期间用户继续打字只标记 dirty，等用户裁决后再保存
      dirtyRef.current = true
      return
    }
    dirtyRef.current = true
    setSaveStatus('dirty')
    if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => { saveTimerRef.current = null; void runSave(false) }, AUTO_SAVE_MS)
  }, [runSave])

  saveFnRef.current = { runSave, scheduleSave }

  // 挂载与销毁 CodeMirror 实例（组件按 draft.id 作为 key，切草稿自动重建）
  useLayoutEffect(() => {
    unmountedRef.current = false
    const host = hostRef.current
    if (!host) return undefined
    const releaseKatex = retainKatexStyles()

    const updateListener = EditorView.updateListener.of(update => {
      if (update.docChanged) {
        const external = update.transactions.some(tr => tr.annotation(externalSyncAnnotation) === true)
        if (!external) {
          saveFnRef.current.scheduleSave()
          latestPropsRef.current.onLocalChange?.()
        } else {
          latestPropsRef.current.onLocalChange?.()
        }
      }
    })

    const saveKeymap = keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => { void saveFnRef.current.runSave(false); return true },
      },
      // 显式让 Escape 冒泡给外层处理（关闭批注浮卡等）
      { key: 'Escape', run: () => false },
      indentWithTab,
      ...markdownKeymap,
      ...defaultKeymap,
      ...historyKeymap,
    ])

    const previewCtx = {
      bridge: bridgeRef.current,
      visualPathFromFence,
      getWorkspacePath: () => latestPropsRef.current.workspacePath,
      t: (key, params) => latestPropsRef.current.t(key, params),
    }
    const previewField = createPreviewDecorationsField(previewCtx)
    const startState = EditorState.create({
      doc: latestPropsRef.current.content ?? '',
      extensions: [
        history(),
        markdown({ base: markdownLanguage, extensions: mathMarkdownExtension, codeLanguages: codeLanguageForInfo }),
        syntaxHighlighting(classHighlighter, { fallback: true }),
        saveKeymap,
        EditorState.allowMultipleSelections.of(false),
        placeholder(t('live.placeholder')),
        editorTheme(),
        commentHighlightField,
        previewField,
        EditorView.decorations.from(previewField),
        createCommentHighlightPlugin(),
        updateListener,
        EditorView.lineWrapping,
      ],
    })
    const view = new EditorView({ state: startState, parent: host })
    internalViewRef.current = view
    if (viewRef) viewRef.current = view

    return () => {
      if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
      unmountedRef.current = true
      if (viewRef && viewRef.current === view) viewRef.current = null
      internalViewRef.current = null
      widgetMapRef.current.clear()
      view.destroy()
      releaseKatex()
    }
  }, [])

  // 切换草稿时重置基准版本（组件本身以 draft.id 为 key，这里兜底内容引用变化）
  const lastContentRef = useRef(content)
  useEffect(() => {
    const view = internalViewRef.current
    if (!view) return
    if (conflictRef.current !== null) {
      if (conflictRef.current.remoteContent !== content) {
        setConflict({ ...conflictRef.current, remoteContent: content, remoteRev: contentRev })
      }
      return
    }
    if (dirtyRef.current) return
    lastContentRef.current = content
    if (view.state.doc.toString() !== content) {
      const change = minimalChanges(view.state.doc.toString(), content)
      if (change) {
        view.dispatch({
          changes: { from: change.from, to: change.to, insert: change.insert },
          annotations: [Transaction.addToHistory.of(false), externalSyncAnnotation.of(true)],
        })
      }
    }
    if (typeof contentRev === 'number') baseRevRef.current = contentRev
  }, [content, contentRev])

  // 批注高亮区间变化同步进 CM6 StateField
  useEffect(() => {
    const view = internalViewRef.current
    if (!view) return
    const merged = mergeCommentRanges(props.marks, props.activeIds, props.flashId)
    view.dispatch({ effects: setHighlightsEffect.of({ marks: merged, editRange: props.editRange ?? null, focusRange: props.focusRange ?? null }) })
  }, [props.marks, props.activeIds, props.flashId, props.editRange, props.focusRange])

  function useRemoteVersion() {
    const view = internalViewRef.current
    const c = conflictRef.current
    if (!view || !c) return
    if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = null
    const nextText = c.remoteContent ?? view.state.doc.toString()
    // 允许进撤销栈：用户若后悔，可按 Ctrl+Z 找回自己刚才的输入
    if (view.state.doc.toString() !== nextText) {
      const change = minimalChanges(view.state.doc.toString(), nextText)
      if (change) view.dispatch({ changes: { from: change.from, to: change.to, insert: change.insert } })
    }
    baseRevRef.current = typeof c.remoteRev === 'number' ? c.remoteRev : baseRevRef.current
    dirtyRef.current = false
    setConflict(null)
    setShowRemote(false)
    setSaveStatus('saved')
    setSaveError(null)
  }

  const portals = []
  for (const item of widgetEntries) {
    if (item.data.kind === 'code') {
      portals.push(createPortal(h(CodeBlock, {
        code: item.data.code,
        lang: item.data.lang || undefined,
        copyLabel: t('code.copy'),
        copiedLabel: t('code.copied'),
      }), item.el, item.key))
    } else {
      portals.push(createPortal(h(VisualCard, { sessionId, draftId, path: item.data.path }), item.el, item.key))
    }
  }

  return h('div', { className: 'dsp-live-root' },
    conflict !== null ? h('div', { className: 'dsp-conflict-banner', role: 'alert' },
      h('div', { className: 'dsp-conflict-head' },
        h('span', { className: 'dsp-conflict-text' }, t('live.conflictHint')),
      ),
      h('div', { className: 'dsp-conflict-actions' },
        h('button', { type: 'button', className: 'dsp-btn dsp-btn-sm', onClick: () => setShowRemote(v => !v) },
          showRemote ? t('live.hideRemote') : t('live.showRemote')),
        h('button', { type: 'button', className: 'dsp-btn dsp-btn-sm', onClick: useRemoteVersion }, t('live.useRemote')),
        h('button', {
          type: 'button', className: 'dsp-btn dsp-btn-primary dsp-btn-sm', disabled: saveStatus === 'saving',
          onClick: () => void runSave(true),
        }, t('live.keepMine')),
      ),
      showRemote ? h('pre', { className: 'dsp-conflict-preview' }, conflict.remoteContent ?? t('reader.loading')) : null,
    ) : null,
    h('div', { className: 'dsp-live-host', ref: hostRef }),
    portals,
    h('div', { className: 'dsp-live-status' + (saveStatus === 'error' ? ' dsp-live-status-error' : ''), 'aria-live': 'polite' },
      saveStatus === 'saving' ? h('span', null, t('live.saving'))
        : saveStatus === 'dirty' ? h('span', null, t('live.pendingSave'))
          : saveStatus === 'saved' ? h('span', null, t('live.saved'))
            : saveStatus === 'error' ? h('span', null,
                h('span', null, t('live.saveFailed')),
                h('button', { type: 'button', className: 'dsp-linkbtn', onClick: () => void runSave(false) }, t('action.retry')),
              )
              : null,
      saveError && saveStatus === 'error' ? h('span', { className: 'dsp-live-error-detail', title: saveError.message }, saveError.message ? '（' + saveError.message + '）' : '') : null,
    ),
  )
}
