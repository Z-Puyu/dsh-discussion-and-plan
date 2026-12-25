import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

let plugin = null
const file = join(process.cwd(), 'client.js')
const bundleSource = await readFile(file, 'utf8')
// 模块结构与打包契约检查针对构建产物；源码文本正则断言针对未压缩的手写源码。
const source = await readFile(join(process.cwd(), 'src', 'client', 'app.js'), 'utf8')
const idMatch = bundleSource.match(/id:\s*'([^']+)'/)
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
  if (name === 'react-dom') return { createPortal: children => children }
  throw new Error('unexpected require: ' + name)
})
const {
  parseBlocks, parseInline, locateQuote, formatRelativeTime, plainFromBlocks, renderBlocks,
  placeFloating, filterDrafts, groupAnchors, openCount,
  draftReference, draftReferenceText, beginDraftDrag, readDraftDrag,
  isPlanQuery, planCandidatesFrom, planCandidate, resolvePlanEnter,
  visualPathFromFence, visualizePathOfBlock, buildVisualDocument, sameWorkspacePath, VISUAL_CSP,
  MESSAGES, messageText,
  minimalChanges, mergeCommentRanges, stripMarkdownForAnchor, locateInDraft,
} = plugin.__internal

function createFakeLocale(initial = 'zh') {
  const dictionaries = new Map()
  const listeners = new Set()
  let active = initial
  let revision = 0
  let current = { active, revision }
  const translate = (ns, key, params) => {
    const dicts = dictionaries.get(ns)
    const language = active === 'zh' ? 'zh' : 'en'
    const template = dicts?.[language]?.[key] ?? dicts?.en?.[key] ?? key
    if (!params) return template
    return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
  }
  const service = {
    register(ns, dicts) {
      dictionaries.set(ns, dicts)
      revision += 1
      current = { active, revision }
      for (const listener of [...listeners]) listener()
      return () => {
        dictionaries.delete(ns)
        revision += 1
        current = { active, revision }
        for (const listener of [...listeners]) listener()
      }
    },
    bind(ns) { return (key, params) => translate(ns, key, params) },
    getLocale() { return current },
    getSnapshot() { return current },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
  return {
    service,
    dictionaries,
    setLocale(next) {
      active = next
      revision += 1
      current = { active, revision }
      for (const listener of [...listeners]) listener()
    },
  }
}

test('客户端模块 id 与包名一致，且不引用 better-sidebar', () => {
  assert.equal(capturedId, 'dsh-discussion-and-plan')
  assert.equal(capturedId, idMatch[1])
  assert.equal(bundleSource.includes('betterSidebar'), false)
  assert.equal(bundleSource.includes('better-sidebar'), false)
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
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
  const locale = createFakeLocale('zh')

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

  services.locale = locale.service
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
  assert.equal(types[0].guide[0].title(), '讨论区')
  assert.ok(registrations.some(item => item.definition.name === 'sidebar.right.pane.tab'
    && item.definition.key === 'discussion-plan' && typeof item.component === 'function'))
  const titleSlot = registrations.find(item => item.definition.name === 'sidebar.right.pane.tab.title')
  assert.equal(titleSlot?.definition.key, 'discussion-plan')
  assert.equal(titleSlot?.definition.locale, 'discussion-plan')
  assert.equal(registrations.find(item => item.definition.name === 'sidebar.right.pane.tab')?.definition.locale, 'discussion-plan')
  assert.equal(locale.dictionaries.get('discussion-plan').zh['annotation.save'], '保存批注')
  assert.equal(locale.dictionaries.get('discussion-plan').en['annotation.save'], 'Save annotation')
  locale.setLocale('en')
  assert.equal(types[0].title(), 'Discussion area')
  assert.equal(types[0].guide[0].title(), 'Discussion area')
  assert.equal(types[0].guide[0].description(), 'Discussion drafts and annotations in the current workspace')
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
  assert.equal(formatRelativeTime(now - 1000, now, 'en'), 'just now')
  assert.equal(formatRelativeTime(now - 5 * 60000, now, 'en'), '5 min ago')
  assert.equal(formatRelativeTime(now - 3 * 3600000, now, 'en'), '3 h ago')
  assert.equal(formatRelativeTime(now - 2 * 86400000, now, 'en'), '2 d ago')
  assert.equal(formatRelativeTime(new Date('2026-12-01T12:00:00+08:00').getTime(), now, 'en'), '1 Dec')
  assert.equal(formatRelativeTime(new Date('2025-12-01T12:00:00+08:00').getTime(), now, 'en'), '1 Dec 2025')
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

test('draftReference / draftReferenceText：引用芯片与给模型看的文本', () => {
  assert.deepEqual(draftReference({ id: 'd-abc', title: '方案 A' }), {
    source: 'discussion-draft', ref: 'd-abc', label: '方案 A', appearance: 'file', clipboardText: '/plan:d-abc',
  })
  assert.equal(draftReferenceText('方案 A', 'd-abc'), '讨论草稿《方案 A》（id：d-abc）')
  assert.equal(draftReferenceText('  ', 'd-abc'), '讨论草稿（id：d-abc）')
})

test('拖拽数据：只读本插件写出的草稿拖拽，工作区路径按不区分大小写比较', () => {
  const store = new Map()
  const transfer = {
    effectAllowed: 'none',
    setData(type, value) { store.set(type, value) },
    getData(type) { return store.get(type) ?? '' },
  }
  beginDraftDrag({ dataTransfer: transfer }, { id: 'd-abc', title: '方案' }, 'D:\\ws')
  assert.equal(transfer.effectAllowed, 'copy')
  assert.deepEqual(readDraftDrag(transfer), { id: 'd-abc', workspace: 'D:\\ws' })
  assert.equal(readDraftDrag({ getData: () => 'not json' }), null)
  assert.equal(readDraftDrag({ getData: () => JSON.stringify({ id: '' }) }), null)
  assert.equal(readDraftDrag(null), null)
  assert.equal(sameWorkspacePath('D:\\WS\\', 'd:/ws'), true)
  assert.equal(sameWorkspacePath('D:\\ws', 'D:\\other'), false)
})

test('/plan: 候选：只在 plan: 前缀下列出草稿，片段同时匹配 id 与标题', () => {
  const drafts = [
    { id: 'd-aaa111', title: '界面改版', updatedAt: 30, comments: [] },
    { id: 'd-bbb222', title: '架构方案', updatedAt: 10, comments: [{ id: 'c-1', resolvedAt: null }] },
    { id: 'd-ccc333', title: 'Plan 讨论', updatedAt: 20, comments: [] },
  ]
  assert.equal(isPlanQuery('plan:架构'), true)
  assert.equal(isPlanQuery('plan'), true)
  assert.equal(isPlanQuery('PLAN'), true)
  assert.equal(isPlanQuery('plan '), false)
  assert.equal(isPlanQuery('planx'), false)
  assert.equal(isPlanQuery('skills'), false)
  assert.deepEqual(planCandidatesFrom(drafts, 'foo'), [])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan').map(d => d.id), ['d-aaa111', 'd-ccc333', 'd-bbb222'])
  assert.deepEqual(planCandidatesFrom(drafts, 'PLAN').map(d => d.id), ['d-aaa111', 'd-ccc333', 'd-bbb222'])
  assert.deepEqual(planCandidatesFrom(drafts, 'planx'), [])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan:').map(d => d.id), ['d-aaa111', 'd-ccc333', 'd-bbb222'])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan:0x'), [])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan:aaa').map(d => d.id), ['d-aaa111'])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan:架构').map(d => d.id), ['d-bbb222'])
  assert.deepEqual(planCandidatesFrom(drafts, 'plan:PLAN').map(d => d.id), ['d-ccc333'])
  const candidate = planCandidate(drafts[1])
  assert.equal(candidate.name, 'd-bbb222')
  assert.equal(candidate.label, '架构方案')
  assert.equal(candidate.value, 'd-bbb222')
  assert.equal(candidate.section, '讨论草稿')
  assert.match(candidate.description, /未解决批注/)
  assert.equal(typeof candidate.icon, 'function')
})

test('resolvePlanEnter：完整 id、唯一标题、重名与找不到', () => {
  const drafts = [
    { id: 'd-aaa', title: '方案 A' },
    { id: 'd-bbb', title: '方案 B' },
    { id: 'd-dup1', title: '同名' },
    { id: 'd-dup2', title: '同名' },
  ]
  assert.equal(resolvePlanEnter(drafts, '普通消息'), null)
  assert.equal(resolvePlanEnter(drafts, '/plan'), null)
  assert.deepEqual(resolvePlanEnter(drafts, '/plan:'), { kind: 'none', needle: '' })
  assert.equal(resolvePlanEnter(drafts, '/plan:D-AAA').draft.id, 'd-aaa')
  assert.equal(resolvePlanEnter(drafts, '/plan: 方案 B ').draft.id, 'd-bbb')
  assert.deepEqual(resolvePlanEnter(drafts, '/plan:同名'), { kind: 'ambiguous', needle: '同名' })
  assert.equal(resolvePlanEnter(drafts, '/plan:方案').kind, 'none')
  assert.equal(resolvePlanEnter(drafts, '看 /plan:d-aaa'), null)
  assert.equal(resolvePlanEnter(drafts, '/plan:d-aaa 再说').kind, 'none')
})

test('visualPathFromFence：只接受单个相对的 .html 路径', () => {
  assert.equal(visualPathFromFence('charts/flow.html'), 'charts/flow.html')
  assert.equal(visualPathFromFence('  flow-v2.html\n'), 'flow-v2.html')
  assert.equal(visualPathFromFence('charts\\flow.html'), 'charts/flow.html')
  assert.equal(visualPathFromFence('a.html'), 'a.html')
  for (const bad of ['', 'chart.html\nextra', '/abs/flow.html', 'C:\\flow.html', '../flow.html', 'a/../flow.html', 'flow.js', 'flow', 'a b.html', '.hidden.html', 'a.htm']) {
    assert.equal(visualPathFromFence(bad), null, bad)
  }
})

function componentNodesOf(node, type, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) componentNodesOf(item, type, out)
    return out
  }
  if (node.type === type) out.push(node)
  if (node.children) componentNodesOf(node.children, type, out)
  return out
}

test('visualize 围栏：合法路径不计入批注纯文本，渲染成卡片；其他围栏照旧', () => {
  const md = '前文\n\n```visualize\ncharts/flow.html\n```\n\n后文'
  const blocks = parseBlocks(md)
  assert.equal(visualizePathOfBlock(blocks[1]), 'charts/flow.html')
  assert.equal(plainFromBlocks(blocks), '前文后文')
  const Card = function VisualCard() {}
  const tree = renderBlocks(blocks, { visuals: { sessionId: 's1', draftId: 'd-1', component: Card } })
  const nodes = componentNodesOf(tree, Card)
  assert.equal(nodes.length, 1)
  assert.equal(nodes[0].props.path, 'charts/flow.html')
  assert.equal(nodes[0].props.sessionId, 's1')
  assert.equal(nodes[0].props.draftId, 'd-1')
  assert.equal(textOf(tree), '前文后文')
  const plainBlocks = parseBlocks('```visualize\nflow.html\nextra\n```')
  assert.equal(visualizePathOfBlock(plainBlocks[0]), null)
  assert.equal(plainFromBlocks(plainBlocks), 'flow.html\nextra')
  assert.equal(textOf(renderBlocks(plainBlocks)), 'flow.html\nextra')
  assert.equal(textOf(renderBlocks(blocks)), '前文后文')
})

test('buildVisualDocument：沙箱文档带 CSP、主题变量、桥脚本与原始片段', () => {
  const doc = buildVisualDocument('<div id="demo">你好</div><script>x()</script>', ':root{--background:#fff;}')
  assert.match(doc, /^<!doctype html>/)
  assert.match(doc, /Content-Security-Policy/)
  assert.ok(doc.includes(VISUAL_CSP))
  assert.match(doc, /--background:#fff;/)
  assert.ok(doc.includes('<div id="demo">你好</div><script>x()</script>'))
  assert.ok(doc.includes('dsh-visual-theme'))
  // 引导脚本把正文高度上报给父窗口，供卡片贴合内容、决定是否显示“展开”。
  assert.ok(doc.includes('dsh-visual-height'))
  assert.ok(doc.includes('ResizeObserver'))
  assert.ok(doc.includes('getBoundingClientRect().height'))
  assert.doesNotMatch(doc, /allow-same-origin/)
  const cardSource = source.slice(source.indexOf('function VisualCard'), source.indexOf('function VisualizeFence'))
  assert.match(cardSource, /sandbox: 'allow-scripts'/)
  assert.doesNotMatch(cardSource, /allow-same-origin/)
  // 卡片按内容高度自适应；内容超过 360 像素才出现“展开”，展开后不再只拉高留下空白。
  assert.match(cardSource, /contentHeight > 360 \+ 1/)
  assert.match(cardSource, /event\.source !== frame\.contentWindow/)
  assert.match(cardSource, /maxHeight: expanded \? 'min\(78vh, 1000px\)' : '360px'/)
  assert.equal(source.includes('dsp-visual-expanded'), false)
})

test('/plan: 来源：注册为 / 触发来源，候选、选中、序列化与直接回车兜底', async t => {
  const services = {}
  const pending = []
  const registered = []
  const disposers = []
  const mounted = { getSnapshot: () => undefined, subscribe: () => () => {} }
  const locale = createFakeLocale('zh')
  const scopeOf = get => ({
    get,
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    slots: {
      inject(_name, callback) { return callback() },
      register() { return () => {} },
    },
  })
  services.locale = locale.service
  const ctx = scopeOf(name => services[name])
  ctx.inject = (deps, callback) => { pending.push({ deps, callback }) }
  const provide = (name, value) => {
    services[name] = value
    for (let index = pending.length - 1; index >= 0; index--) {
      const item = pending[index]
      if (!item.deps.every(dep => services[dep] !== undefined)) continue
      pending.splice(index, 1)
      item.callback(scopeOf(dep => services[dep]))
    }
  }
  const previousDocument = globalThis.document
  const previousFetch = globalThis.fetch
  globalThis.document = { baseURI: 'http://localhost/', visibilityState: 'visible', addEventListener() {}, removeEventListener() {}, body: null }
  const state = {
    workspace: { title: '测试工作区', path: 'D:\\ws' },
    drafts: [
      { id: 'd-aaa111', title: '界面改版', content: '', updatedAt: 1000, comments: [] },
      { id: 'd-bbb222', title: '架构方案', content: '', updatedAt: 2000, comments: [] },
    ],
    sessionDraftIds: ['d-aaa111'],
  }
  let fetches = 0
  globalThis.fetch = async url => {
    fetches += 1
    assert.match(String(url), /discussion\/state\?sessionId=s1/)
    return { ok: true, status: 200, json: async () => ({ ok: true, value: state }) }
  }
  t.after(() => {
    for (const dispose of disposers.reverse()) { try { dispose() } catch { /* ignore */ } }
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  })
  plugin.apply(ctx)
  const opened = []
  provide('sidebarRightTabs', { register() { return () => {} } })
  provide('sidebarRight', { mounted, openTab(kind, options) { opened.push({ kind, options }) } })
  provide('inputTriggers', { registerSource(source) { registered.push(source); return () => {} } })
  assert.equal(registered.length, 1)
  const plan = registered[0]
  assert.equal(plan.trigger, '/')
  assert.equal(plan.showGroupTitle, false)
  const session = { sessionId: 's1' }
  const req = query => ({ query, position: 'inline', drilled: false, signal: { aborted: false } })
  const all = await plan.candidates(session, req('plan:'))
  assert.deepEqual(all.map(c => c.name), ['d-bbb222', 'd-aaa111'])
  // 未输入冒号时同样列出全部草稿，避免用户以为 /plan 不可用。
  assert.deepEqual((await plan.candidates(session, req('plan'))).map(c => c.name), ['d-bbb222', 'd-aaa111'])
  const filtered = await plan.candidates(session, req('plan:架构'))
  assert.deepEqual(filtered.map(c => c.name), ['d-bbb222'])
  assert.deepEqual(await plan.candidates(session, req('plan:zzz')), [])
  assert.deepEqual(await plan.candidates(session, req('abc')), [])
  assert.equal(fetches, 1)
  assert.deepEqual(plan.onPick({ candidate: filtered[0] }).insert, {
    source: 'discussion-draft', ref: 'd-bbb222', label: '架构方案', appearance: 'file', clipboardText: '/plan:d-bbb222',
  })
  assert.equal(plan.codec.clipboardText('d-bbb222'), '/plan:d-bbb222')
  assert.equal(await plan.codec.serialize('d-bbb222'), '讨论草稿《架构方案》（id：d-bbb222）')
  locale.setLocale('en')
  const englishCandidates = await plan.candidates(session, req('plan:'))
  assert.equal(englishCandidates[0].section, 'Discussion drafts')
  assert.match(englishCandidates[0].description, /Jan 1970/)
  assert.equal(await plan.codec.serialize('d-bbb222'), 'Discussion draft “架构方案” (id: d-bbb222)')
  locale.setLocale('zh')
  assert.equal(plan.openReference(session, { ref: 'd-bbb222' }), true)
  assert.deepEqual(opened.at(-1), { kind: 'discussion-plan', options: { params: { draftId: 'd-bbb222' } } })

  let snapshot = { draft: '/plan:d-aaa111', draftRev: 3, phase: 'plain' }
  const inserted = []
  const notices = []
  const input = {
    state: { getSnapshot: () => snapshot },
    focus() {},
    insertReference(reference, span) { inserted.push({ reference, span }); return true },
    notify(level, text) { notices.push({ level, text }) },
    addReferences() { return true },
    canInsertReferences() { return true },
  }
  services.sessions = { binding: id => ({ ctx: { sessionId: id } }) }
  services.conversation = { input: { for: () => input } }
  // 裸 /plan 仍是宿主的计划模式命令，本来源不认领。
  assert.equal(await plan.matchEnter(session, '/plan', { aborted: false }, { attachments: 0 }), undefined)
  assert.equal(await plan.matchEnter(session, '/plan:d-aaa111', { aborted: false }, { attachments: 0 }), 'handled')
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(inserted.length, 1)
  assert.equal(inserted[0].reference.ref, 'd-aaa111')
  assert.equal(inserted[0].reference.source, 'discussion-draft')
  assert.deepEqual(inserted[0].span, { start: 0, end: '/plan:d-aaa111'.length, draftRev: 3 })

  snapshot = { draft: '/plan:不存在的草稿', draftRev: 4, phase: 'plain' }
  assert.equal(await plan.matchEnter(session, '/plan:不存在的草稿', { aborted: false }, { attachments: 0 }), 'handled')
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(inserted.length, 1)
  assert.ok(notices.some(note => note.level === 'error' && note.text.includes('找不到')))
  assert.equal(await plan.matchEnter(session, '普通消息', { aborted: false }, { attachments: 0 }), undefined)
})

test('批注工具栏与术语：工具栏位于头部信息行的草稿 id 右侧，界面不再使用旧称', () => {
  assert.equal(source.includes('全文批注'), false)
  assert.equal(source.includes("'全文'"), false)
  assert.equal(source.includes('dsp-head-actions'), false)
  const toolbar = source.slice(source.indexOf('function renderToolbar()'), source.indexOf('function renderReaderHeader()'))
  assert.match(toolbar, /className: 'dsp-toolbar'/)
  assert.match(toolbar, /title: locked \? t\('annotation\.lockedHint'\) : t\('annotation\.addDocumentLevel'\)/)
  assert.match(toolbar, /'aria-label': t\('annotation\.addDocumentLevel'\)/)
  assert.match(toolbar, /h\(Icon, \{ name: 'plus', size: 14 \}\), t\('annotation\.documentLevel'\)\)/)
  assert.match(toolbar, /h\(Icon, \{ name: 'chat', size: 14 \}\), t\('annotation\.overview'\)/)
  assert.match(toolbar, /h\(Icon, \{ name: 'link', size: 14 \}\), t\('annotation\.citeDraft'\)/)
  assert.match(toolbar, /onClick: citeDraftInComposer/)
  const cite = source.slice(source.indexOf('function citeDraftInComposer()'), source.indexOf('function renderToolbar()'))
  assert.match(cite, /sessionInput\(sessionId\)/)
  assert.match(cite, /input\.focus\(\)/)
  assert.match(cite, /input\.addReferences\(\[draftReference\(draft\)\]\)/)
  // 拖拽手柄是纯点阵图标，不带文字；用带边框的方块与不透明颜色提高可见性。
  assert.match(source, /className: 'dsp-draft-heading-grip', 'aria-hidden': true \}, h\(Icon, \{ name: 'grip', size: 16 \}\)\)/)
  assert.equal(source.includes("'拖动'"), false)
  assert.match(source, /\.dsp-draft-heading-grip \{[^}]*border:1px solid var\(--dsw-alias-border-l2\)/)
  assert.match(source, /\.dsp-draft-heading-grip \{[^}]*color:var\(--dsw-alias-label-secondary\)/)
  assert.match(source, /\.dsp-toolbar \{[^}]*flex-wrap:wrap;/)
  // 悬停反馈用宿主的交互悬停色；浅色主题下 bg-layer-1 与 bg-layer-2 同色，不能用它做反馈。
  assert.match(source, /\.dsp-toolbtn:hover:not\(:disabled\) \{ background:var\(--dsw-alias-interactive-bg-hover\); color:var\(--dsw-alias-brand-primary\); \}/)
  assert.match(source, /\.dsp-back:hover:not\(:disabled\) \{ background:var\(--dsw-alias-interactive-bg-hover\);[^}]*color:var\(--dsw-alias-brand-primary\); \}/)
  assert.equal(/:hover[^{]*\{[^}]*var\(--dsw-alias-bg-layer-2\)/.test(source), false)
  // 悬停标题的提示说明可以拖拽引用。
  assert.match(source, /title: locked \? draft\.title : t\('plan\.dragHintTitle'\)/)
  // 标题文本不另设自己的 title，否则悬停在文字上时显示的是草稿标题而不是拖拽提示。
  assert.match(source, /h\('span', \{ className: 'dsp-draft-heading-title' \}, draft\.title\)/)
  assert.equal(source.includes("className: 'dsp-draft-heading-title', title:"), false)
  // 工具栏不再绝对定位在角落，而是头部信息行里草稿 id 按钮之后的一项，随吸顶头部固定。
  assert.match(source, /\.dsp-toolbar \{ flex:0 0 auto; display:inline-flex;/)
  assert.equal(/\.dsp-toolbar \{[^}]*position:absolute/.test(source), false)
  assert.match(source, /\.dsp-head-meta \{[^}]*flex-wrap:wrap;/)
  const header = source.slice(source.indexOf('function renderReaderHeader()'), source.indexOf('function renderReaderBody()'))
  // 草稿标题与“全部草稿”按钮同一行（.dsp-head-top），标题只渲染这一处。
  const headTop = header.slice(header.indexOf("className: 'dsp-head-top'"), header.indexOf("className: 'dsp-head-meta'"))
  assert.match(headTop, /t\('action\.allDrafts'\)/)
  assert.match(headTop, /className: 'dsp-draft-heading'/)
  assert.equal(header.split("className: 'dsp-draft-heading'").length - 1, 1)
  assert.equal(/\.dsp-head-top \{[^}]*justify-content:space-between/.test(source), false)
  assert.match(source, /\.dsp-draft-heading \{[^}]*flex:1 1 auto;/)
  const meta = header.slice(header.indexOf("className: 'dsp-head-meta'"), header.indexOf('blockedOpen ?'))
  assert.match(meta, /draft\.id\) : null,\s*renderToolbar\(\),/)
  assert.equal(source.includes("view === 'reader' ? renderToolbar() : null"), false)
  assert.match(source, /\.dsp-back \{[^}]*border:1px solid var\(--dsw-alias-border-l2\)/)
})

test('中英字典：键集合一致、英文值无中文、源码引用的文案键都有定义', () => {
  const zh = MESSAGES.zh
  const en = MESSAGES.en
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  for (const [key, value] of Object.entries(zh)) {
    assert.equal(typeof value, 'string', key)
    assert.notEqual(value.trim(), '', key)
  }
  for (const [key, value] of Object.entries(en)) {
    assert.equal(typeof value, 'string', key)
    assert.notEqual(value.trim(), '', key)
    assert.doesNotMatch(value, /[\u4e00-\u9fff]/, key)
  }
  const referenced = new Set()
  for (const match of source.matchAll(/\bt\('([^']+)'/g)) referenced.add(match[1])
  for (const match of source.matchAll(/'((?:tab|section|action|plan|visual|session|annotation|error|reader|library|time|live)\.[A-Za-z]+)'/g)) referenced.add(match[1])
  for (const key of referenced) assert.ok(key in zh, '缺少文案键：' + key)
})

test('messageText：已知错误码与文案描述按当前语言显示', () => {
  const locale = createFakeLocale('zh')
  locale.service.register('discussion-plan', MESSAGES)
  const t = locale.service.bind('discussion-plan')
  assert.equal(messageText({ code: 'DRAFT_NOT_FOUND' }, t), '找不到这份讨论草稿，可能已被更新，请刷新后重试。')
  assert.equal(messageText({ key: 'annotation.added' }, t), '已添加批注')
  assert.equal(messageText({ code: 'REQUEST_FAILED', status: 503 }, t), '讨论区请求失败（503）。')
  locale.setLocale('en')
  assert.equal(messageText({ code: 'DRAFT_NOT_FOUND' }, t), 'This discussion draft could not be found. It may have been updated; refresh and try again.')
  assert.equal(messageText({ key: 'annotation.added' }, t), 'Annotation added')
  assert.equal(messageText({ code: 'REQUEST_FAILED', status: 503 }, t), 'Discussion area request failed (503).')
  assert.equal(messageText(null, t), '')
})

test('minimalChanges：公共前后缀裁剪出最小区间', () => {
  assert.equal(minimalChanges('abc', 'abc'), null)
  assert.deepEqual(minimalChanges('hello world', 'hello brave world'), { from: 6, to: 6, insert: 'brave ' })
  assert.deepEqual(minimalChanges('abcdef', 'abXYZef'), { from: 2, to: 4, insert: 'XYZ' })
})

test('mergeCommentRanges：重叠批注切分并保留各自 id 与状态', () => {
  const merged = mergeCommentRanges([{ id: 'a', start: 0, end: 10 }, { id: 'b', start: 4, end: 14 }], ['b'], 'a')
  assert.deepEqual(merged.map(r => [r.from, r.to, r.ids.join(',')]), [[0, 4, 'a'], [4, 10, 'a,b'], [10, 14, 'b']])
  assert.equal(merged[0].flash, true)
  assert.equal(merged[1].active, true)
})

test('locateInDraft 与 stripMarkdownForAnchor：源码优先，旧纯文本引文跨标记回退', () => {
  const content = '## 标题\n\n这是 **粗体** 混合段落，以及 [链接文字](https://example.com)。'
  const stripped = stripMarkdownForAnchor(content)
  assert.ok(stripped.text.includes('这是 粗体 混合段落'))
  assert.ok(stripped.text.includes('链接文字'))
  const direct = locateInDraft(content, { quote: '粗体', before: '这是 ', after: ' 混合' }, locateQuote)
  assert.ok(direct && content.slice(direct.start, direct.end) === '粗体')
  const legacy = locateInDraft(content, { quote: '这是 粗体 混合', before: '', after: '' }, locateQuote)
  assert.ok(legacy && content.slice(legacy.start, legacy.end).replace(/\*\*/g, '') === '这是 粗体 混合')
  assert.equal(locateInDraft(content, { anchor: 'document', quote: '粗体' }, locateQuote), null)
  assert.equal(locateInDraft(content, { quote: '不存在的内容' }, locateQuote), null)
})
