import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { deflateSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { DiscussionService } from '../src/service.js'
import { registerHttp } from '../src/http.js'
import { readState } from '../src/store.js'
import { buildTools } from '../src/tools.js'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

function findBrowserExecutable() {
  const candidates = [
    process.env.E2E_BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean)
  return candidates.find(p => existsSync(p)) ?? null
}

function esbuildBinary() {
  const binName = process.platform === 'win32' ? 'esbuild.exe' : 'esbuild'
  const pkgDir = join(dirname(dirname(dirname(require.resolve('esbuild')))), '@esbuild', `${process.platform}-${process.arch}`)
  return join(pkgDir, binName)
}

function crc32Of(buf) {
  let c = 0xffffffff
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function makeTestPng() {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32Of(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4)
  ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.from([0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 255, 0])
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

function fakeHostContext(workspaces) {
  const directories = new Map()
  const records = workspaces.map(workspace => {
    const record = { ...workspace, defaultEnvironmentId: workspace.defaultEnvironmentId ?? `env-${workspace.id}` }
    directories.set(record.defaultEnvironmentId, workspace.path)
    delete record.path
    return record
  })
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return {
          list: () => records,
          environments: { mainDirectory: id => directories.get(id) },
          resolveByPath: async path => records.find(ws => directories.get(ws.defaultEnvironmentId) === path),
        }
      }
      return undefined
    },
  }
}

function pageHtml() {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Live Preview E2E</title>
<style>
:root {
  --dsw-alias-bg-base: #ffffff; --dsw-alias-bg-layer-1: #fafafa; --dsw-alias-bg-layer-2: #f4f4f5;
  --dsw-alias-label-primary: #1a1a1a; --dsw-alias-label-secondary: #666666; --dsw-alias-label-tertiary: #999999;
  --dsw-alias-border-l1: rgba(0,0,0,0.14); --dsw-alias-border-l2: rgba(0,0,0,0.2);
  --dsw-alias-brand-primary: #2255cc; --dsw-alias-link: #1d4ed8;
  --dsw-alias-markdown-inline-code: #f3f4f6; --dsw-alias-markdown-code-block: #f6f8fa;
  --dsw-alias-bg-document-selection: rgba(59,130,246,0.32);
  --dsw-alias-interactive-bg-hover: rgba(0,0,0,0.04);
}
</style></head>
<body style="margin:0;padding:16px;">
<div id="app" style="max-width:760px;"></div>
<script src="/react-bundle.js"></script>
<script>window.__ModuleLoader__ = { load(def) { window.__pluginDef = def; } };
window.__openedLinks = [];
window.open = function(url) { window.__openedLinks.push(String(url)); return null; };</script>
<script src="/client.js"></script>
<script>
(function() {
  var R = window.__E2E_REACT__;
  var RD = window.__E2E_REACT_DOM__;
  window.__pageErrors = [];
  window.__registered = {};
  var localeDicts = new Map();
  var localeSnapshot = { active: 'zh', revision: 1 };
  var locale = {
    register: function(ns, dict) { localeDicts.set(ns, dict); return function() {}; },
    bind: function(ns) {
      return function(key, params) {
        var dict = (localeDicts.get(ns) && localeDicts.get(ns).zh) || {};
        var s = dict[key] || key;
        if (params) Object.keys(params).forEach(function(k) { s = s.split('{' + k + '}').join(String(params[k])); });
        return s;
      };
    },
    getLocale: function() { return localeSnapshot; },
    getSnapshot: function() { return localeSnapshot; },
    subscribe: function() { return function() {}; }
  };
  var sidebarRight = {
    openTab: function(kind, opts) { (window.__openedDrafts = window.__openedDrafts || []).push(opts && opts.params && opts.params.draftId); return true; },
    mounted: { getSnapshot: function() { return 'e2e-session'; }, subscribe: function() { return function() {}; } }
  };
  var ctx = {
    get: function(name) {
      if (name === 'locale') return locale;
      if (name === 'sidebarRight') return sidebarRight;
      if (name === 'sidebarRightTabs') return { register: function() { return function() {}; } };
      return undefined;
    },
    effect: function(fn) { var d = fn(); return typeof d === 'function' ? d : function() {}; },
    inject: function(deps, cb) { cb(ctx); },
    slots: {
      inject: function(name, cb) { cb(); },
      register: function(meta, Comp) { if (meta && meta.name) window.__registered[meta.name] = Comp; return function() {}; }
    }
  };
  try {
    var plugin = window.__pluginDef.factory(function(name) {
      if (name === 'react') return R;
      if (name === 'react-dom' || name === 'react-dom/client') return RD;
      if (name === '@deepseek-ai/dsh-client-ui-primitives/client') {
        return {
          CodeBlock: function StubCodeBlock(props) {
            return R.createElement('div', { className: 'e2e-code-card', 'data-lang': props.lang || '' },
              R.createElement('div', { className: 'e2e-code-banner', style: { display: 'flex', justifyContent: 'space-between', padding: '6px 12px', fontSize: '11px', borderBottom: '1px solid #ddd' } },
                R.createElement('span', { className: 'e2e-code-lang' }, props.lang || ''),
                R.createElement('button', { type: 'button', className: 'e2e-code-copy', onClick: function(e) { e.stopPropagation(); } }, props.copyLabel)
              ),
              R.createElement('pre', { style: { margin: 0, padding: '12px 16px', fontFamily: 'monospace', fontSize: '12px', lineHeight: '19px', whiteSpace: 'pre-wrap' } }, props.code)
            );
          }
        };
      }
      throw new Error('unexpected require: ' + name);
    });
    plugin.apply(ctx);
    var TabBody = window.__registered['sidebar.right.pane.tab'];
    var root = RD.createRoot(document.getElementById('app'));
    window.__root = root;
    root.render(R.createElement(TabBody, { sessionId: 'e2e-session', useTabInfo: function() { return { tab: { visible: true } }; } }));
  } catch (err) {
    window.__pageErrors.push(String(err && err.stack || err));
  }
})();
</script>
</body></html>`
}

test('Live Preview 浏览器端到端：渲染装饰、自动保存、批注、模型增量读取与冲突处理', async t => {
  const browserPath = findBrowserExecutable()
  if (!browserPath) {
    t.skip('未找到本机 Edge/Chrome 可执行文件，跳过浏览器端到端测试')
    return
  }
  const { chromium } = await import('playwright-core')

  await mkdir(join(rootDir, '.dsh', 'tmp'), { recursive: true })
  const tmpRoot = await mkdtemp(join(rootDir, '.dsh', 'tmp', 'e2e-'))
  const ws = join(tmpRoot, 'ws')
  await mkdir(ws, { recursive: true })

  let browser = null
  let server = null
  const reactEntry = join(rootDir, `.e2e-react-entry-${process.pid}.js`)
  try {
    const reactBundle = join(tmpRoot, 'react-bundle.js')
    await writeFile(reactEntry, [
      "import * as React from 'react'",
      "import * as ReactDOM from 'react-dom'",
      "import * as ReactDOMClient from 'react-dom/client'",
      'window.__E2E_REACT__ = React',
      'window.__E2E_REACT_DOM__ = Object.assign({}, ReactDOM, ReactDOMClient)',
      '',
    ].join('\n'), 'utf8')
    execFileSync(esbuildBinary(), [reactEntry, '--bundle', '--format=iife', '--platform=browser', '--outfile=' + reactBundle], {
      cwd: rootDir, stdio: 'inherit',
    })

    const workspaces = [{ id: 'w-e2e', path: ws, title: 'E2E 工作区', sessionIds: ['e2e-session'] }]
    const service = new DiscussionService(fakeHostContext(workspaces))
    let route = null
    registerHttp({ register(r) { route = r; return () => {} } }, service)

    const initialContent = [
      '第一段普通开场文字，供后面测试输入使用。',
      '',
      '## 二级标题示例',
      '',
      '这一段包含 **重点粗体文字** 供检查。',
      '',
      '- [ ] 第一项任务',
      '',
      '这一行包含 `inlineCodeSample` 行内代码与 \\*星号转义\\*。',
      '',
      '- 无序列表甲',
      '- 无序列表乙',
      '  - 无序列表乙的子项',
      '',
      '[示例链接](https://example.com/doc) 与 [内部锚点](#section)',
      '',
      'Setext一级标题',
      '===',
      '',
      '```csharp',
      'class Foo {',
      '  static int Add(int a, int b) => a + b;',
      '}',
      '```',
      '',
      '| 列A | 列B |',
      '| :--- | ---: |',
      '| 单元格甲 | 12 |',
      '| 单元格乙 | 34 |',
      '',
      '![测试小图](./test-pixel.png)',
      '',
      '行内公式 $E = mc^2$ 结束。',
      '',
      '$$',
      '\\frac{a}{b} + 1',
      '$$',
      '',
      '---',
      '',
      '```visualize',
      'demo.html',
      '```',
      '',
    ].join('\n')
    const draft = await service.create({ sessionId: 'e2e-session' }, { title: 'E2E Live Preview 草稿', content: initialContent })
    const visualDir = join(ws, '.dsh', 'discussion', 'visuals', 'drafts', draft.id)
    await mkdir(visualDir, { recursive: true })
    await writeFile(join(visualDir, 'demo.html'), '<div style="padding:12px">可视化测试内容</div>', 'utf8')
    // 2x2 纯色 PNG，供本地相对路径图片通过 /api/file 加载验证
    await writeFile(join(ws, 'test-pixel.png'), makeTestPng())

    const reactJs = await readFile(reactBundle, 'utf8')
    const html = pageHtml()
    server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost')
        if (req.method === 'GET' && url.pathname === '/') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          res.end(html)
          return
        }
        if (req.method === 'GET' && url.pathname === '/favicon.ico') {
          res.writeHead(204)
          res.end()
          return
        }
        if (req.method === 'GET' && url.pathname === '/react-bundle.js') {
          res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' })
          res.end(reactJs)
          return
        }
        if (req.method === 'GET' && url.pathname === '/client.js') {
          const code = await readFile(join(rootDir, 'client.js'))
          res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' })
          res.end(code)
          return
        }
        if (req.method === 'GET' && url.pathname.startsWith('/plugins/dsh-discussion-and-plan/assets/')) {
          const rel = url.pathname.slice('/plugins/dsh-discussion-and-plan/assets/'.length)
          const filePath = resolve(rootDir, 'lib', 'assets', rel)
          if (!filePath.startsWith(resolve(rootDir, 'lib', 'assets')) || !existsSync(filePath)) {
            res.writeHead(404); res.end(); return
          }
          res.writeHead(200, { 'content-type': filePath.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream' })
          res.end(await readFile(filePath))
          return
        }
        if (req.method === 'GET' && url.pathname === '/api/file') {
          const requested = url.searchParams.get('path') || ''
          if (!resolve(requested).startsWith(resolve(ws))) { res.writeHead(403); res.end(); return }
          if (!existsSync(requested)) { res.writeHead(404); res.end(); return }
          res.writeHead(200, { 'content-type': 'image/png' })
          res.end(await readFile(requested))
          return
        }
        if (url.pathname.startsWith('/discussion')) {
          await route.handler(req, res)
          return
        }
        res.writeHead(404)
        res.end()
      } catch (error) {
        res.writeHead(500)
        res.end(String(error && error.stack || error))
      }
    })
    await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen))
    const origin = `http://127.0.0.1:${server.address().port}`

    try {
      browser = await chromium.launch({ executablePath: browserPath, headless: true })
    } catch (error) {
      if (/spawn EPERM/i.test(String(error?.message || error))) {
        t.skip('当前受限沙箱禁止浏览器子进程通信（spawn EPERM），跳过浏览器端到端测试；请在非受限终端运行 npm test')
        return
      }
      throw error
    }

    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
    const runtimeErrors = []
    const consoleErrors = []
    page.on('pageerror', err => runtimeErrors.push(String(err && err.stack || err)))
    page.on('console', msg => { if (msg.type() === 'error' || msg.type() === 'warning') consoleErrors.push(msg.text()) })

    await page.goto(origin, { waitUntil: 'domcontentloaded' })
    try {
      await page.waitForSelector('.cm-editor', { timeout: 15000 })
    } catch (err) {
      const pageErrors = await page.evaluate(() => window.__pageErrors || [])
      const appHtml = await page.evaluate(() => (document.getElementById('app')?.innerHTML || '').slice(0, 800))
      throw new Error(`编辑器未挂载: ${err.message}\npageErrors: ${JSON.stringify(pageErrors)}\nruntimeErrors: ${JSON.stringify(runtimeErrors)}\nconsole: ${JSON.stringify(consoleErrors.slice(0, 12))}\nappHtml: ${appHtml}`)
    }
    const startupErrors = await page.evaluate(() => window.__pageErrors || [])
    assert.deepEqual(startupErrors, [], '页面初始化不应抛出异常')
    await page.waitForTimeout(800)

    // 1. 初始装饰：光标在文档起始的普通段落，标题与粗体行的标记应隐藏并渲染样式；任务框与可视化卡片挂载。
    const textInitial = await page.locator('.cm-content').innerText()
    assert.ok(textInitial.includes('二级标题示例'), '渲染出标题文字')
    assert.ok(textInitial.includes('重点粗体文字'), '渲染出粗体文字')
    assert.equal(textInitial.includes('## '), false, '非光标标题行不显示 ## 标记')
    assert.equal(textInitial.includes('**'), false, '非光标粗体行不显示 ** 标记')
    assert.ok((await page.locator('.dsp-cm-h2').count()) >= 1, '标题带 dsp-cm-h2 样式')
    assert.ok((await page.locator('.dsp-cm-task-checkbox').count()) >= 1, '任务勾选框已渲染')
    await page.waitForSelector('.dsp-cm-visual-widget .dsp-visual iframe', { timeout: 10000 })

    // 2. 光标进入粗体局部展开标记，移开后恢复隐藏。
    await page.locator('span.dsp-cm-strong', { hasText: '重点粗体文字' }).click()
    await page.waitForTimeout(150)
    const textInBold = await page.locator('.cm-content').innerText()
    assert.ok(textInBold.includes('**'), `光标移入粗体后展开 ** 标记，实际内容：${JSON.stringify(textInBold)}`)
    await page.locator('.cm-line', { hasText: '第一段普通开场文字' }).click({ position: { x: 4, y: 8 } })
    await page.waitForTimeout(150)
    const textLeaveBold = await page.locator('.cm-content').innerText()
    assert.equal(textLeaveBold.includes('**'), false, '光标移开后重新收起 ** 标记')

    // 3. 键盘输入 + IME 文本上屏 → 防抖自动保存落盘 → 模型一次读取拿到 diff 与全文，第二次未变省略全文。
    await page.locator('.cm-line', { hasText: '第一段普通开场文字' }).click()
    await page.keyboard.press('End')
    await page.keyboard.type(' autoSaveCheck')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.insertText', { text: '中文上屏测试' })
    assert.ok((await page.locator('.cm-content').innerText()).includes('中文上屏测试'))

    await page.waitForTimeout(1600)
    let stored = (await readState(ws)).drafts.find(d => d.id === draft.id)
    assert.ok(stored.content.includes('autoSaveCheck') && stored.content.includes('中文上屏测试'), '手动输入已自动保存写入 store.json')

    const tools = buildTools(service)
    const execFor = { agent: { session: { id: 'e2e-session', header: { cwd: ws } } } }
    const modelRead1 = await tools[1].execute({ ref: draft.id }, execFor)
    assert.match(modelRead1, /中文上屏测试/)
    assert.match(modelRead1, /```diff/)
    const modelRead2 = await tools[1].execute({ ref: draft.id }, execFor)
    assert.match(modelRead2, /正文未变化/)
    assert.doesNotMatch(modelRead2, /中文上屏测试/)

    // 4. 拖选正文文字添加批注，高亮与角标出现，模型批注接口读到。
    const boldLine = await page.locator('.cm-line', { hasText: '重点粗体文字' }).boundingBox()
    assert.ok(boldLine, '粗体行在可视区域')
    const y = boldLine.y + boldLine.height / 2
    await page.mouse.move(boldLine.x + 12, y)
    await page.mouse.down()
    await page.mouse.move(boldLine.x + 85, y, { steps: 8 })
    await page.mouse.up()
    await page.waitForSelector('.dsp-selbar button', { timeout: 6000 })
    await page.click('.dsp-selbar button')
    await page.waitForSelector('.dsp-editor-float textarea', { timeout: 5000 })
    await page.fill('.dsp-editor-float textarea', '浏览器端到端批注测试')
    await page.click('.dsp-editor-float .dsp-btn-primary')
    await page.waitForSelector('.dsp-badge', { timeout: 6000 })
    assert.ok((await page.locator('[data-comment-ids].dsp-mark').count()) >= 1, '正文出现批注高亮标记')
    const { comments } = await service.listComments({ sessionId: 'e2e-session' }, { ref: draft.id })
    assert.ok(comments.some(c => c.body === '浏览器端到端批注测试'), '批注已写入存储')

    // 5. 模型更新平滑应用到干净编辑器；随后用户打字未落盘时模型写入触发 409 冲突横幅，本地输入不被覆盖。
    const beforeModelWrite = (await service.state({ sessionId: 'e2e-session' })).drafts.find(d => d.id === draft.id)
    await tools[1].execute({ ref: draft.id }, execFor)
    const modelUpdate1 = await tools[2].execute({ ref: draft.id, content: beforeModelWrite.content + '\n\n模型新增的计划段落\n' }, execFor)
    assert.match(modelUpdate1, /已更新讨论草稿/)
    // 新段落追加在文档末尾：滚到窗口底部让 CodeMirror 渲染视口外的末尾行，再确认同步进编辑器。
    const syncedOk = await page.waitForFunction(() => {
      window.scrollTo(0, document.documentElement.scrollHeight)
      return document.querySelector('.cm-content')?.innerText.includes('模型新增的计划段落')
    }, null, { timeout: 6000 }).then(() => true, () => false)
    assert.ok(syncedOk, '模型更新已同步进编辑器')
    await page.evaluate(() => window.scrollTo(0, 0))

    await page.locator('.cm-line', { hasText: '第一段普通开场文字' }).click()
    await page.keyboard.press('End')
    await page.keyboard.type(' localCollisionInput')
    // 在防抖窗口内由模型先读再写推进 contentRev，使浏览器随后的自动保存基准过期。
    await tools[1].execute({ ref: draft.id }, execFor)
    const latestBeforeCollision = (await service.state({ sessionId: 'e2e-session' })).drafts.find(d => d.id === draft.id)
    await tools[2].execute({ ref: draft.id, content: latestBeforeCollision.content + '\n\n模型在防抖窗口内写入\n' }, execFor)

    await page.waitForSelector('.dsp-conflict-banner', { timeout: 6000 })
    assert.ok((await page.locator('.cm-content').innerText()).includes('localCollisionInput'), '409 冲突时编辑器保留本地输入')
    assert.ok(!(await page.locator('.cm-content').innerText()).includes('模型在防抖窗口内写入'), '冲突期间不覆盖本地编辑器')

    await page.click('.dsp-conflict-banner .dsp-btn-primary')
    await page.waitForFunction(() => !document.querySelector('.dsp-conflict-banner'), { timeout: 6000 })
    stored = (await readState(ws)).drafts.find(d => d.id === draft.id)
    assert.ok(stored.content.includes('localCollisionInput'), '用户确认覆盖保存后本地修改已写盘')
    const modelReadAfterConflict = await tools[1].execute({ ref: draft.id }, execFor)
    assert.match(modelReadAfterConflict, /localCollisionInput/)

    // 6. Markdown 渲染与选区专项验证（放在冲突测试后，避免前面拖动光标影响模型 diff 偏移）。
    // 先把光标归位到首行普通段落，让所有块收起为非光标预览态。
    const clickFirstParagraph = async () => {
      await page.locator('.cm-line', { hasText: '第一段普通开场文字' }).first().click({ position: { x: 4, y: 8 } })
      await page.waitForTimeout(220)
    }
    await clickFirstParagraph()

    // 6a. 行内代码背景非纯白且有细边框，转义反斜杠隐藏。
    const inlineCode = page.locator('.dsp-cm-inline-code', { hasText: 'inlineCodeSample' })
    await inlineCode.waitFor({ timeout: 5000 })
    const inlineStyle = await inlineCode.evaluate(el => {
      const cs = getComputedStyle(el)
      return { backgroundColor: cs.backgroundColor, borderTopWidth: cs.borderTopWidth }
    })
    assert.equal(inlineStyle.backgroundColor, 'rgb(243, 244, 246)', '行内代码使用浅灰底色而非纯白/透明')
    assert.notEqual(inlineStyle.borderTopWidth, '0px', '行内代码有可见细边框')
    const escapeLineText = await page.locator('.cm-line', { hasText: '行内代码' }).innerText()
    assert.ok(!escapeLineText.includes('\\*'), `非光标态隐藏转义反斜杠，实际：${escapeLineText}`)
    assert.ok(escapeLineText.includes('*星号转义*'), '转义后的星号字符保留显示')

    // 6b. 行内代码选中背景色可见（原生 ::selection 不被透明/白底遮挡）。
    const icBox = await inlineCode.boundingBox()
    await page.mouse.move(icBox.x + 2, icBox.y + icBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(icBox.x + icBox.width - 4, icBox.y + icBox.height / 2, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(260)
    const selectionInfo = await page.evaluate(() => {
      const el = document.querySelector('.dsp-cm-inline-code')
      const cs = getComputedStyle(el, '::selection')
      return { text: window.getSelection()?.toString() || '', bg: cs.backgroundColor }
    })
    assert.ok(selectionInfo.text.length > 0, `拖选行内代码后原生选区非空，实际：${JSON.stringify(selectionInfo)}`)
    assert.notEqual(selectionInfo.bg, 'rgba(0, 0, 0, 0)', '::selection 背景不透明')
    assert.notEqual(selectionInfo.bg, 'rgb(255, 255, 255)', '::selection 背景不是白色')
    await page.keyboard.press('Escape')
    await clickFirstParagraph()

    // 6c. 代码块收起为卡片：不显示围栏、显示语言标签与代码正文；点击代码区展开源码，移出再收起。
    const codeCard = page.locator('.dsp-cm-code-widget')
    await codeCard.waitFor({ timeout: 5000 })
    assert.equal(await codeCard.locator('.e2e-code-card').getAttribute('data-lang'), 'csharp')
    assert.ok((await codeCard.innerText()).includes('class Foo'))
    assert.ok(!(await codeCard.innerText()).includes('```'), '代码卡片不显示围栏')
    assert.ok((await codeCard.locator('.e2e-code-lang').innerText()).includes('csharp'), '显示 csharp 语言标签')
    await codeCard.locator('pre').click({ position: { x: 20, y: 12 } })
    await page.waitForTimeout(250)
    assert.ok((await page.locator('.cm-content').innerText()).includes('```csharp'), '点击代码卡片后展开源码显示围栏')
    // 展开态源码代码行也能拖选并看到选区背景。
    const codeLineBox = await page.locator('.dsp-cm-code-line', { hasText: 'static int Add' }).boundingBox()
    assert.ok(codeLineBox, '展开态代码行存在')
    await page.mouse.move(codeLineBox.x + 4, codeLineBox.y + codeLineBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(codeLineBox.x + 90, codeLineBox.y + codeLineBox.height / 2, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(250)
    assert.ok((await page.evaluate(() => window.getSelection()?.toString() || '')).length > 0, '代码源码文字可正常拖选')
    await page.keyboard.press('Escape')
    await clickFirstParagraph()
    await page.waitForSelector('.dsp-cm-code-widget', { timeout: 5000 })

    // 6d. 列表圆点替换字面 -、任务列表不显示前导 -、分隔线画成横线。
    const bulletLine = await page.locator('.cm-line', { hasText: '无序列表甲' }).innerText()
    assert.ok(!bulletLine.trimStart().startsWith('-'), `无序列表不显示字面 -，实际：${JSON.stringify(bulletLine)}`)
    assert.ok((await page.locator('.dsp-cm-bullet').count()) >= 2, '渲染无序列表圆点')
    const taskLine = await page.locator('.cm-line', { hasText: '第一项任务' }).innerText()
    assert.ok(!taskLine.includes('-'), `任务列表不残留 -，实际：${JSON.stringify(taskLine)}`)
    assert.ok((await page.locator('.dsp-cm-hr').count()) >= 1, '分隔线渲染为 hr 横线')

    // 6d-2. 排版参数：正文字号跟随宿主变量（测试页默认 14px + 1px = 15px），标题上下留白，列表分层缩进与悬挂对齐。
    const bodyFontSize = await page.locator('.cm-editor').evaluate(el => getComputedStyle(el).fontSize)
    assert.equal(bodyFontSize, '15px', `草稿正文字号应随宿主默认字号缩放至 15px，实际：${bodyFontSize}`)
    const h2PaddingTop = await page.locator('.cm-line.dsp-cm-h2', { hasText: '二级标题示例' }).evaluate(el => getComputedStyle(el).paddingTop)
    assert.equal(h2PaddingTop, '20px', `H2 标题上方应有 20px 呼吸间距，实际：${h2PaddingTop}`)
    const l1Box = await page.locator('.cm-line.dsp-cm-list-l1', { hasText: '无序列表乙' }).evaluate(el => ({
      paddingLeft: parseFloat(getComputedStyle(el).paddingLeft),
      text: el.textContent,
    }))
    assert.ok(l1Box && l1Box.paddingLeft === 22, `一级列表行左缩进应为 22px，实际：${JSON.stringify(l1Box)}`)
    const l2Box = await page.locator('.cm-line.dsp-cm-list-l2', { hasText: '无序列表乙的子项' }).evaluate(el => ({
      paddingLeft: parseFloat(getComputedStyle(el).paddingLeft),
      text: el.textContent,
    }))
    assert.ok(l2Box && l2Box.paddingLeft > l1Box.paddingLeft, `二级列表缩进应大于一级，实际：${JSON.stringify({ l1Box, l2Box })}`)
    assert.ok(!l2Box.text.includes('-') && !l2Box.text.startsWith(' '), `子项列表非光标态收起 - 与前导源码空格，实际：${JSON.stringify(l2Box.text)}`)

    // 6e. 链接：普通单击不弹浏览器，Ctrl+单击调用 window.open，非 http 链接无可点属性。
    const linkSpan = page.locator('[data-dsp-href="https://example.com/doc"]')
    await linkSpan.waitFor({ timeout: 5000 })
    await linkSpan.click()
    await page.waitForTimeout(200)
    assert.deepEqual(await page.evaluate(() => window.__openedLinks), [], '普通单击链接不打开网页')
    await clickFirstParagraph()
    const linkSpan2 = page.locator('[data-dsp-href="https://example.com/doc"]')
    await linkSpan2.waitFor({ timeout: 5000 })
    await linkSpan2.click({ modifiers: ['Control'] })
    await page.waitForTimeout(200)
    assert.ok((await page.evaluate(() => window.__openedLinks)).includes('https://example.com/doc'), 'Ctrl+单击打开链接 URL')
    assert.equal(await page.locator('[data-dsp-href="#section"]').count(), 0, '非 http 链接不带可点 href 属性')
    await clickFirstParagraph()

    // 6f. Setext 标题样式与表格渲染、点击单元格展开源码编辑。
    assert.ok((await page.locator('.cm-line.dsp-cm-h1', { hasText: 'Setext一级标题' }).count()) >= 1, 'Setext 标题应用 h1 字号样式')
    const tableWidget = page.locator('.dsp-cm-table-widget')
    await tableWidget.waitFor({ timeout: 5000 })
    assert.ok((await tableWidget.innerText()).includes('单元格甲'))
    assert.ok(!(await page.locator('.cm-content').innerText()).includes(':---'), '收起表格不显示分隔行')
    const align = await tableWidget.locator('th').nth(1).evaluate(el => getComputedStyle(el).textAlign)
    assert.equal(align, 'right', '第二列表头按 ---: 右对齐')
    await tableWidget.locator('td', { hasText: '单元格乙' }).click()
    await page.waitForTimeout(250)
    assert.equal(await page.locator('.dsp-cm-table-widget').count(), 0, '点击单元格后表格展开源码')
    assert.ok((await page.locator('.dsp-cm-table-source-line').count()) >= 3, '展开后显示表格源码行')
    await clickFirstParagraph()
    await page.waitForSelector('.dsp-cm-table-widget', { timeout: 5000 })

    // 6g. 图片缩略图从 /api/file 真实加载解码，点击展开源码。
    const imgEl = page.locator('.dsp-cm-image-widget img.dsp-cm-image')
    await imgEl.waitFor({ timeout: 5000 })
    await page.waitForFunction(() => {
      const img = document.querySelector('.dsp-cm-image-widget img.dsp-cm-image')
      return img && img.complete && img.naturalWidth > 0
    }, { timeout: 5000 })
    assert.ok((await imgEl.getAttribute('src')).includes('/api/file?path='), '本地图片走宿主 /api/file 接口')
    await page.locator('.dsp-cm-image-widget').click()
    await page.waitForTimeout(250)
    assert.ok((await page.locator('.cm-content').innerText()).includes('![测试小图](./test-pixel.png)'), '点击缩略图展开图片源码')
    await clickFirstParagraph()
    await page.waitForSelector('.dsp-cm-image-widget', { timeout: 5000 })

    // 6h. 数学公式渲染为 KaTeX，字体可从插件资产路由加载，点击进入源码编辑。
    await page.waitForSelector('.dsp-cm-math-inline .katex', { timeout: 5000 })
    await page.waitForSelector('.dsp-cm-math-block .katex-display', { timeout: 5000 })
    const mathText = await page.locator('.cm-content').innerText()
    assert.ok(!mathText.includes('$$'), '非光标态块级公式不显示 $$ 围栏')
    const fontLoaded = await page.evaluate(async () => {
      const el = document.querySelector('.dsp-cm-math-block .katex')
      const family = getComputedStyle(el).fontFamily
      await document.fonts.load('16px KaTeX_Main').catch(() => [])
      const fonts = await document.fonts.load('16px KaTeX_Main')
      return { family, count: fonts.length }
    })
    assert.ok(fontLoaded.family.includes('KaTeX_Main'), `公式使用 KaTeX_Main 字体：${fontLoaded.family}`)
    assert.ok(fontLoaded.count > 0, 'KaTeX woff2 字体从插件资产路由真实加载成功')
    await page.locator('.dsp-cm-math-block').click()
    await page.waitForTimeout(250)
    assert.ok((await page.locator('.cm-content').innerText()).includes('$$'), '点击块级公式展开 $$ 源码')
    await clickFirstParagraph()
    await page.waitForSelector('.dsp-cm-math-block', { timeout: 5000 })

    // 6h-2. 块级 widget 的竖直留白必须计入高度树：表格、代码块、可视化块、公式块下方的 DOM 行顶要与 lineBlockAt.top 一致，
    // 否则按高度查行会把点击算到下一行。
    await page.waitForTimeout(200)
    const layoutRows = await page.evaluate(() => {
      const content = document.querySelector('.cm-content')
      const view = content.cmTile.root.view
      const doc = view.state.doc
      const base = content.getBoundingClientRect().top + view.viewState.paddingTop
      const rows = []
      for (const el of content.querySelectorAll('.cm-line')) {
        const n = doc.lineAt(view.posAtDOM(el, 0)).number
        const r = el.getBoundingClientRect()
        const b = view.lineBlockAt(doc.line(n).from)
        rows.push({ n, diff: Math.round((r.top - base - b.top) * 10) / 10 })
      }
      return rows
    })
    assert.ok(layoutRows.length > 0, '至少有渲染的文本行可供对照')
    const misaligned = layoutRows.filter(r => Math.abs(r.diff) > 1)
    assert.deepEqual(misaligned, [], `DOM 行顶应与高度树行块顶一致，偏差行: ${JSON.stringify(misaligned.slice(0, 6))}`)

    const formulaLine = page.locator('.cm-line', { hasText: '行内公式' }).first()
    const formulaLineNo = await formulaLine.evaluate(el => {
      const view = document.querySelector('.cm-content').cmTile.root.view
      return view.state.doc.lineAt(view.posAtDOM(el, 0)).number
    })
    await formulaLine.click({ position: { x: 4, y: 8 } })
    await page.waitForTimeout(150)
    const clickedLineNo = await page.evaluate(() => {
      const view = document.querySelector('.cm-content').cmTile.root.view
      return view.state.doc.lineAt(view.state.selection.main.anchor).number
    })
    assert.equal(clickedLineNo, formulaLineNo, `点击表格与公式块下方的行应落在该行，实际落在第 ${clickedLineNo} 行`)
    await clickFirstParagraph()

    // 6i. 块内有批注时保持源码展开：给代码块一行预置文字批注并触发同步，代码块不收回卡片。
    const modelState = (await service.state({ sessionId: 'e2e-session' })).drafts.find(d => d.id === draft.id)
    await tools[1].execute({ ref: draft.id }, execFor)
    await tools[2].execute({ ref: draft.id, content: modelState.content + '\n\n批注专用代码块引文\n\n```txt\ninsideCommentFenceWord\n```\n' }, execFor)
    await page.waitForTimeout(1600)
    const createdComment = await service.addComment({ sessionId: 'e2e-session' }, {
      draftId: draft.id, quote: 'insideCommentFenceWord', before: '', after: '', body: '代码块内部批注测试',
    })
    assert.ok(createdComment, '后端批注创建成功')
    await clickFirstParagraph()
    const markedEl = page.locator('[data-comment-ids].dsp-mark', { hasText: 'insideCommentFenceWord' })
    await markedEl.waitFor({ timeout: 6000 })
    const rectCount = await markedEl.evaluate(el => Array.from(el.getClientRects()).filter(r => r.width > 0).length)
    assert.ok(rectCount > 0, '批注区间在源码展开时可见且有非零矩形')

    assert.deepEqual(runtimeErrors, [], '整个交互过程中无未捕获的浏览器运行时异常')
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (server) await new Promise(r => server.close(() => r()))
    await rm(tmpRoot, { recursive: true, force: true })
    await rm(reactEntry, { force: true })
  }
})
