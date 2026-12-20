window.__ModuleLoader__.load({
  id: 'dsh-discussion-and-plan',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } = React
    const h = React.createElement

    const TAB_KIND = 'discussion-plan'
    const SECTION_ID = 'discussion-plan.drafts'
    const POLL_MS = 900
    const HIGHLIGHT_FOCUS = 'dsp-comments-focus'
    const HIGHLIGHT_EDIT = 'dsp-comments-edit'
    const MAX_QUOTE = 4000
    const MAX_BODY = 5000
    const HOVER_OPEN_MS = 200
    const HOVER_CLOSE_MS = 220
    const TOAST_MS = 5000
    const FOCUS_MS = 1800
    const LOCALE_NS = 'discussion-plan'

    /* ------------------------------------------------------------------ text */

    const TEXT = {
      'tab.title': ['讨论区', 'Discussion area'],
      'tab.guide.title': ['讨论区', 'Discussion area'],
      'tab.guide.description': ['当前工作区的讨论草稿与批注', 'Discussion drafts and annotations in the current workspace'],
      'section.drafts': ['讨论草稿', 'Discussion drafts'],

      'action.cancel': ['取消', 'Cancel'],
      'action.save': ['保存', 'Save'],
      'action.saving': ['保存中…', 'Saving…'],
      'action.retry': ['重试', 'Retry'],
      'action.edit': ['编辑', 'Edit'],
      'action.resolve': ['解决', 'Resolve'],
      'action.resolving': ['处理中…', 'Resolving…'],
      'action.locate': ['定位', 'Locate'],
      'action.undo': ['撤销', 'Undo'],
      'action.undoing': ['恢复中…', 'Restoring…'],
      'action.close': ['关闭', 'Close'],
      'action.expand': ['展开', 'Expand'],
      'action.collapse': ['收起', 'Collapse'],
      'action.clearSearch': ['清除搜索', 'Clear search'],
      'action.showAll': ['显示全部', 'Show all'],
      'action.backToDraft': ['返回正文', 'Back to draft'],
      'action.allDrafts': ['全部草稿', 'All drafts'],

      'plan.section': ['讨论草稿', 'Discussion drafts'],
      'plan.unresolvedCount': ['{count} 条未解决批注', 'Open annotations: {count}'],
      'plan.draftRef': ['讨论草稿《{title}》（id：{id}）', 'Discussion draft “{title}” (id: {id})'],
      'plan.draftRefUntitled': ['讨论草稿（id：{id}）', 'Discussion draft (id: {id})'],
      'plan.cantInsert': ['当前输入框暂时不能插入引用。', 'References cannot be inserted into this composer right now.'],
      'plan.noComposer': ['找不到当前会话的输入框，无法插入引用。', 'The composer for the current session could not be found, so the reference could not be inserted.'],
      'plan.onlyCurrentWorkspace': ['只能引用当前工作区的草稿。', 'Only drafts from the current workspace can be referenced.'],
      'plan.insertFailed': ['未能插入草稿引用。', 'The draft reference could not be inserted.'],
      'plan.workspaceCheckFailed': ['未能校验草稿所在的工作区，请稍后重试。', 'The draft’s workspace could not be verified. Please try again later.'],
      'plan.listUnavailable': ['暂时读不到草稿列表，未发送。', 'The draft list could not be loaded, so nothing was sent.'],
      'plan.needQuery': ['请在 /plan: 后面写草稿 id 或标题。', 'Type a draft id or title after /plan:'],
      'plan.notFound': ['找不到讨论草稿「{needle}」。', 'No discussion draft matches “{needle}”.'],
      'plan.ambiguous': ['有多份草稿的标题是「{needle}」，请从候选列表中选择。', 'Several drafts are titled “{needle}”. Choose one from the candidate list.'],
      'plan.dropHint': ['松手插入草稿引用', 'Release to insert the draft reference'],
      'plan.dragHintPanel': ['拖到输入框可插入这份草稿的引用', 'Drag to the composer to insert a reference to this draft'],
      'plan.dragHintTitle': ['可拖拽标题到会话输入框中引用本草稿', 'Drag the title to the session composer to reference this draft'],
      'plan.openDraftTitle': ['打开讨论草稿《{title}》', 'Open discussion draft “{title}”'],
      'plan.libraryCardHint': ['点击打开；拖到输入框可插入这份草稿的引用', 'Click to open; drag to the composer to insert a reference'],

      'visual.frameTitle': ['可视化：{path}', 'Visualisation: {path}'],
      'visual.loadFailed': ['可视化加载失败。', 'The visualisation could not be loaded.'],
      'visual.loading': ['正在载入可视化…', 'Loading visualisation…'],

      'session.expandRemaining': ['展开其余 {count} 份', 'Show remaining: {count}'],
      'session.unresolvedTitle': ['{count} 条未解决批注', 'Open annotations: {count}'],

      'annotation.button': ['批注', 'Annotate'],
      'annotation.toolbarAria': ['批注工具', 'Annotation tools'],
      'annotation.actionsAria': ['批注操作', 'Annotation actions'],
      'annotation.documentLevel': ['文档级批注', 'Document-level annotation'],
      'annotation.wholeDraft': ['针对整份草稿', 'On the whole draft'],
      'annotation.addDocumentLevel': ['添加文档级批注', 'Add a document-level annotation'],
      'annotation.lockedHint': ['先保存或取消当前批注', 'Save or cancel the current annotation first'],
      'annotation.overview': ['批注总览', 'Annotation overview'],
      'annotation.overviewTitle': ['批注', 'Annotations'],
      'annotation.closeOverview': ['关闭批注总览', 'Close annotation overview'],
      'annotation.viewAll': ['查看全部批注', 'View all annotations'],
      'annotation.viewAllWithCount': ['查看全部批注，{count} 条未解决', 'View all annotations; open: {count}'],
      'annotation.viewing': ['查看批注', 'View annotation'],
      'annotation.viewGroup': ['查看这处 {count} 条批注', 'View the {count} annotations here'],
      'annotation.citeDraft': ['在会话中引用本草稿', 'Reference this draft in chat'],
      'annotation.editorAriaText': ['添加文字批注', 'Add a text annotation'],
      'annotation.editorAriaAdd': ['添加批注', 'Add an annotation'],
      'annotation.placeholderText': ['写下你的批注…', 'Write your annotation…'],
      'annotation.placeholderDocument': ['写下针对整份草稿的批注…', 'Write an annotation on the whole draft…'],
      'annotation.placeholderEdit': ['修改批注内容…', 'Edit the annotation…'],
      'annotation.inputAria': ['批注内容', 'Annotation text'],
      'annotation.editAria': ['编辑批注内容', 'Edit annotation text'],
      'annotation.save': ['保存批注', 'Save annotation'],
      'annotation.convertToDocument': ['存为文档级批注', 'Save as document-level annotation'],
      'annotation.noteLabel': ['处理说明', 'Resolution note'],
      'annotation.sourceChanged': ['原文已变更', 'Source text changed'],
      'annotation.unlocatedGroup': ['未定位原文', 'Unlocated source'],
      'annotation.noneOpen': ['没有未解决的批注。', 'No unresolved annotations.'],
      'annotation.emptyTitle': ['还没有批注', 'No annotations yet'],
      'annotation.emptyHint': ['选中正文里的一段文字写批注，或点击草稿 id 右侧工具栏里的“文档级批注”写一条针对整份草稿的批注。', 'Select some text in the draft to annotate it, or use “Document-level annotation” in the toolbar beside the draft id to comment on the whole draft.'],
      'annotation.summary': ['{open} 条未解决 · {resolved} 条已解决', 'Unresolved: {open} · Resolved: {resolved}'],
      'annotation.resolvedToggle': ['已解决 {count} 条', 'Resolved: {count}'],
      'annotation.added': ['已添加批注', 'Annotation added'],
      'annotation.addedDocument': ['已添加文档级批注', 'Document-level annotation added'],
      'annotation.updated': ['批注已更新', 'Annotation updated'],
      'annotation.resolved': ['已解决一条批注', 'Annotation resolved'],
      'annotation.restored': ['已恢复批注', 'Annotation restored'],
      'annotation.selectionTooLong': ['选区过长（最多 {max} 字）', 'Selection too long (maximum {max} characters)'],
      'annotation.annotateSelection': ['为选中的 {count} 字添加批注', 'Annotate selection ({count} characters)'],

      'error.commentEmpty': ['先写一点批注内容。', 'Write some annotation text first.'],
      'error.commentTooLong': ['批注内容不能超过 {max} 个字符。', 'Annotation text cannot be longer than {max} characters.'],
      'error.editEmpty': ['批注内容不能为空。', 'Annotation text cannot be empty.'],
      'error.anchorLost': ['正文刚被更新，引用文字已找不到。', 'The draft was just updated, so the quoted text can no longer be found.'],
      'error.anchorLostConvert': ['正文刚被更新，引用文字已找不到。可以存为文档级批注，或取消后重新选择。', 'The draft was just updated, so the quoted text can no longer be found. You can save it as a document-level annotation, or cancel and select the text again.'],
      'error.anchorAmbiguous': ['这段文字在正文中出现多次且前后文相同，保存后无法唯一定位。请扩大选区，或存为文档级批注。', 'This text appears more than once with the same surrounding text, so the annotation could not be located uniquely after saving. Select a longer passage, or save it as a document-level annotation.'],
      'error.requestFailed': ['讨论区请求失败（{status}）。', 'Discussion area request failed ({status}).'],
      'error.generic': ['讨论区暂时无法完成请求，请稍后重试。', 'The discussion area could not complete the request. Please try again later.'],
      'error.invalidInput': ['输入内容不合法或不完整。', 'The input is invalid or incomplete.'],
      'error.draftNotFound': ['找不到这份讨论草稿，可能已被更新，请刷新后重试。', 'This discussion draft could not be found. It may have been updated; refresh and try again.'],
      'error.commentNotFound': ['找不到这条批注，可能已被更新，请刷新后再试。', 'This annotation could not be found. It may have been updated; refresh and try again.'],
      'error.commentResolved': ['这条批注已经解决，不能再编辑。', 'This annotation has already been resolved and can no longer be edited.'],
      'error.noDrafts': ['这个工作区还没有讨论草稿。', 'This workspace has no discussion drafts yet.'],
      'error.ambiguousRef': ['有多份匹配的草稿，请打开草稿后重试。', 'Several drafts match. Open the draft again and retry.'],
      'error.workspaceUnresolved': ['无法确定当前会话所在的工作区。', 'The workspace for this session could not be determined.'],
      'error.storeCorrupt': ['讨论区数据文件已损坏或版本不受支持，原文件保持不动。', 'The discussion data file is damaged or its version is not supported; the original file was left unchanged.'],
      'error.storeTooLarge': ['讨论区数据过大，本次未保存。', 'The discussion data is too large; this change was not saved.'],
      'error.idExhausted': ['无法生成新的唯一标识，请重试。', 'Could not generate a new unique id. Please try again.'],
      'error.visualNotFound': ['找不到这个可视化文件。', 'This visualisation file could not be found.'],
      'error.visualTooLarge': ['可视化文件过大，无法载入。', 'The visualisation file is too large to load.'],
      'error.forbidden': ['请求被拒绝。', 'The request was rejected.'],
      'error.notFound': ['没有这个讨论区接口。', 'This discussion endpoint does not exist.'],

      'reader.viewAllDraftsTitleLocked': ['先保存或取消当前批注，再查看全部草稿', 'Save or cancel the current annotation before viewing all drafts'],
      'reader.viewAllDraftsTitle': ['查看全部 {count} 份草稿', 'View all drafts ({count})'],
      'reader.copyIdTitle': ['复制草稿 id', 'Copy draft id'],
      'reader.copyFailedTitle': ['复制失败，请稍后重试', 'Copy failed. Please try again later.'],
      'reader.copied': ['已复制', 'Copied'],
      'reader.copyFailed': ['复制失败', 'Copy failed'],
      'reader.blockedUser': ['打开《{title}》会丢弃未保存的批注', 'Opening “{title}” will discard unsaved annotations'],
      'reader.blockedAuto': ['《{title}》有更新', '“{title}” has an update'],
      'reader.stayHere': ['留在这里', 'Stay here'],
      'reader.discardAndView': ['丢弃并查看', 'Discard and view'],
      'reader.otherDraft': ['另一份草稿', 'Another draft'],
      'reader.errorTitle': ['讨论区暂时读不出来', 'The discussion area could not be loaded'],
      'reader.errorFallback': ['请稍后重试。', 'Please try again later.'],
      'reader.loading': ['正在载入讨论区…', 'Loading the discussion area…'],
      'reader.emptyTitle': ['这个工作区还没有讨论草稿', 'This workspace has no discussion drafts yet'],
      'reader.emptyHint': ['在对话里使用「讨论与计划」技能开始聊，草稿会自动出现在这里，并随每轮修改实时更新。', 'Start a discussion with the “discuss-and-plan” skill in chat, and drafts will appear here automatically and update as each round changes them.'],
      'reader.refreshWarn': ['暂时无法刷新，稍后会自动重试。', 'Refreshing is not possible right now; it will retry automatically.'],
      'reader.emptyBody': ['这份草稿还没有正文。', 'This draft has no content yet.'],

      'library.title': ['讨论区 · {count} 份草稿', 'Discussion area · Drafts: {count}'],
      'library.filterAll': ['全部', 'All'],
      'library.filterOpen': ['有未解决批注', 'Open annotations'],
      'library.filterSession': ['本会话', 'This session'],
      'library.emptyWorkspace': ['这个工作区还没有草稿。', 'This workspace has no drafts yet.'],
      'library.emptySearch': ['没有匹配「{query}」的草稿', 'No drafts match “{query}”'],
      'library.emptyOpen': ['没有带未解决批注的草稿', 'No drafts with unresolved annotations'],
      'library.emptySession': ['这个会话还没有涉及草稿', 'This session has not been involved with any drafts yet'],
      'library.searchPlaceholder': ['搜索标题或正文…', 'Search titles and bodies…'],
      'library.searchAria': ['搜索草稿', 'Search drafts'],
      'library.filterAria': ['筛选草稿', 'Filter drafts'],
      'library.noBody': ['暂无正文', 'No content yet'],

      'time.justNow': ['刚刚', 'just now'],
      'time.minutesAgo': ['{count} 分钟前', '{count} min ago'],
      'time.hoursAgo': ['{count} 小时前', '{count} h ago'],
      'time.daysAgo': ['{count} 天前', '{count} d ago'],
    }

    const MESSAGES = {
      zh: Object.fromEntries(Object.entries(TEXT).map(([key, value]) => [key, value[0]])),
      en: Object.fromEntries(Object.entries(TEXT).map(([key, value]) => [key, value[1]])),
    }

    const ERROR_MESSAGE_KEYS = {
      REQUEST_FAILED: 'error.requestFailed',
      INVALID_INPUT: 'error.invalidInput',
      DRAFT_NOT_FOUND: 'error.draftNotFound',
      COMMENT_NOT_FOUND: 'error.commentNotFound',
      COMMENT_RESOLVED: 'error.commentResolved',
      NO_DRAFTS: 'error.noDrafts',
      AMBIGUOUS_REF: 'error.ambiguousRef',
      WORKSPACE_UNRESOLVED: 'error.workspaceUnresolved',
      STORE_CORRUPT: 'error.storeCorrupt',
      STORE_TOO_LARGE: 'error.storeTooLarge',
      ID_EXHAUSTED: 'error.idExhausted',
      INTERNAL_ERROR: 'error.generic',
      VISUAL_NOT_FOUND: 'error.visualNotFound',
      VISUAL_TOO_LARGE: 'error.visualTooLarge',
      FORBIDDEN: 'error.forbidden',
      NOT_FOUND: 'error.notFound',
    }

    function fillTemplate(template, params) {
      if (!params) return template
      return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }

    function literal(key, params, language = 'zh') {
      const entry = TEXT[key]
      if (!entry) return key
      return fillTemplate(entry[language === 'en' ? 1 : 0], params)
    }

    /** 本地文案与宿主返回的错误都按当前语言显示；已知错误码不透传服务端的中文字符串。 */
    function messageText(value, t) {
      if (value === null || value === undefined || value === '') return ''
      if (typeof value === 'string') return value
      if (typeof value.key === 'string') return t(value.key, value.params)
      const key = typeof value.code === 'string' ? ERROR_MESSAGE_KEYS[value.code] : undefined
      if (key !== undefined) return t(key, { status: value.status ?? '' })
      return t('error.generic')
    }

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
      plus: ['M12 5v14M5 12h14'],
      close: ['M6 6l12 12M18 6L6 18'],
      search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4.2-4.2'],
      edit: ['M4 20h4L19 9l-4-4L4 16v4z', 'M13.5 6.5l4 4'],
      left: ['M15 6l-6 6 6 6'],
      right: ['M9 6l6 6-6 6'],
      list: ['M4 7h16M4 12h16M4 17h10'],
      grip: ['M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'],
      link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
    }

    function Icon({ name, size = 16 }) {
      const paths = ICON_PATHS[name] ?? ICON_PATHS.chat
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        style: { display: 'block', flex: '0 0 auto' },
      }, paths.map((d, i) => h('path', { key: i, d })))
    }

    /* ----------------------------------------------------------------- drafts */

    const PLAN_SOURCE = 'discussion-draft'
    const PLAN_PREFIX = 'plan:'
    const DRAFT_DRAG_MIME = 'application/x-dsh-discussion-draft'

    /** 输入框引用芯片的插入数据：拖拽与 `/plan:` 候选选中共用同一份。 */
    function draftReference(draft) {
      return { source: PLAN_SOURCE, ref: draft.id, label: draft.title, appearance: 'file', clipboardText: '/' + PLAN_PREFIX + draft.id }
    }

    /** 拖拽开始时写入草稿 id 与所在工作区，供输入框投放时校验。 */
    function beginDraftDrag(event, draft, workspacePath) {
      const transfer = event?.dataTransfer
      if (!transfer || !draft) return
      try {
        transfer.effectAllowed = 'copy'
        transfer.setData(DRAFT_DRAG_MIME, JSON.stringify({ id: draft.id, workspace: workspacePath ?? '' }))
      } catch { /* 浏览器不支持自定义拖拽数据时，拖拽自然无效 */ }
    }

    /** 读取本插件写出的拖拽数据；不是草稿拖拽时返回 null。 */
    function readDraftDrag(transfer) {
      if (!transfer || typeof transfer.getData !== 'function') return null
      let payload
      try {
        payload = JSON.parse(transfer.getData(DRAFT_DRAG_MIME) || 'null')
      } catch {
        return null
      }
      if (!payload || typeof payload !== 'object' || typeof payload.id !== 'string' || payload.id === '') return null
      return { id: payload.id, workspace: typeof payload.workspace === 'string' ? payload.workspace : '' }
    }

    /** 输入 `/plan`（未输入冒号）或 `/plan:` 时都列出草稿候选。 */
    function isPlanQuery(query) {
      return typeof query === 'string' && /^plan(:|$)/i.test(query)
    }

    /** `/plan` 与 `/plan:` 的候选：冒号后的片段同时匹配草稿 id 与标题，不区分大小写，最近更新的在前。 */
    function planCandidatesFrom(drafts, query) {
      if (!isPlanQuery(query)) return []
      const colon = query.indexOf(':')
      const needle = colon === -1 ? '' : query.slice(colon + 1).trim().toLowerCase()
      const list = Array.isArray(drafts) ? drafts : []
      const matched = needle === ''
        ? list
        : list.filter(draft => String(draft.id).toLowerCase().includes(needle) || String(draft.title).toLowerCase().includes(needle))
      return matched.slice().sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    }

    function PlanIcon({ size = 14 }) {
      return h(Icon, { name: 'chat', size })
    }

    function planCandidate(draft, t = null, language = 'zh') {
      const text = t ?? ((key, params) => literal(key, params, language))
      const count = openCount(draft)
      const parts = []
      if (draft.updatedAt > 0) parts.push(formatRelativeTime(draft.updatedAt, Date.now(), language))
      if (count > 0) parts.push(text('plan.unresolvedCount', { count }))
      return { name: draft.id, label: draft.title, description: parts.join(' · '), value: draft.id, section: text('plan.section'), icon: PlanIcon }
    }

    /** 发送时给模型看的草稿引用文本。 */
    function draftReferenceText(title, id, t = null) {
      const tri = t ?? ((key, params) => literal(key, params, 'zh'))
      const text = typeof title === 'string' ? title.trim() : ''
      return text === '' ? tri('plan.draftRefUntitled', { id }) : tri('plan.draftRef', { title: text, id })
    }

    /**
     * 草稿引用整行 `/plan:…` 的识别：完整 id，或与唯一一份草稿的标题完全一致。
     * 返回 null 表示这一行不是草稿引用形态；{ kind: 'draft' | 'ambiguous' | 'none', … } 表示已认领。
     */
    function resolvePlanEnter(drafts, line) {
      const trimmed = typeof line === 'string' ? line.trim() : ''
      if (!/^\/plan:/i.test(trimmed)) return null
      const needle = trimmed.slice('/plan:'.length).trim()
      if (needle === '') return { kind: 'none', needle: '' }
      const list = Array.isArray(drafts) ? drafts : []
      const lower = needle.toLowerCase()
      const byId = list.find(draft => String(draft.id).toLowerCase() === lower)
      if (byId) return { kind: 'draft', draft: byId }
      const byTitle = list.filter(draft => String(draft.title).trim().toLowerCase() === lower)
      if (byTitle.length === 1) return { kind: 'draft', draft: byTitle[0] }
      if (byTitle.length > 1) return { kind: 'ambiguous', needle }
      return { kind: 'none', needle }
    }

    /* --------------------------------------------------------------- visuals */

    const VISUAL_FENCE = 'visualize'

    /** 围栏内容若是单个合法的相对 .html 路径，返回它；否则 null（按普通代码块显示）。 */
    function visualPathFromFence(text) {
      const raw = String(text ?? '').trim()
      if (raw === '' || /[\r\n]/.test(raw) || raw.length > 240) return null
      const value = raw.replace(/\\/g, '/')
      if (value.startsWith('/') || /^[A-Za-z]:/.test(value)) return null
      const parts = value.split('/')
      if (parts.length > 8) return null
      for (const part of parts) {
        if (part.length > 120 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part)) return null
      }
      const name = parts[parts.length - 1]
      if (name.length <= 5 || !/\.html$/i.test(name)) return null
      return value
    }

    function visualizePathOfBlock(block) {
      return block?.type === 'code' && String(block.lang).toLowerCase() === VISUAL_FENCE ? visualPathFromFence(block.text) : null
    }

    const VISUAL_THEME_TOKENS = [
      '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-layer-3',
      '--dsw-alias-label-primary', '--dsw-alias-label-secondary', '--dsw-alias-label-tertiary', '--dsw-alias-label-on-color',
      '--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-border-l3', '--dsw-alias-border-l4',
      '--dsw-alias-brand-primary', '--dsw-alias-brand-text',
      '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary', '--dsw-alias-state-error-primary', '--dsw-alias-state-business-primary',
      '--dsw-alias-card-fill', '--dsw-alias-button-primary-fill', '--dsw-alias-button-primary-hover',
      '--dsw-alias-code-diff-added', '--dsw-alias-code-diff-deleted',
    ]

    const VISUAL_THEME_ALIASES = [
      ['--background', '--dsw-alias-bg-base'],
      ['--foreground', '--dsw-alias-label-primary'],
      ['--card', '--dsw-alias-bg-layer-1'],
      ['--card-foreground', '--dsw-alias-label-primary'],
      ['--border', '--dsw-alias-border-l1'],
      ['--primary', '--dsw-alias-brand-primary'],
      ['--muted', '--dsw-alias-bg-layer-2'],
      ['--muted-foreground', '--dsw-alias-label-secondary'],
    ]

    const VISUAL_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"

    /** 从宿主页面读出当前主题的颜色值，生成 iframe 内可用的 :root 变量。 */
    function readVisualTheme() {
      if (typeof document === 'undefined' || !document.body || typeof getComputedStyle !== 'function') return ''
      let computed
      try { computed = getComputedStyle(document.body) } catch { return '' }
      const pairs = []
      for (const name of VISUAL_THEME_TOKENS) {
        const value = computed.getPropertyValue(name).trim()
        if (value !== '') pairs.push(`${name}:${value};`)
      }
      for (const [alias, source] of VISUAL_THEME_ALIASES) pairs.push(`${alias}:var(${source});`)
      return `:root{${pairs.join('')}}`
    }

    /** iframe 内的引导脚本：接收父窗口的主题更新，并把正文内容高度上报给父窗口，供卡片贴合内容。 */
    const VISUAL_BRIDGE = [
      '(function(){',
      'function apply(css){var style=document.getElementById("dsh-visual-theme");if(!style){style=document.createElement("style");style.id="dsh-visual-theme";(document.head||document.documentElement).appendChild(style);}style.textContent=css;}',
      'window.addEventListener("message",function(event){if(event.source!==window.parent)return;var data=event.data;if(!data||data.type!=="dsh-visual-theme"||typeof data.css!=="string")return;apply(data.css);});',
      'var lastHeight=-1;',
      'function reportHeight(){try{var height=Math.ceil(document.body.getBoundingClientRect().height);if(height===lastHeight)return;lastHeight=height;window.parent.postMessage({type:"dsh-visual-height",height:height},"*");}catch(error){}}',
      'reportHeight();window.addEventListener("load",reportHeight);window.addEventListener("resize",reportHeight);',
      'if(typeof ResizeObserver==="function"){try{new ResizeObserver(reportHeight).observe(document.body);}catch(error){}}',
      '})();',
    ].join('')

    /** 把可视化片段包成完整文档：内容安全策略、主题变量与主题更新桥先于片段生效。 */
    function buildVisualDocument(html, themeCss) {
      return [
        '<!doctype html><html><head><meta charset="utf-8">',
        '<meta http-equiv="Content-Security-Policy" content="' + VISUAL_CSP + '">',
        '<meta name="color-scheme" content="light dark">',
        '<style id="dsh-visual-theme">' + themeCss + '</style>',
        '<style>html,body{margin:0;padding:0}body{box-sizing:border-box;padding:12px;background:var(--background,var(--dsw-alias-bg-base,transparent));color:var(--foreground,var(--dsw-alias-label-primary,inherit));font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:14px;line-height:1.5}*,*::before,*::after{box-sizing:border-box}</style>',
        '</head><body>',
        String(html ?? ''),
        '<script>' + VISUAL_BRIDGE + '</' + 'script>',
        '</body></html>',
      ].join('')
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

    /** 正文中一段纯文本的渲染：落在批注区间内的部分包成 .dsp-mark，其余原样输出。 */
    function textWithMarks(text, ctx) {
      const start = ctx.cursor.pos
      const end = start + text.length
      ctx.cursor.pos = end
      if (ctx.marks.length === 0 || end === start) return text
      const cuts = [start, end]
      for (const mark of ctx.marks) {
        if (mark.start > start && mark.start < end) cuts.push(mark.start)
        if (mark.end > start && mark.end < end) cuts.push(mark.end)
      }
      cuts.sort((a, b) => a - b)
      const out = []
      for (let i = 0; i < cuts.length - 1; i++) {
        const a = cuts[i]
        const b = cuts[i + 1]
        if (b <= a) continue
        const piece = text.slice(a - start, b - start)
        const ids = ctx.marks.filter(mark => mark.start < b && mark.end > a).map(mark => mark.id)
        if (ids.length === 0) {
          out.push(piece)
          continue
        }
        const active = ids.some(id => ctx.activeIds.has(id))
        const className = 'dsp-mark' + (active ? ' dsp-mark-active' : '') + (ids.includes(ctx.flashId) ? ' dsp-mark-new' : '')
        out.push(h('span', { key: 'm' + (ctx.key++), className, 'data-comment-ids': ids.join(',') }, piece))
      }
      return out
    }

    function renderInline(nodes, ctx) {
      const out = []
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i]
        if (node.type === 'text') out.push(h(React.Fragment, { key: i }, textWithMarks(node.text, ctx)))
        else if (node.type === 'code') out.push(h('code', { key: i, className: 'dsp-inline-code' }, textWithMarks(node.text, ctx)))
        else if (node.type === 'strong') out.push(h('strong', { key: i }, renderInline(node.children, ctx)))
        else if (node.type === 'em') out.push(h('em', { key: i }, renderInline(node.children, ctx)))
        else if (node.type === 'strike') out.push(h('del', { key: i }, renderInline(node.children, ctx)))
        else if (node.type === 'link') {
          if (/^(https?:|mailto:)/i.test(node.href)) {
            out.push(h('a', { key: i, href: node.href, target: '_blank', rel: 'noreferrer noopener' }, textWithMarks(node.text, ctx)))
          } else {
            out.push(h(React.Fragment, { key: i }, textWithMarks(node.text, ctx), textWithMarks('（' + node.href + '）', ctx)))
          }
        }
      }
      return out
    }

    function mergeOptions(options) {
      return {
        cursor: { pos: 0 },
        marks: Array.isArray(options?.marks) ? options.marks : [],
        flashId: options?.flashId ?? null,
        activeIds: options?.activeIds instanceof Set ? options.activeIds : new Set(),
        visuals: options?.visuals ?? null,
        key: 0,
      }
    }

    function renderBlocks(blocks, options) {
      return renderBlockList(blocks, mergeOptions(options))
    }

    function renderBlockList(blocks, ctx) {
      return blocks.map((block, key) => {
        if (block.type === 'heading') {
          const tag = 'h' + Math.min(block.level, 6)
          return h(tag, { key, className: 'dsp-h' + Math.min(block.level, 6) }, renderInline(parseInline(block.text), ctx))
        }
        if (block.type === 'paragraph') {
          return h('p', { key }, renderInline(parseInline(block.text), ctx))
        }
        if (block.type === 'code') {
          const visualPath = visualizePathOfBlock(block)
          if (visualPath !== null) {
            const visuals = ctx.visuals
            if (!visuals || typeof visuals.component !== 'function') return null
            return h(visuals.component, { key, sessionId: visuals.sessionId, draftId: visuals.draftId ?? null, path: visualPath })
          }
          return h('pre', { key, className: 'dsp-code', 'data-lang': block.lang || undefined }, h('code', null, textWithMarks(block.text, ctx)))
        }
        if (block.type === 'quote') {
          return h('blockquote', { key }, renderBlockList(block.blocks, ctx))
        }
        if (block.type === 'list') {
          const items = block.items.map((item, index) => {
            const children = []
            if (item.task !== null) {
              children.push(h('span', { key: 'mark', className: 'dsp-task-mark', 'aria-hidden': true }, textWithMarks(item.task ? '☑' : '☐', ctx)))
            }
            children.push(h(React.Fragment, { key: 'text' }, renderInline(parseInline(item.text), ctx)))
            return h('li', { key: index, className: item.task !== null ? 'dsp-task' : undefined }, children)
          })
          return h(block.ordered ? 'ol' : 'ul', { key }, items)
        }
        if (block.type === 'table') {
          return h('div', { key, className: 'dsp-table-wrap' },
            h('table', null,
              h('thead', null, h('tr', null, block.header.map((cell, index) => h('th', { key: index }, renderInline(parseInline(cell), ctx))))),
              block.rows.length > 0 ? h('tbody', null, block.rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((cell, cellIndex) => h('td', { key: cellIndex }, renderInline(parseInline(cell), ctx)))))) : null,
            ),
          )
        }
        if (block.type === 'hr') return h('hr', { key })
        return null
      })
    }

    function inlinePlain(nodes) {
      let out = ''
      for (const node of nodes) {
        if (node.type === 'text' || node.type === 'code') out += node.text
        else if (node.type === 'strong' || node.type === 'em' || node.type === 'strike') out += inlinePlain(node.children)
        else if (node.type === 'link') out += node.text + (/^(https?:|mailto:)/i.test(node.href) ? '' : '（' + node.href + '）')
      }
      return out
    }

    /** 与 renderBlocks 的 DOM 输出逐字符一致的纯文本，用于定位批注；不含 ol 的序号与任何 UI 装饰。 */
    function plainFromBlocks(blocks) {
      let out = ''
      for (const block of blocks) {
        if (block.type === 'heading' || block.type === 'paragraph') out += inlinePlain(parseInline(block.text))
        else if (block.type === 'code') { if (visualizePathOfBlock(block) === null) out += block.text }
        else if (block.type === 'quote') out += plainFromBlocks(block.blocks)
        else if (block.type === 'list') {
          for (const item of block.items) {
            if (item.task !== null) out += item.task ? '☑' : '☐'
            out += inlinePlain(parseInline(item.text))
          }
        } else if (block.type === 'table') {
          for (const cell of block.header) out += inlinePlain(parseInline(cell))
          for (const row of block.rows) for (const cell of row) out += inlinePlain(parseInline(cell))
        }
      }
      return out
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

    /* --------------------------------------------------------- floating layout */

    const rectOf = rect => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height })

    /**
     * 把浮层放进容器视野：水平夹紧，优先上方或下方，放不下就翻面，两面都放不下就夹在容器内。
     * anchor、container 为视口坐标；size 为浮层尺寸；返回相对 container 左上角的坐标。
     */
    function placeFloating({ anchor, container, size, gap = 8, margin = 8, prefer = 'below' }) {
      const width = Math.min(size.width, Math.max(0, container.width - margin * 2))
      const height = size.height
      const centerX = anchor.left + anchor.width / 2
      const x = Math.round(Math.min(Math.max(centerX - width / 2, container.left + margin), container.left + container.width - margin - width) - container.left)
      const topLimit = container.top + margin
      const bottomLimit = container.top + container.height - margin
      const above = anchor.top - gap - height
      const below = anchor.bottom + gap
      const fitsAbove = above >= topLimit && above + height <= bottomLimit
      const fitsBelow = below >= topLimit && below + height <= bottomLimit
      let placement
      let yViewport
      if (prefer === 'above') {
        if (fitsAbove) { placement = 'above'; yViewport = above }
        else if (fitsBelow) { placement = 'below'; yViewport = below }
        else { placement = 'clamped'; yViewport = Math.min(Math.max(above, topLimit), Math.max(topLimit, bottomLimit - height)) }
      } else if (fitsBelow) {
        placement = 'below'
        yViewport = below
      } else if (fitsAbove) {
        placement = 'above'
        yViewport = above
      } else {
        placement = 'clamped'
        yViewport = Math.min(Math.max(below, topLimit), Math.max(topLimit, bottomLimit - height))
      }
      return { x, y: Math.round(yViewport - container.top), placement }
    }

    /* --------------------------------------------------------------- utilities */

    function formatTime(ms, language = 'zh') {
      if (typeof ms !== 'number' || ms <= 0) return ''
      try {
        return new Date(ms).toLocaleString(language === 'en' ? 'en-GB' : 'zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      } catch {
        return ''
      }
    }

    function formatRelativeTime(ms, now = Date.now(), language = 'zh') {
      if (typeof ms !== 'number' || ms <= 0) return ''
      const diff = Math.max(0, now - ms)
      if (diff < 60000) return literal('time.justNow', null, language)
      if (diff < 3600000) return literal('time.minutesAgo', { count: Math.floor(diff / 60000) }, language)
      if (diff < 86400000) return literal('time.hoursAgo', { count: Math.floor(diff / 3600000) }, language)
      if (diff < 7 * 86400000) return literal('time.daysAgo', { count: Math.floor(diff / 86400000) }, language)
      try {
        const date = new Date(ms)
        const sameYear = date.getFullYear() === new Date(now).getFullYear()
        if (language === 'en') {
          return new Intl.DateTimeFormat('en-GB', {
            day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
          }).format(date)
        }
        return `${sameYear ? '' : date.getFullYear() + '年'}${date.getMonth() + 1}月${date.getDate()}日`
      } catch {
        return ''
      }
    }

    function openCount(draft) {
      return draft.comments.reduce((n, c) => n + (c.resolvedAt === null ? 1 : 0), 0)
    }

    function isDocumentComment(comment) {
      return comment?.anchor === 'document'
    }

    const commentAnchor = comment => (comment?.anchor === 'document' ? 'document' : 'text')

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

    function draftPlainText(draft) {
      return plainFromBlocks(parseBlocks(draft?.content ?? ''))
    }

    function normalizeSpace(text) {
      return String(text ?? '').replace(/\s+/g, ' ').trim()
    }

    function excerptOfDraft(draft, max = 280) {
      const flat = normalizeSpace(draftPlainText(draft))
      return flat.length > max ? flat.slice(0, max) : flat
    }

    /** 草稿列表页的搜索与筛选：标题和正文全文都参与搜索；filter 为 all、open 或 session。 */
    function filterDrafts(drafts, { query = '', filter = 'all', sessionDraftIds = [] } = {}) {
      const q = String(query).trim().toLocaleLowerCase()
      const session = sessionDraftIds instanceof Set ? sessionDraftIds : new Set(sessionDraftIds ?? [])
      return drafts.filter(draft => {
        if (filter === 'open' && openCount(draft) === 0) return false
        if (filter === 'session' && !session.has(draft.id)) return false
        if (q === '') return true
        if (draft.title.toLocaleLowerCase().includes(q)) return true
        return normalizeSpace(draftPlainText(draft)).toLocaleLowerCase().includes(q)
      })
    }

    /** 把位置相近的角标合并成一个；同处多条批注共用一个角标并在浮卡里逐条展示。 */
    function groupAnchors(anchors) {
      const groups = []
      const sorted = [...anchors].sort((a, b) => a.y - b.y || a.x - b.x)
      for (const anchor of sorted) {
        const near = groups.find(group => Math.abs(group.y - anchor.y) < 12 && Math.abs(group.x - anchor.x) < 20)
        if (near) near.ids.push(anchor.id)
        else groups.push({ ids: [anchor.id], x: anchor.x, y: anchor.y })
      }
      return groups
    }

    function sameBadges(a, b) {
      if (a.length !== b.length) return false
      for (let i = 0; i < a.length; i++) {
        if (a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].ids.join(',') !== b[i].ids.join(',')) return false
      }
      return true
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
        const error = new Error(payload?.error?.message ?? '')
        error.code = payload?.error?.code ?? 'REQUEST_FAILED'
        error.status = response.status
        throw error
      }
      return payload.value
    }

    /* ---------------------------------------------------------- draft catalog */

    /** 输入框候选用到的草稿目录：按会话缓存 Host 的状态快照，短时间内重复键入不再请求。 */
    function createDraftCatalog() {
      const TTL_MS = 1000
      const entries = new Map()
      const titles = new Map()

      function rememberTitles(state) {
        for (const draft of state?.drafts ?? []) {
          if (typeof draft.id === 'string' && typeof draft.title === 'string') titles.set(draft.id, draft.title)
        }
      }

      function peek(sessionId) {
        const record = entries.get(sessionId)
        return record ? record.state : null
      }

      function load(sessionId, { force = false } = {}) {
        let record = entries.get(sessionId)
        if (!record) {
          record = { state: null, at: 0, pending: null }
          entries.set(sessionId, record)
        }
        if (!force && record.state !== null && Date.now() - record.at < TTL_MS) return Promise.resolve(record.state)
        if (record.pending !== null) return record.pending
        const pending = request('state?sessionId=' + encodeURIComponent(sessionId)).then(state => {
          record.state = state
          record.at = Date.now()
          record.pending = null
          rememberTitles(state)
          return state
        }, error => {
          record.pending = null
          throw error
        })
        record.pending = pending
        return pending
      }

      function titleOf(draftId) {
        return titles.get(draftId)
      }

      function forget() {
        entries.clear()
        titles.clear()
      }

      return { peek, load, titleOf, forget }
    }

    /* -------------------------------------------------------------------- hub */

    function createHub(ctx) {
      let mounted = undefined
      let entry = null
      let disposed = false
      let attached = false
      let unsubscribeMounted = null
      let timer = null
      let openGuard = null
      let focus = { draftId: null, tick: 0, source: 'auto' }
      const listeners = new Set()
      const EMPTY = { status: 'idle', state: null, error: null, blockedOpen: null }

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
      const getFocusSnapshot = () => focus
      const sidebar = () => (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined)

      /** 打开侧栏标签并通知阅读视图切回；调用方负责 notify。 */
      function openDraft(draftId, source = 'auto') {
        const service = sidebar()
        if (!service || typeof service.openTab !== 'function') return false
        try {
          service.openTab(TAB_KIND, { params: { draftId } })
          focus = { draftId, tick: focus.tick + 1, source }
          return true
        } catch {
          return false
        }
      }

      function openDraftInSidebar(draftId) {
        if (openGuard !== null && !openGuard(draftId)) {
          // 用户主动切换到别的草稿时也先暂缓，等确认丢弃未保存的批注。
          if (entry !== null) {
            entry.blockedOpen = { draftId, seq: null, kind: 'user' }
            entry.snapshot = { ...entry.snapshot, blockedOpen: entry.blockedOpen }
            notify()
          }
          return false
        }
        const ok = openDraft(draftId, 'user')
        if (ok) notify()
        return ok
      }

      function applyState(target, data) {
        if (target === null || target !== entry || mounted !== target.sessionId) return
        // 轮询 GET 可能比后发出的 POST 更晚返回；旧快照不能把状态回退。
        if (target.state !== null && data.seq < target.state.seq) return
        target.state = data
        target.error = null
        let blocked = target.blockedOpen
        const event = data.autoOpen
        if (event && typeof event.seq === 'number' && event.seq > target.processedSeq && typeof event.draftId === 'string') {
          if (openGuard !== null && !openGuard(event.draftId)) {
            // 有未保存的批注时先不切走，保留输入并提示用户；不确认事件，等用户决定。
            if (!(blocked && blocked.kind === 'user')) blocked = { draftId: event.draftId, seq: event.seq, kind: 'auto' }
          } else {
            blocked = null
            // 失败时不前移游标，下一次轮询会重试；成功后向 Host 确认，避免刷新页面再次弹出。
            if (openDraft(event.draftId)) {
              target.processedSeq = event.seq
              void request('ack', { sessionId: target.sessionId, seq: event.seq })
                .then(next => applyState(target, next))
                .catch(() => {})
            }
          }
        } else if (blocked !== null && blocked.kind === 'auto' && (!event || event.seq !== blocked.seq)) {
          blocked = null
        }
        target.blockedOpen = blocked
        target.snapshot = { status: 'ready', state: data, error: null, blockedOpen: blocked }
        notify()
      }

      function confirmOpen() {
        const target = entry
        if (target === null || target.blockedOpen === null) return false
        if (target.blockedOpen.kind === 'user') {
          if (!openDraft(target.blockedOpen.draftId, 'user')) return false
          target.blockedOpen = null
          target.snapshot = { ...target.snapshot, blockedOpen: null }
          notify()
          return true
        }
        const { draftId, seq } = target.blockedOpen
        if (!openDraft(draftId, 'user')) return false
        target.blockedOpen = null
        target.processedSeq = seq
        target.snapshot = { ...target.snapshot, blockedOpen: null }
        void request('ack', { sessionId: target.sessionId, seq })
          .then(next => applyState(target, next))
          .catch(() => {})
        notify()
        return true
      }

      function dismissBlocked() {
        const target = entry
        if (target === null || target.blockedOpen === null || target.blockedOpen.kind !== 'user') return false
        target.blockedOpen = null
        target.snapshot = { ...target.snapshot, blockedOpen: null }
        notify()
        return true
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
          sessionId: sid, status: 'loading', state: null, error: null, blockedOpen: null,
          snapshot: { status: 'loading', state: null, error: null, blockedOpen: null }, inFlight: false, processedSeq: 0,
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
            target.error = error
            target.snapshot = {
              status: target.state === null ? 'error' : 'ready',
              state: target.state,
              error: target.error,
              blockedOpen: target.blockedOpen,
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
        openGuard = null
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        try { if (typeof unsubscribeMounted === 'function') unsubscribeMounted() } catch { /* ignore */ }
        unsubscribeMounted = null
        listeners.clear()
      }

      async function postComment(path, sessionId, payload) {
        const value = await request(path, { sessionId, ...payload })
        if (entry !== null && entry.sessionId === sessionId) applyState(entry, value.state)
        return value.comment
      }

      function addComment(sessionId, payload) {
        return postComment('comment', sessionId, payload)
      }

      function editComment(sessionId, payload) {
        return postComment('comment/edit', sessionId, payload)
      }

      function resolveComment(sessionId, payload) {
        return postComment('comment/resolve', sessionId, payload)
      }

      function reopenComment(sessionId, payload) {
        return postComment('comment/reopen', sessionId, payload)
      }

      async function touch(sessionId, draftId) {
        const state = await request('touch', { sessionId, draftId })
        if (entry !== null && entry.sessionId === sessionId) applyState(entry, state)
      }

      function setOpenGuard(guard) {
        openGuard = typeof guard === 'function' ? guard : null
        return () => { if (openGuard === guard) openGuard = null }
      }

      return {
        start, dispose, subscribe, getSnapshot, getFocusSnapshot, refresh, addComment, editComment, resolveComment, reopenComment,
        touch, openDraftInSidebar, confirmOpen, dismissBlocked, setOpenGuard,
      }
    }

    /* ------------------------------------------------------------------- style */

    const CSS_TEXT = `
.dsp-root { position:relative; height:100%; min-height:100%; overflow:hidden; box-sizing:border-box; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font-family:inherit; font-size:13px; line-height:1.5; }
.dsp-root *, .dsp-panel-list * { box-sizing:border-box; }
.dsp-scroll { height:100%; overflow-y:auto; overflow-x:hidden; }

/* 头部 */
.dsp-head { position:sticky; top:0; z-index:3; display:flex; flex-direction:column; gap:5px; padding:10px 12px 8px 12px; background:var(--dsw-alias-bg-base); border-bottom:1px solid var(--dsw-alias-border-l1); }
.dsp-head-top { display:flex; align-items:center; gap:8px; min-width:0; }
.dsp-draft-heading { flex:1 1 auto; display:flex; align-items:center; gap:6px; min-width:0; padding:0 2px; border-radius:6px; cursor:grab; }
.dsp-draft-heading:active { cursor:grabbing; }
.dsp-draft-heading:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.dsp-draft-heading-title { flex:1 1 auto; min-width:0; font-size:15px; font-weight:650; line-height:1.45; letter-spacing:.005em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.dsp-draft-heading-grip { flex:0 0 auto; display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; padding:0; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); transition:border-color .12s ease, color .12s ease, background .12s ease; }
.dsp-draft-heading:hover .dsp-draft-heading-grip { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-brand-primary); }
.dsp-switcher-title { flex:1 1 auto; min-width:0; font-size:14px; font-weight:600; line-height:1.4; letter-spacing:.005em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.dsp-brand { flex:1 1 auto; min-width:0; display:flex; align-items:center; gap:7px; padding:4px 2px; color:var(--dsw-alias-label-primary); }
.dsp-toolbar { flex:0 0 auto; display:inline-flex; flex-wrap:wrap; align-items:center; gap:2px; max-width:100%; padding:2px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; background:var(--dsw-alias-bg-layer-1); }
.dsp-toolbtn { display:inline-flex; align-items:center; gap:5px; height:26px; padding:0 9px; border:0; border-radius:8px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; font-weight:550; line-height:1.4; white-space:nowrap; cursor:pointer; transition:background .12s ease, color .12s ease; }
.dsp-toolbtn > svg { color:var(--dsw-alias-brand-primary); }
.dsp-toolbtn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-brand-primary); }
.dsp-toolbtn:disabled { opacity:.45; cursor:default; }
.dsp-toolbtn-count { display:inline-flex; align-items:center; justify-content:center; min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-bg-base); font-size:10px; font-weight:600; line-height:1; font-variant-numeric:tabular-nums; }
.dsp-iconbtn { position:relative; display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; padding:0; border:0; border-radius:8px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; transition:background .12s ease, color .12s ease; }
.dsp-iconbtn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-primary); }
.dsp-iconbtn:disabled { opacity:.4; cursor:default; }
.dsp-iconbtn-active { color:var(--dsw-alias-brand-primary); }
.dsp-iconbtn-count { position:absolute; top:0; right:-1px; min-width:14px; height:14px; padding:0 3px; border-radius:7px; background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-bg-base); font-size:9.5px; font-weight:600; line-height:14px; text-align:center; font-variant-numeric:tabular-nums; box-shadow:0 0 0 1.5px var(--dsw-alias-bg-base); }
.dsp-head-meta { display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px; min-width:0; padding-left:2px; font-size:11.5px; color:var(--dsw-alias-label-secondary); }
.dsp-workspace { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsp-id-btn { flex:0 0 auto; min-height:24px; padding:1px 6px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font-family:ui-monospace, SFMono-Regular, Consolas, monospace; font-size:10.5px; line-height:1.6; cursor:pointer; opacity:.85; transition:background .12s ease, color .12s ease, opacity .12s ease; }
.dsp-id-btn:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); opacity:1; }
.dsp-id-fail { color:var(--dsw-alias-state-error-primary); font-family:inherit; font-size:11px; }
.dsp-banner { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:2px; padding:5px 8px 5px 9px; border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); font-size:12px; }
.dsp-banner-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--dsw-alias-label-primary); }
.dsp-banner-actions { flex:0 0 auto; display:inline-flex; align-items:center; gap:4px; }
.dsp-back { flex:0 0 auto; display:inline-flex; align-items:center; gap:4px; padding:4px 10px 4px 7px; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:12.5px; line-height:1.5; cursor:pointer; transition:background .12s ease, border-color .12s ease, color .12s ease; }
.dsp-back:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); border-color:var(--dsw-alias-border-l3); color:var(--dsw-alias-brand-primary); }
.dsp-back:disabled { opacity:.45; cursor:default; }
.dsp-library-head { flex-direction:row; align-items:center; justify-content:space-between; }
.dsp-library-title { font-size:13px; font-weight:600; color:var(--dsw-alias-label-primary); }

/* 草稿列表页 */
.dsp-library { padding:12px 14px 28px; display:flex; flex-direction:column; gap:10px; }
.dsp-search { position:relative; display:flex; align-items:center; }
.dsp-search > svg { position:absolute; left:10px; color:var(--dsw-alias-label-secondary); pointer-events:none; }
.dsp-search-input { width:100%; height:34px; padding:0 32px 0 32px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:12.5px; outline:none; transition:border-color .12s ease, box-shadow .12s ease; }
.dsp-search-input::placeholder { color:var(--dsw-alias-label-secondary); opacity:.82; }
.dsp-search-input:focus { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.dsp-search-clear { position:absolute; right:4px; display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; padding:0; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.dsp-search-clear:hover { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-primary); }
.dsp-filters { display:flex; flex-wrap:wrap; gap:6px; }
.dsp-chip { display:inline-flex; align-items:center; gap:4px; min-height:24px; padding:3px 9px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; line-height:1.5; cursor:pointer; transition:background .12s ease, color .12s ease, border-color .12s ease; }
.dsp-chip:hover { border-color:var(--dsw-alias-border-l2); color:var(--dsw-alias-label-primary); }
.dsp-chip[aria-pressed="true"] { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color:var(--dsw-alias-brand-primary); font-weight:550; }
.dsp-chip-count { opacity:.72; font-variant-numeric:tabular-nums; font-weight:500; }
.dsp-drafts { display:flex; flex-direction:column; gap:8px; }
.dsp-draft { position:relative; display:flex; flex-direction:column; gap:5px; width:100%; padding:11px 12px 10px 14px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; text-align:left; cursor:pointer; transition:background .12s ease, border-color .12s ease, transform .12s ease; }
.dsp-draft:hover { background:var(--dsw-alias-interactive-bg-hover); border-color:var(--dsw-alias-border-l2); }
.dsp-draft:active { transform:scale(.995); }
.dsp-draft-current { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-border-l1)); box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary); }
.dsp-draft-title { font-size:13.5px; font-weight:600; line-height:1.45; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere; }
.dsp-draft-summary { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere; }
.dsp-draft-meta { display:flex; align-items:center; gap:8px; margin-top:1px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsp-draft-badge { display:inline-flex; align-items:center; gap:3px; padding:0 6px; height:18px; border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color:var(--dsw-alias-brand-primary); font-size:10.5px; font-weight:600; font-variant-numeric:tabular-nums; }
.dsp-draft-go { margin-left:auto; display:inline-flex; color:var(--dsw-alias-label-secondary); opacity:.55; transition:opacity .12s ease, transform .12s ease, color .12s ease; }
.dsp-draft:hover .dsp-draft-go { opacity:1; color:var(--dsw-alias-brand-primary); transform:translateX(2px); }

/* 正文 */
.dsp-content-wrap { position:relative; padding:16px 18px 28px; }
.dsp-content { position:relative; color:var(--dsw-alias-label-primary); font-size:13.5px; line-height:1.75; overflow-wrap:anywhere; word-break:break-word; }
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
.dsp-visual { margin:0 0 .9em; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; overflow:hidden; background:var(--dsw-alias-bg-layer-1); }
.dsp-visual-head { display:flex; align-items:center; gap:6px; padding:5px 6px 5px 11px; border-bottom:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-label-secondary); font-size:11.5px; }
.dsp-visual-name { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace, SFMono-Regular, Consolas, monospace; font-size:11px; color:var(--dsw-alias-label-primary); }
.dsp-visual-toggle { flex:0 0 auto; border:0; background:transparent; color:var(--dsw-alias-brand-primary); font:inherit; font-size:11.5px; padding:3px 8px; border-radius:6px; cursor:pointer; }
.dsp-visual-toggle:hover { background:var(--dsw-alias-interactive-bg-hover); }
.dsp-visual-toggle:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.dsp-visual-frame { display:block; width:100%; border:0; background:var(--dsw-alias-bg-base); }
.dsp-visual-state { display:flex; align-items:center; flex-wrap:wrap; gap:6px; padding:12px 12px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.5; }
.dsp-visual-error { color:var(--dsw-alias-state-warn-primary); }
.dsp-visual-error-text { min-width:0; overflow-wrap:anywhere; }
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
.dsp-empty-body { padding:2px 0 8px; color:var(--dsw-alias-label-secondary); font-size:12.5px; }
.dsp-mark { border-radius:2px; text-decoration:underline dotted; text-decoration-thickness:1.5px; text-underline-offset:3px; text-decoration-color:var(--dsw-alias-brand-primary); cursor:text; transition:background-color .14s ease, text-decoration-color .14s ease; }
.dsp-mark:hover, .dsp-mark-active { background-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); text-decoration-style:solid; }
.dsp-mark-new { animation:dsp-mark-in 1.25s ease-out; }
@keyframes dsp-mark-in { 0% { background-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); } 100% { background-color:transparent; } }
.dsp-badges { position:absolute; inset:0; z-index:2; pointer-events:none; }
.dsp-badge { position:absolute; transform:translate(-50%,-50%); width:16px; height:16px; padding:0; display:inline-flex; align-items:center; justify-content:center; border-radius:50%; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 46%, transparent); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-brand-primary); font:inherit; font-size:9px; font-weight:700; line-height:1; cursor:pointer; pointer-events:auto; box-shadow:0 1px 3px rgb(0 0 0 / .12); transition:background .12s ease, color .12s ease, transform .12s ease; }
.dsp-badge:hover { background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-bg-base); transform:translate(-50%,-56%); }
.dsp-badge::before { content:''; position:absolute; inset:-4px; border-radius:50%; }
.dsp-badge:disabled { opacity:.5; cursor:default; }
::highlight(dsp-comments-focus) { background-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 36%, transparent); }
::highlight(dsp-comments-edit) { background-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }

/* 浮层 */
.dsp-float { position:absolute; z-index:20; max-width:calc(100% - 16px); opacity:0; pointer-events:none; }
.dsp-float-ready { opacity:1; pointer-events:auto; overflow-y:auto; overscroll-behavior:contain; animation:dsp-fade-in .14s ease-out; }
@keyframes dsp-fade-in { from { opacity:0; } to { opacity:1; } }
.dsp-selbar { display:inline-flex; align-items:center; padding:4px; border-radius:12px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l2); box-shadow:0 6px 20px rgb(0 0 0 / .15); }
.dsp-selbar .dsp-btn { padding:4px 10px; border-radius:8px; }
.dsp-card-float, .dsp-editor-float { width:min(336px, calc(100% - 16px)); border-radius:12px; box-shadow:0 8px 28px rgb(0 0 0 / .17); }
.dsp-card, .dsp-editor-card { width:100%; border:1px solid var(--dsw-alias-border-l2); border-radius:12px; background:var(--dsw-alias-bg-layer-1); box-shadow:none; }
.dsp-card { padding:10px 11px; display:flex; flex-direction:column; gap:8px; }
.dsp-editor-card { padding:11px; display:flex; flex-direction:column; gap:8px; }
.dsp-card-item { display:flex; flex-direction:column; gap:6px; }
.dsp-card-item + .dsp-card-item { margin-top:1px; padding-top:9px; border-top:1px solid var(--dsw-alias-border-l1); }
.dsp-card .dsp-comment-body { max-height:176px; overflow-y:auto; }
.dsp-quote { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; padding-left:8px; border-left:2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, transparent); white-space:pre-wrap; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
.dsp-comment-body { color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.65; white-space:pre-wrap; overflow-wrap:anywhere; }
.dsp-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsp-meta-actions { display:inline-flex; align-items:center; gap:1px; }
.dsp-icon-action { display:inline-flex; align-items:center; gap:3px; min-height:24px; padding:3px 6px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; line-height:1.4; cursor:pointer; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.dsp-icon-action:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-primary); }
.dsp-icon-action:disabled { opacity:.5; cursor:default; }
.dsp-icon-action-accent { color:var(--dsw-alias-brand-primary); font-weight:550; }
.dsp-icon-action-accent:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color:var(--dsw-alias-brand-primary); }
.dsp-stale { color:var(--dsw-alias-state-warn-primary); display:inline-flex; align-items:center; gap:3px; }
.dsp-tag { display:inline-flex; align-items:center; padding:0 6px; height:18px; border-radius:5px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color:var(--dsw-alias-brand-primary); font-size:10.5px; font-weight:600; }
.dsp-editor-kind { display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--dsw-alias-label-secondary); }
.dsp-editor-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.dsp-editor-actions { display:inline-flex; align-items:center; gap:6px; }

/* 按钮与输入 */
.dsp-btn { display:inline-flex; align-items:center; justify-content:center; gap:4px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border-radius:8px; padding:5px 11px; font:inherit; font-size:12px; line-height:1.4; cursor:pointer; white-space:nowrap; transition:background .12s ease, border-color .12s ease, color .12s ease; }
.dsp-btn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); }
.dsp-btn:disabled { opacity:.5; cursor:default; }
.dsp-btn-primary { color:var(--dsw-alias-bg-base); border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-brand-primary); font-weight:550; }
.dsp-btn-primary:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-bg-base)); border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-bg-base)); }
.dsp-btn-sm { padding:4px 9px; font-size:11.5px; border-radius:8px; }
.dsp-linkbtn { display:inline-flex; align-items:center; gap:3px; min-height:24px; border:0; background:none; padding:2px 4px; border-radius:5px; color:var(--dsw-alias-brand-primary); font:inherit; font-size:11.5px; line-height:1.4; cursor:pointer; }
.dsp-linkbtn:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.dsp-linkbtn:disabled { opacity:.5; cursor:default; }
.dsp-textarea { width:100%; min-height:80px; max-height:200px; resize:vertical; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); padding:8px 9px; font:inherit; font-size:13px; line-height:1.6; outline:none; }
.dsp-textarea:focus { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.dsp-count { color:var(--dsw-alias-label-secondary); font-weight:500; font-size:11px; font-variant-numeric:tabular-nums; }
.dsp-count-over { color:var(--dsw-alias-state-error-primary); }
.dsp-error-text { color:var(--dsw-alias-state-error-primary); font-size:11.5px; line-height:1.5; overflow-wrap:anywhere; }
.dsp-editor-error { display:flex; flex-wrap:wrap; align-items:center; gap:2px 6px; color:var(--dsw-alias-state-warn-primary); font-size:11.5px; line-height:1.5; }
.dsp-note { display:flex; flex-direction:column; gap:2px; padding:7px 9px; border-radius:9px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; overflow-wrap:anywhere; }
.dsp-note-label { font-size:11px; opacity:.8; }

/* 批注总览 */
.dsp-overview { position:absolute; inset:0; z-index:30; display:flex; flex-direction:column; background:var(--dsw-alias-bg-base); animation:dsp-overview-in .16s ease-out; }
@keyframes dsp-overview-in { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
.dsp-overview-head { flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 10px 10px 14px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.dsp-overview-title { display:inline-flex; align-items:center; gap:6px; font-size:14px; font-weight:600; color:var(--dsw-alias-label-primary); }
.dsp-overview-title > svg { color:var(--dsw-alias-brand-primary); }
.dsp-overview-actions { display:inline-flex; align-items:center; gap:4px; }
.dsp-overview-body { flex:1 1 auto; min-height:0; overflow-y:auto; padding:10px 14px 28px; display:flex; flex-direction:column; gap:8px; }
.dsp-overview-summary { color:var(--dsw-alias-label-secondary); font-size:11.5px; padding:0 1px 2px; font-variant-numeric:tabular-nums; }
.dsp-dot { margin:0 4px; opacity:.6; }
.dsp-group-title { margin-top:8px; padding:0 1px; font-size:11.5px; font-weight:600; color:var(--dsw-alias-label-secondary); display:flex; align-items:center; gap:4px; }
.dsp-group-title-warn { color:var(--dsw-alias-state-warn-primary); }
.dsp-item { display:flex; flex-direction:column; gap:6px; padding:10px 11px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); }
.dsp-item-resolved { background:var(--dsw-alias-bg-layer-2); border-color:transparent; }
.dsp-item-resolved .dsp-comment-body, .dsp-item-resolved .dsp-quote { color:var(--dsw-alias-label-secondary); }
.dsp-item-doc { display:flex; }
.dsp-item-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsp-item-actions { display:inline-flex; align-items:center; gap:1px; }
.dsp-item-stale { font-size:11px; }
.dsp-no-comments { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.65; padding:2px 1px 4px; }
.dsp-resolved { display:flex; flex-direction:column; gap:8px; margin-top:6px; }
.dsp-resolved-toggle { align-self:flex-start; display:inline-flex; align-items:center; gap:4px; min-height:24px; border:0; background:none; padding:3px 2px; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
.dsp-resolved-toggle:hover { color:var(--dsw-alias-label-primary); }
.dsp-chevron { display:inline-flex; transition:transform .12s ease; }
.dsp-chevron-open { transform:rotate(180deg); }
.dsp-toast { position:absolute; left:50%; bottom:16px; transform:translateX(-50%); z-index:40; display:flex; align-items:center; gap:7px; max-width:calc(100% - 24px); padding:8px 11px 8px 12px; border-radius:11px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l2); box-shadow:0 8px 24px rgb(0 0 0 / .18); color:var(--dsw-alias-label-primary); font-size:12px; line-height:1.5; animation:dsp-toast-in .16s ease-out; }
@keyframes dsp-toast-in { from { opacity:0; transform:translate(-50%,6px); } to { opacity:1; transform:translate(-50%,0); } }
.dsp-toast > svg { color:var(--dsw-alias-brand-primary); }
.dsp-toast-error > svg { color:var(--dsw-alias-state-warn-primary); }
.dsp-toast-text { min-width:0; overflow:hidden; overflow-wrap:anywhere; white-space:normal; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
.dsp-toast-action { flex:0 0 auto; min-height:24px; border:0; background:none; padding:2px 5px; border-radius:5px; color:var(--dsw-alias-brand-primary); font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
.dsp-toast-action:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.dsp-toast-action:disabled { opacity:.45; cursor:default; }

/* 状态与提示 */
.dsp-state { display:flex; flex-direction:column; align-items:center; gap:10px; padding:40px 22px; text-align:center; color:var(--dsw-alias-label-secondary); font-size:12.5px; line-height:1.7; }
.dsp-empty-icon { display:inline-flex; align-items:center; justify-content:center; width:44px; height:44px; border-radius:15px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-brand-primary); }
.dsp-empty-title { color:var(--dsw-alias-label-primary); font-size:13.5px; font-weight:550; }
.dsp-warn { margin:8px 14px 0; padding:7px 10px; border-radius:10px; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-state-warn-primary); font-size:12px; }
.dsp-sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }

/* 右上角会话面板 */
.dsp-panel-list { display:flex; flex-direction:column; min-width:0; color:var(--dsw-alias-label-primary); }
.dsp-panel-row { display:flex; align-items:center; gap:8px; min-width:0; min-height:28px; }
.dsp-panel-body { flex:1 1 auto; min-width:0; display:flex; align-items:center; gap:8px; height:28px; padding:0; margin:0; border:0; background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; appearance:none; }
.dsp-panel-icon { display:inline-flex; align-items:center; flex:none; color:var(--dsw-alias-label-secondary); }
.dsp-panel-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; color:var(--dsw-alias-label-primary); }
.dsp-panel-body:hover .dsp-panel-title { color:var(--dsw-alias-brand-primary); }
.dsp-panel-trailing { flex:none; padding-right:4px; color:var(--dsw-alias-label-secondary); font-size:11.5px; font-variant-numeric:tabular-nums; }
.dsp-panel-more { align-self:flex-start; border:0; background:none; margin:0; padding:4px 0 4px 24px; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; border-radius:6px; }
.dsp-panel-more:hover { color:var(--dsw-alias-label-primary); }

.dsp-switcher:focus-visible, .dsp-iconbtn:focus-visible, .dsp-toolbtn:focus-visible, .dsp-btn:focus-visible, .dsp-linkbtn:focus-visible, .dsp-id-btn:focus-visible, .dsp-back:focus-visible, .dsp-chip:focus-visible, .dsp-draft:focus-visible, .dsp-search-input:focus-visible, .dsp-search-clear:focus-visible, .dsp-badge:focus-visible, .dsp-icon-action:focus-visible, .dsp-resolved-toggle:focus-visible, .dsp-toast-action:focus-visible, .dsp-panel-body:focus-visible, .dsp-panel-more:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
@media (prefers-reduced-motion: reduce) {
  .dsp-chevron, .dsp-btn, .dsp-iconbtn, .dsp-toolbtn, .dsp-switcher, .dsp-switcher > svg:last-child, .dsp-draft, .dsp-draft-go, .dsp-mark, .dsp-badge, .dsp-chip, .dsp-id-btn, .dsp-back, .dsp-icon-action, .dsp-search-input, .dsp-linkbtn, .dsp-toast-action { transition:none; }
  .dsp-mark-new, .dsp-overview, .dsp-toast, .dsp-float-ready { animation:none; }
}
`

    function StyleTag() {
      return h('style', { 'data-dsp-style': '' }, CSS_TEXT)
    }

    /** 贴在 root 内的绝对定位浮层：随滚动与尺寸变化重算位置，始终让出 sticky 头部。 */
    function Floating({ rootRef, headerRef, getAnchor, version, prefer = 'below', className, role, children, ...rest }) {
      const ref = useRef(null)
      const anchorRef = useRef(getAnchor)
      anchorRef.current = getAnchor
      const [pos, setPos] = useState(null)
      const compute = useCallback(() => {
        const root = rootRef.current
        const el = ref.current
        if (!root || !el) return
        const anchor = anchorRef.current ? anchorRef.current() : null
        if (!anchor) {
          setPos(null)
          return
        }
        const box = root.getBoundingClientRect()
        const header = headerRef?.current
        const top = header ? Math.max(box.top, header.getBoundingClientRect().bottom) : box.top
        const safe = { left: box.left, top, width: box.width, height: box.bottom - top }
        // 浮层永远不超过头部以下的可用高度；内容过多时在浮层内部滚动，保证底部操作可达。
        const available = Math.max(48, Math.floor(box.bottom - top - 16))
        el.style.maxHeight = available + 'px'
        el.style.overflowY = 'auto'
        const next = placeFloating({ anchor, container: safe, size: { width: el.offsetWidth, height: el.offsetHeight }, gap: 8, margin: 8, prefer })
        const positioned = { x: next.x, y: next.y + Math.round(top - box.top), maxHeight: available }
        setPos(current => (current && current.x === positioned.x && current.y === positioned.y && current.maxHeight === positioned.maxHeight ? current : positioned))
      }, [rootRef, headerRef, prefer])
      useLayoutEffect(() => { compute() }, [compute, version])
      useEffect(() => {
        const root = rootRef.current
        const scroll = root ? root.querySelector('.dsp-scroll') : null
        window.addEventListener('resize', compute)
        if (scroll) scroll.addEventListener('scroll', compute, { passive: true })
        let observer = null
        if (typeof ResizeObserver === 'function' && ref.current) {
          observer = new ResizeObserver(compute)
          observer.observe(ref.current)
        }
        return () => {
          window.removeEventListener('resize', compute)
          if (scroll) scroll.removeEventListener('scroll', compute)
          if (observer) observer.disconnect()
        }
      }, [compute, rootRef])
      return h('div', {
        ref, role, 'data-dsp-overlay': '',
        className: 'dsp-float ' + className + (pos ? ' dsp-float-ready' : ''),
        style: pos ? { left: pos.x + 'px', top: pos.y + 'px', maxHeight: pos.maxHeight + 'px' } : { left: '0px', top: '0px' },
        ...rest,
      }, children)
    }

    function CommentItem({ comment, locatable, resolved, resolving, busy, onLocate, onEdit, onResolve, t, lang }) {
      const documentLevel = isDocumentComment(comment)
      return h('div', { className: 'dsp-item' + (resolved ? ' dsp-item-resolved' : '') },
        documentLevel
          ? h('div', { className: 'dsp-item-doc' }, h('span', { className: 'dsp-tag' }, t('annotation.documentLevel')))
          : h('div', { className: 'dsp-quote' }, comment.quote),
        h('div', { className: 'dsp-comment-body' }, comment.body),
        resolved && typeof comment.note === 'string' && comment.note !== ''
          ? h('div', { className: 'dsp-note' }, h('span', { className: 'dsp-note-label' }, t('annotation.noteLabel')), h('span', null, comment.note))
          : null,
        !documentLevel && locatable === false
          ? h('div', { className: 'dsp-stale dsp-item-stale' }, h(Icon, { name: 'warning', size: 12 }), t('annotation.sourceChanged'))
          : null,
        h('div', { className: 'dsp-item-meta' },
          h('span', { title: formatTime(comment.createdAt, lang) }, formatRelativeTime(comment.createdAt, Date.now(), lang)),
          h('span', { className: 'dsp-item-actions' },
            locatable !== false && !documentLevel
              ? h('button', { type: 'button', className: 'dsp-icon-action', onClick: onLocate }, t('action.locate'))
              : null,
            !resolved
              ? h('button', { type: 'button', className: 'dsp-icon-action', onClick: onEdit }, h(Icon, { name: 'edit', size: 12 }), t('action.edit'))
              : null,
            !resolved
              ? h('button', { type: 'button', className: 'dsp-icon-action dsp-icon-action-accent', disabled: busy === true, onClick: onResolve },
                h(Icon, { name: 'check', size: 12 }), resolving ? t('action.resolving') : t('action.resolve'))
              : null,
          ),
        ),
      )
    }

    /* -------------------------------------------------------------- drag-drop */

    function sameWorkspacePath(a, b) {
      return String(a).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
        === String(b).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
    }

    /**
     * 草稿拖到输入框：文档级跟踪拖拽生命周期，找出可接收的输入框并显示投放层；
     * 松手后让输入框恢复光标，再用公开的 addReferences 插入引用芯片。
     */
    function createDraftDrop(catalog, inputOf, t) {
      const composers = new Map()
      const listeners = new Set()
      let snapshot = null
      let installed = false
      let doc = null

      const emit = () => {
        for (const listener of Array.from(listeners)) {
          try { listener() } catch { /* 单个订阅者异常不影响投放 */ }
        }
      }
      const setSnapshot = next => {
        snapshot = next
        emit()
      }
      const subscribe = listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
      const getSnapshot = () => snapshot

      function editable(card) {
        return card.isConnected && card.querySelector('[data-composer-input][contenteditable="true"]') !== null
      }

      function start(event) {
        const payload = readDraftDrag(event.dataTransfer)
        const targets = []
        if (payload) {
          for (const [card, sessionId] of composers) {
            if (targets.some(target => target.sessionId === sessionId)) continue
            if (!editable(card)) continue
            const rect = card.getBoundingClientRect()
            if (rect.width <= 0 || rect.height <= 0) continue
            const top = card.ownerDocument?.elementsFromPoint?.(rect.left + rect.width / 2, rect.top + rect.height / 2)
              ?.find(element => element.closest('[data-drop-zone]') === null)
            if (top === undefined || !card.contains(top)) continue
            const input = inputOf(sessionId)
            if (!input || input.canInsertReferences?.() !== true) continue
            const cached = catalog.peek(sessionId)
            if (cached?.workspace?.path && payload.workspace !== '' && !sameWorkspacePath(cached.workspace.path, payload.workspace)) continue
            targets.push({ sessionId, left: rect.left, top: rect.top, width: rect.width, height: rect.height })
          }
        }
        setSnapshot(targets.length === 0 ? null : { ...payload, targets })
      }
      const end = () => { if (snapshot !== null) setSnapshot(null) }
      const move = event => { if (event.buttons === 0) end() }

      function install() {
        if (installed || typeof document === 'undefined') return
        doc = document
        installed = true
        doc.addEventListener('dragstart', start)
        doc.addEventListener('dragend', end)
        doc.addEventListener('drop', end)
        doc.addEventListener('mousemove', move)
      }
      function uninstall() {
        if (!installed || doc === null) return
        installed = false
        doc.removeEventListener('dragstart', start)
        doc.removeEventListener('dragend', end)
        doc.removeEventListener('drop', end)
        doc.removeEventListener('mousemove', move)
        doc = null
      }

      function register(card, sessionId) {
        composers.set(card, sessionId)
        install()
        return () => {
          composers.delete(card)
          if (composers.size === 0) {
            uninstall()
            end()
          }
        }
      }

      function drop(sessionId) {
        const current = snapshot
        setSnapshot(null)
        if (current === null) return
        const input = inputOf(sessionId)
        if (!input) return
        if (typeof input.focus === 'function') input.focus()
        if (input.canInsertReferences?.() !== true) {
          input.notify?.('error', t('plan.cantInsert'))
          return
        }
        catalog.load(sessionId, { force: true }).then(state => {
          const draft = (state?.drafts ?? []).find(item => item.id === current.id)
          const workspace = state?.workspace?.path ?? ''
          if (!draft || (current.workspace !== '' && workspace !== '' && !sameWorkspacePath(workspace, current.workspace))) {
            input.notify?.('error', t('plan.onlyCurrentWorkspace'))
            return
          }
          if (input.canInsertReferences?.() !== true) {
            input.notify?.('error', t('plan.cantInsert'))
            return
          }
          if (!input.addReferences([draftReference(draft)])) input.notify?.('error', t('plan.insertFailed'))
        }).catch(() => {
          input.notify?.('error', t('plan.workspaceCheckFailed'))
        })
      }

      function dispose() {
        composers.clear()
        uninstall()
        listeners.clear()
        snapshot = null
      }

      return { register, drop, subscribe, getSnapshot, dispose }
    }

    /* ---------------------------------------------------------------- plugin */

    return {
      inject: ['slots', 'locale'],
      __internal: {
        parseBlocks, parseInline, locateQuote, formatTime, formatRelativeTime,
        plainFromBlocks, renderBlocks, placeFloating, filterDrafts, groupAnchors, draftPlainText, openCount,
        draftReference, draftReferenceText, beginDraftDrag, readDraftDrag,
        isPlanQuery, planCandidatesFrom, planCandidate, resolvePlanEnter,
        visualPathFromFence, visualizePathOfBlock, buildVisualDocument, readVisualTheme, sameWorkspacePath, VISUAL_CSP,
        MESSAGES, messageText,
      },
      apply(ctx) {
        const locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined
        ctx.effect(() => locale.register(LOCALE_NS, MESSAGES), 'discussion-plan: locale dictionaries')
        const t = locale.bind(LOCALE_NS)
        const activeLanguage = () => {
          const active = locale.getLocale?.().active
          return typeof active === 'string' && /^zh(?:[-_]|$)/i.test(active) ? 'zh' : 'en'
        }
        function useLocale() {
          const subscribe = useCallback(listener => locale.subscribe(listener), [])
          const getSnapshot = useCallback(() => locale.getSnapshot(), [])
          useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
          return activeLanguage()
        }

        const hub = createHub(ctx)
        ctx.effect(() => {
          hub.start()
          return () => hub.dispose()
        }, 'discussion-plan: client hub')

        /* ---------- 输入框：/plan: 引用草稿 ---------- */

        const catalog = createDraftCatalog()

        function sessionInput(sessionId) {
          const get = name => (typeof ctx.get === 'function' ? ctx.get(name) : undefined)
          const sessions = get('sessions')
          const conversation = get('conversation')
          let actx = null
          try {
            if (typeof sessions?.binding === 'function') actx = sessions.binding(sessionId)?.ctx ?? null
            if (actx === null && typeof sessions?.scope === 'function') actx = sessions.scope(sessionId) ?? null
          } catch { actx = null }
          if (actx === null || typeof conversation?.input?.for !== 'function') return null
          try { return conversation.input.for(actx) ?? null } catch { return null }
        }

        function notifyComposer(sessionId, level, text) {
          const input = sessionInput(sessionId)
          if (input && typeof input.notify === 'function') input.notify(level, text)
        }

        /** 回车认领后，等输入机回到可编辑状态，再把行首 token 换成芯片。 */
        function scheduleReferenceInsert(input, reference, span) {
          let attempts = 0
          const attempt = () => {
            attempts += 1
            const snapshot = input.state?.getSnapshot?.()
            if (!snapshot) return
            if (snapshot.draftRev !== span.draftRev) return
            if (snapshot.phase !== 'plain') {
              if (attempts < 40) setTimeout(attempt, 25)
              return
            }
            if (typeof input.insertReference === 'function') input.insertReference(reference, span)
          }
          setTimeout(attempt, 0)
        }

        const planSource = {
          trigger: '/',
          name: PLAN_SOURCE,
          order: 40,
          showGroupTitle: false,
          async candidates(session, req) {
            if (!isPlanQuery(req?.query)) return []
            let state
            try {
              state = await catalog.load(session.sessionId)
            } catch {
              return []
            }
            if (req?.signal?.aborted) return []
            return planCandidatesFrom(state?.drafts ?? [], req.query).map(draft => planCandidate(draft, t, activeLanguage()))
          },
          onPick(pick) {
            const id = pick?.candidate?.value ?? pick?.candidate?.name
            if (typeof id !== 'string' || id === '') return undefined
            return { insert: draftReference({ id, title: pick?.candidate?.label ?? id }) }
          },
          codec: {
            clipboardText: ref => '/' + PLAN_PREFIX + ref,
            async serialize(ref) {
              return draftReferenceText(catalog.titleOf(ref), ref, t)
            },
          },
          openReference(_session, reference) {
            const id = reference?.ref
            if (typeof id !== 'string' || id === '') return false
            return hub.openDraftInSidebar(id)
          },
          async matchEnter(session, line, signal) {
            const trimmed = typeof line === 'string' ? line.trim() : ''
            if (!/^\/plan:/i.test(trimmed)) return undefined
            let state
            try {
              state = await catalog.load(session.sessionId, { force: true })
            } catch {
              if (!signal?.aborted) notifyComposer(session.sessionId, 'error', t('plan.listUnavailable'))
              return 'handled'
            }
            if (signal?.aborted) return 'handled'
            const outcome = resolvePlanEnter(state?.drafts ?? [], trimmed)
            if (outcome === null) return 'handled'
            if (outcome.kind === 'none') {
              notifyComposer(session.sessionId, 'error', outcome.needle === '' ? t('plan.needQuery') : t('plan.notFound', { needle: outcome.needle }))
              return 'handled'
            }
            if (outcome.kind === 'ambiguous') {
              notifyComposer(session.sessionId, 'error', t('plan.ambiguous', { needle: outcome.needle }))
              return 'handled'
            }
            const input = sessionInput(session.sessionId)
            if (input === null) return 'handled'
            const snapshot = input.state?.getSnapshot?.()
            if (!snapshot) return 'handled'
            const raw = typeof snapshot.draft === 'string' ? snapshot.draft : trimmed
            const start = raw.length - raw.trimStart().length
            scheduleReferenceInsert(input, draftReference(outcome.draft), { start, end: start + trimmed.length, draftRev: snapshot.draftRev })
            return 'handled'
          },
        }

        ctx.inject(['inputTriggers'], scope => {
          const triggers = scope.inputTriggers ?? (typeof scope.get === 'function' ? scope.get('inputTriggers') : undefined)
          if (!triggers || typeof triggers.registerSource !== 'function') return
          scope.effect(() => triggers.registerSource(planSource), 'discussion-plan: draft trigger source')
        })

        /* ---------- 拖拽草稿到输入框 ---------- */

        const draftDrop = createDraftDrop(catalog, sessionInput, t)
        ctx.effect(() => () => draftDrop.dispose(), 'discussion-plan: draft drop')

        /** 在输入框浮层里放一个隐藏探针，借它找到所在会话的输入框卡片并登记。 */
        function ComposerDropProbe({ sessionId }) {
          const probeRef = useRef(null)
          useEffect(() => {
            const card = probeRef.current?.closest?.('[data-composer-card]') ?? null
            return card === null ? undefined : draftDrop.register(card, sessionId)
          }, [sessionId])
          return h('span', { ref: probeRef, hidden: true, 'data-dsp-drop-probe': '' })
        }

        /** 拖动草稿时盖在可接收的输入框上的投放层；松手后由 draftDrop 插入引用。 */
        function DraftDropOverlay({ drop, useDocumentPortal }) {
          useLocale()
          const Portal = useDocumentPortal()
          const snap = useSyncExternalStore(drop.subscribe, drop.getSnapshot, drop.getSnapshot)
          if (snap === null) return null
          return h(Portal, null, snap.targets.map(target => h('div', {
            key: target.sessionId,
            'data-drop-zone': '',
            style: {
              position: 'fixed', left: target.left + 'px', top: target.top + 'px', width: target.width + 'px', height: target.height + 'px',
              zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxSizing: 'border-box',
              pointerEvents: 'auto', borderRadius: '14px', border: '1.5px dashed var(--dsw-alias-brand-primary)',
              background: 'color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-base))',
              color: 'var(--dsw-alias-brand-primary)', fontSize: '12.5px', fontWeight: 550, lineHeight: 1.4,
            },
            onDragOver: event => {
              event.preventDefault()
              event.stopPropagation()
              if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
            },
            onDrop: event => {
              event.preventDefault()
              event.stopPropagation()
              drop.drop(target.sessionId)
            },
          }, h(Icon, { name: 'chat', size: 16 }), t('plan.dropHint'))))
        }

        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay', id: 'discussion-plan.drop-probe',
        }, ComposerDropProbe))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'discussion-plan.drop-overlay', locale: LOCALE_NS, inject: () => ({ drop: draftDrop }),
        }, DraftDropOverlay))

        /* ---------- 内嵌 HTML：讨论区与聊天消息共用的卡片 ---------- */

        function VisualCard({ sessionId, draftId, path }) {
          useLocale()
          const [state, setState] = useState({ status: 'loading', path: '', html: '', error: null })
          const [expanded, setExpanded] = useState(false)
          const [contentHeight, setContentHeight] = useState(null)
          const [reloadTick, setReloadTick] = useState(0)
          const frameRef = useRef(null)

          useEffect(() => {
            let cancelled = false
            setContentHeight(null)
            setExpanded(false)
            setState(current => (current.status === 'ready' && current.path === path ? current : { status: 'loading', path, html: '', error: null }))
            let query = 'visual?sessionId=' + encodeURIComponent(sessionId) + '&path=' + encodeURIComponent(path)
            if (typeof draftId === 'string' && draftId !== '') query += '&draftId=' + encodeURIComponent(draftId)
            request(query).then(value => {
              if (cancelled) return
              setState({ status: 'ready', path, html: typeof value?.html === 'string' ? value.html : '', error: null })
            }).catch(error => {
              if (cancelled) return
              setState({ status: 'error', path, html: '', error })
            })
            return () => { cancelled = true }
          }, [sessionId, draftId, path, reloadTick])

          const documentHtml = useMemo(() => (state.status === 'ready' ? buildVisualDocument(state.html, readVisualTheme()) : ''), [state.status, state.html])

          const pushTheme = useCallback(() => {
            const frame = frameRef.current
            if (!frame || typeof frame.contentWindow?.postMessage !== 'function') return
            try {
              frame.contentWindow.postMessage({ type: 'dsh-visual-theme', css: readVisualTheme() }, '*')
            } catch { /* iframe 尚未就绪时忽略，load 后会再推一次 */ }
          }, [])

          useEffect(() => {
            if (documentHtml === '') return undefined
            pushTheme()
            let observer = null
            let media = null
            const onChange = () => pushTheme()
            if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
              try {
                observer = new MutationObserver(onChange)
                if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class', 'style', 'data-theme'] })
                observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-ds-dark-theme'] })
              } catch { observer = null }
            }
            if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
              media = window.matchMedia('(prefers-color-scheme: dark)')
              if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange)
            }
            return () => {
              if (observer) observer.disconnect()
              if (media && typeof media.removeEventListener === 'function') media.removeEventListener('change', onChange)
            }
          }, [documentHtml, pushTheme])

          // iframe 内的引导脚本上报内容高度：高度贴合内容，超过默认上限（360 像素）时才出现“展开”，展开后最多到 min(78vh, 1000px)，仍超出则页面内滚动。
          useEffect(() => {
            if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
            const onMessage = event => {
              const frame = frameRef.current
              if (!frame || event.source !== frame.contentWindow) return
              const data = event.data
              if (!data || data.type !== 'dsh-visual-height' || typeof data.height !== 'number' || !Number.isFinite(data.height)) return
              const next = Math.max(60, Math.min(20000, Math.ceil(data.height)))
              setContentHeight(current => (current === next ? current : next))
            }
            window.addEventListener('message', onMessage)
            return () => window.removeEventListener('message', onMessage)
          }, [])

          const canExpand = contentHeight !== null && contentHeight > 360 + 1
          const frameHeight = contentHeight ?? 360

          return h('div', { className: 'dsp-visual' },
            h('div', { className: 'dsp-visual-head' },
              h('span', { className: 'dsp-visual-name', title: path }, path),
              canExpand ? h('button', {
                type: 'button', className: 'dsp-visual-toggle', 'aria-expanded': expanded,
                onClick: () => setExpanded(value => !value),
              }, expanded ? t('action.collapse') : t('action.expand')) : null,
            ),
            state.status === 'ready'
              ? h('iframe', {
                ref: frameRef, className: 'dsp-visual-frame', title: t('visual.frameTitle', { path }),
                sandbox: 'allow-scripts', srcDoc: documentHtml, onLoad: pushTheme,
                style: { height: frameHeight + 'px', maxHeight: expanded ? 'min(78vh, 1000px)' : '360px' },
              })
              : state.status === 'error'
                ? h('div', { className: 'dsp-visual-state dsp-visual-error', role: 'status' },
                  h(Icon, { name: 'warning', size: 14 }), h('span', { className: 'dsp-visual-error-text' }, state.error ? messageText(state.error, t) : t('visual.loadFailed')),
                  h('button', { type: 'button', className: 'dsp-linkbtn', onClick: () => setReloadTick(value => value + 1) }, t('action.retry')))
                : h('div', { className: 'dsp-visual-state', role: 'status' }, t('visual.loading')),
          )
        }

        /** 聊天消息里的 `visualize` 围栏：流式时保留默认代码块，定稿后内容合法就换成卡片。 */
        function VisualizeFence({ code, streaming, children, sessionId }) {
          if (streaming) return children
          const path = visualPathFromFence(code)
          if (path === null || typeof sessionId !== 'string' || sessionId === '') return children
          return h(React.Fragment, null, h(StyleTag), h(VisualCard, { sessionId, path }))
        }

        ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
          name: 'conversation.chat.markdown.fence', key: VISUAL_FENCE, id: 'dsh-discussion-and-plan/fence/visualize', locale: LOCALE_NS,
        }, VisualizeFence))

        function useHubEntry(sessionId) {
          const subscribe = useCallback(listener => hub.subscribe(listener), [])
          const snapshot = useCallback(() => hub.getSnapshot(sessionId), [sessionId])
          return useSyncExternalStore(subscribe, snapshot, snapshot)
        }

        /* ---------- 右上角会话面板：当前会话涉及的草稿 ---------- */

        function SessionDraftsSection({ sessionId, dismissOverlay }) {
          useLocale()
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
                return h('div', {
                  key: draft.id, className: 'dsp-panel-row', 'data-session-panel-row': '',
                  draggable: true, title: t('plan.dragHintPanel'),
                  onDragStart: event => beginDraftDrag(event, draft, state.workspace?.path ?? ''),
                },
                  h('button', {
                    type: 'button', className: 'dsp-panel-body', 'data-row-part': 'body',
                    title: t('plan.openDraftTitle', { title: draft.title }),
                    onClick: () => {
                      hub.openDraftInSidebar(draft.id)
                      if (typeof dismissOverlay === 'function') dismissOverlay()
                    },
                  },
                  h('span', { className: 'dsp-panel-icon', 'data-row-part': 'icon', 'aria-hidden': true }, h(Icon, { name: 'chat', size: 16 })),
                  h('span', { className: 'dsp-panel-title', 'data-row-part': 'content' }, draft.title),
                  ),
                  count > 0 ? h('span', { className: 'dsp-panel-trailing', 'data-row-part': 'trailing', title: t('session.unresolvedTitle', { count }) }, count) : null,
                )
              }),
              list.length > 5
                ? h('button', { type: 'button', className: 'dsp-panel-more', onClick: () => setExpanded(value => !value) },
                  expanded ? t('action.collapse') : t('session.expandRemaining', { count: list.length - 5 }))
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
          const lang = useLocale()
          const sessionId = props.sessionId
          const info = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null
          const entry = useHubEntry(sessionId)
          const subscribeHub = useCallback(listener => hub.subscribe(listener), [])
          const focus = useSyncExternalStore(subscribeHub, hub.getFocusSnapshot, hub.getFocusSnapshot)
          const state = entry.state
          const nav = info?.tab?.navigation ?? null
          const navRevision = nav?.revision ?? 0
          const paramDraftId = nav?.params && typeof nav.params.draftId === 'string' ? nav.params.draftId : null
          const visible = info?.tab?.visible !== false

          const [selectedId, setSelectedId] = useState(null)
          const [view, setView] = useState('reader')
          const [libraryQuery, setLibraryQuery] = useState('')
          const [libraryFilter, setLibraryFilter] = useState('all')
          const [overviewOpen, setOverviewOpen] = useState(false)
          const [showResolved, setShowResolved] = useState(false)
          const [selection, setSelection] = useState(null)
          const [editor, setEditor] = useState(null)
          const [editorBody, setEditorBody] = useState('')
          const [editorSaving, setEditorSaving] = useState(false)
          const [editorError, setEditorError] = useState(null)
          const [editorNeedsConvert, setEditorNeedsConvert] = useState(false)
          const [card, setCard] = useState(null)
          const [editBody, setEditBody] = useState('')
          const [editSaving, setEditSaving] = useState(false)
          const [editError, setEditError] = useState(null)
          const [resolvingId, setResolvingId] = useState(null)
          const [undoBusy, setUndoBusy] = useState(false)
          const [toast, setToast] = useState(null)
          const [copied, setCopied] = useState(null)
          const [badges, setBadges] = useState([])
          const [flashId, setFlashId] = useState(null)

          const rootRef = useRef(null)
          const scrollRef = useRef(null)
          const headerRef = useRef(null)
          const wrapRef = useRef(null)
          const contentRef = useRef(null)
          const overviewTriggerRef = useRef(null)
          const lastTouchedRef = useRef('')
          const copyTimerRef = useRef(null)
          const focusTimerRef = useRef(null)
          const flashTimerRef = useRef(null)
          const hoverTimerRef = useRef(null)
          const closeTimerRef = useRef(null)
          const pointerDownRef = useRef(false)
          const toastSeqRef = useRef(0)
          const readerScrollRef = useRef(0)
          const captureRef = useRef(null)
          const unsavedRef = useRef(false)
          const effectiveIdRef = useRef(null)
          const viewRef = useRef(view)
          const editorRequestRef = useRef(0)
          const editRequestRef = useRef(0)
          const badgePointerDownRef = useRef(false)
          const badgeFocusOpenedRef = useRef(null)
          const cardTriggerRef = useRef(null)
          const cardFocusPendingRef = useRef(false)
          const suppressBadgeFocusRef = useRef(false)
          const lastFocusTickRef = useRef(focus.tick)
          viewRef.current = view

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
          const commentsKey = draft
            ? draft.comments.map(c => `${c.id}:${commentAnchor(c)}:${c.resolvedAt === null ? 'o' : 'r'}:${c.body}:${c.note ?? ''}`).join('|')
            : ''
          const signature = draft ? `${draft.id}|${draft.content}|${commentsKey}` : ''
          const sessionSet = new Set(state?.sessionDraftIds ?? [])
          const blocks = useMemo(() => (draft ? parseBlocks(draft.content) : []), [draft?.content])
          const plain = useMemo(() => plainFromBlocks(blocks), [blocks])
          const textMarks = []
          if (draft) {
            for (const comment of openComments) {
              if (isDocumentComment(comment)) continue
              const pos = locateQuote(plain, comment)
              if (pos) textMarks.push({ id: comment.id, start: pos.start, end: pos.end })
            }
          }
          const marksKey = textMarks.map(m => `${m.id}:${m.start}:${m.end}`).join('|')
          const activeKey = card ? card.ids.join(',') : ''
          const visualsOption = useMemo(() => ({ sessionId, draftId: draft?.id ?? null, component: VisualCard }), [sessionId, draft?.id])
          const rendered = useMemo(() => renderBlocks(blocks, {
            marks: textMarks, flashId, activeIds: new Set(activeKey === '' ? [] : activeKey.split(',')), visuals: visualsOption,
          }), [blocks, marksKey, flashId, activeKey, visualsOption])

          const editingLocked = editor !== null || card?.editId != null
          const originalEditBody = card?.editId && draft ? (draft.comments.find(c => c.id === card.editId)?.body ?? '') : ''
          const unsaved = (editor !== null && editorBody.trim() !== '') || (card?.editId != null && editBody !== originalEditBody)
          unsavedRef.current = unsaved
          effectiveIdRef.current = effectiveId
          const blockedOpen = entry.blockedOpen ?? null
          const editorAnchorLost = editor !== null && editor.kind === 'text' && draft !== null && editor.draftId === draft.id && editor.contentKey !== contentKey && locateQuote(plain, editor) === null
          const cardComments = card && draft
            ? card.ids.map(id => draft.comments.find(c => c.id === id)).filter(c => c && c.resolvedAt === null)
            : []
          const editingComment = card?.editId && draft ? draft.comments.find(c => c.id === card.editId) ?? null : null
          const editingCommentResolved = editingComment !== null && editingComment.resolvedAt !== null

          const openIdSet = new Set(openComments.map(c => c.id))

          /* ------------------------------------------------------------ hooks：同步与派生 */

          useEffect(() => {
            if (paramDraftId) {
              setSelectedId(paramDraftId)
              setView('reader')
            }
          }, [navRevision, paramDraftId])

          useEffect(() => {
            // 挂载时以标签导航参数为准；只有挂载之后新产生的打开请求才驱动切换。
            if (focus.tick === lastFocusTickRef.current) return
            lastFocusTickRef.current = focus.tick
            if (!focus.draftId) return
            const sameDraft = focus.draftId === effectiveIdRef.current
            const reading = viewRef.current === 'reader'
            setSelectedId(focus.draftId)
            lastTouchedRef.current = ''
            // 同一草稿的自动更新只刷新内容，不打断批注编辑、不强制滚动；用户主动打开时才回到顶部与阅读视图。
            if (focus.source === 'user' || !sameDraft || !reading) {
              setView('reader')
              setOverviewOpen(false)
              requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0 })
            }
          }, [focus])

          // 选中的草稿如果不是本会话最近涉及的一份，把它记入本会话。
          useEffect(() => {
            if (!visible || state === null || effectiveId === null || draft === null) return
            const key = `${sessionId}:${effectiveId}`
            if (lastTouchedRef.current === key) return
            lastTouchedRef.current = key
            hub.touch(sessionId, effectiveId).catch(() => { lastTouchedRef.current = '' })
          }, [visible, sessionId, effectiveId, state?.seq, draft?.id])

          // 切换草稿时清空临时状态与计时器，滚回顶部。
          useEffect(() => {
            if (hoverTimerRef.current !== null) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null }
            if (closeTimerRef.current !== null) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null }
            if (flashTimerRef.current !== null) { clearTimeout(flashTimerRef.current); flashTimerRef.current = null }
            if (focusTimerRef.current !== null) { clearTimeout(focusTimerRef.current); focusTimerRef.current = null }
            clearHighlight(HIGHLIGHT_FOCUS)
            clearHighlight(HIGHLIGHT_EDIT)
            editorRequestRef.current += 1
            editRequestRef.current += 1
            setSelection(null)
            setEditor(null)
            setEditorBody('')
            setEditorSaving(false)
            setEditorError(null)
            setEditorNeedsConvert(false)
            setCard(null)
            setEditBody('')
            setEditSaving(false)
            setEditError(null)
            cardTriggerRef.current = null
            badgeFocusOpenedRef.current = null
            cardFocusPendingRef.current = false
            suppressBadgeFocusRef.current = false
            setOverviewOpen(false)
            setShowResolved(false)
            setFlashId(null)
            setCopied(null)
            setToast(null)
            setUndoBusy(false)
            setResolvingId(null)
            readerScrollRef.current = 0
            if (scrollRef.current) scrollRef.current.scrollTop = 0
          }, [effectiveId])

          // 正文被模型改写后，旧的文字选区不能再当作原文锚点。
          useEffect(() => {
            if (selection === null) return
            if (selection.draftId !== draft?.id || selection.contentKey !== contentKey) setSelection(null)
          }, [contentKey, draft?.id, selection])

          // 正在编写文字批注时正文更新：能重新唯一定位就更新锚点上下文，继续编辑；找不到则保留输入并提示。
          useEffect(() => {
            if (editor === null || editor.kind !== 'text' || draft === null || editor.draftId !== draft.id) return
            if (editor.contentKey === contentKey) return
            const pos = locateQuote(plain, { quote: editor.quote, before: editor.before, after: editor.after })
            if (!pos) return
            const next = {
              ...editor, contentKey, start: pos.start, end: pos.end,
              before: plain.slice(Math.max(0, pos.start - 32), pos.start),
              after: plain.slice(pos.end, pos.end + 32),
            }
            setEditor(current => (current === editor ? next : current))
            // 正文变化后重新可唯一定位：解除之前“无法定位”的保存锁。
            setEditorNeedsConvert(false)
            setEditorError(null)
          }, [contentKey, plain, draft?.id, editor])

          // 正文更新使浮卡里的批注全部失效，或正在编辑的批注被模型解决：收起并提示。
          useEffect(() => {
            if (card === null) return
            if (card.editId !== null) {
              const target = draft ? draft.comments.find(c => c.id === card.editId) : null
              if (!target || target.resolvedAt !== null) {
                editRequestRef.current += 1
                setCard(current => (current ? { ...current, editId: null } : current))
                setEditBody('')
                setEditError(null)
                pushToast({ key: 'error.commentResolved' }, 3600, 'error')
              }
              return
            }
            if (draft && !card.ids.some(id => draft.comments.some(c => c.id === id && c.resolvedAt === null))) {
              setCard(null)
            }
          }, [signature, card, draft?.id])

          // 正在编写的文字批注：用编辑色标出引用范围。
          useEffect(() => {
            if (view !== 'reader' || !visible || editor === null || editor.kind !== 'text' || draft === null || editor.draftId !== draft.id) {
              clearHighlight(HIGHLIGHT_EDIT)
              return undefined
            }
            const content = contentRef.current
            const pos = content ? locateQuote(plain, editor) : null
            const range = content && pos ? rangeFromOffsets(content, pos.start, pos.end) : null
            if (range) setHighlight(HIGHLIGHT_EDIT, [range])
            else clearHighlight(HIGHLIGHT_EDIT)
            return () => clearHighlight(HIGHLIGHT_EDIT)
          }, [view, visible, editor, draft?.id, plain, contentKey])

          // 选区捕获：拖出正文边界松开也能收到 mouseup；selectionchange 兜底。
          useEffect(() => {
            if (!visible || view !== 'reader' || draft === null || editor !== null || (card && card.editId !== null)) return undefined
            let timer = null
            const run = () => { timer = null; if (captureRef.current) captureRef.current() }
            const onMouseUp = event => {
              const target = event.target
              if (target && typeof target.closest === 'function' && target.closest('[data-dsp-overlay]')) return
              pointerDownRef.current = false
              run()
            }
            const onSelectionChange = () => {
              if (timer !== null) clearTimeout(timer)
              timer = setTimeout(run, 150)
            }
            const onPointerUp = () => { pointerDownRef.current = false }
            document.addEventListener('mouseup', onMouseUp)
            document.addEventListener('selectionchange', onSelectionChange)
            document.addEventListener('pointerup', onPointerUp)
            return () => {
              if (timer !== null) clearTimeout(timer)
              document.removeEventListener('mouseup', onMouseUp)
              document.removeEventListener('selectionchange', onSelectionChange)
              document.removeEventListener('pointerup', onPointerUp)
            }
          }, [visible, view, draft?.id, editor !== null, card?.editId])

          // Esc：依次关闭总览、新建批注编辑器、浮卡编辑或浮卡；输入法组合态与保存中不响应。
          useEffect(() => {
            function onKeyDown(event) {
              const composing = event.isComposing === true || event.keyCode === 229
              if (overviewOpen && !composing && event.key === 'Tab') {
                // 总览是模态覆盖层：把 Tab 循环限制在面板内。
                const panel = rootRef.current ? rootRef.current.querySelector('.dsp-overview') : null
                if (panel) {
                  const items = Array.from(panel.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'))
                  if (items.length > 0) {
                    const first = items[0]
                    const last = items[items.length - 1]
                    const active = document.activeElement
                    if (event.shiftKey) {
                      if (active === first || !panel.contains(active)) { event.preventDefault(); last.focus() }
                    } else if (active === last || !panel.contains(active)) {
                      event.preventDefault()
                      first.focus()
                    }
                  }
                }
                return
              }
              if (event.key !== 'Escape' || composing) return
              if (overviewOpen) {
                event.preventDefault()
                setOverviewOpen(false)
                if (overviewTriggerRef.current) overviewTriggerRef.current.focus()
                return
              }
              if (editor !== null) {
                if (editorSaving) return
                event.preventDefault()
                closeEditor()
                return
              }
              if (card !== null) {
                if (card.editId !== null) {
                  if (editSaving) return
                  event.preventDefault()
                  cancelEdit()
                } else {
                  event.preventDefault()
                  closeCardAndReturnFocus()
                }
                return
              }
              if (selection !== null) {
                event.preventDefault()
                setSelection(null)
                try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
              }
            }
            document.addEventListener('keydown', onKeyDown)
            return () => document.removeEventListener('keydown', onKeyDown)
          }, [overviewOpen, editor, card, selection, editorSaving, editSaving])

          // 键盘在角标上按 Enter/空格固定浮卡后，把焦点送进浮卡里的第一个操作，避免再逐个经过其余角标。
          useEffect(() => {
            if (card === null || !cardFocusPendingRef.current) return
            cardFocusPendingRef.current = false
            const panel = rootRef.current ? rootRef.current.querySelector('.dsp-card-float') : null
            const first = panel ? panel.querySelector('button:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') : null
            if (first && typeof first.focus === 'function') first.focus()
          }, [card])

          // 点击浮卡外部：非编辑态关闭浮卡；编辑态保留输入。
          useEffect(() => {
            if (card === null) return undefined
            function onPointerDown(event) {
              if (card.editId !== null) return
              const target = event.target
              if (target && typeof target.closest === 'function' && target.closest('[data-dsp-overlay]')) return
              cancelHover()
              cancelClose()
              setCard(null)
            }
            document.addEventListener('pointerdown', onPointerDown, true)
            return () => document.removeEventListener('pointerdown', onPointerDown, true)
          }, [card])

          // 离开页面时清理计时器与高亮。
          useEffect(() => () => {
            editorRequestRef.current += 1
            editRequestRef.current += 1
            for (const timerRef of [copyTimerRef, focusTimerRef, flashTimerRef, hoverTimerRef, closeTimerRef]) {
              if (timerRef.current !== null) clearTimeout(timerRef.current)
              timerRef.current = null
            }
            clearHighlight(HIGHLIGHT_FOCUS)
            clearHighlight(HIGHLIGHT_EDIT)
          }, [])

          // Toast 自动消失：撤销仅在可见期间有效。
          useEffect(() => {
            if (toast === null) return undefined
            const timer = setTimeout(() => setToast(current => (current && current.id === toast.id ? null : current)), toast.ttl)
            return () => clearTimeout(timer)
          }, [toast])

          // 有未保存输入时，模型对别的草稿的自动打开先暂缓，等用户确认。
          useEffect(() => hub.setOpenGuard(draftId => draftId === effectiveIdRef.current || !unsavedRef.current), [])

          // 量角标：每条批注取它最后一段引用文字的最后一个行框，右上角放角标；同处合并。
          useLayoutEffect(() => {
            if (view !== 'reader' || draft === null || !visible) {
              setBadges(current => (current.length === 0 ? current : []))
              return undefined
            }
            const measure = () => {
              const content = contentRef.current
              const wrap = wrapRef.current
              if (!content || !wrap) {
                setBadges(current => (current.length === 0 ? current : []))
                return
              }
              const wrapRect = wrap.getBoundingClientRect()
              const els = content.querySelectorAll('[data-comment-ids]')
              const lastForId = new Map()
              for (const el of els) {
                const ids = (el.getAttribute('data-comment-ids') ?? '').split(',')
                for (const id of ids) if (id !== '') lastForId.set(id, el)
              }
              const anchors = []
              for (const [id, el] of lastForId) {
                if (!openIdSet.has(id)) continue
                const rects = Array.from(el.getClientRects()).filter(r => r.width > 0 || r.height > 0)
                const rect = rects.length > 0 ? rects[rects.length - 1] : el.getBoundingClientRect()
                if (rect.width === 0 && rect.height === 0) continue
                // 宽代码块或宽表格内部横向滚动后，引文可能被滚出可视区：这时不画悬空角标。
                const scroller = el.closest('.dsp-code, .dsp-table-wrap')
                if (scroller) {
                  const clip = scroller.getBoundingClientRect()
                  if (rect.right > clip.right + 1 || rect.right < clip.left || rect.top < clip.top - 1 || rect.top > clip.bottom) continue
                }
                anchors.push({ id, x: Math.round(rect.right - wrapRect.left - 2), y: Math.round(rect.top - wrapRect.top + 2) })
              }
              const next = groupAnchors(anchors)
              setBadges(current => (sameBadges(current, next) ? current : next))
            }
            measure()
            const content = contentRef.current
            const wrap = wrapRef.current
            // scroll 不冒泡，但能在捕获阶段收到代码块、表格等内部滚动容器的滚动。
            if (wrap) wrap.addEventListener('scroll', measure, true)
            let observer = null
            if (typeof ResizeObserver === 'function' && content) {
              observer = new ResizeObserver(measure)
              observer.observe(content)
            }
            let cancelled = false
            const fonts = document.fonts
            if (fonts && fonts.ready && typeof fonts.ready.then === 'function') {
              fonts.ready.then(() => { if (!cancelled) measure() }).catch(() => {})
            }
            return () => {
              cancelled = true
              if (wrap) wrap.removeEventListener('scroll', measure, true)
              if (observer) observer.disconnect()
            }
          }, [view, visible, draft?.id, draft?.content, signature])

          /* ------------------------------------------------------------ 通用小工具（组件内） */

          function rectForOffsets(start, end) {
            const content = contentRef.current
            if (!content) return null
            const range = rangeFromOffsets(content, start, end)
            if (!range) return null
            const rect = range.getBoundingClientRect()
            if (rect.width === 0 && rect.height === 0) return null
            return rectOf(rect)
          }

          function visibleSelectionRect() {
            if (selection === null || rootRef.current === null) return null
            const rect = rectForOffsets(selection.start, selection.end)
            if (!rect) return null
            const box = rootRef.current.getBoundingClientRect()
            if (rect.bottom < box.top || rect.top > box.bottom || rect.right < box.left || rect.left > box.right) return null
            return rect
          }

          function headerBelowAnchor() {
            const header = headerRef.current
            if (!header) return null
            const rect = header.getBoundingClientRect()
            return { left: rect.left + rect.width * 0.25, right: rect.right - rect.width * 0.25, top: rect.top, bottom: rect.bottom, width: rect.width * 0.5, height: rect.height }
          }

          function cardAnchorRect() {
            const content = contentRef.current
            if (!content || card === null) return null
            for (const id of card.ids) {
              let last = null
              for (const el of content.querySelectorAll('[data-comment-ids]')) {
                if ((el.getAttribute('data-comment-ids') ?? '').split(',').includes(id)) last = el
              }
              if (!last) continue
              const rects = Array.from(last.getClientRects()).filter(r => r.width > 0 || r.height > 0)
              const rect = rects.length > 0 ? rects[rects.length - 1] : last.getBoundingClientRect()
              if (rect.width === 0 && rect.height === 0) continue
              if (!card.pinned && rootRef.current) {
                const box = rootRef.current.getBoundingClientRect()
                if (rect.bottom < box.top || rect.top > box.bottom) return null
              }
              return rectOf(rect)
            }
            // 悬停打开的浮卡依附于正文里的引文；引文失效时收起，不跳到头部。固定打开（角标点击、从总览进入）才用头部锚点。
            if (!card.pinned) return null
            return headerBelowAnchor()
          }

          function editorAnchorRect() {
            if (editor === null) return null
            if (editor.kind === 'text') {
              const pos = locateQuote(plain, editor)
              const rect = pos ? rectForOffsets(pos.start, pos.end) : null
              if (rect) return rect
            }
            return headerBelowAnchor()
          }

          /* ------------------------------------------------------------ 计时器与浮卡 */

          function cancelHover() {
            if (hoverTimerRef.current !== null) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null }
          }

          function cancelClose() {
            if (closeTimerRef.current !== null) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null }
          }

          function scheduleOpen(ids) {
            if (ids.length === 0 || editor !== null || selection !== null || (card && card.editId !== null)) return
            if (card && card.pinned) return
            cancelClose()
            cancelHover()
            hoverTimerRef.current = setTimeout(() => {
              hoverTimerRef.current = null
              if (editor === null && selection === null) setCard({ ids, pinned: false, editId: null })
            }, HOVER_OPEN_MS)
          }

          function scheduleClose() {
            cancelHover()
            if (card && (card.pinned || card.editId !== null)) return
            if (closeTimerRef.current !== null) return
            closeTimerRef.current = setTimeout(() => {
              closeTimerRef.current = null
              setCard(current => (current && !current.pinned && current.editId === null ? null : current))
            }, HOVER_CLOSE_MS)
          }

          function closeCardAndReturnFocus() {
            setCard(null)
            const trigger = cardTriggerRef.current
            if (trigger && trigger.isConnected && typeof trigger.focus === 'function') {
              suppressBadgeFocusRef.current = true
              requestAnimationFrame(() => {
                if (trigger.isConnected) trigger.focus()
                setTimeout(() => { suppressBadgeFocusRef.current = false }, 0)
              })
            }
          }

          function badgeKeyOf(group) {
            return group.ids.join(',')
          }

          function handleBadgeFocus(group, event) {
            if (editingLocked) return
            if (badgePointerDownRef.current) return
            if (suppressBadgeFocusRef.current) { suppressBadgeFocusRef.current = false; return }
            const key = badgeKeyOf(group)
            badgeFocusOpenedRef.current = key
            cancelHover()
            cancelClose()
            setSelection(null)
            if (draft) setSelectedId(draft.id)
            cardTriggerRef.current = event.currentTarget
            setCard({ ids: group.ids, pinned: true, editId: null })
          }

          function handleBadgeBlur(group, event) {
            badgePointerDownRef.current = false
            const key = badgeKeyOf(group)
            if (badgeFocusOpenedRef.current !== key) return
            const related = event ? event.relatedTarget : null
            if (related && typeof related.closest === 'function' && related.closest('.dsp-card-float')) return
            badgeFocusOpenedRef.current = null
            setCard(current => (current && current.pinned && current.editId === null && current.ids.join(',') === key ? null : current))
          }

          function handleBadgeClick(group, event) {
            if (editingLocked) return
            event.stopPropagation()
            cancelHover()
            cancelClose()
            const key = badgeKeyOf(group)
            const fromPointer = badgePointerDownRef.current
            badgePointerDownRef.current = false
            cardTriggerRef.current = event.currentTarget
            if (!fromPointer && badgeFocusOpenedRef.current === key) {
              // 键盘 Enter/空格：焦点已在角标上打开过卡片，再送进卡片里的第一个操作。
              badgeFocusOpenedRef.current = null
              setSelection(null)
              setCard({ ids: group.ids, pinned: true, editId: null })
              cardFocusPendingRef.current = true
              return
            }
            badgeFocusOpenedRef.current = null
            if (card && card.pinned && card.ids.join(',') === key) setCard(null)
            else {
              setSelection(null)
              setCard({ ids: group.ids, pinned: true, editId: null })
            }
          }

          function handleContentPointerDown(event) {
            if (event.button !== undefined && event.button !== 0) return
            pointerDownRef.current = true
            // 无论后续是否进入编辑态，松开鼠标后都要恢复悬停打开。
            window.addEventListener('pointerup', () => { pointerDownRef.current = false }, { once: true })
            cancelHover()
            if (card && !card.pinned && card.editId === null) cancelClose()
          }

          function handleContentPointerOver(event) {
            if (pointerDownRef.current || editor !== null || selection !== null || (card && (card.pinned || card.editId !== null))) return
            const mark = event.target && typeof event.target.closest === 'function' ? event.target.closest('.dsp-mark') : null
            if (!mark || !contentRef.current || !contentRef.current.contains(mark)) return
            const ids = (mark.getAttribute('data-comment-ids') ?? '').split(',').filter(Boolean)
            scheduleOpen(ids)
          }

          function handleContentPointerOut(event) {
            const mark = event.target && typeof event.target.closest === 'function' ? event.target.closest('.dsp-mark') : null
            if (!mark) return
            const related = event.relatedTarget
            if (related && typeof related.closest === 'function' && related.closest('.dsp-mark') === mark) return
            scheduleClose()
          }

          /* ------------------------------------------------------------ 批注：添加 / 编辑 / 解决 */

          function pushToast(message, ttl = 2200, tone = 'ok', undo = null) {
            toastSeqRef.current += 1
            setToast({ id: toastSeqRef.current, message, tone, undo, ttl })
          }

          function captureSelection() {
            if (editor !== null || draft === null || (card && card.editId !== null)) return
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
            if (raw.trim() === '') {
              setSelection(null)
              return
            }
            try {
              const pre = document.createRange()
              pre.selectNodeContents(root)
              pre.setEnd(range.startContainer, range.startOffset)
              const rawStart = pre.toString().length
              const lead = raw.length - raw.trimStart().length
              const quote = raw.trim()
              const start = rawStart + lead
              const before = plain.slice(Math.max(0, start - 32), start)
              const after = plain.slice(start + quote.length, start + quote.length + 32)
              setSelection({
                draftId: draft.id, contentKey, quote, before, after,
                start, end: start + quote.length, count: Array.from(quote).length,
              })
            } catch {
              setSelection(null)
            }
          }
          captureRef.current = captureSelection

          function openEditorFromSelection() {
            if (!selection || !draft || selection.draftId !== draft.id || selection.contentKey !== contentKey) return
            cancelHover()
            cancelClose()
            setSelectedId(draft.id)
            setCard(null)
            editorRequestRef.current += 1
            setEditorNeedsConvert(false)
            setEditor({
              kind: 'text', draftId: draft.id, contentKey: selection.contentKey,
              quote: selection.quote, before: selection.before, after: selection.after,
              start: selection.start, end: selection.end,
            })
            setEditorBody('')
            setEditorError(null)
            setSelection(null)
            try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
          }

          function openDocComposer() {
            if (!draft) return
            cancelHover()
            cancelClose()
            setSelectedId(draft.id)
            setCard(null)
            setSelection(null)
            setOverviewOpen(false)
            editorRequestRef.current += 1
            setEditorNeedsConvert(false)
            setEditor({ kind: 'document', draftId: draft.id })
            setEditorBody('')
            setEditorError(null)
            setEditorSaving(false)
          }

          function closeEditor() {
            editorRequestRef.current += 1
            setEditor(null)
            setEditorBody('')
            setEditorError(null)
            setEditorNeedsConvert(false)
            setEditorSaving(false)
            clearHighlight(HIGHLIGHT_EDIT)
          }

          function convertEditorToDocument() {
            if (editor === null || editorSaving) return
            editorRequestRef.current += 1
            setEditor(current => (current && current.kind === 'text' ? { kind: 'document', draftId: current.draftId } : current))
            setEditorError(null)
            setEditorNeedsConvert(false)
            setEditorSaving(false)
            clearHighlight(HIGHLIGHT_EDIT)
          }

          async function submitEditor() {
            if (!draft || editor === null || editorSaving || editorAnchorLost || editorNeedsConvert) return
            if (editor.draftId !== draft.id) return
            const body = editorBody.trim()
            if (body === '') { setEditorError({ key: 'error.commentEmpty' }); return }
            if (body.length > MAX_BODY) { setEditorError({ key: 'error.commentTooLong', params: { max: MAX_BODY } }); return }
            let payload
            if (editor.kind === 'text') {
              let anchor = editor
              const pos = locateQuote(plain, editor)
              if (!pos) {
                setEditorNeedsConvert(true)
                setEditorError({ key: editor.contentKey !== contentKey ? 'error.anchorLostConvert' : 'error.anchorAmbiguous' })
                return
              }
              if (editor.contentKey !== contentKey || pos.start !== editor.start || pos.end !== editor.end) {
                anchor = {
                  ...editor, contentKey, start: pos.start, end: pos.end,
                  before: plain.slice(Math.max(0, pos.start - 32), pos.start),
                  after: plain.slice(pos.end, pos.end + 32),
                }
              }
              payload = { draftId: draft.id, anchor: 'text', quote: anchor.quote, before: anchor.before, after: anchor.after, body }
            } else {
              payload = { draftId: draft.id, anchor: 'document', body }
            }
            const submitted = editor
            const requestId = ++editorRequestRef.current
            setEditorSaving(true)
            setEditorError(null)
            setEditorNeedsConvert(false)
            try {
              const created = await hub.addComment(sessionId, payload)
              if (editorRequestRef.current !== requestId) return
              editorRequestRef.current += 1
              const wasText = submitted.kind === 'text'
              setEditor(null)
              setEditorBody('')
              setEditorSaving(false)
              clearHighlight(HIGHLIGHT_EDIT)
              try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
              if (wasText) {
                setFlashId(created.id)
                if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
                flashTimerRef.current = setTimeout(() => { flashTimerRef.current = null; setFlashId(null) }, 1300)
              }
              pushToast({ key: wasText ? 'annotation.added' : 'annotation.addedDocument' }, wasText ? 1800 : 2000)
            } catch (error) {
              if (editorRequestRef.current !== requestId) return
              setEditorError(error)
              setEditorSaving(false)
            }
          }

          function startEdit(comment) {
            cancelHover()
            cancelClose()
            if (draft) setSelectedId(draft.id)
            editRequestRef.current += 1
            setSelection(null)
            setCard(current => ({
              ids: current && current.ids.includes(comment.id) ? current.ids : [comment.id],
              pinned: true, editId: comment.id,
            }))
            setEditBody(comment.body)
            setEditError(null)
            setEditSaving(false)
          }

          function cancelEdit() {
            editRequestRef.current += 1
            setCard(current => (current ? { ...current, editId: null } : current))
            setEditBody('')
            setEditError(null)
            setEditSaving(false)
          }

          async function saveEdit() {
            if (!draft || card === null || card.editId === null || editSaving) return
            const comment = draft.comments.find(c => c.id === card.editId)
            if (!comment) { cancelEdit(); return }
            const body = editBody.trim()
            if (body === '') { setEditError({ key: 'error.editEmpty' }); return }
            if (body.length > MAX_BODY) { setEditError({ key: 'error.commentTooLong', params: { max: MAX_BODY } }); return }
            if (body === comment.body) { cancelEdit(); return }
            const requestId = ++editRequestRef.current
            setEditSaving(true)
            setEditError(null)
            try {
              await hub.editComment(sessionId, { draftId: draft.id, commentId: comment.id, body })
              if (editRequestRef.current !== requestId) return
              editRequestRef.current += 1
              setCard(current => (current ? { ...current, editId: null } : current))
              setEditBody('')
              setEditSaving(false)
              pushToast({ key: 'annotation.updated' }, 1800)
            } catch (error) {
              if (editRequestRef.current !== requestId) return
              if (error.code === 'COMMENT_RESOLVED' || error.code === 'COMMENT_NOT_FOUND') {
                cancelEdit()
                void hub.refresh()
                pushToast(error, 3600, 'error')
              } else {
                setEditError(error)
                setEditSaving(false)
              }
            }
          }

          async function resolveOne(comment) {
            if (!draft || resolvingId !== null) return
            const draftId = draft.id
            setResolvingId(comment.id)
            try {
              await hub.resolveComment(sessionId, { draftId, commentId: comment.id })
              setCard(current => {
                if (!current) return current
                if (current.editId === comment.id) return null
                const rest = current.ids.filter(id => id !== comment.id)
                if (rest.length === current.ids.length) return current
                return rest.length > 0 ? { ...current, ids: rest } : null
              })
              pushToast({ key: 'annotation.resolved' }, TOAST_MS, 'ok', { draftId, commentId: comment.id })
            } catch (error) {
              pushToast(error, 4000, 'error')
            } finally {
              setResolvingId(null)
            }
          }

          async function undoResolve() {
            const undo = toast?.undo
            if (!undo || undoBusy) return
            setUndoBusy(true)
            try {
              await hub.reopenComment(sessionId, undo)
              pushToast({ key: 'annotation.restored' }, 1800)
            } catch (error) {
              pushToast(error, 4000, 'error')
            } finally {
              setUndoBusy(false)
            }
          }

          function locateInContent(comment) {
            const content = contentRef.current
            if (!content) return false
            const pos = locateQuote(plain, comment)
            if (!pos) return false
            const range = rangeFromOffsets(content, pos.start, pos.end)
            if (!range) return false
            setHighlight(HIGHLIGHT_FOCUS, [range.cloneRange()])
            const node = range.startContainer
            const parent = node.nodeType === 3 ? node.parentElement : node
            const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
            if (parent && typeof parent.scrollIntoView === 'function') parent.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
            if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current)
            focusTimerRef.current = setTimeout(() => {
              clearHighlight(HIGHLIGHT_FOCUS)
              focusTimerRef.current = null
            }, FOCUS_MS)
            return true
          }

          function locateFromOverview(comment) {
            setOverviewOpen(false)
            const ok = locateInContent(comment)
            if (ok && comment.resolvedAt === null) {
              cancelHover()
              cancelClose()
              setCard({ ids: [comment.id], pinned: true, editId: null })
            }
          }

          function editFromOverview(comment) {
            setOverviewOpen(false)
            startEdit(comment)
          }

          function openOverview() {
            if (!draft || editingLocked) return
            cancelHover()
            cancelClose()
            setCard(null)
            setSelection(null)
            setShowResolved(false)
            setOverviewOpen(true)
          }

          function openLibrary() {
            if (editingLocked || !draft) return
            readerScrollRef.current = scrollRef.current ? scrollRef.current.scrollTop : 0
            cancelHover()
            cancelClose()
            setCard(null)
            setSelection(null)
            setOverviewOpen(false)
            setView('library')
            if (scrollRef.current) scrollRef.current.scrollTop = 0
          }

          function backToReader() {
            setView('reader')
            const restore = readerScrollRef.current
            requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = restore })
          }

          function openFromLibrary(id) {
            setSelectedId(id)
            lastTouchedRef.current = ''
            setView('reader')
            requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0 })
          }

          async function copyId() {
            if (!draft) return
            let ok = false
            try {
              await navigator.clipboard.writeText(draft.id)
              ok = true
            } catch {
              ok = false
            }
            setCopied(ok ? 'ok' : 'fail')
            if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
            copyTimerRef.current = setTimeout(() => { copyTimerRef.current = null; setCopied(null) }, 1500)
          }

          const blockedTitle = blockedOpen && draft ? (drafts.find(d => d.id === blockedOpen.draftId)?.title ?? t('reader.otherDraft')) : ''

          /* ------------------------------------------------------------ 渲染：头部与正文 */

          /** 把当前草稿的引用芯片插入当前会话输入框的光标处；与 /plan: 和拖拽得到的引用一致。 */
          function citeDraftInComposer() {
            if (!draft) return
            const input = sessionInput(sessionId)
            if (!input) {
              pushToast({ key: 'plan.noComposer' }, 3600, 'error')
              return
            }
            if (input.canInsertReferences?.() !== true) {
              pushToast({ key: 'plan.cantInsert' }, 3600, 'error')
              return
            }
            if (typeof input.focus === 'function') input.focus()
            if (!input.addReferences([draftReference(draft)])) pushToast({ key: 'plan.insertFailed' }, 3600, 'error')
          }

          /** 头部信息行里、草稿 id 右侧的批注工具栏：随吸顶头部固定，不随正文滚动。 */
          function renderToolbar() {
            if (!draft) return null
            const locked = editingLocked
            return h('div', { className: 'dsp-toolbar', role: 'toolbar', 'aria-label': t('annotation.toolbarAria') },
              h('button', {
                type: 'button', className: 'dsp-toolbtn', disabled: locked,
                title: locked ? t('annotation.lockedHint') : t('annotation.addDocumentLevel'), 'aria-label': t('annotation.addDocumentLevel'),
                onClick: openDocComposer,
              }, h(Icon, { name: 'plus', size: 14 }), t('annotation.documentLevel')),
              h('button', {
                type: 'button', ref: overviewTriggerRef, className: 'dsp-toolbtn', disabled: locked,
                title: t('annotation.viewAll'), 'aria-haspopup': 'dialog',
                'aria-label': t('annotation.viewAllWithCount', { count: openComments.length }),
                onClick: openOverview,
              }, h(Icon, { name: 'chat', size: 14 }), t('annotation.overview'),
              openComments.length > 0 ? h('span', { className: 'dsp-toolbtn-count' }, String(openComments.length)) : null),
              h('button', {
                type: 'button', className: 'dsp-toolbtn', title: t('annotation.citeDraft'), 'aria-label': t('annotation.citeDraft'),
                onClick: citeDraftInComposer,
              }, h(Icon, { name: 'link', size: 14 }), t('annotation.citeDraft')),
            )
          }

          function renderReaderHeader() {
            const locked = editingLocked
            const workspacePath = state?.workspace?.path ?? ''
            return h('div', { className: 'dsp-head', ref: headerRef },
              h('div', { className: 'dsp-head-top' },
                draft && drafts.length > 0
                  ? h('button', {
                    type: 'button', className: 'dsp-back', disabled: locked,
                    title: locked ? t('reader.viewAllDraftsTitleLocked') : t('reader.viewAllDraftsTitle', { count: drafts.length }),
                    onClick: openLibrary,
                  }, h(Icon, { name: 'list', size: 15 }), t('action.allDrafts'))
                  : h('div', { className: 'dsp-brand' }, h(Icon, { name: 'chat', size: 18 }), h('span', { className: 'dsp-switcher-title' }, t('tab.title'))),
                draft ? h('div', {
                  className: 'dsp-draft-heading', draggable: !locked,
                  title: locked ? draft.title : t('plan.dragHintTitle'),
                  onDragStart: event => { if (!locked) beginDraftDrag(event, draft, workspacePath) },
                },
                  h('span', { className: 'dsp-draft-heading-grip', 'aria-hidden': true }, h(Icon, { name: 'grip', size: 16 })),
                  h('span', { className: 'dsp-draft-heading-title' }, draft.title),
                ) : null,
              ),
              state ? h('div', { className: 'dsp-head-meta' },
                state.workspace?.title ? h('span', { className: 'dsp-workspace', title: state.workspace.path ?? '' }, state.workspace.title) : null,
                draft ? h('button', {
                  type: 'button', className: 'dsp-id-btn' + (copied === 'fail' ? ' dsp-id-fail' : ''),
                  title: copied === 'fail' ? t('reader.copyFailedTitle') : t('reader.copyIdTitle'),
                  onClick: () => void copyId(),
                }, copied === 'ok' ? t('reader.copied') : copied === 'fail' ? t('reader.copyFailed') : draft.id) : null,
                renderToolbar(),
              ) : null,
              blockedOpen ? h('div', { className: 'dsp-banner' },
                h('span', { className: 'dsp-banner-text', title: blockedOpen.kind === 'user' ? t('reader.blockedUser', { title: blockedTitle }) : t('reader.blockedAuto', { title: blockedTitle }) },
                  blockedOpen.kind === 'user' ? t('reader.blockedUser', { title: blockedTitle }) : t('reader.blockedAuto', { title: blockedTitle })),
                h('div', { className: 'dsp-banner-actions' },
                  blockedOpen.kind === 'user' ? h('button', { type: 'button', className: 'dsp-btn dsp-btn-sm', onClick: () => { hub.dismissBlocked() } }, t('reader.stayHere')) : null,
                  h('button', { type: 'button', className: 'dsp-btn dsp-btn-primary dsp-btn-sm', onClick: () => { hub.confirmOpen() } }, t('reader.discardAndView')),
                )) : null,
            )
          }

          function renderReaderBody() {
            if (state === null) {
              if (entry.status === 'error') {
                return h('div', { className: 'dsp-state' },
                  h('span', { className: 'dsp-empty-icon' }, h(Icon, { name: 'warning', size: 20 })),
                  h('div', { className: 'dsp-empty-title' }, t('reader.errorTitle')),
                  h('div', null, entry.error ? messageText(entry.error, t) : t('reader.errorFallback')),
                  h('button', { type: 'button', className: 'dsp-btn', onClick: () => void hub.refresh() },
                    h(Icon, { name: 'refresh', size: 13 }), t('action.retry')),
                )
              }
              return h('div', { className: 'dsp-state' }, t('reader.loading'))
            }
            if (draft === null) {
              return h('div', { className: 'dsp-state' },
                h('span', { className: 'dsp-empty-icon' }, h(Icon, { name: 'chat', size: 20 })),
                h('div', { className: 'dsp-empty-title' }, t('reader.emptyTitle')),
                h('div', null, t('reader.emptyHint')),
              )
            }
            return h(React.Fragment, null,
              entry.error ? h('div', { className: 'dsp-warn' }, t('reader.refreshWarn')) : null,
              h('div', { className: 'dsp-content-wrap', ref: wrapRef },
                draft.content.trim() === '' ? h('div', { className: 'dsp-empty-body' }, t('reader.emptyBody')) : null,
                h('div', {
                  className: 'dsp-content', ref: contentRef,
                  onPointerDown: handleContentPointerDown,
                  onPointerOver: handleContentPointerOver,
                  onPointerOut: handleContentPointerOut,
                  onPointerLeave: scheduleClose,
                }, rendered),
                h('div', { className: 'dsp-badges', 'data-dsp-overlay': '' },
                  badges.map(group => h('button', {
                    key: group.ids.join(','),
                    type: 'button', className: 'dsp-badge', style: { left: group.x + 'px', top: group.y + 'px' },
                    disabled: editingLocked,
                    'aria-label': group.ids.length > 1 ? t('annotation.viewGroup', { count: group.ids.length }) : t('annotation.viewing'),
                    'aria-expanded': card && card.pinned && card.ids.join(',') === group.ids.join(',') ? 'true' : undefined,
                    onPointerDown: () => { badgePointerDownRef.current = true },
                    onPointerEnter: () => scheduleOpen(group.ids),
                    onPointerLeave: scheduleClose,
                    onFocus: event => handleBadgeFocus(group, event),
                    onBlur: event => handleBadgeBlur(group, event),
                    onClick: event => handleBadgeClick(group, event),
                  }, group.ids.length > 1 ? String(group.ids.length) : h(Icon, { name: 'chat', size: 10 })))
                )
              )
            )
          }

          /* ------------------------------------------------------------ 渲染：草稿列表页 */

          function renderLibraryHeader() {
            return h('div', { className: 'dsp-head dsp-library-head', ref: headerRef },
              h('button', { type: 'button', className: 'dsp-back', onClick: backToReader }, h(Icon, { name: 'left', size: 16 }), t('action.backToDraft')),
              h('span', { className: 'dsp-library-title' }, t('library.title', { count: drafts.length }))
            )
          }

          function renderLibrary() {
            const counts = {
              all: drafts.length,
              open: drafts.filter(d => openCount(d) > 0).length,
              session: drafts.filter(d => sessionSet.has(d.id)).length,
            }
            const list = filterDrafts(drafts, { query: libraryQuery, filter: libraryFilter, sessionDraftIds: sessionSet })
            const chips = [['all', t('library.filterAll')], ['open', t('library.filterOpen')], ['session', t('library.filterSession')]]
            let emptyNode = null
            if (list.length === 0) {
              if (drafts.length === 0) {
                emptyNode = h('div', { className: 'dsp-no-comments' }, t('library.emptyWorkspace'))
              } else if (libraryQuery.trim() !== '') {
                emptyNode = h('div', { className: 'dsp-state dsp-library-empty' },
                  h('div', { className: 'dsp-empty-title' }, t('library.emptySearch', { query: libraryQuery.trim() })),
                  h('button', { type: 'button', className: 'dsp-btn', onClick: () => setLibraryQuery('') }, t('action.clearSearch')))
              } else {
                emptyNode = h('div', { className: 'dsp-state dsp-library-empty' },
                  h('div', { className: 'dsp-empty-title' }, libraryFilter === 'open' ? t('library.emptyOpen') : t('library.emptySession')),
                  h('button', { type: 'button', className: 'dsp-btn', onClick: () => setLibraryFilter('all') }, t('action.showAll')))
              }
            }
            return h('div', { className: 'dsp-library' },
              h('div', { className: 'dsp-search' },
                h(Icon, { name: 'search', size: 14 }),
                h('input', {
                  type: 'text', className: 'dsp-search-input', value: libraryQuery,
                  placeholder: t('library.searchPlaceholder'), 'aria-label': t('library.searchAria'),
                  onChange: event => setLibraryQuery(event.target.value),
                }),
                libraryQuery !== '' ? h('button', { type: 'button', className: 'dsp-search-clear', 'aria-label': t('action.clearSearch'), title: t('action.clearSearch'), onClick: () => setLibraryQuery('') }, h(Icon, { name: 'close', size: 13 })) : null,
              ),
              h('div', { className: 'dsp-filters', role: 'group', 'aria-label': t('library.filterAria') },
                chips.map(([key, label]) => h('button', {
                  key, type: 'button', className: 'dsp-chip', 'aria-pressed': libraryFilter === key,
                  onClick: () => setLibraryFilter(key),
                }, label, h('span', { className: 'dsp-chip-count' }, String(counts[key])))),
              ),
              list.length === 0 ? emptyNode : h('div', { className: 'dsp-drafts' },
                list.map(item => {
                  const count = openCount(item)
                  const summary = excerptOfDraft(item)
                  const current = item.id === effectiveId
                  return h('button', {
                    key: item.id, type: 'button', className: 'dsp-draft' + (current ? ' dsp-draft-current' : ''),
                    'aria-current': current ? 'true' : undefined,
                    draggable: true,
                    title: t('plan.libraryCardHint'),
                    onDragStart: event => beginDraftDrag(event, item, state.workspace?.path ?? ''),
                    onClick: () => openFromLibrary(item.id),
                  },
                  h('div', { className: 'dsp-draft-title', title: item.title }, item.title),
                  h('div', { className: 'dsp-draft-summary' }, summary === '' ? t('library.noBody') : summary),
                  h('div', { className: 'dsp-draft-meta' },
                    item.updatedAt > 0 ? h('span', { title: formatTime(item.updatedAt, lang) }, formatRelativeTime(item.updatedAt, Date.now(), lang)) : null,
                    count > 0 ? h('span', { className: 'dsp-draft-badge', title: t('plan.unresolvedCount', { count }) }, h(Icon, { name: 'chat', size: 11 }), String(count)) : null,
                    h('span', { className: 'dsp-draft-go', 'aria-hidden': true }, h(Icon, { name: 'right', size: 14 })),
                  ))
                }),
              )
            )
          }

          /* ------------------------------------------------------------ 渲染：浮条、编辑器、浮卡 */

          function renderSelectionBar() {
            if (view !== 'reader' || draft === null || editor !== null || overviewOpen || selection === null || selection.draftId !== draft.id || !visible || (card && card.editId !== null)) return null
            const tooLong = selection.count > MAX_QUOTE
            return h(Floating, {
              rootRef, headerRef, getAnchor: visibleSelectionRect, prefer: 'above',
              version: `bar|${selection.draftId}|${selection.start}|${selection.end}|${contentKey}|${blockedOpen ? blockedOpen.seq : ''}`,
              className: 'dsp-selbar', role: 'toolbar', 'aria-label': t('annotation.actionsAria'),
            }, h('button', {
              type: 'button', className: 'dsp-btn dsp-btn-primary', disabled: tooLong,
              title: tooLong ? t('annotation.selectionTooLong', { max: MAX_QUOTE }) : t('annotation.annotateSelection', { count: selection.count }),
              onPointerDown: event => event.preventDefault(),
              onClick: openEditorFromSelection,
            }, h(Icon, { name: 'chat', size: 13 }), tooLong ? t('annotation.selectionTooLong', { max: MAX_QUOTE }) : t('annotation.button')))
          }

          function renderEditor() {
            if (view !== 'reader' || editor === null || draft === null || overviewOpen || !visible) return null
            const isText = editor.kind === 'text'
            const length = editorBody.length
            const over = length > MAX_BODY
            const canSave = !editorSaving && editorBody.trim() !== '' && !over && !editorAnchorLost && !editorNeedsConvert
            const convertHint = editorAnchorLost ? t('error.anchorLost') : (editorNeedsConvert ? messageText(editorError, t) : '')
            return h(Floating, {
              rootRef, headerRef, getAnchor: editorAnchorRect, prefer: isText ? 'above' : 'below',
              version: `editor|${editor.kind}|${editor.draftId}|${editor.contentKey ?? ''}|${editor.quote ?? ''}|${editor.before ?? ''}|${editor.after ?? ''}|${contentKey}|${blockedOpen ? blockedOpen.seq : ''}`,
              className: 'dsp-editor-float', role: 'dialog', 'aria-label': isText ? t('annotation.editorAriaText') : t('annotation.editorAriaAdd'),
            }, h('div', { className: 'dsp-editor-card', 'data-dsp-editor': '' },
              isText
                ? h('div', { className: 'dsp-quote', title: editor.quote }, editor.quote)
                : h('div', { className: 'dsp-editor-kind' }, h('span', { className: 'dsp-tag' }, t('annotation.documentLevel')), h('span', null, t('annotation.wholeDraft'))),
              convertHint !== '' ? h('div', { className: 'dsp-editor-error', role: 'alert' },
                h(Icon, { name: 'warning', size: 12 }),
                h('span', null, convertHint),
                h('button', { type: 'button', className: 'dsp-linkbtn', onClick: convertEditorToDocument }, t('annotation.convertToDocument'))) : null,
              h('textarea', {
                className: 'dsp-textarea', autoFocus: true, value: editorBody,
                placeholder: isText ? t('annotation.placeholderText') : t('annotation.placeholderDocument'), 'aria-label': t('annotation.inputAria'),
                'aria-invalid': convertHint !== '' || editorError !== null ? 'true' : undefined,
                onChange: event => setEditorBody(event.target.value),
                onKeyDown: event => {
                  if (event.nativeEvent?.isComposing || event.keyCode === 229) return
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault()
                    void submitEditor()
                  }
                },
              }),
              editorError !== null && convertHint === '' ? h('div', { className: 'dsp-error-text', role: 'alert' }, messageText(editorError, t)) : null,
              h('div', { className: 'dsp-editor-foot' },
                h('span', { className: 'dsp-count' + (over ? ' dsp-count-over' : '') }, `${length}/${MAX_BODY}`),
                h('div', { className: 'dsp-editor-actions' },
                  h('button', { type: 'button', className: 'dsp-btn', disabled: editorSaving, onClick: closeEditor }, t('action.cancel')),
                  h('button', { type: 'button', className: 'dsp-btn dsp-btn-primary', disabled: !canSave, onClick: () => void submitEditor() }, editorSaving ? t('action.saving') : t('annotation.save')),
                ),
              ),
            ))
          }

          function renderEditForm(comment) {
            const length = editBody.length
            const over = length > MAX_BODY
            const canSave = !editSaving && editBody.trim() !== '' && !over
            return h(React.Fragment, null,
              isDocumentComment(comment)
                ? h('div', { className: 'dsp-editor-kind' }, h('span', { className: 'dsp-tag' }, t('annotation.documentLevel')), h('span', null, t('annotation.wholeDraft')))
                : h('div', { className: 'dsp-quote', title: comment.quote }, comment.quote),
              h('textarea', {
                className: 'dsp-textarea', autoFocus: true, value: editBody,
                placeholder: t('annotation.placeholderEdit'), 'aria-label': t('annotation.editAria'),
                'aria-invalid': editError !== null ? 'true' : undefined,
                onChange: event => setEditBody(event.target.value),
                onKeyDown: event => {
                  if (event.nativeEvent?.isComposing || event.keyCode === 229) return
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault()
                    void saveEdit()
                  }
                },
              }),
              editError !== null ? h('div', { className: 'dsp-error-text', role: 'alert' }, messageText(editError, t)) : null,
              h('div', { className: 'dsp-editor-foot' },
                h('span', { className: 'dsp-count' + (over ? ' dsp-count-over' : '') }, `${length}/${MAX_BODY}`),
                h('div', { className: 'dsp-editor-actions' },
                  h('button', { type: 'button', className: 'dsp-btn', disabled: editSaving, onClick: cancelEdit }, t('action.cancel')),
                  h('button', { type: 'button', className: 'dsp-btn dsp-btn-primary', disabled: !canSave, onClick: () => void saveEdit() }, editSaving ? t('action.saving') : t('action.save')),
                ),
              ),
            )
          }

          function renderCard() {
            if (view !== 'reader' || card === null || draft === null || overviewOpen || editor !== null || !visible) return null
            if (cardComments.length === 0) return null
            const editing = card.editId !== null && editingComment !== null && !editingCommentResolved
            return h(Floating, {
              rootRef, headerRef, getAnchor: cardAnchorRect, prefer: 'below',
              version: `card|${card.ids.join(',')}|${card.pinned ? 1 : 0}|${card.editId ?? ''}|${contentKey}|${signature}|${blockedOpen ? blockedOpen.seq : ''}`,
              className: 'dsp-card-float', role: 'dialog', 'aria-label': t('annotation.overviewTitle'),
              onPointerEnter: () => { cancelHover(); cancelClose() }, onPointerLeave: scheduleClose,
            }, h('div', { className: 'dsp-card' },
              editing ? renderEditForm(editingComment) : cardComments.map(comment => {
                const documentLevel = isDocumentComment(comment)
                const locatable = documentLevel ? null : locateQuote(plain, comment) !== null
                return h('div', { key: comment.id, className: 'dsp-card-item' },
                  documentLevel
                    ? h('div', { className: 'dsp-item-doc' }, h('span', { className: 'dsp-tag' }, t('annotation.documentLevel')))
                    : h('div', { className: 'dsp-quote', title: comment.quote }, comment.quote),
                  h('div', { className: 'dsp-comment-body' }, comment.body),
                  !documentLevel && !locatable ? h('div', { className: 'dsp-stale dsp-item-stale' }, h(Icon, { name: 'warning', size: 12 }), t('annotation.sourceChanged')) : null,
                  h('div', { className: 'dsp-meta' },
                    h('span', { title: formatTime(comment.createdAt, lang) }, formatRelativeTime(comment.createdAt, Date.now(), lang)),
                    h('span', { className: 'dsp-meta-actions' },
                      h('button', { type: 'button', className: 'dsp-icon-action', onClick: () => startEdit(comment) }, h(Icon, { name: 'edit', size: 12 }), t('action.edit')),
                      h('button', {
                        type: 'button', className: 'dsp-icon-action dsp-icon-action-accent',
                        disabled: resolvingId !== null, onClick: () => void resolveOne(comment),
                      }, h(Icon, { name: 'check', size: 12 }), resolvingId === comment.id ? t('action.resolving') : t('action.resolve')),
                    ),
                  ),
                )
              })
            ))
          }

          /* ------------------------------------------------------------ 渲染：批注总览与提示 */

          function renderOverview() {
            if (draft === null || view !== 'reader') return null
            const located = []
            const docOpen = []
            const staleOpen = []
            for (const comment of openComments) {
              if (isDocumentComment(comment)) { docOpen.push(comment); continue }
              const pos = locateQuote(plain, comment)
              if (pos) located.push({ comment, pos })
              else staleOpen.push(comment)
            }
            located.sort((a, b) => a.pos.start - b.pos.start)
            const item = (comment, locatable) => h(CommentItem, {
              key: comment.id, comment, locatable, resolved: comment.resolvedAt !== null,
              resolving: resolvingId === comment.id,
              busy: resolvingId !== null,
              onLocate: () => locateFromOverview(comment),
              onEdit: () => editFromOverview(comment),
              onResolve: () => void resolveOne(comment),
              t, lang,
            })
            return h('div', { className: 'dsp-overview', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('annotation.overview') },
              h('div', { className: 'dsp-overview-head' },
                h('div', { className: 'dsp-overview-title' }, h(Icon, { name: 'chat', size: 16 }), h('span', null, t('annotation.overviewTitle'))),
                h('div', { className: 'dsp-overview-actions' },
                  h('button', { type: 'button', className: 'dsp-btn dsp-btn-primary dsp-btn-sm', onClick: openDocComposer }, h(Icon, { name: 'plus', size: 13 }), t('annotation.documentLevel')),
                  h('button', {
                    type: 'button', className: 'dsp-iconbtn', autoFocus: true, title: t('action.close'), 'aria-label': t('annotation.closeOverview'),
                    onClick: () => { setOverviewOpen(false); if (overviewTriggerRef.current) overviewTriggerRef.current.focus() },
                  }, h(Icon, { name: 'close', size: 16 })),
                ),
              ),
              h('div', { className: 'dsp-overview-body' },
                h('div', { className: 'dsp-overview-summary' }, t('annotation.summary', { open: openComments.length, resolved: resolvedComments.length })),
                openComments.length === 0 && resolvedComments.length === 0 ? h('div', { className: 'dsp-state' },
                  h('span', { className: 'dsp-empty-icon' }, h(Icon, { name: 'chat', size: 20 })),
                  h('div', { className: 'dsp-empty-title' }, t('annotation.emptyTitle')),
                  h('div', null, t('annotation.emptyHint')),
                ) : null,
                located.map(entry => item(entry.comment, true)),
                docOpen.length > 0 ? h(React.Fragment, null,
                  h('div', { className: 'dsp-group-title' }, t('annotation.documentLevel')),
                  docOpen.map(comment => item(comment, false))) : null,
                staleOpen.length > 0 ? h(React.Fragment, null,
                  h('div', { className: 'dsp-group-title dsp-group-title-warn' }, h(Icon, { name: 'warning', size: 12 }), t('annotation.unlocatedGroup')),
                  staleOpen.map(comment => item(comment, false))) : null,
                openComments.length === 0 && resolvedComments.length > 0 ? h('div', { className: 'dsp-no-comments' }, t('annotation.noneOpen')) : null,
                resolvedComments.length > 0 ? h('div', { className: 'dsp-resolved' },
                  h('button', {
                    type: 'button', className: 'dsp-resolved-toggle', 'aria-expanded': showResolved,
                    onClick: () => setShowResolved(value => !value),
                  }, h('span', { className: 'dsp-chevron' + (showResolved ? ' dsp-chevron-open' : '') }, h(Icon, { name: 'chevron', size: 13 })), t('annotation.resolvedToggle', { count: resolvedComments.length })),
                  showResolved ? resolvedComments.map(comment => item(comment, isDocumentComment(comment) ? false : locateQuote(plain, comment) !== null)) : null,
                ) : null,
              ),
            )
          }

          function renderToast() {
            if (toast === null) return null
            const message = messageText(toast.message, t)
            return h('div', { className: 'dsp-toast' + (toast.tone === 'error' ? ' dsp-toast-error' : ''), role: 'status', 'aria-live': 'polite' },
              h(Icon, { name: toast.tone === 'error' ? 'warning' : 'check', size: 14 }),
              h('span', { className: 'dsp-toast-text', title: message }, message),
              toast.undo ? h('button', { type: 'button', className: 'dsp-toast-action', disabled: undoBusy, onClick: () => void undoResolve() }, undoBusy ? t('action.undoing') : t('action.undo')) : null,
            )
          }

          if (!sessionId) return null
          return h('div', { className: 'dsp-root', ref: rootRef },
            h(StyleTag),
            h('div', { className: 'dsp-scroll', ref: scrollRef },
              view === 'library'
                ? h(React.Fragment, null, renderLibraryHeader(), renderLibrary())
                : h(React.Fragment, null, renderReaderHeader(), renderReaderBody())
            ),
            view === 'reader' ? renderSelectionBar() : null,
            view === 'reader' ? renderEditor() : null,
            view === 'reader' ? renderCard() : null,
            view === 'reader' && overviewOpen ? renderOverview() : null,
            renderToast(),
          )
        }

        /* ---------- 注册：会话面板区与右侧标签 ---------- */

        function TabTitle() {
          useLocale()
          return h('span', null, t('tab.title'))
        }

        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: SECTION_ID,
          order: 150,
          label: () => t('section.drafts'),
          locale: LOCALE_NS,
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
            title: () => t('tab.title'),
            guide: [{ id: 'discussion', order: 50, title: () => t('tab.guide.title'), description: () => t('tab.guide.description') }],
            keepMounted: true,
          }), 'discussion-plan: sidebar tab type')
          scope.effect(() => scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
            name: 'sidebar.right.pane.tab', key: TAB_KIND, locale: LOCALE_NS,
          }, TabBody)), 'discussion-plan: sidebar tab body')
          scope.effect(() => scope.slots.inject('sidebar.right.pane.tab.title', () => scope.slots.register({
            name: 'sidebar.right.pane.tab.title', key: TAB_KIND, locale: LOCALE_NS,
          }, TabTitle)), 'discussion-plan: sidebar tab title')
        })
      },
    }
  },
})
