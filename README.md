# Discussion area

**English** | [简体中文](README.zh.md)

`@local/dsh-discussion-plan` is a plugin for DeepSeek Harness (DSH) 0.3, currently at version 0.2.0. It gives each workspace a shared place for discussion drafts and annotations. The model maintains a draft through tools; you read it in the right sidebar, annotate it, edit or resolve annotations, and the model picks up what remains open in the next round. The plugin also bundles the `discuss-and-plan` skill, shown in DSH as “讨论与计划” (“discuss and plan”), for talking a problem through, weighing trade-offs, and settling on a plan before deciding whether to start work.

_Interface labels are quoted in Simplified Chinese as they appear on screen because the plugin interface is currently Chinese only; an English gloss follows at first mention._

## Features

- **Shared per workspace.** Every session in a workspace sees the same drafts; other workspaces see none of them. Data lives in each workspace's own `.dsh/discussion/store.json`.
- **Discussion area in the right sidebar.** The “讨论区” tab shows the current draft body. Annotated text gets a dotted underline and a badge at the end of the line; hovering the text or badge opens a floating annotation card where you can edit or resolve it. The annotation button at the top right opens an overview grouped into open, whole-draft, unlocated source, and collapsed resolved annotations.
- **Draft library page.** Click the draft title at the top to open a second-level page with drafts as cards. Search covers titles and the full body; filters cover open annotations and the current session. Clicking a card opens the body, and one click copies the draft id.
- **Text and whole-draft annotations.** Select a passage in the body and a “批注” (“annotate”) button floats above the selection; your comment is linked to the quoted text and its surrounding characters. After the draft changes, the annotation is still located on the same passage where possible. When it cannot be found, it is marked “原文已变更” (“source text changed”) and kept. Without a selection, the plus button at the top right writes an annotation about the whole draft.
- **Handling annotations.** Each round the model reads the body first and then lists open annotations separately. An annotation it has addressed is marked resolved with a short note. You can also edit an open annotation in the interface, mark it resolved, and undo that resolution; an annotation resolved in the interface has no resolution note. The model's tools no longer return resolved annotations. There are five model tools: `discussion_create`, `discussion_read`, `discussion_update`, `discussion_list_comments`, and `discussion_resolve_comments`.
- **Discussion drafts in the session panel.** A “讨论草稿” (“Discussion drafts”) section in the top-right session panel lists only the drafts this session has been involved with, shows each draft's open annotation count, and opens the draft on the right when a row is clicked.
- **Auto-open and refresh.** When the model creates a draft or actually changes one in the session currently on screen, the discussion area opens on the right and switches to that draft. Work in a background session does not interrupt the current page. When an annotation has unsaved input, an update to another draft is announced in a banner and only switches when you choose “丢弃并查看” (“discard and view”); clicking another draft in the session panel is also held back, with “留在这里” (“stay here”) or “丢弃并查看”. Updates to the same draft refresh only the body and keep the input where possible; when the quote is lost, the text can be saved as a whole-draft annotation. The interface refreshes by polling about every 900 milliseconds. For the full rules, see [Polling, auto-open, and acknowledgement](docs/DETAIL.md#polling-auto-open-and-acknowledgement) in DETAIL.md.
- **Bundled discuss-and-plan skill.** The skill is displayed in DSH as “讨论与计划” (“discuss and plan”). It was translated from the Codex-bundled plan skill 0.45.2 into Chinese and adapted to this plugin's workflow. Both the model and the user can invoke it, and eight Chinese reference guides ship with it.

## Installation

The plugin targets DSH `>=0.3.0-rc.1 <0.4.0`. Install the local directory from the host's plugin manager: choose the add-plugin action (in the Chinese host interface, **插件 → 添加插件**), then select this directory. After installation, open the “讨论区” (“Discussion area”) tab in the right sidebar of any session. Once the current session has been involved with a draft, the “讨论草稿” (“Discussion drafts”) section appears in the session panel in the top-right corner.

Uninstalling the plugin does not delete existing discussion data from workspaces. To clear the data of a workspace, follow [Data storage](docs/DETAIL.md#data-storage) in DETAIL.md.

## Getting started

1. Ask the model in chat to use the discuss-and-plan skill, shown in DSH as “讨论与计划”, to discuss something, for example: “Let's talk this requirement through before deciding how to build it.”
2. The model calls `discussion_create` to create a draft. The discussion area opens on the right and shows it.
3. Select a passage in the body, click “批注” (“annotate”) that floats above the selection, write your comment, and save it. Annotated text gets a dotted underline and a badge at the end of the line; hover to view, edit, or resolve it in the floating card. For an opinion about the whole draft, click the plus button at the top right.
4. In the next round the model reads the body and the open annotations, updates the draft, and then marks the annotations it has addressed as resolved with a note; you can also resolve or undo them yourself.

How the skill runs a discussion (one question at a time, how decisions and proposals are recorded, when to ask for review, and what happens after approval) is described under [Bundled skill](docs/DETAIL.md#bundled-skill) in DETAIL.md.

## Documentation

- [DETAIL.md](docs/DETAIL.md): features and behaviour in detail, including terminology, model tools, the bundled skill, interface behaviour, data storage, browser routes, host dependencies, and known limits.
- [CHANGELOG.md](CHANGELOG.md): release history.
- Simplified Chinese: [README.zh.md](README.zh.md), [docs/DETAIL.zh.md](docs/DETAIL.zh.md), [CHANGELOG.zh.md](CHANGELOG.zh.md).

## Testing

```powershell
node --test test/*.test.mjs
```

The tests cover data rules, persistence, serialised writes, session and workspace isolation, HTTP routes, Markdown parsing, annotation anchoring, annotation slicing, floating placement, late registration of the right-sidebar tab, skill registration, and the package manifest. Interface interaction is exercised by mounting the real component against a simulated browser environment; visual layout in a real DSH window still needs a manual check. The coverage is listed under [Testing](docs/DETAIL.md#testing) in DETAIL.md.

## Licence

[MIT](LICENSE)
