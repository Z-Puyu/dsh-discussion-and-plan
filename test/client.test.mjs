import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

let plugin = null
const file = join(process.cwd(), 'client.js')
const source = await readFile(file, 'utf8')
const idMatch = source.match(/id:\s*'([^']+)'/)
let capturedId = null
let capturedDef = null
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      capturedId = definition.id
      capturedDef = definition
    },
  },
}
await import(pathToFileURL(file).href + '?t=' + Date.now())
plugin = capturedDef.factory(name => {
  if (name === 'react') {
    return { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }), Fragment: 'Fragment' }
  }
  throw new Error('unexpected require: ' + name)
})
const {
  parseBlocks, parseInline, locateQuote, formatRelativeTime, plainFromBlocks, renderBlocks,
  placeFloating, filterDrafts, groupAnchors, openCount,
} = plugin.__internal

test('客户端模块 id 与包名一致，且不引用 better-sidebar', () => {
  assert.equal(capturedId, '@local/dsh-discussion-plan')
  assert.equal(capturedId, idMatch[1])
  assert.equal(source.includes('betterSidebar'), false)
  assert.equal(source.includes('better-sidebar'), false)
  assert.deepEqual(plugin.inject, ['slots'])
  assert.equal(typeof plugin.apply, 'function')
})

test('parseBlocks：标题、段落、列表、任务、代码、引用与表格', () => {
  const md = [
    '# 标题',
    '',
    '第一段',
    '仍然第一段',
    '',
    '- 项目一',
    '- [x] 已完成',
    '',
    '1. 有序一',
    '2. 有序二',
    '',
    '```js',
    'const a = 1',
    '```',
    '',
    '> 引用内容',
    '',
    '| 方案 | 成本 |',
    '| --- | --- |',
    '| A | 低 |',
    '',
    '---',
  ].join('\n')
  const blocks = parseBlocks(md)
  assert.deepEqual(blocks.map(b => b.type), ['heading', 'paragraph', 'list', 'list', 'code', 'quote', 'table', 'hr'])
  assert.equal(blocks[0].level, 1)
  assert.equal(blocks[0].text, '标题')
  assert.equal(blocks[1].text, '第一段\n仍然第一段')
  assert.equal(blocks[2].ordered, false)
  assert.deepEqual(blocks[2].items.map(i => i.task), [null, true])
  assert.equal(blocks[3].ordered, true)
  assert.equal(blocks[4].text, 'const a = 1')
  assert.equal(blocks[4].lang, 'js')
  assert.equal(blocks[5].blocks[0].text, '引用内容')
  assert.deepEqual(blocks[6].header, ['方案', '成本'])
  assert.deepEqual(blocks[6].rows, [['A', '低']])
})

test('parseInline：行内代码、粗体、链接与转义', () => {
  const nodes = parseInline('看 `code` 和 **重点** 以及 [链接](https://example.com)')
  assert.deepEqual(nodes.map(n => n.type), ['text', 'code', 'text', 'strong', 'text', 'link'])
  assert.equal(nodes[1].text, 'code')
  assert.equal(nodes[3].children[0].text, '重点')
  assert.deepEqual(nodes[5], { type: 'link', text: '链接', href: 'https://example.com' })
  const plain = parseInline('a \\* b')
  assert.equal(plain[0].text, 'a * b')
})

test('locateQuote：重复文字用前后文选最接近的一处', () => {
  const text = '第一处：采用方案 A。中间。第二处：采用方案 A。结尾。'
  const commentA = { quote: '采用方案 A', before: '第二处：', after: '。结尾' }
  const locA = locateQuote(text, commentA)
  assert.ok(locA)
  assert.equal(text.slice(locA.start, locA.end), '采用方案 A')
  assert.ok(locA.start > text.indexOf('中间'))
  const commentB = { quote: '采用方案 A', before: '第一处：', after: '。中间' }
  const locB = locateQuote(text, commentB)
  assert.ok(locB)
  assert.ok(locB.start < text.indexOf('中间'))
  assert.notEqual(locA.start, locB.start)
  // 同一句话多次出现、又没有可区分的前后文时，宁可不定位，也不标错位置。
  assert.equal(locateQuote('同名内容。中间。同名内容。', { quote: '同名内容', before: '', after: '' }), null)
  assert.equal(locateQuote('同名内容。中间。同名内容。', { quote: '同名内容', before: '某段', after: '某段' }), null)
  // 只有一次出现时，即使没有前后文也能定位。
  const unique = locateQuote('只有一次的唯一内容。', { quote: '唯一内容', before: '', after: '' })
  assert.ok(unique)
  assert.equal('只有一次的唯一内容。'.slice(unique.start, unique.end), '唯一内容')
  assert.equal(locateQuote(text, { quote: '不存在的文字', before: '', after: '' }), null)
})

test('parseBlocks：未闭合代码块与空内容不报错', () => {
  const blocks = parseBlocks('```\n只有代码\n还在继续')
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].type, 'code')
  assert.equal(blocks[0].text, '只有代码\n还在继续')
  assert.deepEqual(parseBlocks(''), [])
})

test('右侧标签：等 sidebarRightTabs 与 sidebarRight 就绪后注册类型和内容槽', t => {
  const types = []
  const registrations = []
  const pending = []
  const services = {}
  const disposers = []
  const mounted = { getSnapshot: () => undefined, subscribe: () => () => {} }

  const scopeOf = get => ({
    get,
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    slots: {
      inject(_name, callback) {
        return callback()
      },
      register(definition, component) {
        registrations.push({ definition, component })
        return () => {
          registrations.splice(registrations.findIndex(item => item.definition === definition), 1)
        }
      },
    },
  })

  t.after(() => {
    for (const dispose of disposers.reverse()) dispose()
  })

  const ctx = scopeOf(name => services[name])
  ctx.inject = (deps, callback) => {
    pending.push({ deps, callback })
  }
  const provide = (name, value) => {
    services[name] = value
    for (let index = pending.length - 1; index >= 0; index--) {
      const item = pending[index]
      if (!item.deps.every(dep => services[dep] !== undefined)) continue
      pending.splice(index, 1)
      item.callback(scopeOf(dep => services[dep]))
    }
  }

  plugin.apply(ctx)
  // 启动时宿主还没提供右侧边栏服务：不抛错，也不留下无效的注册。
  assert.equal(types.length, 0)
  assert.equal(registrations.some(item => item.definition.name === 'sidebar.right.pane.tab'), false)

  // 只到了一个服务时继续等待；两个都到齐后补上类型和内容槽。
  provide('sidebarRightTabs', { register(definition) { types.push(definition); return () => {} } })
  assert.equal(types.length, 0)
  provide('sidebarRight', { mounted, openTab() {} })

  assert.deepEqual(types.map(item => [item.id, item.kind, item.keepMounted]), [['discussion-plan', 'discussion-plan', true]])
  assert.equal(types[0].title(), '讨论区')
  assert.ok(registrations.some(item => item.definition.name === 'sidebar.right.pane.tab'
    && item.definition.key === 'discussion-plan' && typeof item.component === 'function'))
})

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object' && node.children) return node.children.map(textOf).join('')
  return ''
}

function markSpansOf(node, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) markSpansOf(item, out)
    return out
  }
  if (typeof node.props?.className === 'string' && node.props.className.includes('dsp-mark')) out.push(node)
  if (node.children) markSpansOf(node.children, out)
  return out
}

test('plainFromBlocks 与 renderBlocks 的文本逐字符一致，且不包含列表序号等装饰', () => {
  const md = [
    '# 标题', '',
    '第一段 **重点** 和 `code` 与 ~~删~~ *斜*', '',
    '- [x] 完成',
    '- [ ] 待办', '',
    '1. 一',
    '2. 二', '',
    '```js', 'const a = 1', 'const b = 2', '```', '',
    '> 引用', '',
    '| A | B |', '| --- | --- |', '| x | y |', '',
    '---',
    '[站内](#x) 与 [外](https://e.com)',
  ].join('\n')
  const blocks = parseBlocks(md)
  const plain = plainFromBlocks(blocks)
  assert.equal(plain, '标题第一段 重点 和 code 与 删 斜☑完成☐待办一二const a = 1\nconst b = 2引用ABxy站内（#x） 与 外')
  // 无任何批注时，渲染树的文本与纯文本完全一致。
  assert.equal(textOf(renderBlocks(blocks)), plain)
})

test('renderBlocks：批注标记跨行内格式切片，文本不被改动，可叠多个批注', () => {
  const blocks = parseBlocks('甲乙**丙丁**戊己\n\n引文 与 [链接](https://e.com)')
  const plain = plainFromBlocks(blocks)
  assert.equal(plain, '甲乙丙丁戊己引文 与 链接')
  const tree = renderBlocks(blocks, {
    marks: [{ id: 'c-1', start: 1, end: 5 }, { id: 'c-2', start: 2, end: 4 }],
    activeIds: new Set(['c-1']),
    flashId: 'c-2',
  })
  assert.equal(textOf(tree), plain)
  const spans = markSpansOf(tree)
  assert.deepEqual(spans.map(span => [span.props['data-comment-ids'], textOf(span)]), [
    ['c-1', '乙'],
    ['c-1,c-2', '丙丁'],
    ['c-1', '戊'],
  ])
  assert.match(spans[0].props.className, /dsp-mark-active/)
  assert.doesNotMatch(spans[0].props.className, /dsp-mark-new/)
  assert.match(spans[1].props.className, /dsp-mark-active/)
  assert.match(spans[1].props.className, /dsp-mark-new/)
  // 批注区间之外的文字保持普通字符串，不额外包裹。
  assert.equal(textOf(tree), '甲乙丙丁戊己引文 与 链接')
})

test('renderBlocks：引用块内部继续沿用同一个文本游标，跨块批注不错位', () => {
  const blocks = parseBlocks('前文甲\n\n> 引用**加粗**乙\n\n后文丙')
  const plain = plainFromBlocks(blocks)
  assert.equal(plain, '前文甲引用加粗乙后文丙')
  // 从第一段末尾的“甲”一直覆盖到引用块里的“加粗乙”，再单独标注“后文”。
  const tree = renderBlocks(blocks, { marks: [{ id: 'c-1', start: 2, end: 8 }, { id: 'c-2', start: 8, end: 10 }] })
  assert.equal(textOf(tree), plain)
  assert.deepEqual(markSpansOf(tree).map(span => [span.props['data-comment-ids'], textOf(span)]), [
    ['c-1', '甲'], ['c-1', '引用'], ['c-1', '加粗'], ['c-1', '乙'], ['c-2', '后文'],
  ])
})

test('placeFloating：优先上方、放不下翻面、水平夹紧、都不够时留在容器内', () => {
  const container = { left: 100, top: 50, width: 360, height: 600 }
  const size = { width: 100, height: 40 }
  const middle = { left: 180, right: 280, top: 300, bottom: 320, width: 100, height: 20 }
  assert.deepEqual(placeFloating({ anchor: middle, container, size, prefer: 'above' }), { x: 80, y: 202, placement: 'above' })
  assert.deepEqual(placeFloating({ anchor: middle, container, size, prefer: 'below' }), { x: 80, y: 278, placement: 'below' })

  // 靠近底部时下方放不下，翻到上方。
  const low = { left: 180, right: 280, top: 620, bottom: 640, width: 100, height: 20 }
  assert.equal(placeFloating({ anchor: low, container, size, prefer: 'below' }).placement, 'above')
  // 靠近顶部时上方放不下，翻到下方。
  const high = { left: 180, right: 280, top: 60, bottom: 80, width: 100, height: 20 }
  assert.equal(placeFloating({ anchor: high, container, size, prefer: 'above' }).placement, 'below')
  // 左右夹紧在容器边距内。
  const right = { left: 430, right: 450, top: 300, bottom: 320, width: 20, height: 20 }
  assert.equal(placeFloating({ anchor: right, container, size, prefer: 'above' }).x, 360 - 8 - 100)
  const left = { left: 100, right: 110, top: 300, bottom: 320, width: 10, height: 20 }
  assert.equal(placeFloating({ anchor: left, container, size, prefer: 'above' }).x, 8)
  // 上下都放不下时夹在容器内。
  const tiny = { left: 100, top: 50, width: 360, height: 80 }
  const clamped = placeFloating({ anchor: middle, container: tiny, size, prefer: 'above' })
  assert.equal(clamped.placement, 'clamped')
  assert.ok(clamped.y >= 8 && clamped.y + size.height <= 80 - 8)
})

test('formatRelativeTime：刚刚、分钟、小时、天与日期', () => {
  const now = new Date('2026-12-20T12:00:00+08:00').getTime()
  assert.equal(formatRelativeTime(now - 1000, now), '刚刚')
  assert.equal(formatRelativeTime(now - 5 * 60000, now), '5 分钟前')
  assert.equal(formatRelativeTime(now - 3 * 3600000, now), '3 小时前')
  assert.equal(formatRelativeTime(now - 2 * 86400000, now), '2 天前')
  assert.equal(formatRelativeTime(new Date('2026-12-01T12:00:00+08:00').getTime(), now), '12月1日')
  assert.equal(formatRelativeTime(new Date('2025-12-01T12:00:00+08:00').getTime(), now), '2025年12月1日')
  assert.equal(formatRelativeTime(0, now), '')
})

test('filterDrafts：标题与正文全文搜索、未解决筛选与会话筛选', () => {
  const drafts = [
    { id: 'd-1', title: '架构方案', content: '# 决定\n采用 **YAML** 规则子集', updatedAt: 3, comments: [{ id: 'c-1', anchor: 'document', quote: '', body: 'x', resolvedAt: null }] },
    { id: 'd-2', title: '界面改版', content: '卡片列表与浮卡批注', updatedAt: 2, comments: [] },
    { id: 'd-3', title: '其他', content: '与架构无关', updatedAt: 1, comments: [{ id: 'c-2', anchor: 'text', quote: '其他', body: 'x', resolvedAt: 12 }] },
  ]
  assert.deepEqual(filterDrafts(drafts, {}).map(d => d.id), ['d-1', 'd-2', 'd-3'])
  assert.deepEqual(filterDrafts(drafts, { query: 'yaml' }).map(d => d.id), ['d-1'])
  assert.deepEqual(filterDrafts(drafts, { query: '浮卡' }).map(d => d.id), ['d-2'])
  assert.deepEqual(filterDrafts(drafts, { filter: 'open' }).map(d => d.id), ['d-1'])
  assert.deepEqual(filterDrafts(drafts, { filter: 'session', sessionDraftIds: ['d-3', 'd-1'] }).map(d => d.id), ['d-1', 'd-3'])
  assert.deepEqual(filterDrafts(drafts, { query: '不存在' }), [])
  assert.equal(openCount(drafts[0]), 1)
  assert.equal(openCount(drafts[2]), 0)
})

test('groupAnchors：相近角标合并为一个并保留全部批注 id', () => {
  const groups = groupAnchors([
    { id: 'c-1', x: 100, y: 50 }, { id: 'c-2', x: 108, y: 54 },
    { id: 'c-3', x: 300, y: 200 }, { id: 'c-4', x: 90, y: 90 },
  ])
  assert.equal(groups.length, 3)
  assert.deepEqual(groups[0].ids, ['c-1', 'c-2'])
  assert.deepEqual(groups.find(g => g.ids.includes('c-3')).ids, ['c-3'])
  assert.deepEqual(groups.find(g => g.ids.includes('c-4')).ids, ['c-4'])
})
