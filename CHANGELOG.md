# Changelog

Release history of the Discussion area plugin, newest first. The Simplified Chinese version is [CHANGELOG.zh.md](CHANGELOG.zh.md).

## 2026-12-20 · v1.0.0-beta bilingual interface, tool descriptions, and skill listing description

- **Bilingual client interface.** The client injects the host `locale` service and registers Chinese and English dictionaries. Buttons, titles, empty states, confirmation banners, validation errors, toasts, and relative times switch immediately with the DSH interface language, and the right-sidebar Discussion area tab title is registered in the title slot. Errors returned by the server and shown to the user are resolved by error code in the active language. A Chinese host language uses Simplified Chinese; every other language falls back to English.
- **Bilingual tool descriptions.** The `discussion_*` tools gain English descriptions and parameter descriptions. Host reads and watches the persisted `locale.preference` through the settings service; when the language actually changes, the old tool definitions are disposed and registered again. The new descriptions take effect from the next model step, while tool names, parameter names, and behaviour stay unchanged.
- **Localised skill listing description.** The `SKILL.md` frontmatter gains `descriptionEn`; the skill provider returns the English description in English environments and invalidates the catalogue cache when the preference changes. The skill body and reference guides remain in one Chinese copy, and the skill name stays `discuss-and-plan`.
- **Tests and documentation.** `test/i18n.test.mjs` is added and the client tests are extended to cover dictionary completeness, language fallback, tool re-registration, and skill description switching. The Chinese and English README, DETAIL, and CHANGELOG are updated, and the version rises to `1.0.0-beta`.

## 2026-12-20 · v0.4.6 publish under a public package name and rewrite the README user guide

- **Public package name.** The package name changes from `@local/dsh-discussion-plan` to `dsh-discussion-and-plan`, `private: true` is removed, and `repository`, `homepage`, `bugs`, and `keywords` are added. The plugin row name in `cordis.patch.yml`, the module id and visualisation fence layer id in `client.js`, and the test assertions are updated to match.
- **README user guide.** The English and Chinese READMEs are rewritten into an introduction, features, installation, and a sectioned user guide. The guide covers starting a discussion, the Discussion area, text and document-level annotations, handling annotations, the draft library, referencing drafts in a session, the session panel and automatic refresh, the model tools, embedded HTML visualisations, and data storage and known limits.
- **Real interface screenshots.** Four screenshots captured in the running DSH desktop host are added under `docs/media/`: the Discussion area with a badge, the annotation card, the annotation overview, and the draft library; `screenshots.json` lists them for the market detail page.
- **Documentation sync.** The Chinese and English DETAIL documents carry the new package name, version, and publication metadata, and their repository layout tables list the screenshots and `screenshots.json`.

## 2026-12-20 · v0.4.5 fix visualisation cards expanding into empty space

- **Content-fitted height.** The bridge script injected into the iframe measures the body's content height and reports it to the parent; the iframe's height is set to that height, capped at 360 pixels when collapsed and at `min(78vh, 1000px)` when expanded, with inner scrolling beyond the cap. Content no taller than 360 pixels (such as the `theme-demo.html` sample) no longer shows “展开” (“expand”), and expanding never adds only empty space.
- **No cross-card synchronisation.** The same visualisation in the discussion area and in a chat message runs as two independent iframe instances whose state is not shared and never flows back to the model; this boundary of the current design is now stated in DETAIL and the README.

## 2026-12-20 · v0.4.4 plain `/plan` without a colon also lists drafts

- **Candidate hint.** Both `/plan` and `/plan:` now show the “讨论草稿” candidate group; plain `/plan` lists every draft in the workspace, and typing a colon enables fragment filtering. The host's own “规划 plan” command and the skill group still appear before it, and the default highlight remains the built-in command; picking any draft candidate replaces `/plan` with the same reference chip as `/plan:`.
- **Compatibility.** Pressing Enter on a bare `/plan` line is still handled by the host's built-in command; this plugin does not claim it. The direct-Enter fallback for `/plan:xxx` is unchanged.
- **Documentation and tests.** Chinese and English README and DETAIL and the version number are updated; tests cover the `/plan` candidate list, case and prefix boundaries (`plan ` and `planx` do not match), and that a bare `/plan` is not claimed.

## 2026-12-20 · v0.4.3 show the drag tip when hovering the title text

- The `span` holding the title text had its own `title` (the draft title), which overrode the parent's drag tip, so “可拖拽标题到会话输入框中引用本草稿” only appeared over the dot handle. The title text no longer sets its own `title`, so hovering the title text or the handle shows the same drag tip; while an annotation is being edited and the title cannot be dragged, it still shows the draft title.

## 2026-12-20 · v0.4.2 hover feedback uses the host's interactive colour; title tip mentions dragging to reference

- **Hover background.** In the light theme the host's `bg-layer-1` and `bg-layer-2` resolve to the same colour, so “全部草稿” and the three toolbar buttons showed no background change on hover. Every hover background in the plugin now uses the host's `--dsw-alias-interactive-bg-hover`; “全部草稿” and the toolbar buttons also turn their text or icon brand-coloured on hover.
- **Title tip.** Hovering the draft title now shows the tooltip “可拖拽标题到会话输入框中引用本草稿” (“drag the title into the session composer to reference this draft”).

## 2026-12-20 · v0.4.1 dot drag handle without a text label, made more visible

- The “拖动” text label is gone from the handle before the draft title; it is again a pure dot-pattern grip icon, enlarged to 16 pixels and placed in a small bordered, surface-coloured square drawn in the opaque secondary label colour. The handle turns brand-coloured when the title is hovered. The whole title row still drags into a composer, and “在会话中引用本草稿” is unchanged.

## 2026-12-20 · v0.4.0 recognisable drag handle and “reference this draft in this session”

- **Drag handle.** Before the draft title is now a small bordered, surface-coloured handle with a grip dot pattern and the word “拖动” (“drag”); it highlights while the title is hovered, and the whole title row still drags into a composer.
- **“在会话中引用本草稿”.** A third toolbar button inserts the current draft's reference chip at the caret in the current session's composer — the same chip that `/plan:` picking and dragging produce. When the composer cannot accept insertion, a notice appears at the bottom of the discussion area. Buttons wrap inside the toolbar when it runs out of room.
- **Documentation and tests.** Chinese and English README, DETAIL, and the skill reference are updated; the client structure test now also covers the third button, its insertion call, and the drag handle.

## 2026-12-20 · v0.3.3 compact the reading-view header to two rows

- **Title beside “全部草稿”.** The draft title, with its drag handle, moved into the first row immediately to the right of the “全部草稿” (“All drafts”) button. Long titles end in an ellipsis and the title can still be dragged into a composer.
- **Second row unchanged.** The workspace title, draft id, and annotation toolbar stay on the second row, which wraps in a narrow panel.
- **Documentation and tests.** DETAIL and the version number are updated; the client structure test now checks that the title and button share the first row.

## 2026-12-20 · v0.3.2 move the annotation toolbar beside the draft id

- **Toolbar position.** The reading view's annotation toolbar moved from the panel's top-right corner into the header's information row, immediately to the right of the draft id, and stays fixed with the sticky header; the “文档级批注” and “批注总览” buttons and the count badge are unchanged. In a narrow panel the row wraps and the workspace title shrinks to an ellipsis first.
- **Documentation and tests.** The Chinese and English README, DETAIL, and skill reference are updated; the client structure test now checks that the toolbar follows the draft id inside the header information row and is no longer absolutely positioned in a corner.

## 2026-12-20 · v0.3.1 header button and annotation toolbar adjustments

- **“全部草稿” button.** It now has a rounded border, a surface colour, and hover feedback, so it reads as a clickable button; the library page's “返回正文” button gets the same border.
- **Floating annotation toolbar.** The two icon-only buttons at the top right of the reading view became a floating toolbar card fixed at the panel's top right and not scrolling with the body. It holds two labelled buttons with icons, “文档级批注” (“document-level annotation”) and “批注总览” (“annotation overview”); an open count appears beside “批注总览” when open annotations exist. Opening the annotation overview covers the toolbar and closing it returns focus to the “批注总览” button; both buttons stay disabled while an annotation is being edited.
- **Terminology.** “全文批注” is renamed “文档级批注” throughout: interface labels, notices, the overview group, model tool output, skill references, and the Chinese and English documentation. The data field `anchor: 'document'` is unchanged.

## 2026-12-20 · v0.3.0 draft references, dragging, and embedded HTML visualisations

- **Clearer navigation labels.** The reading-view header now has an “全部草稿” (“All drafts”) button with a list icon on the left, the draft title sits on its own row and doubles as a drag handle, the library heading reads “讨论区 · N 份草稿” (“Discussion area · N drafts”), and its back button reads “返回正文” (“Back to body”).
- **Reference drafts from the composer with `/plan:`.** The plugin registers a `/` candidate source. Typing `/plan:` lists the current workspace's drafts with title, id, update time, and open annotation count; further typing filters by title or id fragment. Picking turns the text into a reference chip that opens the draft in the right sidebar when clicked and is serialised as “讨论草稿《标题》（id：d-xxxx）” when sent. Pressing Enter without picking turns a full id or a unique matching title into the chip; no match or several matches shows a notice and keeps the input.
- **Drag a draft into the composer.** Draft cards, the draft title in the reading-view header, and rows in the session panel can be dragged onto a composer. A highlighted drop target accepts the release, and the same reference chip is inserted at the composer's current caret. Only drafts from the same workspace are accepted.
- **Embedded HTML visualisations.** A `visualize` fence in a draft or chat message whose content is a relative path to an `.html` file under the workspace's `.dsh/discussion/visuals/` renders as an expandable card. Drafts show it immediately; chat messages show it once streaming ends. The page runs in an iframe with `sandbox="allow-scripts"`, receives theme variables and follows light/dark changes, and a content security policy blocks network requests, external resources, and form submission. Interaction is not sent back to the model.
- **Routes, skill, and docs.** New `GET /discussion/visual`; the bundled skill explains draft references and the visualisation convention; Chinese and English README, DETAIL, and CHANGELOG are updated.

## 2026-12-20 · v0.2.0 annotation interaction redesign: floating cards, draft library, whole-draft annotations

- **Annotations in the body with floating cards.** Text quoted by an open annotation now gets a dotted underline, and a clickable annotation badge sits at the top-right of the last line (multiple annotations at the same place share a badge with a count). Hovering the text or the badge for about 200 milliseconds opens the annotation card; moving onto the card keeps it open for editing or resolving, and leaving closes it. Badges are keyboard focusable and Esc closes a card. The fixed bottom selection bar and the annotation list below the body are gone.
- **Handle annotations in the interface.** Floating cards and the annotation overview can edit an open annotation or mark it resolved. Resolving shows a toast for five seconds with undo. Editing or resolving does not change the draft's update time or position and does not trigger auto-open.
- **Whole-draft annotations.** A persistent plus button at the top right does not depend on a selection; a whole-draft annotation can be written with no selected text and even on an empty body. The overview groups annotations by body position, whole-draft, unlocated source, and resolved. Resolved annotations stay collapsed by default; text annotations can still be located and whole-draft annotations can be edited from the overview.
- **Selection bar and editor.** Selecting text floats a “批注” (“annotate”) button above the selection instead of pinning it to the bottom of the page; when there is not enough room above, it flips below. The editor shows a quote preview, a character counter against the limit, cancel and save; Ctrl/⌘+Enter saves and Esc cancels. Selections longer than 4000 characters are refused before opening the editor. A selection released outside the body is still captured. Pressing Esc while a Chinese input method is composing does not close the editor; Esc is ignored during a save, and a late response from an old request cannot clear input in a newer editor.
- **Draft library page.** The native drop-down is replaced by a second-level document page. Cards show the title, body excerpt, relative update time, and open annotation count. Search covers titles and the full body; filters cover “有未解决批注” (“has open annotations”) and “本会话” (“this session”). Clicking a card opens the body and “返回” (“back”) restores the previous reading position. Long titles no longer stretch the header.
- **Updates do not interrupt editing.** While a new or existing annotation has unsaved input, an auto-open aimed at another draft is held back; a banner says that the other draft has an update and offers “丢弃并查看” (“discard and view”). Clicking another draft in the session panel is held back too: a banner warns that opening it would discard the unsaved annotation and offers “留在这里” (“stay here”) or “丢弃并查看”. The current draft is pinned while editing so a newly prepended draft cannot change the fallback target and clear the input. When the same draft's body changes, only the body refreshes without a forced scroll; saving continues if the quote can still be uniquely located, otherwise the typed text is kept and can be saved as a whole-draft annotation or cancelled. A new text annotation is located once before saving: a repeated quote whose context cannot tell occurrences apart is refused with a clear message and can be converted to a whole-draft annotation, so no annotation starts out stale right after saving.
- **Routes and data.** Annotations gain an `anchor` field (`text` or `document`; old data without it is read as `text`). New routes `POST /discussion/comment/edit`, `/discussion/comment/resolve`, and `/discussion/comment/reopen` come with `COMMENT_NOT_FOUND` (404) and `COMMENT_RESOLVED` (409). `discussion_list_comments` distinguishes whole-draft annotations. There are still five model tools.
- **Styling and accessibility.** The header is more compact and the draft id is no longer a permanent pill. Interface colours use host theme variables; motion lasts 120–180 milliseconds and respects reduced-motion settings. Floating layers stay within the space below the header and scroll internally; badges follow wide code blocks and tables when they scroll horizontally and hide when their quote scrolls out of view. Badge hit areas are about 24px and primary buttons and actions are at least 24px high. Focusing a badge with the keyboard opens its card, Enter moves focus into its actions, and Esc closes the card and returns focus. The annotation overview is modal and cycles focus; errors use `role="alert"`, inputs set `aria-invalid`, and long toast errors wrap to two lines.
- **Tests and documentation.** Added tests for editing, resolving, reopening, whole-draft annotations, HTTP route error codes, annotation slicing, floating placement, relative time, search and filters, and badge grouping. A separate mount check with the real React component covered the main flows, the manual-switch guard, lost quotes, and ambiguous repeated quotes converted to whole-draft annotations. The Chinese and English README, DETAIL, CHANGELOG, and skill reference guides were updated.

## 2026-12-20 · v0.1.1 fix Discussion area not opening in the right sidebar

- Fixed the client skipping tab registration when the host's right-sidebar services were not yet ready, which made drafts in the floating session panel unresponsive on click, hid the “讨论区” tab, and stopped draft updates from expanding the sidebar automatically. The client now waits for `sidebarRightTabs` and `sidebarRight` to become available before registering the tab type and its content slot, and re-registers them if the services are rebuilt.
- Added a regression test that simulates the right-sidebar services becoming available after the client starts and verifies that both the tab type and the content slot are registered.

## 2026-12-20 · v0.1.0 first release

The first release, for DSH 0.3, contains:

- Plugin package `@local/dsh-discussion-plan` (0.1.0): Host entry, web client declaration, Cordis mount patch, icon, and Chinese and English copy for the plugin manager entry.
- Drafts and annotations stored per workspace in `.dsh/discussion/store.json`: shared by sessions in the same workspace and isolated between workspaces; serialised atomic writes within one process, size-limit checks, and an untouched file when the store is damaged.
- Five model tools: `discussion_create`, `discussion_read`, `discussion_update`, `discussion_list_comments`, and `discussion_resolve_comments`. The body and open annotations are read separately; there is no tool that lists every draft.
- Bundled skill `discuss-and-plan`, shown in DSH as “讨论与计划” (“discuss and plan”): based on the Codex-bundled plan skill 0.45.2 and adapted to this plugin, with eight Chinese reference guides; invocable by both the model and the user.
- Right-sidebar Discussion area tab (“讨论区”): read-only Markdown rendering, draft selector, id copy, highlighting of open annotations, locate-source action, collapsed resolved annotations, a selection-based annotation editor, and stale-source notices after the body changes.
- Discussion drafts section (“讨论草稿”) in the top-right session panel: lists only drafts the current session has been involved with, shows open annotation counts, and opens and selects a draft on the right when clicked.
- Auto-open and refresh: creating a draft or actually updating one in the current session opens the discussion area and selects that draft; polling runs about every 900 milliseconds; auto-open events are stored per session and cleared after acknowledgement; changes in a background session do not interrupt the current page.
- Browser data routes `/discussion/state`, `/discussion/comment`, `/discussion/touch`, and `/discussion/ack`, accepting only same-origin loopback requests.
- Bilingual documentation in Simplified Chinese and English for README, DETAIL, and CHANGELOG; the Chinese plugin entry points to the Chinese DETAIL document and the English entry points to the English one.
- Automated tests covering data rules, persistence, serialised writes, session and workspace isolation, HTTP routes, Markdown parsing, annotation anchoring, skill registration, and the package manifest.
