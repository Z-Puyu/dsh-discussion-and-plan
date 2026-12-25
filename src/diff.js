/**
 * 轻量行级 unified diff：先裁剪公共前后缀，再对中间改动段做 LCS。
 * 中间段过大时返回 null，由调用方直接回传全文（正文权威，不为 diff 耗内存或时间）。
 */
const MAX_MIDDLE_LINES = 400

export function unifiedDiff(before, after, contextLines = 2) {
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
  if (midA.length > MAX_MIDDLE_LINES || midB.length > MAX_MIDDLE_LINES) return null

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
      ops.push([' ', midA[i]])
      i++
      j++
    } else if (table[(i + 1) * width + j] >= table[i * width + (j + 1)]) {
      ops.push(['-', midA[i]])
      i++
    } else {
      ops.push(['+', midB[j]])
      j++
    }
  }
  while (i < n) { ops.push(['-', midA[i]]); i++ }
  while (j < m) { ops.push(['+', midB[j]]); j++ }

  // 加上公共上下文并裁剪多余上下文行，生成 hunk
  const full = [
    ...a.slice(Math.max(0, start - contextLines), start).map(line => [' ', line]),
    ...ops,
    ...a.slice(endA, Math.min(a.length, endA + contextLines)).map(line => [' ', line]),
  ]
  const lines = full.map(([tag, text]) => tag + text)
  if (!ops.some(([tag]) => tag !== ' ')) return null

  const keep = new Set()
  for (let k = 0; k < full.length; k++) {
    if (full[k][0] !== ' ') {
      for (let c = Math.max(0, k - contextLines); c <= Math.min(full.length - 1, k + contextLines); c++) keep.add(c)
    }
  }
  const oldStart = Math.max(0, start - contextLines) + 1
  const newStart = Math.max(0, start - contextLines) + 1
  const out = [`@@ -${oldStart} +${newStart} @@`]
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
