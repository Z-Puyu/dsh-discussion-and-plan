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
  if (name === 'react') return { createElement: () => null, Fragment: 'Fragment' }
  throw new Error('unexpected require: ' + name)
})
const { parseBlocks, parseInline, locateQuote } = plugin.__internal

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
