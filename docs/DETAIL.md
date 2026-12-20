# Discussion area: features and behaviour

**English** | [简体中文](DETAIL.zh.md)

This document describes the behaviour of the Discussion area plugin (package `@local/dsh-discussion-plan`, version 0.1.1). It is written for people who use the plugin and for developers who build on it. For installation and a quick start, see [README.md](../README.md); for release history, see [CHANGELOG.md](../CHANGELOG.md).

_Interface labels are quoted in Simplified Chinese as they appear on screen because the plugin interface is currently Chinese only; an English gloss follows at first mention._

## Terminology

- **Draft**: a piece of Markdown maintained by the model, with a title and a stable id. The draft is the authoritative record of a discussion. API fields and tool names use the word `comment` for annotations.
- **Annotation**: an opinion the user writes about selected text in a draft. Each annotation stores the quoted text, the annotation body, and the text surrounding the selection. The interface stores up to 32 characters on each side.
- **Open annotation**: an annotation that has not been handled yet. The interface keeps highlighting it, and the model reads it through tools.
- **Resolved annotation**: an annotation the model marked after addressing it in the draft, optionally with a resolution note. The interface collapses resolved annotations by default, and tools that list open annotations no longer return them.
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

- **Add**: the draft must exist. The quoted text must be non-empty after trimming and at most 4000 characters. The annotation body must be non-empty after trimming and at most 5000 characters. On storage, `before` keeps only its last 200 characters and `after` keeps only its first 200 characters. The id is `c-` followed by 8 hexadecimal digits. A new annotation is open and has no resolution note. Adding an annotation records the draft in the current session's draft list, produces no auto-open event, and does not modify the draft body.
- **Resolve**: one or more annotation ids may be passed at once. Host deduplicates them by id and handles each one. Unknown ids are reported as missing; already resolved annotations are reported as already resolved; open annotations receive a resolution time and a note. The note keeps at most 1000 characters after trimming and is empty when none is given. Resolving changes neither the body nor the open state of annotations that were already resolved. If at least one annotation changed from open to resolved, the draft is recorded in the operator's session draft list.
- **List open annotations**: returns only annotations whose `resolvedAt` is empty, with their id, quoted text, and body, and records the draft in the reader's session draft list. Resolved annotations remain only in the data and the interface; model tools cannot read them.
- The resolution time is kept in the data. Cards in the interface show when an annotation was created and, for resolved annotations, the resolution note.

### Anchoring and stale annotations

An annotation is not tied to a fixed offset. It is located again in the latest body from its quoted text and surrounding context. The implementation is `locateQuote` in [client.js](../client.js).

1. The interface searches every occurrence of the quoted text in the plain text of the rendered body, scores each occurrence by how many surrounding characters match one by one, and takes the highest score.
2. If the quoted text occurs once, it is located directly. If it occurs more than once, the highest score must be greater than zero and must not tie with the runner-up; otherwise the annotation is treated as not found and no position is guessed.
3. After the body changes, an annotation that cannot be located is kept and marked “原文已变更” (“source text changed”), and the “定位原文” (“locate source”) action is no longer offered. Resolved annotations follow the same rules.

Choosing the locate-source action (“定位原文”) scrolls to the passage and highlights it in the accent colour for about 1.4 seconds. Open annotations stay highlighted in the body through the CSS Custom Highlight API. A browser without that API simply shows no highlights; everything else keeps working.

If the model changes the body while the user is writing an annotation, the editor keeps the written text and the quoted passage, shows “正文已被更新。请取消后重新选中文字再批注。” (“the body has been updated; cancel and select the text again”), and disallows saving. Outside an open editor, any old selection is discarded and must be made again.

## Model tools

The plugin registers five tools on the `tools` service, implemented in [src/tools.js](../src/tools.js). Tool names use underscores. Tools return plain text, require arguments to match the declared JSON schema, and reject undeclared fields.

| Tool | Parameters | Behaviour |
| --- | --- | --- |
| `discussion_create` | `title` (required), `content` (optional, defaults to empty) | Creates a draft in the current workspace and returns its title, id, and a hint for later references. Records it in the session draft list and produces an auto-open event. |
| `discussion_read` | `ref` (optional) | Returns the title, id, update time, and full body without annotations. Records the draft in the session draft list. |
| `discussion_update` | `ref`, `title`, `content` (all optional; at least one of the last two; `content` is the full Markdown) | Saves real changes and reports whether anything changed. When it did, records the draft in the session draft list and produces an auto-open event. |
| `discussion_list_comments` | `ref` (optional) | Lists open annotations with their id, quoted text, and body; returns a notice when there are none. Records the draft in the session draft list. |
| `discussion_resolve_comments` | `ref` (optional), `comment_ids` (required, array of strings), `note` (optional) | Marks the open annotations among them as resolved with a note and reports three groups of ids: resolved now, already resolved, and missing. Records the draft in the session draft list when any annotation was resolved. |

There is no tool that lists every draft. A session usually discusses one topic; to continue in another session, the user tells the model the draft id or title. The top of the discussion area offers the id for copying.

`discussion_read` and `discussion_list_comments` are separate because the user may have changed only the draft or left only annotations; reading them separately shows which part to look at first. `discussion_resolve_comments` changes only annotation state, never the body. Only `discussion_create` and `discussion_update` write the body.

## Bundled skill

The plugin ships one skill, `discuss-and-plan`, displayed in DSH as “讨论与计划” (“discuss and plan”). Its provider name is `discussion-plan`, its source is `bundled`, both the model and the user can invoke it, and its rank is 600. The implementation is [src/skills.js](../src/skills.js); the skill text is [skills/discuss-and-plan/SKILL.md](../skills/discuss-and-plan/SKILL.md).

The skill comes from the Codex-bundled plan skill, version 0.45.2. It was translated into Simplified Chinese and adapted with one minimal pass to use the `discussion_*` tools and drop Codex-specific question markers, page mechanics, and thread-title handling. When reading, the provider parses `name` and `description` (and the optional `whenToUse`) from the frontmatter, returns the body without the frontmatter, and exposes the skill directory as the resource directory to the model. A missing or unparsable skill file yields an empty list. Fetching a skill by name requires the name `discuss-and-plan`, and when a locator is present it must point to this package's skill directory.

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

The client lives in [client.js](../client.js) and is registered through the DSH module loader. It depends only on React and the host's public slots and services. All interface copy is Simplified Chinese and does not follow the host language.

### Discussion area tab in the right sidebar (“讨论区”)

The client waits until the host provides `sidebarRightTabs` and `sidebarRight`, then registers the tab type `discussion-plan` with the title “讨论区”, sets `keepMounted: true`, and renders its content in the `sidebar.right.pane.tab` slot. Registration lives in the service scope, so it is added when the host service becomes available after plugin startup and is repeated automatically if the service is rebuilt.

- **Header**: shows the icon, the title “讨论区”, and the current workspace title; hovering the workspace title shows the full path. When a draft is shown, its id appears on the right. Clicking the id attempts to copy it to the clipboard and shows “已复制” (“copied”) for about 1.5 seconds; if the clipboard is unavailable, the id stays on the button for manual copying. The selector below lists every draft in the current workspace by title, with the number of open annotations when there are any.
- **Current draft**: when the tab's navigation parameters carry a `draftId`, that draft is selected; otherwise the current selection stays. If the selected draft is not in the list, the interface falls back to the first draft in the session draft list, then to the most recently updated draft in the workspace. Switching drafts clears the temporary selection, closes the annotation editor, collapses resolved annotations, and scrolls back to the top.
- **Recording involvement**: whenever the tab is visible and shows a draft, it calls `POST /discussion/touch` to record the draft in the current session's draft list; nothing changes if it is already first. Drafts reached after switching drafts or sessions are recorded the same way. Viewing or switching to another draft in the workspace from the right sidebar therefore also makes it appear in that session's session panel.
- **Body**: rendered as read-only Markdown; the user cannot edit it directly. With no drafts, the tab shows “这个工作区还没有讨论草稿” (“this workspace has no discussion drafts yet”) and a usage hint.
- **Annotation list**: open annotations come first, with their count. Each card shows the quoted text (clamped to four lines when long), the annotation body, the creation time, and either “定位原文” (“locate source”) or “原文已变更” (“source text changed”). When resolved annotations exist, a “已解决 N 条” (“N resolved”) toggle sits at the bottom; expanding it shows resolved annotations with their resolution notes. It is collapsed by default.
- **Annotation editor**: selecting non-empty text in the body brings up “已选中 N 字” (“N characters selected”) and a “批注” (“annotate”) button at the bottom, where N counts Unicode code points. The editor shows the quoted text, an auto-focused input area, “取消” (“cancel”), and “保存批注” (“save annotation”). Empty text cannot be saved; Esc cancels. While saving, the button is disabled and reads “保存中…” (“saving…”). A failed save keeps the input and shows the error. A successful save clears the editor and the browser selection and refreshes the view immediately from the response.

### Discussion drafts section in the session panel (“讨论草稿”)

The client registers a section in the `conversation.session.panel.section` slot with id `discussion-plan.drafts`, order 150, and the label “讨论草稿” (“Discussion drafts”). In the `conversation.session.panel.section.actions` slot it shows how many drafts the session has in its list.

- Only drafts from the current session's draft list that still exist are shown, in list order, most recently involved first. When the list is empty, the whole section is not rendered.
- At most five rows are shown initially. With more, a “展开其余 N 份” (“show the other N”) button expands the list, and “收起” (“collapse”) hides it again.
- Each row shows a conversation icon and the draft title. When the draft has open annotations, their count appears at the trailing end.
- Clicking a row calls `sidebarRight.openTab` to open the discussion tab on the right and select that draft, and calls the dismiss callback supplied by the host to close the floating panel.

### Polling, auto-open, and acknowledgement

The browser polling hub (`createHub`) follows the session currently mounted in the host's right sidebar. While the page is visible it requests `GET /discussion/state` every 900 milliseconds. A hidden page does not poll and syncs and refreshes immediately when it becomes visible again. Switching the mounted session fetches state for the new session immediately.

- **Snapshot freshness**: every state snapshot carries a monotonically increasing `seq`. When a response arrives for a session that has since been replaced, or with a sequence number lower than the one already applied, the snapshot is discarded. A late poll therefore cannot overwrite newer data applied from a POST response.
- **Auto-open**: when the snapshot's `autoOpen` sequence number is greater than the one already processed for the session, the interface calls `sidebarRight.openTab('discussion-plan', { params: { draftId } })`. On success it records the processed sequence number and sends `POST /discussion/ack` with the session id and event sequence number. Host clears only the event with the matching sequence number. If opening fails, the cursor does not advance and the next poll tries again. If the acknowledgement request fails, this page does not open the draft again; the event stays in Host and fires again when the page is reloaded.
- **Current session only**: only the session currently mounted in the right sidebar is processed. When the model creates or updates a draft in a background session, the event stays under that session and does not interrupt the current page; it opens when that session is mounted again. Each session keeps only its latest pending event, so a new event for the same session replaces an older unacknowledged one.
- **What does not auto-open**: reading the body, listing open annotations, adding annotations, resolving annotations, and merely recording involvement. They still increase the sequence number when they actually change data, so other pages showing a session in the same workspace refresh on their next poll.
- **Errors and retry**: when the first load fails, the tab shows “讨论区暂时读不出来” (“the discussion area cannot be read right now”), the error message, and a “重试” (“retry”) button. When a refresh fails after content has loaded, the old content stays and a banner at the top reads “暂时无法刷新，稍后会自动重试。” (“refresh temporarily unavailable; retrying automatically”). The next poll retries, and a successful refresh clears the banner.

### Supported Markdown

Markdown is rendered by the parser built into the client (`parseBlocks` and `parseInline`), which supports this subset:

- **Blocks**: headings level 1 to 6, paragraphs with line breaks preserved, unordered and ordered lists, task lists (`- [ ]` and `- [x]`), fenced code blocks (three or more backticks or tildes, optionally with a language tag), block quotes (parsed as blocks again), thematic breaks, and simple tables (header row, separator row, data rows).
- **Inline**: inline code, bold (`**` or `__`), italic (`*` or `_`), strikethrough (`~~`), links, and backslash escapes.
- Only `http(s)` and `mailto` links render as clickable; they open in a new window with `rel="noreferrer noopener"`. Other addresses show only the link text and the address, without a clickable link.
- Raw HTML is shown as text and no script runs. Images are not embedded and diagrams are not rendered. An unclosed code fence runs to the end of the text and is shown as a code block.

## Data storage

Each workspace has one data file: `<workspace>/.dsh/discussion/store.json`. Its directory is created on the first save. The file holds only this plugin's data: drafts, annotations, session draft lists, and pending auto-open events. The plugin does not write user source code and does not modify a workspace's `.gitignore`. This repository's [.gitignore](../.gitignore) ignores its own `.dsh/` runtime data.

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
          "quote": "selected source text",
          "before": "text before",
          "after": "text after",
          "body": "Add one more edge case",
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
- Time fields are Unix timestamps in milliseconds. For open annotations `resolvedAt` is `null`; `note` is `null` when there is no note.

### Limits

| Item | Limit | Behaviour when exceeded |
| --- | --- | --- |
| Draft title | 1 to 200 characters after trimming | `INVALID_INPUT` |
| Draft body | up to 400 KB of UTF-8 | `INVALID_INPUT` |
| Quoted text | non-empty after trimming, up to 4000 characters | `INVALID_INPUT` |
| Annotation body | 1 to 5000 characters after trimming | `INVALID_INPUT` |
| Resolution note | up to 1000 characters after trimming | truncated to 1000 characters |
| `before` and `after` | keep only the last and first 200 characters respectively | truncated |
| Data file | up to 2 MB after serialisation | `STORE_TOO_LARGE`, nothing saved |
| HTTP request body | up to 512 KB | `INVALID_INPUT` |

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
| `POST /discussion/comment` | JSON: `sessionId`, `draftId`, `quote`, `before`, `after`, `body` | `{ comment, state }`: the new annotation and a state snapshot. |
| `POST /discussion/touch` | JSON: `sessionId`, `draftId` | An updated state snapshot. Moves the draft to the front of the session's draft list; unchanged if it is already first. |
| `POST /discussion/ack` | JSON: `sessionId`, `seq` (optional) | An updated state snapshot. Clears the session's pending auto-open event; when `seq` is provided it must match the event's sequence number, or nothing is cleared. |

Error codes and HTTP statuses:

| Error code | Status | Meaning |
| --- | --- | --- |
| `INVALID_INPUT` | 400 | Missing or invalid argument, request body not a JSON object, request body too large, empty annotation, and similar |
| `WORKSPACE_UNRESOLVED` | 400 | The session's workspace cannot be determined |
| `AMBIGUOUS_REF` | 400 | A draft reference matches several drafts |
| `DRAFT_NOT_FOUND` | 404 | The specified draft does not exist |
| `NO_DRAFTS` | 404 | The workspace has no drafts yet |
| `STORE_TOO_LARGE` | 413 | The saved file would exceed 2 MB; nothing was written |
| `FORBIDDEN` | 403 | The request is not from loopback or is cross-origin |
| `NOT_FOUND` | 404 | No such route |
| `STORE_CORRUPT` | 500 | The data file is damaged or its version is unsupported |

Any other unexpected error returns 500, with the error code taken from the error object and `INTERNAL_ERROR` as the fallback.

## Host dependencies and fallbacks

- [package.json](../package.json) declares the package name `@local/dsh-discussion-plan`, version `0.1.1`, `private: true`, the MIT licence, and the icon. `dsh.bundle.patch` points to [cordis.patch.yml](../cordis.patch.yml), which inserts this plugin under the id `discussion-plan`. `dsh.client` declares a web client loaded immediately that injects `@deepseek-ai/dsh-client-ui-slots`, `@deepseek-ai/dsh-client-ui-sidebar-right`, and `@deepseek-ai/dsh-client-ui-session-panel`. `engines.dsh` is `>=0.3.0-rc.1 <0.4.0`.
- The Host entry [index.js](../index.js) depends on the `tools` service. HTTP routes are mounted when `webServer` is available, and the skill is registered when `skills` is available; a missing service only leaves that part unmounted.
- The client depends on `slots`. It registers the right-sidebar tab type and content slot through `ctx.inject(['sidebarRightTabs', 'sidebarRight'])` once those host services are ready; when the host has no right sidebar they are skipped, and they are re-registered automatically if the services are rebuilt. Auto-open relies on `sidebarRight.openTab` and `sidebarRight.mounted`; when the service is unavailable, opening fails and the event stays in the data for retry. The plugin does not depend on better-sidebar or a context statistics plugin.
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
| [src/skills.js](../src/skills.js) | Bundled skill provider |
| [skills/discuss-and-plan/](../skills/discuss-and-plan/SKILL.md) | Skill text, frontmatter, and eight reference guides |
| [client.js](../client.js) | Web client: Markdown parsing, annotation anchoring, polling hub, right-sidebar tab, session panel section, styles |
| [locale/](../locale/en.json) | Chinese and English copy for the plugin manager entry |
| [docs/](DETAIL.md) | This detailed document in English and Chinese |
| [test/](../test/host.test.mjs) | Automated tests |
| [CHANGELOG.md](../CHANGELOG.md) | Release history |

## Known limits

- The first release's interface reads the body and appends annotations only. It cannot edit, create, delete, or archive drafts directly, cannot reopen resolved annotations, and has no draft-level version history, attachments, subpages, interactive HTML previews, or dedicated diagram rendering.
- Interface copy is Simplified Chinese only; the bundled skill and its reference guides are Chinese only.
- The interface refreshes through polling about every 900 milliseconds, not push. A hidden page does not poll.
- Serial write queuing applies only within a single Host process. Multiple processes writing the same workspace's data file have no cross-process lock, so a later writer may overwrite an earlier writer's changes.
- When the data file is damaged or its version is unsupported, reads and writes are refused until the file is repaired or moved away and recreated.
- Markdown supports only the subset listed above. Raw HTML is shown as text, images are not embedded, addresses other than `http(s)` and `mailto` are not clickable, and code blocks do not run.

## Testing

The tests use Node.js's built-in test runner and were verified on Node v24.14.0:

```powershell
node --test test/*.test.mjs
```

- [test/host.test.mjs](../test/host.test.mjs): draft and annotation rules, auto-open events, draft resolution, file persistence, serial writes, workspace isolation, and the tool surface.
- [test/http.test.mjs](../test/http.test.mjs): HTTP routes, same-origin checks, and error responses.
- [test/client.test.mjs](../test/client.test.mjs): client module id, Markdown parsing, annotation anchoring, and right-sidebar tab registration when the host services arrive late.
- [test/skills.test.mjs](../test/skills.test.mjs): skill registration, completeness of the reference guides, package manifest, icon, and localised detail paths.

Rendered UI, polling, and the auto-open flow depend on a real DSH window. They are outside the automated tests and need to be checked by hand in the installed host.
