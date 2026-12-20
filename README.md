# Discussion area

**English** | [简体中文](README.zh.md)

`@local/dsh-discussion-plan` is a plugin for DeepSeek Harness (DSH) 0.3, currently at version 0.1.1. It gives each workspace a shared place for discussion drafts and text annotations. The model maintains a draft through tools; you read it in the right sidebar, select a passage to leave an annotation, and the model picks the annotation up in the next round. The plugin also bundles the `discuss-and-plan` skill, shown in DSH as “讨论与计划” (“discuss and plan”), for talking a problem through, weighing trade-offs, and settling on a plan before deciding whether to start work.

_Interface labels are quoted in Simplified Chinese as they appear on screen because the plugin interface is currently Chinese only; an English gloss follows at first mention._

## Features

- **Shared per workspace.** Every session in a workspace sees the same drafts; other workspaces see none of them. Data lives in each workspace's own `.dsh/discussion/store.json`.
- **Discussion area in the right sidebar.** The “讨论区” tab shows the current workspace's draft bodies, open annotations, and resolved annotations in a collapsed group. A selector at the top switches to other drafts in the same workspace, and one click copies the draft id.
- **Text annotations.** Select a passage in the body and choose “批注” (“annotate”); your comment is linked to the quoted text and its surrounding characters. After the draft changes, the annotation is still located on the same passage where possible. When it cannot be found, it is marked “原文已变更” (“source text changed”) and kept.
- **Handling annotations.** Each round the model reads the body first and then lists open annotations separately. An annotation it has addressed is marked resolved with a short note; the interface collapses it by default and the model's tools no longer return it. There are five model tools: `discussion_create`, `discussion_read`, `discussion_update`, `discussion_list_comments`, and `discussion_resolve_comments`.
- **Discussion drafts in the session panel.** A “讨论草稿” (“Discussion drafts”) section in the top-right session panel lists only the drafts this session has been involved with, shows each draft's open annotation count, and opens the draft on the right when a row is clicked.
- **Auto-open and refresh.** When the model creates a draft or actually changes one in the session currently on screen, the discussion area opens on the right and switches to that draft. Work in a background session does not interrupt the current page. The interface refreshes by polling about every 900 milliseconds. For the full set of triggers, see [Polling, auto-open, and acknowledgement](docs/DETAIL.md#polling-auto-open-and-acknowledgement) in DETAIL.md.
- **Bundled discuss-and-plan skill.** The skill is displayed in DSH as “讨论与计划” (“discuss and plan”). It was translated from the Codex-bundled plan skill 0.45.2 into Chinese and adapted to this plugin's workflow. Both the model and the user can invoke it, and eight Chinese reference guides ship with it.

## Installation

The plugin targets DSH `>=0.3.0-rc.1 <0.4.0`. Install the local directory from the host's plugin manager: choose the add-plugin action (in the Chinese host interface, **插件 → 添加插件**), then select this directory. After installation, open the “讨论区” (“Discussion area”) tab in the right sidebar of any session. Once the current session has been involved with a draft, the “讨论草稿” (“Discussion drafts”) section appears in the session panel in the top-right corner.

Uninstalling the plugin does not delete existing discussion data from workspaces. To clear the data of a workspace, follow [Data storage](docs/DETAIL.md#data-storage) in DETAIL.md.

## Getting started

1. Ask the model in chat to use the discuss-and-plan skill, shown in DSH as “讨论与计划”, to discuss something, for example: “Let's talk this requirement through before deciding how to build it.”
2. The model calls `discussion_create` to create a draft. The discussion area opens on the right and shows it.
3. Select a passage in the body, click “批注” (“annotate”) at the bottom, write your comment, and save it.
4. In the next round the model reads the body and the open annotations, updates the draft, and then marks the annotations it has addressed as resolved with a note.

How the skill runs a discussion (one question at a time, how decisions and proposals are recorded, when to ask for review, and what happens after approval) is described under [Bundled skill](docs/DETAIL.md#bundled-skill) in DETAIL.md.

## Documentation

- [DETAIL.md](docs/DETAIL.md): features and behaviour in detail, including terminology, model tools, the bundled skill, interface behaviour, data storage, browser routes, host dependencies, and known limits.
- [CHANGELOG.md](CHANGELOG.md): release history.
- Simplified Chinese: [README.zh.md](README.zh.md), [docs/DETAIL.zh.md](docs/DETAIL.zh.md), [CHANGELOG.zh.md](CHANGELOG.zh.md).

## Testing

```powershell
node --test test/*.test.mjs
```

The tests cover data rules, persistence, serialised writes, session and workspace isolation, HTTP routes, Markdown parsing, annotation anchoring, late registration of the right-sidebar tab, skill registration, and the package manifest. Rendered UI and the auto-open flow need to be checked in a real DSH window; the coverage is listed under [Testing](docs/DETAIL.md#testing) in DETAIL.md.

## Licence

[MIT](LICENSE)
