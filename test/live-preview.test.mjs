import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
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

function fakeHostContext(workspaces) {
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => workspaces, resolveByPath: async path => workspaces.find(ws => ws.path === path) }
      }
      return undefined
    },
  }
}

function pageHtml() {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Live Preview E2E</title></head>
<body style="margin:0;padding:16px;">
<div id="app" style="max-width:760px;"></div>
<script src="/react-bundle.js"></script>
<script>window.__ModuleLoader__ = { load(def) { window.__pluginDef = def; } };</script>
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
      '```visualize',
      'demo.html',
      '```',
      '',
    ].join('\n')
    const draft = await service.create({ sessionId: 'e2e-session' }, { title: 'E2E Live Preview 草稿', content: initialContent })
    const visualDir = join(ws, '.dsh', 'discussion', 'visuals', 'drafts', draft.id)
    await mkdir(visualDir, { recursive: true })
    await writeFile(join(visualDir, 'demo.html'), '<div style="padding:12px">可视化测试内容</div>', 'utf8')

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
    await page.waitForTimeout(1600)
    assert.ok((await page.locator('.cm-content').innerText()).includes('模型新增的计划段落'), '模型更新已同步进编辑器')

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

    assert.deepEqual(runtimeErrors, [], '整个交互过程中无未捕获的浏览器运行时异常')
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (server) await new Promise(r => server.close(() => r()))
    await rm(tmpRoot, { recursive: true, force: true })
    await rm(reactEntry, { force: true })
  }
})
