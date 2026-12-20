window.__ModuleLoader__.load({
  id: '@local/dsh-discussion-plan',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState, useSyncExternalStore } = React
    const h = React.createElement

    const TAB_KIND = 'discussion-plan'
    const SECTION_ID = 'discussion-plan.drafts'
    const POLL_MS = 900
    const HIGHLIGHT = 'dsp-comments'
    const HIGHLIGHT_FOCUS = 'dsp-comments-focus'

    /* ------------------------------------------------------------------ icons */

    const ICON_PATHS = {
      chat: [
        'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.3c-.7.55-1.8.05-1.8-.85V5.5z',
        'M8 8h8M8 11.5h5',
      ],
      check: ['M5 12.5l4.3 4.3L19 7'],
      warning: ['M12 4l8.5 15h-17L12 4z', 'M12 10v4M12 17h.01'],
      refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 5v6h-6'],
      chevron: ['M6 9l6 6 6-6'],
    }

    function Icon({ name, size = 16 }) {
      const paths = ICON_PATHS[name] ?? ICON_PATHS.chat
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        style: { display: 'block', flex: '0 0 auto' },
      }, paths.map((d, i) => h('path', { key: i, d })))
    }

    /* --------------------------------------------------------------- markdown */

    function parseInline(text) {
      const input = String(text ?? '')
      const nodes = []
      let buffer = ''
      let i = 0
      const flush = () => {
        if (buffer !== '') {
          nodes.push({ type: 'text', text: buffer })
          buffer = ''
        }
      }
      while (i < input.length) {
        const ch = input[i]
        if (ch === '\\' && i + 1 < input.length && /[\\`*_{}\[\]()#+\-.!~]/.test(input[i + 1])) {
          buffer += input[i + 1]
          i += 2
          continue
        }
        if (ch === '`') {
          const end = input.indexOf('`', i + 1)
          if (end > i + 1) {
            flush()
            nodes.push({ type: 'code', text: input.slice(i + 1, end) })
            i = end + 1
            continue
          }
        }
        if (input.startsWith('**', i) || input.startsWith('__', i)) {
          const mark = input.slice(i, i + 2)
          const end = input.indexOf(mark, i + 2)
          if (end > i + 2) {
            flush()
            nodes.push({ type: 'strong', children: parseInline(input.slice(i + 2, end)) })
            i = end + 2
            continue
          }
        }
        if (input.startsWith('~~', i)) {
          const end = input.indexOf('~~', i + 2)
          if (end > i + 2) {
            flush()
            nodes.push({ type: 'strike', children: parseInline(input.slice(i + 2, end)) })
            i = end + 2
            continue
          }
        }
        if ((ch === '*' || ch === '_') && input[i + 1] !== undefined && input[i + 1] !== ' ' && input[i + 1] !== ch) {
          const end = input.indexOf(ch, i + 1)
          if (end > i + 1) {
            flush()
            nodes.push({ type: 'em', children: parseInline(input.slice(i + 1, end)) })
            i = end + 1
            continue
          }
        }
        if (ch === '[') {
          const match = input.slice(i).match(/^\[([^\]]+)\]\(([^)\s]+)\)/)
          if (match) {
            flush()
            nodes.push({ type: 'link', text: match[1], href: match[2] })
            i += match[0].length
            continue
          }
        }
        buffer += ch
        i++
      }
      flush()
      return nodes
    }

    function parseBlocks(source) {
      const text = String(source ?? '').replace(/\r\n?/g, '\n')
      const lines = text.split('\n')
      const blocks = []
      const blank = line => line.trim() === ''
      const isFenceLine = line => /^\s{0,3}(```+|~~~+)/.test(line)
      let i = 0
      while (i < lines.length) {
        const line = lines[i]
        if (blank(line)) {
          i++
          continue
        }
        const fence = line.match(/^\s{0,3}(```+|~~~+)\s*([\w+-]*)\s*$/)
        if (fence) {
          const marker = fence[1][0]
          const close = new RegExp('^\\s{0,3}' + marker + '{3,}\\s*$')
          i++
          const code = []
          while (i < lines.length && !close.test(lines[i])) {
            code.push(lines[i])
            i++
          }
          if (i < lines.length) i++
          blocks.push({ type: 'code', lang: fence[2] ?? '', text: code.join('\n') })
          continue
        }
        const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/)
        if (heading) {
          blocks.push({ type: 'heading', level: Math.min(heading[1].length, 6), text: heading[2] })
          i++
          continue
        }
        if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
          blocks.push({ type: 'hr' })
          i++
          continue
        }
        if (/^\s{0,3}>\s?/.test(line)) {
          const quote = []
          while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
            quote.push(lines[i].replace(/^\s{0,3}>\s?/, ''))
            i++
          }
          blocks.push({ type: 'quote', blocks: parseBlocks(quote.join('\n')) })
          continue
        }
        const listItem = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
        if (listItem) {
          const ordered = /\d/.test(listItem[2])
          const items = []
          while (i < lines.length) {
            const match = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
            if (!match) {
              if (items.length > 0 && !blank(lines[i]) && /^\s{2,}\S/.test(lines[i])) {
                items[items.length - 1].text += '\n' + lines[i].trim()
                i++
                continue
              }
              break
            }
            if (/\d/.test(match[2]) !== ordered) break
            let itemText = match[3]
            let task = null
            const taskMatch = itemText.match(/^\[([ xX])\]\s+(.*)$/)
            if (taskMatch) {
              task = taskMatch[1].toLowerCase() === 'x'
              itemText = taskMatch[2]
            }
            items.push({ task, text: itemText })
            i++
          }
          blocks.push({ type: 'list', ordered, items })
          continue
        }
        if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
          const splitRow = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
          const header = splitRow(line)
          i += 2
          const rows = []
          while (i < lines.length && !blank(lines[i]) && lines[i].includes('|')) {
            rows.push(splitRow(lines[i]))
            i++
          }
          blocks.push({ type: 'table', header, rows })
          continue
        }
        const paragraph = [line]
        i++
        while (
          i < lines.length && !blank(lines[i]) && !isFenceLine(lines[i])
          && !/^\s{0,3}#{1,6}\s+/.test(lines[i])
          && !/^\s{0,3}>\s?/.test(lines[i])
          && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])
          && !/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(lines[i])
        ) {
          paragraph.push(lines[i])
          i++
        }
        blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
      }
      return blocks
    }

    function renderInline(nodes) {
      const out = []
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i]
        if (node.type === 'text') out.push(node.text)
        else if (node.type === 'code') out.push(h('code', { key: i, className: 'dsp-inline-code' }, node.text))
        else if (node.type === 'strong') out.push(h('strong', { key: i }, renderInline(node.children)))
        else if (node.type === 'em') out.push(h('em', { key: i }, renderInline(node.children)))
        else if (node.type === 'strike') out.push(h('del', { key: i }, renderInline(node.children)))
        else if (node.type === 'link') {
          if (/^(https?:|mailto:)/i.test(node.href)) {
            out.push(h('a', { key: i, href: node.href, target: '_blank', rel: 'noreferrer noopener' }, node.text))
          } else {
            out.push(h(React.Fragment, { key: i }, node.text, '（' + node.href + '）'))
          }
        }
      }
      return out
    }

    function renderBlocks(blocks) {
      return blocks.map((block, key) => {
        if (block.type === 'heading') {
          const tag = 'h' + Math.min(block.level, 6)
          return h(tag, { key, className: 'dsp-h' + Math.min(block.level, 6) }, renderInline(parseInline(block.text)))
        }
        if (block.type === 'paragraph') {
          return h('p', { key }, renderInline(parseInline(block.text)))
        }
        if (block.type === 'code') {
          return h('pre', { key, className: 'dsp-code', 'data-lang': block.lang || undefined }, h('code', null, block.text))
        }
        if (block.type === 'quote') {
          return h('blockquote', { key }, renderBlocks(block.blocks))
        }
        if (block.type === 'list') {
          const items = block.items.map((item, index) => {
            const children = []
            if (item.task !== null) {
              children.push(h('span', { key: 'mark', className: 'dsp-task-mark', 'aria-hidden': true }, item.task ? '☑' : '☐'))
            }
            children.push(h(React.Fragment, { key: 'text' }, renderInline(parseInline(item.text))))
            return h('li', { key: index, className: item.task !== null ? 'dsp-task' : undefined }, children)
          })
          return h(block.ordered ? 'ol' : 'ul', { key }, items)
        }
        if (block.type === 'table') {
          return h('div', { key, className: 'dsp-table-wrap' },
            h('table', null,
              h('thead', null, h('tr', null, block.header.map((cell, index) => h('th', { key: index }, renderInline(parseInline(cell)))))),
              block.rows.length > 0 ? h('tbody', null, block.rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((cell, cellIndex) => h('td', { key: cellIndex }, renderInline(parseInline(cell))))))) : null,
            ),
          )
        }
        if (block.type === 'hr') return h('hr', { key })
        return null
      })
    }

    /* ---------------------------------------------------------------- anchors */

    function locateQuote(text, comment) {
      const quote = typeof comment?.quote === 'string' ? comment.quote : ''
      if (quote === '' || typeof text !== 'string') return null
      const before = typeof comment.before === 'string' ? comment.before : ''
      const after = typeof comment.after === 'string' ? comment.after : ''
      let best = null
      let bestScore = -1
      let secondScore = -1
      let count = 0
      let from = 0
      for (;;) {
        const pos = text.indexOf(quote, from)
        if (pos === -1) break
        count++
        let score = 0
        if (before !== '') {
          let n = 0
          while (n < before.length && pos - n - 1 >= 0 && text[pos - n - 1] === before[before.length - n - 1]) n++
          score += n
        }
        if (after !== '') {
          let n = 0
          while (n < after.length && pos + quote.length + n < text.length && text[pos + quote.length + n] === after[n]) n++
          score += n
        }
        if (score > bestScore) {
          secondScore = bestScore
          bestScore = score
          best = { start: pos, end: pos + quote.length }
        } else if (score > secondScore) {
          secondScore = score
        }
        from = pos + 1
      }
      if (best === null) return null
      // 同一句话出现多次时，前后文必须能把它唯一地区分出来；否则宁可不标位置。
      if (count > 1 && (bestScore === 0 || bestScore === secondScore)) return null
      return best
    }

    function rangeFromOffsets(root, start, end) {
      if (typeof document === 'undefined' || !root) return null
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let pos = 0
      let startSet = false
      let node
      while ((node = walker.nextNode())) {
        const next = pos + node.data.length
        if (!startSet && start >= pos && start <= next) {
          range.setStart(node, start - pos)
          startSet = true
        }
        if (startSet && end >= pos && end <= next) {
          range.setEnd(node, end - pos)
          return range
        }
        pos = next
      }
      return null
    }

    /* ------------------------------------------------------------------- http */

    async function request(path, body) {
      const target = new URL('discussion/' + path, document.baseURI)
      const response = await fetch(target.toString(), body === undefined
        ? { headers: { accept: 'application/json' } }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok || payload === null || payload.ok !== true) {
        throw new Error(payload?.error?.message ?? `讨论区请求失败（${response.status}）。`)
      }
      return payload.value
    }

    /* -------------------------------------------------------------------- hub */

    function createHub(ctx) {
      let mounted = undefined
      let entry = null
      let disposed = false
      let attached = false
      let unsubscribeMounted = null
      let timer = null
      const listeners = new Set()
      const EMPTY = { status: 'idle', state: null, error: null }

      const notify = () => {
        for (const listener of Array.from(listeners)) {
          try { listener() } catch { /* 单个订阅者异常不影响其他视图 */ }
        }
      }
      const subscribe = listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
      const getSnapshot = sessionId => (entry !== null && entry.sessionId === sessionId ? entry.snapshot : EMPTY)
      const sidebar = () => (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined)

      function openDraft(draftId) {
        const service = sidebar()
        if (!service || typeof service.openTab !== 'function') return false
        try {
          service.openTab(TAB_KIND, { params: { draftId } })
          return true
        } catch {
          return false
        }
      }

      function applyState(target, data) {
        if (target === null || target !== entry || mounted !== target.sessionId) return
        // 轮询 GET 可能比后发出的 POST 更晚返回；旧快照不能把状态回退。
        if (target.state !== null && data.seq < target.state.seq) return
        target.state = data
        target.error = null
        target.snapshot = { status: 'ready', state: data, error: null }
        const event = data.autoOpen
        if (event && typeof event.seq === 'number' && event.seq > target.processedSeq && typeof event.draftId === 'string') {
          // 失败时不前移游标，下一次轮询会重试；成功后向 Host 确认，避免刷新页面再次弹出。
          if (openDraft(event.draftId)) {
            target.processedSeq = event.seq
            void request('ack', { sessionId: target.sessionId, seq: event.seq })
              .then(next => applyState(target, next))
              .catch(() => {})
          }
        }
        notify()
      }

      function setMounted(next) {
        const sid = typeof next === 'string' && next !== '' ? next : undefined
        if (sid === mounted) return
        mounted = sid
        if (sid === undefined) {
          entry = null
          notify()
          return
        }
        entry = {
          sessionId: sid, status: 'loading', state: null, error: null,
          snapshot: { status: 'loading', state: null, error: null }, inFlight: false, processedSeq: 0,
        }
        notify()
        void refresh()
      }

      function syncMounted() {
        const service = sidebar()
        if (!service?.mounted || typeof service.mounted.getSnapshot !== 'function') return
        if (!attached) {
          attached = true
          try {
            if (typeof service.mounted.subscribe === 'function') {
              unsubscribeMounted = service.mounted.subscribe(() => setMounted(service.mounted.getSnapshot()))
            }
          } catch {
            unsubscribeMounted = null
          }
        }
        setMounted(service.mounted.getSnapshot())
      }

      async function refresh() {
        if (disposed) return
        const target = entry
        if (target === null || target.inFlight) return
        target.inFlight = true
        try {
          const data = await request('state?sessionId=' + encodeURIComponent(target.sessionId))
          applyState(target, data)
        } catch (error) {
          if (entry === target && mounted === target.sessionId) {
            target.error = error instanceof Error ? error.message : String(error)
            target.snapshot = {
              status: target.state === null ? 'error' : 'ready',
              state: target.state,
              error: target.error,
            }
            notify()
          }
        } finally {
          target.inFlight = false
        }
      }

      function onVisibility() {
        if (disposed) return
        if (document.visibilityState !== 'hidden') {
          syncMounted()
          void refresh()
        }
      }

      function tick() {
        if (disposed) return
        syncMounted()
        if (mounted === undefined) return
        if (document.visibilityState === 'hidden') return
        void refresh()
      }

      function start() {
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        syncMounted()
        timer = setInterval(tick, POLL_MS)
      }

      function dispose() {
        disposed = true
        if (timer !== null) clearInterval(timer)
        timer = null
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        try { if (typeof unsubscribeMounted === 'function') unsubscribeMounted() } catch { /* ignore */ }
        unsubscribeMounted = null
        listeners.clear()
      }

      async function addComment(sessionId, payload) {
        const value = await request('comment', { sessionId, ...payload })
        if (entry !== null && entry.sessionId === sessionId) applyState(entry, value.state)
        return value.comment
      }

      async function touch(sessionId, draftId) {
        const state = await request('touch', { sessionId, draftId })
        if (entry !== null && entry.sessionId === sessionId) applyState(entry, state)
      }

      return { start, dispose, subscribe, getSnapshot, refresh, addComment, touch, openDraftInSidebar: openDraft }
    }

    /* ------------------------------------------------------------------- style */

    const CSS_TEXT = `
.dsp-root { display:flex; flex-direction:column; height:100%; min-height:100%; overflow-y:auto; box-sizing:border-box; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font-family:inherit; font-size:13px; line-height:1.5; }
.dsp-root *, .dsp-panel-list * { box-sizing:border-box; }
.dsp-head { position:sticky; top:0; z-index:3; display:flex; flex-direction:column; gap:9px; padding:12px 16px 10px; background:var(--dsw-alias-bg-base); border-bottom:1px solid var(--dsw-alias-border-l1); }
.dsp-head-top { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; }
.dsp-title-wrap { display:flex; align-items:center; gap:8px; min-width:0; color:var(--dsw-alias-label-primary); }
.dsp-title-text { min-width:0; }
.dsp-title { font-size:15px; font-weight:600; line-height:1.3; letter-spacing:.01em; }
.dsp-workspace { margin-top:2px; font-size:11.5px; color:var(--dsw-alias-label-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:220px; }
.dsp-id-btn { flex:0 0 auto; padding:3px 8px; border-radius:999px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); font-family:ui-monospace, SFMono-Regular, Consolas, monospace; font-size:11px; cursor:pointer; }
.dsp-id-btn:hover { color:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-border-l2); }
.dsp-select { width:100%; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); padding:7px 10px; font:inherit; font-size:12.5px; outline:none; cursor:pointer; }
.dsp-select:focus-visible { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.dsp-content-wrap { padding:14px 16px 4px; }
.dsp-content { color:var(--dsw-alias-label-primary); font-size:13.5px; line-height:1.7; overflow-wrap:anywhere; word-break:break-word; }
.dsp-content > :first-child { margin-top:0; }
.dsp-content h1, .dsp-content h2, .dsp-content h3, .dsp-content h4, .dsp-content h5, .dsp-content h6 { margin:1.05em 0 .45em; line-height:1.35; font-weight:650; }
.dsp-content h1 { font-size:19px; }
.dsp-content h2 { font-size:16.5px; }
.dsp-content h3 { font-size:14.5px; }
.dsp-content h4, .dsp-content h5, .dsp-content h6 { font-size:13.5px; }
.dsp-content p { margin:0 0 .75em; white-space:pre-wrap; }
.dsp-content ul, .dsp-content ol { margin:0 0 .8em; padding-left:1.35em; }
.dsp-content li { margin:.2em 0; }
.dsp-content li.dsp-task { list-style:none; margin-left:-1.1em; }
.dsp-task-mark { display:inline-block; width:1.25em; color:var(--dsw-alias-label-secondary); }
.dsp-code { margin:0 0 .9em; padding:10px 12px; border-radius:10px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); overflow-x:auto; font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:12px; line-height:1.55; white-space:pre; tab-size:2; }
.dsp-content code.dsp-inline-code { padding:1px 5px; border-radius:5px; background:var(--dsw-alias-bg-layer-2); font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:.92em; }
.dsp-content blockquote { margin:0 0 .85em; padding:2px 0 2px 12px; border-left:3px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); }
.dsp-content blockquote > :last-child { margin-bottom:0; }
.dsp-content a { color:var(--dsw-alias-brand-primary); text-decoration:underline; text-underline-offset:2px; }
.dsp-content hr { border:0; border-top:1px solid var(--dsw-alias-border-l1); margin:1.1em 0; }
.dsp-table-wrap { margin:0 0 .9em; overflow-x:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; }
.dsp-content table { border-collapse:collapse; width:100%; font-size:12.5px; }
.dsp-content th, .dsp-content td { padding:6px 9px; text-align:left; vertical-align:top; border-bottom:1px solid var(--dsw-alias-border-l1); }
.dsp-content th { background:var(--dsw-alias-bg-layer-1); font-weight:600; }
.dsp-content tr:last-child td { border-bottom:0; }
.dsp-dock { position:sticky; bottom:0; z-index:4; padding:10px 14px 12px; background:var(--dsw-alias-bg-base); border-top:1px solid var(--dsw-alias-border-l1); }
.dsp-selbar { margin:0; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px 6px 12px; border-radius:12px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); }
.dsp-selinfo { color:var(--dsw-alias-label-secondary); font-size:12px; }
.dsp-composer { margin:0; padding:10px; border-radius:14px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l2); display:flex; flex-direction:column; gap:8px; }
.dsp-btn { display:inline-flex; align-items:center; justify-content:center; gap:5px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border-radius:9px; padding:5px 11px; font:inherit; font-size:12px; line-height:1.4; cursor:pointer; white-space:nowrap; transition:background .12s ease, border-color .12s ease; }
.dsp-btn:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
.dsp-btn:disabled { opacity:.5; cursor:default; }
.dsp-btn-accent { color:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-1); font-weight:550; }
.dsp-btn-accent:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)); }
.dsp-btn:focus-visible, .dsp-linkbtn:focus-visible, .dsp-id-btn:focus-visible, .dsp-resolved-toggle:focus-visible, .dsp-panel-body:focus-visible, .dsp-panel-more:focus-visible, .dsp-select:focus-visible, .dsp-textarea:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.dsp-textarea { width:100%; min-height:72px; max-height:220px; resize:vertical; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); padding:8px 10px; font:inherit; font-size:13px; line-height:1.55; outline:none; }
.dsp-textarea:focus { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.dsp-composer-actions { display:flex; justify-content:flex-end; gap:6px; }
.dsp-quote { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; padding-left:8px; border-left:3px solid var(--dsw-alias-border-l2); white-space:pre-wrap; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:4; overflow:hidden; }
.dsp-error-text { color:var(--dsw-alias-state-error-primary); font-size:12px; line-height:1.5; }
.dsp-comments { padding:8px 16px 96px; display:flex; flex-direction:column; gap:9px; }
.dsp-section-head { display:flex; align-items:center; gap:6px; margin-top:6px; font-size:12.5px; font-weight:600; color:var(--dsw-alias-label-primary); }
.dsp-count { color:var(--dsw-alias-label-secondary); font-weight:500; font-size:12px; font-variant-numeric:tabular-nums; }
.dsp-no-comments { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.65; padding:2px 0 4px; }
.dsp-card { display:flex; flex-direction:column; gap:7px; padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); }
.dsp-card-resolved { background:var(--dsw-alias-bg-layer-2); }
.dsp-comment-body { color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.dsp-card-resolved .dsp-comment-body { color:var(--dsw-alias-label-secondary); }
.dsp-note { display:flex; flex-direction:column; gap:2px; padding:7px 9px; border-radius:9px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; overflow-wrap:anywhere; }
.dsp-note-label { font-size:11px; opacity:.8; }
.dsp-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; color:var(--dsw-alias-label-secondary); font-size:11.5px; }
.dsp-linkbtn { border:0; background:none; padding:0; color:var(--dsw-alias-brand-primary); font:inherit; font-size:11.5px; cursor:pointer; }
.dsp-linkbtn:hover { text-decoration:underline; }
.dsp-stale { color:var(--dsw-alias-state-warn-primary); }
.dsp-resolved { display:flex; flex-direction:column; gap:8px; margin-top:2px; }
.dsp-resolved-toggle { align-self:flex-start; display:inline-flex; align-items:center; gap:5px; border:0; background:none; padding:2px 0; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
.dsp-resolved-toggle:hover { color:var(--dsw-alias-label-primary); }
.dsp-chevron { display:inline-flex; transition:transform .12s ease; }
.dsp-chevron-open { transform:rotate(180deg); }
.dsp-state { display:flex; flex-direction:column; align-items:center; gap:10px; padding:36px 22px; text-align:center; color:var(--dsw-alias-label-secondary); font-size:12.5px; line-height:1.7; }
.dsp-empty-icon { display:inline-flex; align-items:center; justify-content:center; width:44px; height:44px; border-radius:15px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-brand-primary); }
.dsp-empty-title { color:var(--dsw-alias-label-primary); font-size:13.5px; font-weight:550; }
.dsp-warn { margin:8px 16px 0; padding:7px 10px; border-radius:10px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-state-warn-primary); font-size:12px; }
.dsp-sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
.dsp-panel-list { display:flex; flex-direction:column; min-width:0; color:var(--dsw-alias-label-primary); }
.dsp-panel-row { display:flex; align-items:center; gap:8px; min-width:0; min-height:28px; }
.dsp-panel-body { flex:1 1 auto; min-width:0; display:flex; align-items:center; gap:8px; height:28px; padding:0; margin:0; border:0; background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; appearance:none; }
.dsp-panel-icon { display:inline-flex; align-items:center; flex:none; color:var(--dsw-alias-label-secondary); }
.dsp-panel-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; color:var(--dsw-alias-label-primary); }
.dsp-panel-body:hover .dsp-panel-title { color:var(--dsw-alias-brand-primary); }
.dsp-panel-trailing { flex:none; padding-right:4px; color:var(--dsw-alias-label-secondary); font-size:11.5px; font-variant-numeric:tabular-nums; }
.dsp-panel-more { align-self:flex-start; border:0; background:none; margin:0; padding:4px 0 4px 24px; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; border-radius:6px; }
.dsp-panel-more:hover { color:var(--dsw-alias-label-primary); }
::highlight(dsp-comments) { background-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
::highlight(dsp-comments-focus) { background-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 36%, transparent); }
@media (prefers-reduced-motion: reduce) { .dsp-chevron, .dsp-btn { transition:none; } }
`

    function StyleTag() {
      return h('style', { 'data-dsp-style': '' }, CSS_TEXT)
    }

    /* --------------------------------------------------------------- utilities */

    function formatTime(ms) {
      if (typeof ms !== 'number' || ms <= 0) return ''
      try {
        return new Date(ms).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      } catch {
        return ''
      }
    }

    function openCount(draft) {
      return draft.comments.reduce((n, c) => n + (c.resolvedAt === null ? 1 : 0), 0)
    }

    function clearHighlight(name) {
      try {
        if (typeof CSS !== 'undefined' && CSS.highlights && typeof CSS.highlights.delete === 'function') CSS.highlights.delete(name)
      } catch { /* ignore */ }
    }

    function setHighlight(name, ranges) {
      try {
        if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') return false
        if (ranges.length === 0) CSS.highlights.delete(name)
        else CSS.highlights.set(name, new Highlight(...ranges))
        return true
      } catch {
        return false
      }
    }

    function CommentCard({ comment, resolved, stale, onLocate }) {
      const meta = []
      meta.push(h('span', { key: 'time' }, formatTime(comment.createdAt)))
      if (stale) meta.push(h('span', { key: 'stale', className: 'dsp-stale' }, '原文已变更'))
      else meta.push(h('button', { key: 'locate', type: 'button', className: 'dsp-linkbtn', onClick: onLocate }, '定位原文'))
      return h('div', { className: 'dsp-card' + (resolved ? ' dsp-card-resolved' : '') },
        h('div', { className: 'dsp-quote' }, comment.quote),
        h('div', { className: 'dsp-comment-body' }, comment.body),
        resolved && typeof comment.note === 'string' && comment.note !== ''
          ? h('div', { className: 'dsp-note' }, h('span', { className: 'dsp-note-label' }, '处理说明'), h('span', null, comment.note))
          : null,
        h('div', { className: 'dsp-meta' }, meta),
      )
    }

    /* ---------------------------------------------------------------- plugin */

    return {
      inject: ['slots'],
      __internal: { parseBlocks, parseInline, locateQuote, formatTime },
      apply(ctx) {
        const hub = createHub(ctx)
        ctx.effect(() => {
          hub.start()
          return () => hub.dispose()
        }, 'discussion-plan: client hub')

        function useHubEntry(sessionId) {
          const subscribe = useCallback(listener => hub.subscribe(listener), [])
          const snapshot = useCallback(() => hub.getSnapshot(sessionId), [sessionId])
          return useSyncExternalStore(subscribe, snapshot, snapshot)
        }

        /* ---------- 右上角会话面板：当前会话涉及的草稿 ---------- */

        function SessionDraftsSection({ sessionId, dismissOverlay }) {
          const entry = useHubEntry(sessionId)
          const [expanded, setExpanded] = useState(false)
          const state = entry.state
          if (state === null) return null
          const byId = new Map(state.drafts.map(draft => [draft.id, draft]))
          const list = (state.sessionDraftIds ?? []).map(id => byId.get(id)).filter(Boolean)
          if (list.length === 0) return null
          const shown = expanded ? list : list.slice(0, 5)
          return h(React.Fragment, null,
            h(StyleTag),
            h('div', { className: 'dsp-panel-list' },
              shown.map(draft => {
                const count = openCount(draft)
                return h('div', { key: draft.id, className: 'dsp-panel-row', 'data-session-panel-row': '' },
                  h('button', {
                    type: 'button', className: 'dsp-panel-body', 'data-row-part': 'body',
                    title: `打开讨论草稿《${draft.title}》`,
                    onClick: () => {
                      hub.openDraftInSidebar(draft.id)
                      if (typeof dismissOverlay === 'function') dismissOverlay()
                    },
                  },
                  h('span', { className: 'dsp-panel-icon', 'data-row-part': 'icon', 'aria-hidden': true }, h(Icon, { name: 'chat', size: 16 })),
                  h('span', { className: 'dsp-panel-title', 'data-row-part': 'content' }, draft.title),
                  ),
                  count > 0 ? h('span', { className: 'dsp-panel-trailing', 'data-row-part': 'trailing', title: `${count} 条未解决批注` }, count) : null,
                )
              }),
              list.length > 5
                ? h('button', { type: 'button', className: 'dsp-panel-more', onClick: () => setExpanded(value => !value) },
                  expanded ? '收起' : `展开其余 ${list.length - 5} 份`)
                : null,
            ),
          )
        }

        function SessionDraftsCount({ sessionId }) {
          const entry = useHubEntry(sessionId)
          const count = entry.state ? (entry.state.sessionDraftIds?.length ?? 0) : 0
          return count > 0 ? h('span', { className: 'dsp-count' }, String(count)) : null
        }

        /* ---------- 右侧边栏：讨论区标签 ---------- */

        function TabBody(props) {
          const sessionId = props.sessionId
          const info = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null
          const entry = useHubEntry(sessionId)
          const state = entry.state
          const nav = info?.tab?.navigation ?? null
          const navRevision = nav?.revision ?? 0
          const paramDraftId = nav?.params && typeof nav.params.draftId === 'string' ? nav.params.draftId : null
          const visible = info?.tab?.visible !== false

          const [selectedId, setSelectedId] = useState(null)
          const [showResolved, setShowResolved] = useState(false)
          const [selection, setSelection] = useState(null)
          const [composerOpen, setComposerOpen] = useState(false)
          const [commentBody, setCommentBody] = useState('')
          const [saving, setSaving] = useState(false)
          const [saveError, setSaveError] = useState('')
          const [copied, setCopied] = useState(false)
          const [plainText, setPlainText] = useState('')
          const contentRef = useRef(null)
          const rootRef = useRef(null)
          const lastTouchedRef = useRef('')
          const copyTimerRef = useRef(null)
          const focusTimerRef = useRef(null)

          useEffect(() => {
            if (paramDraftId) setSelectedId(paramDraftId)
          }, [navRevision, paramDraftId])

          const drafts = state ? state.drafts : []
          const hasSelected = selectedId !== null && drafts.some(draft => draft.id === selectedId)
          let fallbackId = null
          if (state) {
            for (const id of state.sessionDraftIds ?? []) {
              if (drafts.some(draft => draft.id === id)) {
                fallbackId = id
                break
              }
            }
            if (fallbackId === null && drafts.length > 0) {
              const newest = drafts.reduce((best, item) => ((item.updatedAt ?? 0) > (best.updatedAt ?? 0) ? item : best), drafts[0])
              fallbackId = newest.id
            }
          }
          const effectiveId = hasSelected ? selectedId : fallbackId
          const draft = effectiveId === null ? null : drafts.find(item => item.id === effectiveId) ?? null
          const contentKey = draft ? `${draft.id}|${draft.content}` : ''
          const openComments = draft ? draft.comments.filter(comment => comment.resolvedAt === null) : []
          const resolvedComments = draft ? draft.comments.filter(comment => comment.resolvedAt !== null) : []
          const signature = draft
            ? `${draft.id}|${draft.content}|${draft.comments.map(c => `${c.id}:${c.resolvedAt === null ? 'o' : 'r'}:${c.note ?? ''}`).join(',')}`
            : ''

          // 选中的草稿如果不是本会话最近涉及的一份，把它记入本会话。
          useEffect(() => {
            if (!visible || state === null || effectiveId === null || draft === null) return
            const key = `${sessionId}:${effectiveId}`
            if (lastTouchedRef.current === key) return
            lastTouchedRef.current = key
            hub.touch(sessionId, effectiveId).catch(() => { lastTouchedRef.current = '' })
          }, [visible, sessionId, effectiveId, state?.seq, draft?.id])

          // 切换草稿时清空临时选区与折叠状态。
          useEffect(() => {
            setSelection(null)
            setComposerOpen(false)
            setCommentBody('')
            setSaveError('')
            setShowResolved(false)
            setPlainText('')
            if (rootRef.current) rootRef.current.scrollTop = 0
          }, [effectiveId])

          // 正文被模型改写后，旧选区不能再当作原文锚点：未在编辑批注时直接清掉，编辑中则保留提示。
          useEffect(() => {
            if (selection === null) return
            if (selection.draftId !== effectiveId || selection.contentKey !== contentKey) {
              if (!composerOpen) setSelection(null)
            }
          }, [contentKey, effectiveId, composerOpen, selection])

          // 未解决批注高亮与纯文本快照。
          useEffect(() => {
            if (!visible || draft === null) {
              clearHighlight(HIGHLIGHT)
              clearHighlight(HIGHLIGHT_FOCUS)
              return undefined
            }
            const root = contentRef.current
            if (!root) return undefined
            const text = root.textContent ?? ''
            const ranges = []
            for (const comment of openComments) {
              const pos = locateQuote(text, comment)
              if (!pos) continue
              const range = rangeFromOffsets(root, pos.start, pos.end)
              if (range) ranges.push(range)
            }
            setHighlight(HIGHLIGHT, ranges)
            setPlainText(text)
            return () => {
              clearHighlight(HIGHLIGHT)
              clearHighlight(HIGHLIGHT_FOCUS)
            }
          }, [signature, visible, showResolved])

          useEffect(() => () => {
            if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
            if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current)
            clearHighlight(HIGHLIGHT)
            clearHighlight(HIGHLIGHT_FOCUS)
          }, [])

          function selectDraft(id) {
            setSelectedId(id)
            lastTouchedRef.current = ''
          }

          function copyId() {
            if (!draft) return
            try {
              const writing = navigator.clipboard?.writeText?.(draft.id)
              if (writing && typeof writing.catch === 'function') writing.catch(() => {})
            } catch { /* 剪贴板不可用时仍显示 id 供手动复制 */ }
            setCopied(true)
            if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
            copyTimerRef.current = setTimeout(() => setCopied(false), 1500)
          }

          function captureSelection() {
            if (composerOpen || draft === null) return
            const root = contentRef.current
            if (!root) return
            const sel = window.getSelection()
            if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
              setSelection(null)
              return
            }
            const range = sel.getRangeAt(0)
            if (!root.contains(range.commonAncestorContainer)) return
            const raw = range.toString()
            if (raw.trim() === '') return
            try {
              const pre = document.createRange()
              pre.selectNodeContents(root)
              pre.setEnd(range.startContainer, range.startOffset)
              const plain = root.textContent ?? ''
              const rawStart = pre.toString().length
              const lead = raw.length - raw.trimStart().length
              const quote = raw.trim()
              const start = rawStart + lead
              setSelection({
                draftId: draft.id,
                contentKey,
                quote,
                before: plain.slice(Math.max(0, start - 32), start),
                after: plain.slice(start + quote.length, start + quote.length + 32),
                count: Array.from(quote).length,
              })
            } catch {
              setSelection(null)
            }
          }

          function openComposer() {
            if (!selection) return
            setSaveError('')
            setComposerOpen(true)
          }

          function closeComposer() {
            setComposerOpen(false)
            setSaveError('')
            setCommentBody('')
          }

          async function submitComment() {
            if (!draft || !selection || selection.draftId !== draft.id || saving) return
            if (selection.contentKey !== contentKey) {
              setSaveError('正文已被更新。请取消后重新选中文字再批注。')
              return
            }
            const body = commentBody.trim()
            if (body === '') {
              setSaveError('先写一点批注内容。')
              return
            }
            setSaving(true)
            setSaveError('')
            try {
              await hub.addComment(sessionId, {
                draftId: draft.id,
                quote: selection.quote,
                before: selection.before,
                after: selection.after,
                body,
              })
              setCommentBody('')
              setComposerOpen(false)
              setSelection(null)
              try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
            } catch (error) {
              setSaveError(error instanceof Error ? error.message : String(error))
            } finally {
              setSaving(false)
            }
          }

          function locateInContent(comment) {
            const root = contentRef.current
            if (!root) return
            const pos = locateQuote(root.textContent ?? '', comment)
            if (!pos) return
            const range = rangeFromOffsets(root, pos.start, pos.end)
            if (!range) return
            setHighlight(HIGHLIGHT_FOCUS, [range.cloneRange()])
            const node = range.startContainer
            const parent = node.nodeType === 3 ? node.parentElement : node
            if (parent && typeof parent.scrollIntoView === 'function') {
              parent.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }
            if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current)
            focusTimerRef.current = setTimeout(() => {
              clearHighlight(HIGHLIGHT_FOCUS)
              focusTimerRef.current = null
            }, 1400)
          }

          function renderBody() {
            if (state === null) {
              if (entry.status === 'error') {
                return h('div', { className: 'dsp-state' },
                  h('span', { className: 'dsp-empty-icon' }, h(Icon, { name: 'warning', size: 20 })),
                  h('div', { className: 'dsp-empty-title' }, '讨论区暂时读不出来'),
                  h('div', null, entry.error || '请稍后重试。'),
                  h('button', { type: 'button', className: 'dsp-btn', onClick: () => void hub.refresh() },
                    h(Icon, { name: 'refresh', size: 13 }), '重试'),
                )
              }
              return h('div', { className: 'dsp-state' }, '正在载入讨论区…')
            }
            if (draft === null) {
              return h('div', { className: 'dsp-state' },
                h('span', { className: 'dsp-empty-icon' }, h(Icon, { name: 'chat', size: 20 })),
                h('div', { className: 'dsp-empty-title' }, '这个工作区还没有讨论草稿'),
                h('div', null, '在对话里使用「讨论与计划」技能开始聊，草稿会自动出现在这里，并随每轮修改实时更新。'),
              )
            }
            return h(React.Fragment, null,
              entry.error ? h('div', { className: 'dsp-warn' }, '暂时无法刷新，稍后会自动重试。') : null,
              h('div', { className: 'dsp-content-wrap' },
                h('div', {
                  className: 'dsp-content', ref: contentRef,
                  onMouseUp: captureSelection, onKeyUp: captureSelection,
                }, renderBlocks(parseBlocks(draft.content))),
              ),
              h('div', { className: 'dsp-comments' },
                h('div', { className: 'dsp-section-head' }, h('span', null, '批注'), h('span', { className: 'dsp-count' }, String(openComments.length))),
                openComments.length === 0
                  ? h('div', { className: 'dsp-no-comments' }, '还没有未解决的批注。选中正文里的一段文字，就可以把它作为批注的引用。')
                  : openComments.map(comment => h(CommentCard, {
                    key: comment.id, comment, resolved: false,
                    stale: plainText !== '' && locateQuote(plainText, comment) === null,
                    onLocate: () => locateInContent(comment),
                  })),
                resolvedComments.length > 0 ? h('div', { className: 'dsp-resolved' },
                  h('button', {
                    type: 'button', className: 'dsp-resolved-toggle', 'aria-expanded': showResolved,
                    onClick: () => setShowResolved(value => !value),
                  },
                  h('span', { className: 'dsp-chevron' + (showResolved ? ' dsp-chevron-open' : '') }, h(Icon, { name: 'chevron', size: 13 })),
                  `已解决 ${resolvedComments.length} 条`),
                  showResolved ? resolvedComments.map(comment => h(CommentCard, {
                    key: comment.id, comment, resolved: true,
                    stale: plainText !== '' && locateQuote(plainText, comment) === null,
                    onLocate: () => locateInContent(comment),
                  })) : null,
                ) : null,
              ),
            )
          }

          function renderDock() {
            if (draft === null || selection === null || selection.draftId !== draft.id) return null
            if (!composerOpen) {
              return h('div', { className: 'dsp-dock' },
                h('div', { className: 'dsp-selbar' },
                  h('span', { className: 'dsp-selinfo' }, `已选中 ${selection.count} 字`),
                  h('button', { type: 'button', className: 'dsp-btn dsp-btn-accent', onClick: openComposer },
                    h(Icon, { name: 'chat', size: 13 }), '批注'),
                ),
              )
            }
            const outdated = selection.contentKey !== contentKey
            return h('div', { className: 'dsp-dock' },
              h('div', { className: 'dsp-composer' },
                h('div', { className: 'dsp-quote' }, selection.quote),
                h('textarea', {
                  className: 'dsp-textarea', autoFocus: true, value: commentBody,
                  placeholder: '写下你的批注…', 'aria-label': '批注内容',
                  onChange: event => setCommentBody(event.target.value),
                  onKeyDown: event => {
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      event.stopPropagation()
                      closeComposer()
                    }
                  },
                }),
                outdated
                  ? h('div', { className: 'dsp-error-text' }, '正文已被更新。请取消后重新选中文字再批注。')
                  : (saveError ? h('div', { className: 'dsp-error-text' }, saveError) : null),
                h('div', { className: 'dsp-composer-actions' },
                  h('button', { type: 'button', className: 'dsp-btn', disabled: saving, onClick: closeComposer }, outdated ? '取消并重新选择' : '取消'),
                  h('button', {
                    type: 'button', className: 'dsp-btn dsp-btn-accent',
                    disabled: saving || outdated || commentBody.trim() === '',
                    onClick: () => void submitComment(),
                  }, saving ? '保存中…' : '保存批注'),
                ),
              ),
            )
          }

          if (!sessionId) return null
          return h('div', { className: 'dsp-root', ref: rootRef },
            h(StyleTag),
            h('div', { className: 'dsp-head' },
              h('div', { className: 'dsp-head-top' },
                h('div', { className: 'dsp-title-wrap' },
                  h(Icon, { name: 'chat', size: 18 }),
                  h('div', { className: 'dsp-title-text' },
                    h('div', { className: 'dsp-title' }, '讨论区'),
                    state ? h('div', { className: 'dsp-workspace', title: state.workspace?.path ?? '' }, state.workspace?.title ?? '') : null,
                  ),
                ),
                draft ? h('button', { type: 'button', className: 'dsp-id-btn', title: '复制草稿 id', onClick: copyId }, copied ? '已复制' : draft.id) : null,
              ),
              drafts.length > 0 ? h('select', {
                className: 'dsp-select', 'aria-label': '选择讨论草稿',
                value: effectiveId ?? '', onChange: event => selectDraft(event.target.value),
              }, drafts.map(item => {
                const count = openCount(item)
                return h('option', { key: item.id, value: item.id }, `${item.title}${count > 0 ? ` · ${count} 条未解决` : ''}`)
              })) : null,
            ),
            renderBody(),
            renderDock(),
          )
        }

        /* ---------- 注册：会话面板区与右侧标签 ---------- */

        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: SECTION_ID,
          order: 150,
          label: () => '讨论草稿',
        }, SessionDraftsSection))

        ctx.slots.inject('conversation.session.panel.section.actions', () => ctx.slots.register({
          name: 'conversation.session.panel.section.actions',
          key: SECTION_ID,
        }, SessionDraftsCount))

        // 右侧边栏服务可能晚于本插件的 apply 就绪，等它们可用了再注册；服务重建时子作用域会自动重新注册。
        ctx.inject(['sidebarRightTabs', 'sidebarRight'], (scope) => {
          const tabs = scope.get('sidebarRightTabs')
          scope.effect(() => tabs.register({
            id: TAB_KIND,
            kind: TAB_KIND,
            title: () => '讨论区',
            guide: [{ id: 'discussion', order: 50, title: () => '讨论区', description: () => '当前工作区的讨论草稿与批注' }],
            keepMounted: true,
          }), 'discussion-plan: sidebar tab type')
          scope.effect(() => scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
            name: 'sidebar.right.pane.tab', key: TAB_KIND,
          }, TabBody)), 'discussion-plan: sidebar tab body')
        })
      },
    }
  },
})
