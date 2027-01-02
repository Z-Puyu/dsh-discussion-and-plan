/**
 * 轻量行级 diff：先裁剪公共前后缀，再对中间改动段做 LCS。
 * 中间段过大时返回 null，由调用方决定降级输出（正文权威，不为 diff 耗内存或时间）。
 */
const MAX_MIDDLE_LINES = 400
const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/

function splitDiff(before, after) {
  const a = String(before ?? '').replace(/\r\n?/g, '\n').split('\n')
  const b = String(after ?? '').replace(/\r\n?/g, '\n').split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  if (midA.length > MAX_MIDDLE_LINES || midB.length > MAX_MIDDLE_LINES) return { tooLarge: true }

  // LCS 表（用 Uint32Array 一维滚动反向表，内存 O(n*m) 很小）
  const n = midA.length
  const m = midB.length
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const idx = i * width + j
      table[idx] = midA[i] === midB[j]
        ? table[(i + 1) * width + (j + 1)] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + (j + 1)])
    }
  }

  const ops = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (midA[i] === midB[j]) {
      ops.push({ tag: ' ', text: midA[i], oldIdx: start + i, newIdx: start + j })
      i++
      j++
    } else if (table[(i + 1) * width + j] >= table[i * width + (j + 1)]) {
      ops.push({ tag: '-', text: midA[i], oldIdx: start + i, newIdx: null })
      i++
    } else {
      ops.push({ tag: '+', text: midB[j], oldIdx: null, newIdx: start + j })
      j++
    }
  }
  while (i < n) { ops.push({ tag: '-', text: midA[i], oldIdx: start + i, newIdx: null }); i++ }
  while (j < m) { ops.push({ tag: '+', text: midB[j], oldIdx: null, newIdx: start + j }); j++ }
  return { tooLarge: false, a, b, start, endA, endB, ops }
}

/** 单块行级 diff；改动段过大或无变化时返回 null。 */
export function unifiedDiff(before, after, contextLines = 2) {
  const d = splitDiff(before, after)
  if (d.tooLarge) return null
  const { a, start, endA, ops } = d
  const full = [
    ...a.slice(Math.max(0, start - contextLines), start).map(line => [' ', line]),
    ...ops.map(({ tag, text }) => [tag, text]),
    ...a.slice(endA, Math.min(a.length, endA + contextLines)).map(line => [' ', line]),
  ]
  const lines = full.map(([tag, text]) => tag + text)
  if (!ops.some(({ tag }) => tag !== ' ')) return null

  const keep = new Set()
  for (let k = 0; k < full.length; k++) {
    if (full[k][0] !== ' ') {
      for (let c = Math.max(0, k - contextLines); c <= Math.min(full.length - 1, k + contextLines); c++) keep.add(c)
    }
  }
  const oldStart = Math.max(0, start - contextLines) + 1
  const out = [`@@ -${oldStart} +${oldStart} @@`]
  let gap = false
  for (let k = 0; k < lines.length; k++) {
    if (!keep.has(k)) {
      gap = true
      continue
    }
    if (gap) {
      out.push('...')
      gap = false
    }
    out.push(lines[k])
  }
  return out.join('\n')
}

function headingAt(lines, index) {
  for (let k = Math.min(index, lines.length - 1); k >= 0; k--) {
    const match = HEADING.exec(lines[k])
    if (match) return match[1]
  }
  return ''
}

/** 按标题归并正文，键为去掉 # 的标题文本（第一个标题前的内容键为空串）。 */
function sectionMap(text) {
  const map = new Map()
  let title = ''
  for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const match = HEADING.exec(line)
    if (match) title = match[1]
    map.set(title, (map.get(title) ?? '') + line + '\n')
  }
  return map
}

/** 发生变化的小节标题（空串表示正文开头）；按新文档顺序列出，删除的小节附在后面。 */
export function changedSections(before, after) {
  const prev = sectionMap(before)
  const next = sectionMap(after)
  const titles = []
  for (const [title, content] of next) {
    if (!prev.has(title) || prev.get(title) !== content) titles.push(title)
  }
  for (const title of prev.keys()) {
    if (!next.has(title)) titles.push(title)
  }
  return [...new Set(titles)]
}

/**
 * 带小节定位的行级 diff：每处改动前插入一行 `§ 小节标题`（正文开头无标题时不插）。
 * 改动段过大或无变化时返回 null；否则返回 { text, sections }。
 */
export function sectionedDiff(before, after, contextLines = 2) {
  const d = splitDiff(before, after)
  if (d.tooLarge) return null
  if (!d.ops.some(({ tag }) => tag !== ' ')) return null
  const { a, b, start, endA, endB, ops } = d
  const shift = b.length - a.length
  const leadStart = Math.max(0, start - contextLines)
  const entries = [
    ...a.slice(leadStart, start).map((text, k) => ({ tag: ' ', text, oldIdx: leadStart + k, newIdx: leadStart + k })),
    ...ops,
    ...a.slice(endA, Math.min(a.length, endA + contextLines)).map((text, k) => ({ tag: ' ', text, oldIdx: endA + k, newIdx: endA + k + shift })),
  ]
  const keep = new Set()
  for (let k = 0; k < entries.length; k++) {
    if (entries[k].tag !== ' ') {
      for (let c = Math.max(0, k - contextLines); c <= Math.min(entries.length - 1, k + contextLines); c++) keep.add(c)
    }
  }
  const out = []
  let gap = false
  let lastSection = null
  for (let k = 0; k < entries.length; k++) {
    if (!keep.has(k)) {
      gap = true
      continue
    }
    if (gap) {
      out.push('...')
      gap = false
      lastSection = null
    }
    const e = entries[k]
    if (e.tag !== ' ') {
      const section = headingAt(e.tag === '-' ? a : b, e.tag === '-' ? e.oldIdx : e.newIdx)
      if (section !== lastSection) {
        if (section !== '') out.push(`§ ${section}`)
        lastSection = section
      }
    }
    out.push(e.tag + e.text)
  }
  return { text: out.join('\n'), sections: changedSections(before, after) }
}
