# Discussion area: features and behaviour

**English** | [简体中文](DETAIL.zh.md)

This document describes the behaviour of the Discussion area plugin (package `dsh-discussion-and-plan`, version 1.0.0-beta). It is written for people who use the plugin and for developers who build on it. For installation and usage, see [README.md](../README.md); for release history, see [CHANGELOG.md](../CHANGELOG.md).

_The interface follows the host language. Chinese labels are quoted with an English gloss at first mention; the English interface uses the same terminology._

## Terminology

- **Draft**: a piece of Markdown maintained by the model, with a title and a stable id. The draft is the authoritative record of a discussion. API fields and tool names use the word `comment` for annotations.
- **Annotation**: an opinion the user writes about a draft, in one of two kinds. A **text annotation** concerns selected text and stores the quoted text, the annotation body, and the text surrounding the selection; the interface stores up to 32 characters on each side. A **document-level annotation** concerns the draft as a whole and quotes no text: its `anchor` is `document`, and its quote, before, and after fields are empty.
- **Open annotation**: an annotation that has not been handled yet. The interface marks text annotations with a dotted underline and a badge, and the model reads them through tools.
- **Resolved annotation**: an annotation marked as handled by the user or the model. When the model marks one after addressing the draft, it may include a resolution note; when the interface marks one, there is no note. Resolved annotations are collapsed inside the annotation overview by default and are no longer returned by tools that list open annotations.
- **Annotation badge**: the small round button at the top-right of the last line of quoted text. It shows an annotation icon by default and a count when several annotations sit in the same place.
- **Annotation card**: the floating card shown while hovering quoted text or a badge. It lists the annotations there and allows editing an open annotation or marking it resolved.
- **Annotation overview**: the overlay panel inside the right-sidebar “讨论区” tab. It lists every open annotation, grouped by position in the body, document-level annotations, and annotations whose source can no longer be located, followed by collapsed resolved annotations.
- **Draft library page**: the second-level page inside the right-sidebar “讨论区” tab that lists the workspace drafts as cards and offers search and filters.
- **Session draft list**: a per-session ordered list of draft ids, most recent first. It records the drafts that the session created, read, updated, annotated, resolved, or viewed. The session panel in the top-right corner lists only drafts from this list.
- **Auto-open event**: a pending request that Host records for a session when the model creates a draft or actually changes one in that session. It carries a draft id and an increasing sequence number.
- **Discussion area**: the “讨论区” tab in the right sidebar, which shows the drafts and annotations of the current workspace.
- **Session panel**: the floating card the host shows in the top-right corner with environment, context, and similar information. The plugin adds a “讨论草稿” (“Discussion drafts”) section to it.

## Workspaces and sessions

Discussion data belongs to a workspace, not to an individual session. Model tools and browser routes share one workspace resolver, implemented in [src/workspace.js](../src/workspace.js).

1. If a workspace in the host's workspace registry has the current session id in its `sessionIds`, that workspace is used.
2. Otherwise the session's working directory is determined: the host's working directory service is tried first, then the `cwd` of the calling agent's session, then the `cwd` the host's session service reports for that session.
3. The directory is matched against the workspace registry. A registered workspace contributes its registered information. Otherwise the directory is canonicalised (symbolic links resolved, falling back to an absolute path) and its base name becomes the title.

Missing session information raises `INVALID_INPUT`; an undetermined working directory raises `WORKSPACE_UNRESOLVED`. Neither case writes data.

All sessions in one workspace read and write the same data; different workspaces cannot see each other's data. A session only determines two things: its session draft list and the auto-open events addressed to it. Model tools take the session id from the calling agent's session; browser routes take it from `sessionId` in the request.

## Draft rules

- **Create**: the title must be non-empty after trimming and at most 200 characters. The body may be empty and may use up to 400 KB of UTF-8. The id is `d-` followed by 8 hexadecimal digits. A new draft goes to the front of the workspace's draft list and is recorded in the creator's session draft list. Creation always produces an auto-open event for the creator's session.
- **Read**: the draft is located by the rules below and recorded in the reader's session draft list. The tool returns the title, id, update time in ISO format, and the full body. It does not return annotations.
- **Update**: pass a title, a body, or both; each field that is passed replaces the stored value as a whole. Passing only a title leaves the body unchanged, and passing only a body leaves the title unchanged. A passed value equal to the current value counts as no change: nothing is touched, the order stays the same, the sequence number does not increase, and no auto-open event is produced. With a real change, the update time is set, the draft moves to the front of the draft list, the draft is recorded in the operator's session draft list, and an auto-open event is produced.
- **Order and time**: `updatedAt` reflects only real changes to the title or body. Created or actually updated drafts go to the front of the draft list. Adding an annotation does not change the draft's update time or position.
- Drafts cannot be deleted or archived, and there is no draft-level version history. The title can change; the id never does.

### Resolving a draft

Model tools identify a draft with `ref`. The rules live in `resolveDraft` in [src/store.js](../src/store.js).

1. With a non-empty `ref`, the plugin tries an exact id match, then an exact title match, then a title match ignoring case. If a step matches more than one draft, it raises `AMBIGUOUS_REF` and lists the candidate titles and ids. If nothing matches, it raises `DRAFT_NOT_FOUND` and lists every draft in the workspace.
2. With `ref` omitted or blank, the plugin uses the first draft in the session draft list that still exists. Otherwise, if the workspace has exactly one draft, that draft is used. With no drafts the error is `NO_DRAFTS`; with several drafts it is `AMBIGUOUS_REF`, asking for `ref`.

The interface always works with ids internally and never goes through title resolution.

## Annotation rules

- **Add**: the draft must exist. When `anchor` is omitted or is `text`, the quoted text must be non-empty after trimming and at most 4000 characters, `before` keeps only its last 200 characters, and `after` keeps only its first 200 characters. When `anchor` is `document`, `quote`, `before`, and `after` are stored as empty strings and any passed values are ignored. The annotation body must be non-empty after trimming and at most 5000 characters. `anchor` must be `text` or `document`. The id is `c-` followed by 8 hexadecimal digits. A new annotation is open and has no resolution note. Adding an annotation records the draft in the current session's draft list, produces no auto-open event, and does not modify the draft body.
- **Edit**: the annotation is located by draft id and annotation id. It must exist and still be open; otherwise `COMMENT_NOT_FOUND` or `COMMENT_RESOLVED` is raised. The body follows the same rule as when adding: 1 to 5000 characters after trimming. Unchanged content modifies nothing. Changed content replaces only the annotation body, increases the sequence number, and records the draft in the operator's session draft list. It does not change the draft's update time or position and produces no auto-open event.
- **Model resolution**: one or more annotation ids may be passed at once. Host deduplicates them by id and handles each one. Unknown ids are reported as missing; already resolved annotations are reported as already resolved; open annotations receive a resolution time and a note. The note keeps at most 1000 characters after trimming and is empty when none is given. Resolving changes neither the body nor the open state of annotations that were already resolved. If at least one annotation changed from open to resolved, the draft is recorded in the operator's session draft list.
- **Interface resolution and undo**: the interface resolves one annotation by draft id and annotation id; a missing annotation raises `COMMENT_NOT_FOUND`, and an already resolved one is returned idempotently without increasing the sequence number. A newly resolved annotation receives a resolution time and an empty note, and the draft is recorded in the operator's session draft list. Undo restores a resolved annotation to open and clears its resolution note (including one written earlier by the model); an annotation that is already open is returned idempotently. Editing, resolving, undoing, and reopening never change the draft body, update time, or position and never produce an auto-open event.
- **List open annotations**: returns only annotations whose `resolvedAt` is empty, with their id, `anchor`, quoted text (empty for document-level annotations), and body, and records the draft in the reader's session draft list. In model output, a document-level annotation reads “文档级批注” (“document-level annotation”) and no empty quotation is printed. Resolved annotations remain only in the data and the interface; model tools cannot read them.
- The resolution time is kept in the data. The interface shows creation time and resolution notes in the annotation overview.

### Anchoring and stale annotations

An annotation is not tied to a fixed offset. It is located again in the latest body from its quoted text and surrounding context. The implementation is `locateQuote` in [client.js](../client.js).

1. The interface searches every occurrence of the quoted text in the plain text of the rendered body, scores each occurrence by how many surrounding characters match one by one, and takes the highest score.
2. If the quoted text occurs once, it is located directly. If it occurs more than once, the highest score must be greater than zero and must not tie with the runner-up; otherwise the annotation is treated as not found and no position is guessed.
3. After the body changes, an annotation that cannot be located is kept and marked “原文已变更” (“source text changed”), and the “定位原文” (“locate source”) action is no longer offered. Document-level annotations are not located. Resolved annotations follow the same rules.

During body rendering, text matched by an open text annotation is wrapped in a `.dsp-mark` element with a dotted underline and no permanent background. Hovering it or opening its card adds a light tint and changes the underline to solid. Locating an annotation scrolls to it and highlights it in the accent colour for about 1.8 seconds. Temporary highlights for locating and editing use the CSS Custom Highlight API; a browser without it simply shows no temporary highlight, and everything else keeps working.

Before saving a new text annotation, the interface tries to locate it once in the latest body using its quote and surrounding text. If the text occurs many times and the context cannot tell the occurrences apart (for example, a long run of repeated lines), the interface does not submit the annotation. It keeps the input, reports that the quote cannot be uniquely located, and offers “存为文档级批注” (“save as a document-level annotation”) or cancel and widen the selection. A text annotation therefore never starts out as “未定位原文” (“source not located”) right after saving.

If the same draft's body changes while the user is writing a text annotation, the editor updates its anchor context and keeps saving available as long as the quote can still be uniquely located. When it cannot, the editor keeps the written text and the quoted passage, shows “正文刚被更新，引用文字已找不到。” (“the body was just updated and the quoted text can no longer be found”), disables saving, and offers “存为文档级批注” (“save as a document-level annotation”, which keeps the input and changes it to concern the whole draft) or cancel. If the user is editing an existing annotation and the model resolves it, the editor exits and reports that it can no longer be edited. Outside an open editor, any old selection is discarded and must be made again.

## Model tools

The plugin registers five tools on the `tools` service, implemented in [src/tools.js](../src/tools.js). Tool names use underscores. Tools return plain text, require arguments to match the declared JSON schema, and reject undeclared fields.

| Tool | Parameters | Behaviour |
| --- | --- | --- |
| `discussion_create` | `title` (required), `content` (optional, defaults to empty) | Creates a draft in the current workspace and returns its title, id, and a hint for later references. Records it in the session draft list and produces an auto-open event. |
| `discussion_read` | `ref` (optional) | Returns the title, id, update time, and full body without annotations. Records the draft in the session draft list. |
| `discussion_update` | `ref`, `title`, `content` (all optional; at least one of the last two; `content` is the full Markdown) | Saves real changes and reports whether anything changed. When it did, records the draft in the session draft list and produces an auto-open event. |
| `discussion_list_comments` | `ref` (optional) | Lists open annotations with their id, quoted text, and body; document-level annotations read “文档级批注” (“document-level annotation”). Returns a notice when there are none. Records the draft in the session draft list. |
| `discussion_resolve_comments` | `ref` (optional), `comment_ids` (required, array of strings), `note` (optional) | Marks the open annotations among them as resolved with a note and reports three groups of ids: resolved now, already resolved, and missing. Records the draft in the session draft list when any annotation was resolved. |

There is no tool that lists every draft. A session usually discusses one topic; to continue in another session, the user tells the model the draft id or title. The top of the discussion area offers the id for copying.

`discussion_read` and `discussion_list_comments` are separate because the user may have changed only the draft or left only annotations; reading them separately shows which part to look at first. `discussion_resolve_comments` changes only annotation state, never the body. Only `discussion_create` and `discussion_update` write the body.

## Bundled skill

The plugin ships one skill, `discuss-and-plan`, displayed in DSH as “讨论与计划” (“discuss and plan”). Its provider name is `discussion-plan`, its source is `bundled`, both the model and the user can invoke it, and its rank is 600. The implementation is [src/skills.js](../src/skills.js); the skill text is [skills/discuss-and-plan/SKILL.md](../skills/discuss-and-plan/SKILL.md).

The skill is based on the Codex-bundled plan skill, version 0.45.2. It was adapted to use the `discussion_*` tools and follow DSH's API and functionalities. When reading, the provider parses `name`, `description`, the optional `descriptionEn`, and the optional `whenToUse` from the frontmatter, returns the body without the frontmatter, and exposes the skill directory as the resource directory to the model. A missing or unparsable skill file yields an empty list. Fetching a skill by name requires the name `discuss-and-plan`, and when a locator is present it must point to this package's skill directory.

The skill's listing description follows the interface language preference read on Host: Chinese uses `description`, English uses `descriptionEn` (falling back to `description` when absent), and other languages fall back to English. Both languages use the same skill name, the same `SKILL.md` body, and the same resource directory; there is no English body or English reference guide. Host reads the persisted preference through the settings service and watches for changes; when the preference actually changes, it invalidates the skill catalogue cache so the next model skill catalogue and next skill read use the description for the new language.

The eight Simplified Chinese reference guides shipped with the skill:

- [Format and maintenance of discussion drafts](../skills/discuss-and-plan/references/brief/markdown.md)
- [Conventions for using the discussion area](../skills/discuss-and-plan/references/brief/page.md)
- [Software planning](../skills/discuss-and-plan/references/disciplines/software.md)
- [Diagrams](../skills/discuss-and-plan/references/visualizations/diagrams.md)
- [Images and illustrations](../skills/discuss-and-plan/references/visualizations/images.md)
- [Interactive visualisations](../skills/discuss-and-plan/references/visualizations/interactive.md)
- [Interface wireframes and sketches](../skills/discuss-and-plan/references/visualizations/interface.md)
- [Terminal interface sketches](../skills/discuss-and-plan/references/visualizations/terminal.md)

The skill is a workflow guide for the model, not a rule the plugin enforces. It roughly prescribes the following:

- Do not carry out any part of the project while planning. Start only when the user explicitly asks to begin. Planning may stop at the discussion stage.
- By default, ask one most valuable question at a time; when the user asks for it, list all open questions at once. The questioning rhythm belongs to the conversation and is not stored.
- Start a new discussion with a new draft unless the user names an existing draft id or title. Each round first calls `discussion_read` for the body and then `discussion_list_comments` for open annotations, and updates the draft together with what was said in chat.
- Record a decision only after the user explicitly chooses it; before that it is a proposal. Replace outdated content when a decision changes. User input arrives through chat or annotations, not by editing the body; when an annotation conflicts with chat, keep both and ask the user which one stands.
- After addressing an annotation, first write the result into the body, then mark the annotation with `discussion_resolve_comments` and a short note. Leave it open when it is unfinished, still uncertain, or conflicts with chat.
- The discussion area renders Markdown only. Images, diagrams, and interactive samples are saved as workspace files, and the draft gives their workspace-relative paths in inline code for the user to open from the host's file panel. Mermaid stays a code block; HTML is not embedded or executed.
- After the user approves, keep using the same draft to tidy the final scope, decisions, remaining uncertainty, and next steps, and implement only what was approved.

## Interface behaviour

The client lives in [client.js](../client.js) and is registered through the DSH module loader. It depends only on React and the host's public slots and services. The client injects the host's `locale` service and registers Chinese and English interface dictionaries under the namespace `discussion-plan`; copy, buttons, notices, confirmation banners, validation errors, and relative times all follow the active interface language. Errors returned by Host and shown directly to the user are resolved in the interface by error code in the active language rather than passing through Chinese server text. A Chinese host language uses Simplified Chinese; every other language falls back to English.

Open discussion and session panels re-render through `ctx.locale` subscriptions and each component's language subscription. The right-sidebar tab title is also registered in the `sidebar.right.pane.tab.title` title slot, so it does not depend on the initial title captured when the tab opens. Host reads the persisted interface language preference from the settings service, so tool descriptions and the skill listing description lag the client interface by one settings write and take effect from the next model step or next skill read.

### Discussion area tab in the right sidebar (“讨论区”)

The client waits until the host provides `sidebarRightTabs` and `sidebarRight`, then registers the tab type `discussion-plan` with the title “讨论区” (“Discussion area” in the English interface), sets `keepMounted: true`, renders its content in the `sidebar.right.pane.tab` slot, and registers a language-aware title component in the `sidebar.right.pane.tab.title` slot. Registration lives in the service scope, so it is added when the host service becomes available after plugin startup and is repeated automatically if the service is rebuilt.

- **Reading-view header and annotation toolbar**: at a normal desktop width the header has two rows. On the first row, the “全部草稿” (“All drafts”) button with a list icon, rounded border, and surface colour on the left opens the draft library page; immediately to its right is the current draft title. Before the title sits a dot drag handle: a 16-pixel grip dot-pattern icon inside a small bordered, surface-coloured square, drawn in the opaque secondary label colour without a text label; it turns brand-coloured while the title is hovered. The whole title row can be dragged into a composer to insert a reference (see “Dragging a draft into the composer”); hovering the title text or the handle shows the same tip “可拖拽标题到会话输入框中引用本草稿” (“drag the title into the session composer to reference this draft”). Long titles end in an ellipsis, and without a draft this row shows only the “讨论区” brand. The second row holds, in order, the workspace title (hovering shows the full path), the current draft id, and the annotation toolbar. Clicking the id copies it and shows “已复制” (“copied”), or “复制失败” (“copy failed”) on failure, returning to the id after about 1.5 seconds. The toolbar sits immediately to the right of the draft id as a rounded card with a border and surface colour; it holds three buttons with both icon and text: “文档级批注” (“document-level annotation”, with a plus icon), “批注总览” (“annotation overview”, with a bubble icon and a count badge after the text when open annotations exist), and “在会话中引用本草稿” (“reference this draft in this session”, with a link icon, inserting the current draft's reference chip at the caret in the current session's composer). Buttons wrap inside the toolbar when it runs out of room. “全部草稿” and the toolbar buttons use the host's interactive hover background (`--dsw-alias-interactive-bg-hover`) on hover, and their text or icon turns brand-coloured; the host's layer backgrounds are the same colour in the light theme, so they are not used for hover. The header stays sticky, so the toolbar stays with it and does not scroll with the body; in a very narrow panel the second row wraps, and the workspace title shrinks to an ellipsis first. Opening the annotation overview covers the toolbar; closing the overview returns focus to the “批注总览” button. While a new or existing annotation is being edited, the “全部草稿” button and both toolbar entries are disabled and the title cannot be dragged until the user saves or cancels.
- **Current draft**: a `draftId` in the tab's navigation parameters, opening a draft from the session panel, or an auto-open all select that draft and switch back to the reading view. Otherwise the existing selection stays. If the selected draft is not in the list, the interface falls back to the first draft in the session draft list, then to the most recently updated draft in the workspace. Switching drafts clears the temporary selection, closes the annotation editor and card, closes the annotation overview, clears toasts, and scrolls back to the top.
- **Recording involvement**: whenever the tab is visible and shows a draft, it calls `POST /discussion/touch` to record the draft in the current session's draft list; nothing changes if it is already first. Drafts reached after switching drafts or sessions are recorded the same way. Viewing or switching to another draft in the workspace from the right sidebar therefore also makes it appear in that session's session panel.
- **Body**: rendered as read-only Markdown; the user cannot edit the body directly. With no drafts, the tab shows “这个工作区还没有讨论草稿” (“this workspace has no discussion drafts yet”) and a usage hint. With a draft whose body is empty it shows “这份草稿还没有正文。” (“this draft has no body yet”) and the top entries remain available. If a refresh fails after content has loaded, the old content stays and a notice above the body reads “暂时无法刷新，稍后会自动重试。” (“refresh temporarily unavailable; retrying automatically”).
- **Annotation marks in the body**: text quoted by an open text annotation gets a dotted underline in the brand colour; hovering it or opening its card adds a light tint and makes the underline solid. Each text annotation places a 16px round badge at the top-right of the last line box of its last quoted fragment, showing a bubble icon. Badges within 12px vertically and 20px horizontally merge into one badge that shows the annotation count. Badges are real buttons, clickable and keyboard focusable. Resolved annotations are not marked in the body; stale and document-level annotations are not marked either.
- **Annotation card**: hovering quoted text or a badge for about 200 milliseconds opens a card 8px below the anchor. When there is not enough room below it flips above; it is clamped inside the sidebar horizontally and always stays below the sticky header. Floating layers never grow taller than the space below the header; when content is too tall the layer scrolls internally so the edit, resolve, or save actions at the bottom stay reachable. The pointer can move onto the card to keep it open for reading, editing, or resolving; leaving closes it after about 220 milliseconds. Clicking a badge pins the card; clicking outside or pressing Esc closes it and returns focus to the badge. Each annotation in the card shows the quote (at most two lines; document-level annotations show a “文档级批注” (“document-level annotation”) tag), the full body, a relative time, a “原文已变更” (“source text changed”) notice when unlocatable, and “编辑” (“edit”) and “解决” (“resolve”) buttons; several annotations under one badge are listed vertically. The edit form contains the quote, an auto-focused multiline input, a `typed/5000` counter, “取消” (“cancel”), and “保存” (“save”); Ctrl/⌘+Enter saves. A failed save keeps the input and shows the error. If the model resolves the annotation being edited, the form exits and reports it.
- **Selection bar and editor**: selecting non-empty text in the body floats a “批注” (“annotate”) button above the selection (flipping below near an edge, and clamping inside the visible area if neither side fits) instead of pinning it to the bottom of the page. Selections longer than 4000 code points disable the button and show “选区过长（最多 4000 字）” (“selection too long; at most 4000 characters”). Clicking “批注” opens an editor at the same place: a quote preview (at most two lines), an auto-focused input, a `typed/5000` counter, “取消”, and “保存批注” (“save annotation”). Ctrl/⌘+Enter saves and Esc cancels; an empty body or one over 5000 characters cannot be saved. While editing, the quoted range is tinted with the editing colour; clicking outside the editor does not close it; while saving, the button is disabled and reads “保存中…” (“saving…”). A successful save closes the editor, clears the native selection, and refreshes immediately from the response: the dotted underline and badge appear with a short highlight for a text annotation, while a document-level annotation is confirmed by the toast “已添加文档级批注” (“document-level annotation added”). A failed save keeps the input and shows the error.
- **Document-level annotations**: the “文档级批注” (“document-level annotation”) button to the right of the draft id in the header toolbar is always present and independent of any selection or scroll position. Clicking it opens the editor below the header with a “文档级批注” tag at the top; saving submits `anchor: 'document'` and stores no quote or surrounding context.
- **Draft library page**: opened from “全部草稿” at the top of the reading view. The header holds “返回正文” (“back to body”) and “讨论区 · N 份草稿” (“Discussion area · N drafts”). Below it are a search field (title and full body, case-insensitive, filtering as you type, with a clear button when non-empty) and three single-choice filters: “全部” (“all”), “有未解决批注” (“has open annotations”), and “本会话” (“this session”), each with a count. Drafts appear as button cards with a title of at most two lines, a plain-text excerpt of at most two lines, a relative update time (a date after 7 days; hovering shows the full time), and an open-annotation count badge. The current draft has a thin brand-coloured border and left bar. An empty result explains why and offers “清除搜索” (“clear search”) or “显示全部” (“show all”). Clicking a card selects that draft and returns to the top of the body; “返回正文” restores the reading view and the scroll position from before entering the library. Draft cards can also be dragged into a composer to insert a reference. The query, filter, and current view are kept in the component; entering from the session panel or auto-open always switches back to the reading view.
- **Annotation overview**: opened from the “批注总览” (“annotation overview”) button to the right of the draft id in the header toolbar, covering the whole discussion-area tab (`role="dialog"`) without losing the reading context. Its header holds “批注” (“annotations”), “＋ 文档级批注” (“document-level annotation”), and a close button. The body starts with “N 条未解决 · N 条已解决” (“N open · N resolved”) and then lists, in order: open text annotations sorted by their position in the body, a “文档级批注” (“document-level annotations”) group, a warning-coloured “未定位原文” (“source not located”) group, and finally “已解决 N 条” (“N resolved”), collapsed by default. Each entry shows the quote (at most two lines) or a “文档级批注” tag, the full annotation body, creation time, resolution note when present, and the “原文已变更” notice; open entries offer “定位” (“locate”), “编辑” (“edit”), and “解决” (“resolve”); resolved entries keep “定位” when locatable. Choosing “编辑” in the overview closes it and opens that annotation's card in edit mode; “解决” marks it directly while leaving the overview open; “定位” closes the overview, scrolls to the source, highlights it for about 1.8 seconds, and opens the card for an open annotation. Esc closes the overview and returns focus to the trigger button.
- **Resolving, undo, and toasts**: resolving from a card or the overview removes the annotation from the body marks and the open groups and shows “已解决一条批注” (“one annotation resolved”) at the bottom with an “撤销” (“undo”) action valid for 5 seconds. Undo restores the annotation to open, brings its mark back, and shows “已恢复批注” (“annotation restored”). Failures use the same toast area for error text; long errors wrap to at most two lines. Toasts do not steal focus and are announced through `aria-live="polite"`.
- **Keyboard and screen readers**: badges are buttons with about a 24px hit area (the visible dot is 16px). Focusing a badge with the keyboard opens its card; pressing Enter or Space then moves focus to the first action in the card. Tabbing away from a badge closes a card that was opened by focus. Esc closes the card and returns focus to the badge. The annotation overview is a full-height modal overlay (`aria-modal="true"`): opening it focuses the close button, Tab cycles inside the panel, and Esc closes it and returns focus to the trigger. Invalid inputs set `aria-invalid` and error text uses `role="alert"`. Primary buttons, filters, and toast actions have a minimum height of 24px. Esc and Ctrl/⌘+Enter are ignored while a Chinese input method is composing; Esc is also ignored while a save is in flight, and asynchronous responses are checked against the editor or annotation edit that started them so an old response cannot clear newer input.

### Discussion drafts section in the session panel (“讨论草稿”)

The client registers a section in the `conversation.session.panel.section` slot with id `discussion-plan.drafts`, order 150, and the label “讨论草稿” (“Discussion drafts”). In the `conversation.session.panel.section.actions` slot it shows how many drafts the session has in its list.

- Only drafts from the current session's draft list that still exist are shown, in list order, most recently involved first. When the list is empty, the whole section is not rendered.
- At most five rows are shown initially. With more, a “展开其余 N 份” (“show the other N”) button expands the list, and “收起” (“collapse”) hides it again.
- Each row shows a conversation icon and the draft title. When the draft has open annotations, their count appears at the trailing end.
- Clicking a row calls `sidebarRight.openTab` to open the discussion tab on the right and select that draft, tells the discussion area to switch back to the reading view, close the library or overview, and scroll to the top, and finally calls the dismiss callback supplied by the host to close the floating panel.

### Polling, auto-open, and acknowledgement

The browser polling hub (`createHub`) follows the session currently mounted in the host's right sidebar. While the page is visible it requests `GET /discussion/state` every 900 milliseconds. A hidden page does not poll and syncs and refreshes immediately when it becomes visible again. Switching the mounted session fetches state for the new session immediately.

- **Snapshot freshness**: every state snapshot carries a monotonically increasing `seq`. When a response arrives for a session that has since been replaced, or with a sequence number lower than the one already applied, the snapshot is discarded. A late poll therefore cannot overwrite newer data applied from a POST response.
- **Auto-open**: when the snapshot's `autoOpen` sequence number is greater than the one already processed for the session and the unsaved-input guard below does not hold it back, the interface calls `sidebarRight.openTab('discussion-plan', { params: { draftId } })`. On success it records the processed sequence number and sends `POST /discussion/ack` with the session id and event sequence number. Host clears only the event with the matching sequence number. If opening fails, the cursor does not advance and the next poll tries again. If the acknowledgement request fails, this page does not open the draft again; the event stays in Host and fires again when the page is reloaded.
- **Unsaved-input guard**: while a new annotation has non-empty text or an existing annotation has unsaved edits, an auto-open aimed at another draft does not switch, does not acknowledge the event, and does not advance the processed sequence number. Below the header the interface shows “《Draft title》有更新” (“draft has an update”) and “丢弃并查看” (“discard and view”). Choosing it opens the target draft, advances the cursor, sends `ack`, and discards the unsaved input. Clicking another draft in the top-right session panel goes through the same guard: the interface does not switch immediately and instead shows “打开《Draft》会丢弃未保存的批注” (“opening the draft will discard the unsaved annotation”) with “留在这里” (“stay here”) and “丢弃并查看” (“discard and view”); the first only clears that manual request and keeps the input. While an annotation is being written or edited, the current draft is pinned so a newly prepended draft cannot change the fallback target and clear the input. Auto-open aimed at the draft already on screen is never held back: it refreshes the body without forcing a scroll to the top or closing the overview; a text-annotation editor follows the re-anchoring or document-level conversion rule above.
- **Current session only**: only the session currently mounted in the right sidebar is processed. When the model creates or updates a draft in a background session, the event stays under that session and does not interrupt the current page; it opens when that session is mounted again. Each session keeps only its latest pending event, so a new event for the same session replaces an older unacknowledged one.
- **What does not auto-open**: reading the body, listing open annotations, adding annotations, editing annotations, resolving or reopening annotations, and merely recording involvement. They still increase the sequence number when they actually change data, so other pages showing a session in the same workspace refresh on their next poll.
- **Errors and retry**: when the first load fails, the tab shows “讨论区暂时读不出来” (“the discussion area cannot be read right now”), the error message, and a “重试” (“retry”) button. When a refresh fails after content has loaded, the old content stays and a banner at the top reads “暂时无法刷新，稍后会自动重试。” (“refresh temporarily unavailable; retrying automatically”). The next poll retries, and a successful refresh clears the banner.

### Supported Markdown

Markdown is rendered by the parser built into the client (`parseBlocks` and `parseInline`), which supports this subset:

- **Blocks**: headings level 1 to 6, paragraphs with line breaks preserved, unordered and ordered lists, task lists (`- [ ]` and `- [x]`), fenced code blocks (three or more backticks or tildes, optionally with a language tag), block quotes (parsed as blocks again), thematic breaks, and simple tables (header row, separator row, data rows).
- **Inline**: inline code, bold (`**` or `__`), italic (`*` or `_`), strikethrough (`~~`), links, and backslash escapes.
- Only `http(s)` and `mailto` links render as clickable; they open in a new window with `rel="noreferrer noopener"`. Other addresses show only the link text and the address, without a clickable link.
- Raw HTML is shown as text and no script runs. Images are not embedded and diagrams are not rendered. An unclosed code fence runs to the end of the text and is shown as a code block.
- A fence marked `visualize` whose content is a valid relative `.html` path renders as a visualisation card and is not counted in the plain text used to anchor annotations; invalid content, or no card context, renders it as an ordinary code block.

### Draft references in the composer

When the host provides the `inputTriggers` service, the client registers a `/` candidate source named `discussion-draft` with `showGroupTitle: false`.

- **Candidates**: when the token before the composer caret is `/plan` (without a colon yet) or starts with `/plan:`, the source calls `GET /discussion/state` for the session's workspace and lists drafts, most recently updated first. Plain `/plan` lists every draft; only the fragment after a colon filters, matching both the draft id and the title, case-insensitively. Each candidate's `name` and value are the draft id, the title is its display label, the description shows the relative update time and open annotation count, and the group's section title follows the interface language (“讨论草稿” or “Discussion drafts”). Any other `/` input returns nothing. The host's command and skill groups still appear, with the draft group after them (source order 40).
- **Catalogue cache**: each session's draft catalogue is cached for about one second; typing within that period only filters local data. Typing after it expires requests the catalogue again.
- **Picking**: returns the host's `ReferenceInsert` with `source: 'discussion-draft'`, `ref` as the draft id, `label` as the draft title, `appearance: 'file'`, and `clipboardText: '/plan:<id>'`. The host replaces the trigger text in place with a reference chip and adds a trailing space so typing can continue. The chip is stored and restored by the host.
- **Clicking a chip**: the source's `openReference` calls the right sidebar's `openTab('discussion-plan', { params: { draftId } })` to open that draft; the host's unsaved-input guard still applies when an annotation has unsaved edits.
- **Sending and copying**: on send the host calls the source's `codec.serialize` for each chip, which returns `讨论草稿《标题》（id：d-xxxx）` in the Chinese interface or `Discussion draft “标题” (id: d-xxxx)` in the English interface. The title comes from the most recently fetched catalogue; without one the text uses the untitled form in the current language. Copy and persistence text is `/plan:d-xxxx`.
- **Enter without picking**: while the menu is open, Enter picks the highlighted candidate. When the menu is closed, the host passes a line starting with `/` to each source's `matchEnter`: if the line is exactly `/plan:<full id>` or matches the title of exactly one draft (case-insensitively), the source claims the line and returns handled. Once the composer is editable again it replaces the leading token with a chip through the host's `insertReference`, without sending. When nothing matches or several drafts match, it shows a notice in the composer and keeps the input. If the draft changed in the meantime (revision number differs), nothing is inserted.
- **Toolbar button**: choosing “在会话中引用本草稿” (“reference this draft in this session”) calls `focus()` and `addReferences` on the composer of the current session, inserting the same reference chip as `/plan:` and dragging at the caret. When the composer cannot accept insertion (sending, a non-continuable subagent session, and so on) the action is refused with a notice at the bottom of the discussion area and the composer keeps its content.
- **Limits**: the only trigger characters are `/` and `@`; `plan:` is this plugin's convention inside the query, not a host command. With plain `/plan` and no colon, the host's own “规划 plan” command still sits first in the “指令” group and is the default highlight, so pressing Enter at once toggles plan mode; to reference a draft, move to the “讨论草稿” entries below with the arrow keys or pointer, or type `/plan:` to filter. This plugin does not claim a bare `/plan` line on Enter. A typed `/plan:fragment` cannot contain a space, because a space ends the token; Enter without picking or a pasted whole line matches by full title. The host suppresses the `/` menu while a command chip leads the composer.

### Dragging a draft into the composer

- **Draggable places**: every card on the draft library page, the draft title in the reading-view header (not draggable while an annotation is being edited), and every row of the “讨论草稿” section in the top-right session panel.
- **Drag data**: on drag start the element writes `{ id, workspace }` (draft id and workspace path) as JSON under the custom type `application/x-dsh-discussion-draft`, with `effectAllowed` set to `copy`. No `text/plain` data is written.
- **Drop targets**: the client registers a hidden probe in the `conversation.input.overlay` slot, uses it to find the composer card `[data-composer-card]` of its session, and registers that card. It renders drop targets from the `shell.overlay` slot. A document-level `dragstart` that reads this plugin's drag data walks registered composers that are visible, editable, accept references (`canInsertReferences()`), are not covered, and whose cached session state places them in the same workspace. Each match shows a dashed highlight reading “松手插入草稿引用” (“release to insert the draft reference”). Drag end, drop, or a button-free mouse move removes the overlay.
- **Release**: the composer is focused first (restoring the host's retained caret), then the draft catalogue for that session is refreshed to confirm the draft still exists and belongs to the same workspace. The host's `addReferences` then inserts the same reference chip as `/plan:` uses. If the composer cannot accept insertion (sending, a non-continuable subagent session, removed session) or the draft belongs to another workspace, the composer shows a notice and keeps its content.
- **Position**: insertion is at the composer's current or last retained caret, the same rule DSH uses for its own session drag, not at the pointer position.

### Embedded HTML visualisations

- **Trigger**: a fence marked `visualize` in a draft body or chat message. After trimming, its content must be a single-line relative path of safe path segments (each matching `[A-Za-z0-9][A-Za-z0-9._-]*`), the last ending in `.html`; no absolute path, no `..`, at most eight segments. Anything else stays an ordinary code block.
- **File location**: a draft's files live in `<workspace>/.dsh/discussion/visuals/drafts/<draft id>/<path>.html` and its fence writes the path relative to that draft directory; chat files live in `<workspace>/.dsh/discussion/visuals/shared/<path>.html` and their fence writes the path relative to `shared`. A single file is at most 1 MB. The model creates files with ordinary file tools; the plugin only reads them.
- **Discussion area**: a valid `visualize` fence in a body renders as a visualisation card whose header shows the relative path, above an iframe. It does not count towards the plain text used to anchor annotations and takes no text annotations; annotations on surrounding text keep their positions.
- **Height**: a bridge script injected into the iframe measures the body's content height with `ResizeObserver`, the load event, and window resize events, and reports it to the parent with a `dsh-visual-height` message over `postMessage`; the card accepts numbers only from its own iframe (`event.source` equals its `contentWindow`). The iframe's height is set to the content height, with `max-height` at 360 pixels when collapsed and `min(78vh, 1000px)` when expanded. Content no taller than 360 pixels fits the card and no “展开” (“expand”) control is shown; only taller content gets the “展开/收起” (“expand/collapse”) toggle, which reveals content up to the limit and scrolls inside the iframe beyond it. Expanding therefore never adds an empty region.
- **Chat messages**: the client registers a layer for the `visualize` key in the `conversation.chat.markdown.fence` slot. While a message is still streaming it returns the default code block; once settled, valid content and an available session id switch it to the same card, otherwise the code block stays.
- **Sandbox**: the iframe uses `sandbox="allow-scripts"` without `allow-same-origin`, so scripts cannot reach the host page or its local storage. The card fetches file text from the local route and wraps it in a complete document written to `srcdoc`: the head carries the content security policy `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`, theme variables, and a bridge script that accepts theme messages only from the parent window and reports the content height to the parent. Scripts inside the fragment run and inline styles apply; network requests, external resources, form submission, and nested frames are blocked. A fragment should contain body content only, without `html`, `head`, or `body` wrappers.
- **Theme**: the parent reads host theme tokens from the computed style of `body` (surface, text, border, brand, and state colours among the `--dsw-alias-*` tokens), writes them into the iframe's `:root`, and adds the aliases `--background`, `--foreground`, `--card`, `--card-foreground`, `--border`, `--primary`, `--muted`, and `--muted-foreground`. It observes attribute changes on `body` and the root element and system light/dark changes, and sends the new variables to the loaded page with `postMessage` instead of reloading the iframe.
- **No feedback to the model, no cross-card synchronisation**: interaction stays inside the page; there is no interface that writes choices or state back into the conversation. The same file shown in the discussion area and in a chat message lives in two independent iframe instances, each running its scripts with its own in-page state (counters, forms, clocks, and so on); they do not synchronise with each other, and remounting or refreshing a card resets that page's state.

## Data storage

Each workspace has one data file: `<workspace>/.dsh/discussion/store.json`. Its directory is created on the first save. The file holds only this plugin's data: drafts, annotations, session draft lists, and pending auto-open events. The plugin does not write user source code and does not modify a workspace's `.gitignore`. This repository's [.gitignore](../.gitignore) ignores its own `.dsh/` runtime data.

Visualisation HTML is not stored in the data file. It lives under the workspace's `.dsh/discussion/visuals/` directory: `drafts/<draft id>/` for drafts and `shared/` for chat messages. The model creates files with ordinary file tools and the plugin only reads them. Deleting `.dsh/discussion/` removes these files as well.

```json
{
  "version": 1,
  "seq": 12,
  "drafts": [
    {
      "id": "d-1a2b3c4d",
      "title": "Discussion scope",
      "content": "# Goal\n…",
      "updatedAt": 1790000000000,
      "comments": [
        {
          "id": "c-5e6f7a8b",
          "anchor": "text",
          "quote": "selected source text",
          "before": "text before",
          "after": "text after",
          "body": "Add one more edge case",
          "createdAt": 1790000000000,
          "resolvedAt": null,
          "note": null
        },
        {
          "id": "c-9a8b7c6d",
          "anchor": "document",
          "quote": "",
          "before": "",
          "after": "",
          "body": "Narrow the overall scope",
          "createdAt": 1790000000000,
          "resolvedAt": null,
          "note": null
        }
      ]
    }
  ],
  "sessionDrafts": { "session-1": ["d-1a2b3c4d"] },
  "autoOpen": { "session-1": { "seq": 11, "draftId": "d-1a2b3c4d" } }
}
```

- `version` is always 1.
- `seq` is the workspace-wide change sequence number. It starts at 0 and increases when data actually changes.
- `drafts` holds the workspace drafts, most recently created or actually updated first. Each draft contains its full annotation array, including resolved annotations.
- `sessionDrafts` maps a session id to that session's draft list.
- `autoOpen` maps a session id to that session's latest unacknowledged auto-open event.
- `anchor` is `text` or `document`; old data without the field is read as `text`. Document-level annotations store empty strings for `quote`, `before`, and `after`.
- Time fields are Unix timestamps in milliseconds. For open annotations `resolvedAt` is `null`; `note` is `null` when there is no note.

### Limits

| Item | Limit | Behaviour when exceeded |
| --- | --- | --- |
| Draft title | 1 to 200 characters after trimming | `INVALID_INPUT` |
| Draft body | up to 400 KB of UTF-8 | `INVALID_INPUT` |
| Quoted text | non-empty after trimming, up to 4000 characters | `INVALID_INPUT` |
| Annotation `anchor` | `text` or `document`, default `text` | `INVALID_INPUT` |
| Annotation body | 1 to 5000 characters after trimming | `INVALID_INPUT` |
| Resolution note | up to 1000 characters after trimming | truncated to 1000 characters |
| `before` and `after` | keep only the last and first 200 characters respectively | truncated |
| Data file | up to 2 MB after serialisation | `STORE_TOO_LARGE`, nothing saved |
| HTTP request body | up to 512 KB | `INVALID_INPUT` |
| Visualisation file | path of at most 8 segments and 240 characters; one `.html` file of at most 1 MB | invalid paths give `INVALID_INPUT`; oversized files give `VISUAL_TOO_LARGE` and no content |

### Writes and corruption handling

- **Serial and atomic writes**: write operations for one workspace are queued within the same Host process. Each operation reads the latest file from disk, modifies it, and saves it. Saving writes a temporary file in the same directory and renames it over the target. On Windows, if the target is in use or already exists, the target is removed before the rename. The temporary file is always cleaned up.
- **Reading**: a missing file is an empty state. Unparsable JSON, a `version` other than 1, or an invalid sequence number or required draft or annotation field raises `STORE_CORRUPT`. Loading fills missing optional fields with defaults and ignores invalid `sessionDrafts` entries; structural errors are not silently patched.
- **Corruption never overwrites**: after `STORE_CORRUPT`, both reads and writes stop and the file on disk stays exactly as it was until it is repaired, moved away, or restored by hand.
- **Clearing**: delete the workspace's `.dsh/discussion/` directory to empty its discussion area. This cannot be undone.

## Browser data routes

When the `webServer` service is available, Host registers routes under the path prefix `/discussion`, implemented in [src/http.js](../src/http.js). Every response is UTF-8 JSON with `cache-control: no-store`.

The routes accept only requests from loopback addresses and check that `Origin` matches `Host`; a missing `Origin` header is treated as same-origin. Otherwise they return 403 `FORBIDDEN`. This restricts access from host browser pages; it is not authentication between local users.

A successful response is `{ "ok": true, "value": ... }`. A failed one is `{ "ok": false, "error": { "code": "...", "message": "..." } }`, where `message` is a readable Chinese explanation.

| Method and path | Request | `value` on success |
| --- | --- | --- |
| `GET /discussion/state?sessionId=...` | query parameter `sessionId` | `{ workspace: { title, path }, seq, drafts, sessionDraftIds, autoOpen }`. `drafts` is every draft in the workspace with all of its annotations, including resolved ones. `sessionDraftIds` is the existing draft ids in this session's draft list. `autoOpen` is the pending event for this session or `null`. Does not modify data. |
| `GET /discussion/visual?sessionId=...[&draftId=...]&path=...` | query parameters `sessionId`, optional `draftId` of a draft in that workspace, and relative `path` | `{ path, html }`: the safe relative path and UTF-8 text of the visualisation file. Without `draftId` it reads the shared `shared/` directory; with `draftId` it reads that draft's directory. Does not modify data. |
| `POST /discussion/comment` | JSON: `sessionId`, `draftId`, `anchor` (optional), `quote`, `before`, `after`, `body` | `{ comment, state }`: the new annotation and a state snapshot. `anchor` defaults to `text`; with `document`, the quote and surrounding context are ignored and stored empty. |
| `POST /discussion/comment/edit` | JSON: `sessionId`, `draftId`, `commentId`, `body` | `{ comment, state }`: the edited open annotation and a state snapshot. A resolved annotation gives `COMMENT_RESOLVED`; a missing one gives `COMMENT_NOT_FOUND`. |
| `POST /discussion/comment/resolve` | JSON: `sessionId`, `draftId`, `commentId` | `{ comment, state }`: the annotation marked resolved and a state snapshot; idempotent when already resolved. |
| `POST /discussion/comment/reopen` | JSON: `sessionId`, `draftId`, `commentId` | `{ comment, state }`: the annotation restored to open and a state snapshot, with `note` cleared; idempotent when already open. |
| `POST /discussion/touch` | JSON: `sessionId`, `draftId` | An updated state snapshot. Moves the draft to the front of the session's draft list; unchanged if it is already first. |
| `POST /discussion/ack` | JSON: `sessionId`, `seq` (optional) | An updated state snapshot. Clears the session's pending auto-open event; when `seq` is provided it must match the event's sequence number, or nothing is cleared. |

Error codes and HTTP statuses:

| Error code | Status | Meaning |
| --- | --- | --- |
| `INVALID_INPUT` | 400 | Missing or invalid argument, request body not a JSON object, request body too large, empty annotation, and similar |
| `WORKSPACE_UNRESOLVED` | 400 | The session's workspace cannot be determined |
| `AMBIGUOUS_REF` | 400 | A draft reference matches several drafts |
| `DRAFT_NOT_FOUND` | 404 | The specified draft does not exist |
| `COMMENT_NOT_FOUND` | 404 | The specified annotation does not exist |
| `COMMENT_RESOLVED` | 409 | The annotation to edit has already been resolved |
| `NO_DRAFTS` | 404 | The workspace has no drafts yet |
| `STORE_TOO_LARGE` | 413 | The saved file would exceed 2 MB; nothing was written |
| `VISUAL_NOT_FOUND` | 404 | The visualisation file does not exist |
| `VISUAL_TOO_LARGE` | 413 | The visualisation file exceeds 1 MB; nothing was read |
| `FORBIDDEN` | 403 | The request is not from loopback or is cross-origin |
| `NOT_FOUND` | 404 | No such route |
| `STORE_CORRUPT` | 500 | The data file is damaged or its version is unsupported |

Any other unexpected error returns 500, with the error code taken from the error object and `INTERNAL_ERROR` as the fallback.

## Host dependencies and fallbacks

- [package.json](../package.json) declares the package name `dsh-discussion-and-plan`, version `1.0.0-beta`, the MIT licence, and the icon; its `repository` field points to this repository. `dsh.bundle.patch` points to [cordis.patch.yml](../cordis.patch.yml), which inserts this plugin under the id `discussion-plan`. `dsh.client` declares a web client loaded immediately that injects `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-client-ui-slots`, `@deepseek-ai/dsh-client-ui-sidebar-right`, and `@deepseek-ai/dsh-client-ui-session-panel`. `engines.dsh` is `>=0.3.0-rc.1 <0.4.0`.
- The Host entry [index.js](../index.js) depends on the `tools` service. HTTP routes are mounted when `webServer` is available, and the skill is registered when `skills` is available; a missing service only leaves that part unmounted. Host reads the `preference` field of the `locale` namespace through `ctx.get('settings').describe()` and watches `settings/document-updated`. When the language actually changes, tool descriptions are swapped by disposing the old definitions and registering all `discussion_*` tools again; the new definitions take effect from the next model step. The skill provider calls `invalidate()` after the same event so the catalogue cache is refreshed.
- The client depends on `slots` and `locale`. It registers the right-sidebar tab type, content slot, and title slot through `ctx.inject(['sidebarRightTabs', 'sidebarRight'])` once those host services are ready; when the host has no right sidebar they are skipped, and they are re-registered automatically if the services are rebuilt. Auto-open relies on `sidebarRight.openTab` and `sidebarRight.mounted`; when the service is unavailable, opening fails and the event stays in the data for retry. The plugin does not depend on better-sidebar or a context statistics plugin.
- When `inputTriggers` is available the client registers a `/` candidate source; it registers the `visualize` fence layer once the `conversation.chat.markdown.fence` slot is declared, and the drag probe and drop overlay in the `conversation.input.overlay` and `shell.overlay` slots. A missing service or slot only skips that feature. Composer reads and edits rely on the host's `sessions` and `conversation.input` services. The visualisation iframe relies on the host page allowing `srcdoc` with `sandbox="allow-scripts"`; the Web page of DSH 0.3.0-rc.4 has no content security policy that blocks it.
- The name, description, and detail document of the plugin manager entry come from [locale/zh.json](../locale/zh.json) and [locale/en.json](../locale/en.json). The Chinese entry points to this document's Chinese version [DETAIL.zh.md](DETAIL.zh.md); the English entry points to [DETAIL.md](DETAIL.md).

## Repository layout

| Path | Content |
| --- | --- |
| [index.js](../index.js) | Host entry: registers tools, HTTP routes, and the skill provider |
| [src/workspace.js](../src/workspace.js) | Session-to-workspace resolution |
| [src/store.js](../src/store.js) | Draft and annotation rules, validation, file persistence, error type |
| [src/service.js](../src/service.js) | Shared business entry for tools and HTTP, combining workspace resolution and the store |
| [src/tools.js](../src/tools.js) | The five model tools |
| [src/http.js](../src/http.js) | Browser data routes |
| [src/visual.js](../src/visual.js) | Path validation and reading for visualisation files |
| [src/language.js](../src/language.js) | Host-side language preference reading and change watching |
| [src/skills.js](../src/skills.js) | Bundled skill provider |
| [skills/discuss-and-plan/](../skills/discuss-and-plan/SKILL.md) | Skill text, frontmatter, and eight reference guides |
| [client.js](../client.js) | Web client: Markdown and visualisation rendering, draft references and dragging, annotation anchoring, polling hub, right-sidebar tab, session panel section, styles |
| [locale/](../locale/en.json) | Chinese and English copy for the plugin manager entry |
| [docs/](DETAIL.md) | This detailed document in English and Chinese, and the interface screenshots used by the README |
| [screenshots.json](../screenshots.json) | Screenshot list shown on the plugin market detail page |
| [test/](../test/host.test.mjs) | Automated tests |
| [CHANGELOG.md](../CHANGELOG.md) | Release history |

## Known limits

- The interface keeps the body read-only. Annotations can be added, edited, resolved, and reopened; drafts still cannot be edited, created, deleted, or archived directly, and there is no draft-level version history, attachments, subpages, or dedicated diagram rendering. Visualisation HTML is written by the model and shown as sandboxed cards in the discussion area and chat messages through `visualize` fences; interaction inside a page is not sent back to the model.
- Dragging a draft into the composer inserts at its current caret, not at the pointer position; combining both would need the DSH composer to expose insertion of a reference chip at a coordinate. `/plan:` is the `/` trigger plus this plugin's `plan:` prefix, not a host command; a typed filter fragment cannot contain spaces.
- Visualisation files are read only from the workspace's `.dsh/discussion/visuals/` directory, up to 1 MB; fragments must be self-contained and cannot reference external scripts, stylesheets, or images. Theme updates inside the iframe arrive through `postMessage` and cover changes that alter the computed style values of the read tokens.
- Floating cards rely on mouse hover. Touch, keyboard, and screen-reader users can use badge buttons (focus opens the card; Enter moves into its actions), the “文档级批注” (“document-level annotation”) entry to the right of the draft id in the header toolbar, and the annotation overview to view, edit, and resolve. There is no dedicated shortcut or focus move from a native text selection to the selection bar, so keyboard users pass through the badges in the body to reach it. The overview traps focus; floating cards and the new/edit annotation layers do not.
- Interface copy, tool descriptions, and the skill listing description are available in Simplified Chinese and English only. A Chinese host language uses Simplified Chinese; every other language falls back to English. Host reads only the persisted interface language preference, so if it was never set explicitly the host may show a browser-derived Chinese interface while tool descriptions and the skill description fall back to English.
- Host-side tool descriptions and the skill description lag the interface by one settings write and take effect from the next model step or next skill read. The description cached by the official client in the `/` skill menu can stay in the old language until the page is refreshed, the preset changes, or the connection is reset. Skill body text already loaded into the conversation history is not rewritten.
- The interface refreshes through polling about every 900 milliseconds, not push. A hidden page does not poll.
- Serial write queuing applies only within a single Host process. Multiple processes writing the same workspace's data file have no cross-process lock, so a later writer may overwrite an earlier writer's changes.
- When the data file is damaged or its version is unsupported, reads and writes are refused until the file is repaired or moved away and recreated.
- Markdown supports only the subset listed above. Raw HTML is shown as text, images are not embedded, addresses other than `http(s)` and `mailto` are not clickable, and code blocks do not run.

## Testing

The tests use Node.js's built-in test runner and were verified on Node v24.14.0:

```powershell
node --test test/*.test.mjs
```

On a restricted Windows sandbox, Node's test-process isolation can fail with `spawn EPERM`; use single-process mode: `node --test --test-isolation=none test/*.test.mjs`.

- [test/host.test.mjs](../test/host.test.mjs): draft and annotation rules, document-level annotations, annotation editing/resolving/reopening, legacy data normalisation, auto-open events, draft resolution, file persistence, serial writes, workspace isolation, and the tool surface.
- [test/http.test.mjs](../test/http.test.mjs): HTTP routes, annotation editing/resolving/reopening, document-level annotations, same-origin checks, and error responses; relative path validation for visualisation files, reading from draft and shared directories, and handling of out-of-bounds paths, non-`.html` files, oversized files, and missing files.
- [test/client.test.mjs](../test/client.test.mjs): client module id, Markdown parsing, annotation anchoring, `plainFromBlocks` and annotation slicing, floating placement, relative time in Chinese and English, draft search and filters, badge grouping, and late right-sidebar tab registration and language switching; `/plan:` candidates and Enter recognition, reference data and Chinese/English model text, drag data, visualisation paths, `visualize` fence rendering and sandbox documents, source registration and callbacks, and Chinese/English dictionary key parity and error-message localisation.
- [test/skills.test.mjs](../test/skills.test.mjs): skill registration, completeness of the reference guides, package manifest, icon, and localised detail paths.
- [test/i18n.test.mjs](../test/i18n.test.mjs): language preference parsing and fallback, Chinese/English tool descriptions and re-registration on language change, skill listing description language selection and catalogue invalidation, and English fallback when no preference is set.

During development the interface was additionally mounted against the real React component, jsdom, and the real data service (selection → bar → editor → save, hover card, edit, resolve and undo, document-level annotation, overview, draft library, unsaved-input guard for both model auto-open and manual switches from the session panel, lost-anchor conversion to a document-level annotation, refusal of an ambiguous repeated quote with conversion to a document-level annotation, badges appearing immediately on first mount and after switching to a draft with existing annotations, and badges staying inert with unsaved edits preserved while an existing annotation is edited). That check is not part of the repository's automated tests. Visual layout, typography, scrolling, and pointer behaviour in a real DSH window still need a manual check in the installed host.
- The composer candidates, dragging, and visualisations added in version 0.3.0 have not yet been accepted in a real DSH window: check the draft group and keyboard picking in the `/plan:` menu, the drop overlay and insertion at the caret, `visualize` cards in the discussion area and chat messages, theme following, and sandbox isolation.
