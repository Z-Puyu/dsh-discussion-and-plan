# Changelog

Release history of the Discussion area plugin, newest first. The Simplified Chinese version is [CHANGELOG.zh.md](CHANGELOG.zh.md).

## 2026-12-20 · v0.1.1 fix Discussion area not opening in the right sidebar

- Fixed the client skipping tab registration when the host's right-sidebar services were not yet ready, which made drafts in the floating session panel unresponsive on click, hid the “讨论区” tab, and stopped draft updates from expanding the sidebar automatically. The client now waits for `sidebarRightTabs` and `sidebarRight` to become available before registering the tab type and its content slot, and re-registers them if the services are rebuilt.
- Added a regression test that simulates the right-sidebar services becoming available after the client starts and verifies that both the tab type and the content slot are registered.

## 2026-12-20 · v0.1.0 first release

The first release, for DSH 0.3, contains:

- Plugin package `@local/dsh-discussion-plan` (0.1.0): Host entry, web client declaration, Cordis mount patch, icon, and Chinese and English copy for the plugin manager entry.
- Drafts and annotations stored per workspace in `.dsh/discussion/store.json`: shared by sessions in the same workspace and isolated between workspaces; serialised atomic writes within one process, size-limit checks, and an untouched file when the store is damaged.
- Five model tools: `discussion_create`, `discussion_read`, `discussion_update`, `discussion_list_comments`, and `discussion_resolve_comments`. The body and open annotations are read separately; there is no tool that lists every draft.
- Bundled skill `discuss-and-plan`, shown in DSH as “讨论与计划” (“discuss and plan”): translated into Chinese from the Codex-bundled plan skill 0.45.2 and adapted to this plugin, with eight Chinese reference guides; invocable by both the model and the user.
- Right-sidebar Discussion area tab (“讨论区”): read-only Markdown rendering, draft selector, id copy, highlighting of open annotations, locate-source action, collapsed resolved annotations, a selection-based annotation editor, and stale-source notices after the body changes.
- Discussion drafts section (“讨论草稿”) in the top-right session panel: lists only drafts the current session has been involved with, shows open annotation counts, and opens and selects a draft on the right when clicked.
- Auto-open and refresh: creating a draft or actually updating one in the current session opens the discussion area and selects that draft; polling runs about every 900 milliseconds; auto-open events are stored per session and cleared after acknowledgement; changes in a background session do not interrupt the current page.
- Browser data routes `/discussion/state`, `/discussion/comment`, `/discussion/touch`, and `/discussion/ack`, accepting only same-origin loopback requests.
- Bilingual documentation in Simplified Chinese and English for README, DETAIL, and CHANGELOG; the Chinese plugin entry points to the Chinese DETAIL document and the English entry points to the English one.
- Automated tests covering data rules, persistence, serialised writes, session and workspace isolation, HTTP routes, Markdown parsing, annotation anchoring, skill registration, and the package manifest.
