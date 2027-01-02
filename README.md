![Discuss & Plan](docs/media/cover.png)

# dsh-discussion-and-plan

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

**English** | [简体中文](README.zh.md)

`dsh-discussion-and-plan` is a plugin for DeepSeek Harness (DSH) 0.4, currently at version 1.6.1. It gives each workspace a shared place for discussion: the model maintains a Markdown discussion draft through tools, and you read it in the right sidebar in a WYSIWYG Live Preview view, edit the body directly, annotate it, and edit or resolve annotations. When this session's most active draft changes, a line-level diff against the revision the model last read (or a one-line notice when the change is too large) together with all current unresolved annotations is injected into the model's context as the plugin's own snapshot; the full body is read on demand. The plugin bundles the `discuss-and-plan` skill for talking a problem through, weighing trade-offs, and settling on a plan before deciding whether to start work. Interface copy, tool descriptions, and the skill's listing description follow the DSH interface language, switching between Simplified Chinese and English with other languages falling back to English. The skill name itself stays `discuss-and-plan` in every language; only its listing description is localised.

![The Discussion area: a draft, a text annotation, and the toolbar](docs/media/discussion-area-en.png)

*In this Lightbox example, 10 of 12 photos uploaded before the connection dropped. The draft compares two retry options. The underline marks the phrase a reviewer questioned in option A. The screenshots and animation use the plugin’s interface components with sample data.*

Interface labels in this guide are quoted as they appear in the English interface.

## Features

- **Drafts and annotations shared per workspace.** Every session in a workspace sees the same drafts; each workspace keeps its own data.
- **Text and document-level annotations.** A text annotation is tied to selected text and its surrounding characters, and stays located there after the draft changes where possible; when it can no longer be found, it is kept and marked “Source text changed”. A document-level annotation concerns the whole draft.
- **Discussion area in the right sidebar with Live Preview editing.** The body renders in a WYSIWYG Live Preview: headings, bold text, lists, code cards, and tables appear as formatted views, with Markdown markers expanded around the caret or overlapping annotations and collapsed when you move away. Code cards reuse the host's syntax-highlighted code block component with a language label and copy button, and LaTeX maths formulas are supported. Edit the body by typing directly: changes auto-save about 0.8 seconds after you stop typing, or press `Ctrl+S` (`⌘+S` on macOS) to save at once. Editing and annotating happen in the same view. Hovering over or clicking an annotation badge opens a floating card where you can read, edit, and resolve annotations; the annotation overview lists every annotation by group.
- **Context injection (changes only), on-demand full text, and overwrite protection.** The draft injection is the plugin's own snapshot message, shown as a separate “Context injection · discussion-plan” row instead of riding in the host's runtime-context snapshot, so a draft change does not resend unchanged working directory, sandbox policy, or other dynamic context. When the body of this session's most active draft changes, the model receives a line-level diff against the revision it last read, with each change marked with its section; the full body is not injected. Every new snapshot carries all current unresolved annotations, including document-level ones, also when only the title or annotations changed. Nothing new is sent while the draft is unchanged, and the model's own write is not pushed straight back. If the diff exceeds 4000 characters or the changed range is too large, the snapshot is a one-line notice without the body that tells the model to call `discussion_read`; the full body is read on demand with `discussion_read`: an unchanged body the model already holds in full returns only the unchanged notice and unresolved annotations (when the model has only a diff and no full text, the tool returns the complete body directly), while after you edit the body manually it returns the latest full body, plus a diff when a snapshot from its previous read is still cached in Host memory and the change can be diffed. If the model tries to write with content older than your latest edits, the write is rejected until it retrieves and merges the latest full text. If a model update collides with unsaved typing, the editor keeps your input and shows a banner for you to decide.
- **Draft library.** Lists the workspace's drafts as cards, with a search over titles and bodies and filters for open annotations and the current session.
- **Referencing a draft in a session.** Pick a draft with `/plan` or `/plan:` in the composer, drag a draft into the composer, or click “Reference this draft in chat” in the toolbar.
- **Discussion drafts in the session panel.** The top-right session panel lists only the drafts this session has been involved with and shows each draft's open annotation count.
- **Embedded HTML visualisations.** A draft or a chat message can reference a self-contained HTML file in the workspace with a `visualize` fence, shown as a sandboxed card that follows the host theme.
- **Bilingual interface.** Interface copy, right-sidebar tab titles, and tool descriptions follow the DSH interface language setting. The bundled skill's listing description is localised as well, while its body and reference guides remain in one Chinese copy. Open panels update when the setting changes; Host-side tool descriptions and the skill description take effect from the next step or read.
- **The discuss-and-plan skill.** Adapted from the Codex-bundled plan skill 0.45.2 for this plugin, invocable by both the model and the user, and shipped with eight Chinese reference guides. For discussions that involve code or external facts, it starts a persistent requirements researcher (background sub-agent `plan-researcher`) on the first turn and follows up with it on later turns instead of treating research as optional.

## Installation

The plugin targets DSH `^0.4.0-rc.1` (the DSH 0.4 series) and needs the Web client or a desktop build that includes it. The published package ships a prebuilt client and needs no build step after installation. Run `npm run build` only when you change client source files under `src/client/` (build dependencies are installed as devDependencies and are not needed by plugin users).

- **Install from npm:** in the add-plugin dialog of the DSH plugin manager, enter the package name `dsh-discussion-and-plan` and install it. You can also use the command line:

  ```sh
  dsh plugin --profile <profile> add dsh-discussion-and-plan
  ```

  Replace `<profile>` with a profile managed from the command line, such as `web`. The `desktop` profile is managed by the desktop app's plugin manager and cannot be used with `dsh plugin --profile`. The current release is `1.5.0`; to pin it, write `dsh-discussion-and-plan@1.5.0`.
- **Install from GitHub:** in the add-plugin dialog of the DSH plugin manager (**Plugins → Add plugin**), enter the repository address `https://github.com/Z-Puyu/dsh-discussion-and-plan` and install it. You can also use the command line:

  ```sh
  dsh plugin --profile <profile> add github:Z-Puyu/dsh-discussion-and-plan
  ```

  Replace `<profile>` with a profile managed from the command line, such as `web`. The `desktop` profile is managed by the desktop app's plugin manager and cannot be used with this command. To pin a specific commit or tag, append `#<commit or tag>` to the address.
- **Install from a local directory:** in the host's plugin manager, choose the add-plugin action (**Plugins → Add plugin**) and select this directory.

After installation, click “Open sidebar” at the top right of a session and choose “Discussion area” from the right sidebar's tab menu. The Discussion area also opens automatically when the model creates or updates a draft. Once the current session has been involved with a draft, the session panel in the top-right corner shows its “Discussion drafts” section.

## User guide

### 1. Starting a discussion

Ask the model in a session to use the `discuss-and-plan` skill and say what you want to discuss, for example:

> Use the `discuss-and-plan` skill to design bulk uploads for our photo album. The connection drops after 10 of 12 photos upload. How should retries work when we reconnect? Let’s discuss it before changing any code.

The model asks one key question first and calls `discussion_create` to create a draft in the current workspace. Creating a draft or actually changing one opens the Discussion area on the right of the current session and switches to that draft. You can also type `/` in the composer and search for the skill by name, `discuss-and-plan`, to pick it by hand. The Chinese interface translates only the skill's listing description, not its name; the candidate menu filters by skill name, so the Chinese translation “讨论与计划” does not find it.

The model maintains the draft's title, and you and the model edit the body together. You can type directly in the body, give your views in chat, or leave annotations. When the draft changes, the model's context gains a separate “Context injection” snapshot: a line-level diff against the revision it last read (with each change marked with its section) when the body changes, always carrying all current unresolved annotations, also for a title-only or annotation-only change; nothing new appears while the draft is unchanged. To read the full body, the model calls `discussion_read` (unchanged bodies are not fetched again). To continue an existing draft, tell the model its title or id (for example `d-7b4a6091`), or reference it as described in [Referencing a draft in a session](#6-referencing-a-draft-in-a-session).

### 2. The Discussion area

The Discussion area header has two rows. The toolbar wraps in narrow panels.

- On the first line, “All drafts” opens the [draft library](#5-draft-library); to its right is the current draft's title, with a dot-pattern drag handle in front of it.
- The second line shows the current workspace, the draft id, and the annotation toolbar. Click the draft id to copy it. The toolbar contains “Document-level annotation”, “Annotation overview”, and “Reference this draft in chat”; the badge beside “Annotation overview” is the number of open annotations.

The body is directly editable Markdown (Live Preview):

- **Formatted styles**: ATX and Setext headings, bold text, italic text, strikethrough, inline code with a tinted background and fine border, quotes, horizontal rules, unordered and ordered lists, and task checkboxes appear formatted. Unordered markers become bullets and ordered markers keep their numbers. Body text defaults to 15px (scaling with the host `--dsh-content-font-size` setting) at line-height 1.7, headings take larger sizes with space above, and lists use nested hanging indentation with breathing room between items so wrapped text aligns with the item text.
- **Code blocks**: ordinary fenced code blocks (including Mermaid fences) appear as the host's syntax-highlighted code card with a language label and a copy button while the caret is outside them, without executing code or rendering Mermaid diagrams. Clicking the code area places the caret on the corresponding source line and expands the source (with Lezer token colouring for inlined JavaScript, TypeScript, CSS, and HTML); moving the caret away collapses it back into the card.
- **Tables, images, and maths**: top-level GFM tables render as aligned tables while the caret is outside, and clicking a cell expands the table source at that cell. Remote `http(s)` images and workspace-relative images (loaded through the host `/api/file` route, rejecting paths outside the workspace) appear as thumbnails and expand to source on click. LaTeX maths `$...$` and `$$...$$` render with KaTeX and expand to TeX source on click.
- **Links and expansion rules**: `http(s)` links show a blue link style and open in the browser on `Ctrl+click` (`⌘+click` on macOS); a plain click moves the caret and expands the link source. Non-`http(s)` links such as `mailto:` have no clickable underline. Moving the caret into a passage reveals that passage's Markdown markers. There is no plain source-code mode. To keep annotation highlights and badges intact, any source range overlapping an open annotation (including the quote being edited) stays expanded in source view. Raw HTML appears as plain text without executing scripts. Text quoted by an open text annotation carries a dotted underline in the brand colour and a round badge at the top right of the last line box of the quote; where several annotations share a place, the badge shows their count. A workspace with no drafts shows “This workspace has no discussion drafts yet”; let the model start a discussion and the first draft appears.

**Editing the body and handling save conflicts**

- Click anywhere in the body to type. Edits save automatically after a debounce of about 0.8 seconds, or press `Ctrl+S` (`⌘+S` on macOS) to save immediately. Small text below the body shows “Auto-save pending…”, “Saving…”, or “Saved”, with a “Retry” action on failure. Task checkboxes toggle on click and auto-save.
- When the model updates the draft while you have no unsaved input, the editor applies the new version smoothly with a minimal change and does not add the model's edit to your undo stack (your `Ctrl+Z`, or `⌘+Z` on macOS, undoes only your own typing). While you are typing, a model update never interrupts or overwrites your input.
- If the model writes to the draft just inside your auto-save debounce window, that save is rejected and a banner appears above the editor while all your local input is kept. Choose “Show model version” to inspect the text the model wrote, then either “Use model version” (replaces the body, and you can still press `Ctrl+Z`, or `⌘+Z` on macOS, to recover your input) or “Save local edits (overwrite)” (writes the current editor content against the latest base version). Your edits are never silently overwritten or dropped before you decide.

### 3. Adding annotations

**Text annotations**

1. Select the text you want to comment on in the body. An “Annotate” button floats above the selection; the selected text can be at most 4,000 characters.
2. Click “Annotate”, write your comment in the editor that appears, and click “Save annotation” or press `Ctrl+Enter` (`⌘+Enter` on macOS). The comment can be at most 5,000 characters after trimming.
3. Once saved, the text gets a dotted underline and a badge, and the “Annotation overview” count goes up.

![Select “Upload the entire batch again”, add a comment suggesting a retry for failed photos only, save and hover over the badge](docs/media/annotate-en.gif)

An annotation is stored together with the text before and after the selection so that it can be located again after the draft changes. If repeated text still cannot be distinguished by its context, saving shows a notice and lets you turn the annotation into a document-level one.

**Document-level annotations**

1. Click “Document-level annotation” in the toolbar to the right of the draft id.
2. Write your comment on the whole draft and save it. Document-level annotations appear in the “Document-level annotation” group of the overview and put no badge in the body.

### 4. Viewing and handling annotations

Hover over quoted text with a dotted underline or over a badge for about 0.2 seconds, or click the badge, to open the annotation card.

![The annotation card](docs/media/annotation-card-en.png)

*The floating card shown when hovering over or clicking an annotation badge. It shows the quote, the comment, its time, and the “Edit” and “Resolve” actions.*

- Click “Edit” in the card to change an open annotation, or “Resolve” to mark it resolved. You can move the pointer into the card to work there. While viewing, click outside the card or press `Esc` to close it; pressing `Esc` also returns focus to the badge. While editing, clicking outside keeps your input, and `Esc` cancels editing and returns to the viewing state; `Esc` is ignored while a save is in progress.
- Once resolved in the body, card, or overview, the annotation disappears from the underline and badge in the body, and the notice at the bottom offers “Undo” for 5 seconds. An annotation resolved in the interface carries no resolution note.
- Click “Annotation overview” in the toolbar to see every annotation at once.

![The annotation overview](docs/media/annotation-overview-en.png)

*Two annotations are open. Choose “Locate” on the first to return to option A. The question about mobile data applies to the whole draft, so it appears under “Document-level annotation”.*

Open entries in the overview offer “Locate”, “Edit”, and “Resolve”; resolved entries can still be located while their source text is found. “Locate” closes the overview, scrolls to the source, and highlights it briefly. Press `Esc` to close the overview.

Once the model has handled an annotation and marked it resolved, it likewise no longer appears in the body marks or the open list. An annotation whose source can no longer be found after a draft update is kept and marked “Source text changed” in the overview.

### 5. Draft library

![The draft library](docs/media/draft-library-en.png)

*The draft library: each draft is a card showing its title, a body summary, the relative update time, and the number of open annotations.*

Click “All drafts” at the top left of the Discussion area to open the library.

- The top right reads “Discussion area · Drafts: N”. The search box matches draft titles and full bodies and filters as you type.
- The filter row has “All”, “Open annotations”, and “This session”, each with a count. “This session” contains only the drafts this session has been involved with.
- Click a card to open that draft's body at the top; click “Back to draft” to return to where you were reading. A draft card can also be dragged to the session composer to insert a draft reference.

### 6. Referencing a draft in a session

You can insert a reference chip showing a draft's title in the session composer. On sending, the chip becomes `Discussion draft “Title” (id: d-xxxx)` in the English interface, and you can add your own words around it.

- **Pick with `/plan`.** Type `/plan` in the composer and the “Discussion drafts” group of the candidate menu lists every draft in the workspace; type `/plan:` and keep typing to filter by title or draft id fragment. Pick one with the arrow keys or the mouse and the typed text turns into a reference chip in place.
- **Press Enter directly.** With the candidate menu closed, typing `/plan:<full id>` or `/plan:<unique title>` and pressing Enter also turns it into a reference chip; when nothing or several drafts match, a notice appears and the input is kept. When the whole line is just `/plan`, Enter is handled by the host's built-in plan command.
- **Use the toolbar button.** Click “Reference this draft in chat” to insert the current draft at the caret of the current session's composer.
- **Drag.** Drag a card from the draft library, the title row in the Discussion area (or the dot-pattern handle in front of it), or a draft row in the session panel into the composer; on release the reference is inserted at the composer's current caret.

Click a reference chip in the composer to open its draft again on the right. Only drafts from the same workspace are accepted.

### 7. Session panel and automatic refresh

- The “Discussion drafts” section of the top-right session panel lists the drafts this session has been involved with, most recent first. Each row shows its open annotation count at the end when there are any. Clicking a row opens that draft on the right and dismisses the session panel; the list shows five rows by default and can be expanded.
- When the model creates or actually updates a draft in the session you are viewing, the Discussion area opens on the right and switches to that draft; work in a background session does not interrupt the current page.
- While a new or edited annotation has unsaved input, switching to another draft is held back with a notice so you can choose “Stay here” or “Discard and view”. An update to the same draft refreshes only the body and keeps your input where possible. For the full rules, see [Polling, auto-open, and acknowledgement](docs/DETAIL.md#polling-auto-open-and-acknowledgement) in DETAIL.md.

### 8. How the model reads and handles annotations

Continue the example with this message in chat.

> Let’s go with option B. Retry only the two failed photos. Update the draft and resolve that annotation. Leave automatic retries on mobile data open for discussion.

Once the model records this decision and resolves the annotation, it appears under “Resolved”. The document-level question about mobile data stays open.

The bundled skill specifies that whenever the draft changes the model's context gains a “Context injection” snapshot of the plugin's own: a line-level diff against the revision it last read (with each change marked with its section), never the full body; every snapshot carries all current unresolved annotations, also for a title-only or annotation-only change. No new snapshot appears while the draft is unchanged, and content the model has just written is not pushed back. When a change is too large the snapshot holds only a one-line notice asking the model to call `discussion_read`, which is also how the full body is read. When it does call `discussion_read` (for another draft, or to restore the full text after context compaction), the tool returns both the body status and all unresolved annotations, including document-level ones. If you only chatted or added annotations without editing the body, it replies that the body is unchanged and the model uses the copy already in its context. If you edited the body manually, it returns the latest full body, plus a diff when a snapshot from the previous read is still cached in Host memory and the change is small enough to diff; the model edits from that full body while keeping your changes. After writing the outcome into the draft, the model calls `discussion_resolve_comments` to mark the annotations it handled resolved with a short note; annotations not yet handled or still in disagreement stay open. Resolved annotations are no longer returned. If the model tries to write without having read your newest manual edits, the server rejects the write and tells it to retrieve and merge the latest text first.

For discussions involving code or external facts, the skill requires the model to start a persistent requirements researcher (sub-agent `plan-researcher`) alongside the first draft so research runs in the background while the model interviews you. Later turns with new factual questions send follow-ups to the same researcher through `send_message` rather than skipping research on a whim.

The five model tools are `discussion_create`, `discussion_read`, `discussion_update`, `discussion_list_comments`, and `discussion_resolve_comments`. Reply in the next round, or simply say “look at the annotations in the draft and handle them”, and the model reads them as the skill describes. How the skill runs a discussion (one question at a time, batch questions, recording decisions and proposals, when to ask for review, and what happens after approval) is described under [Bundled skill](docs/DETAIL.md#bundled-skill) in DETAIL.md.

### 9. Embedded HTML visualisations

A self-contained HTML page can be embedded as a card in a draft or a chat message. Put the file under the workspace's `.dsh/discussion/visuals/` and write a fence marked `visualize` in the body or message, with only a single relative path as its content:

- **Drafts:** the file lives at `.dsh/discussion/visuals/drafts/<draft id>/<path>.html`, and the fence gives the path relative to that draft's directory.
- **Chat messages:** the file lives at `.dsh/discussion/visuals/shared/<path>.html`, and the fence gives the path relative to `shared/`.

  To reproduce the upload chart above, save the [example file](docs/media/upload-en.html) as `upload.html` in the draft directory and ask the model to add the following block to the draft.

  ````markdown
  ```visualize
  upload.html
  ```
  ````

The Discussion area immediately renders a valid fence as an expandable card; a chat message keeps the code block while streaming and switches to the card once settled. The page runs in a sandbox, follows the host's light and dark themes, cannot reach the network, and does not send its interaction state back to the model. The card fits its content, showing “Expand” only when the page is taller than about 360 pixels. The same page in the Discussion area and in a chat message runs as two independent instances that do not synchronise. File locations, path validation, and sandbox rules are under [Embedded HTML visualisations](docs/DETAIL.md#embedded-html-visualisations) in DETAIL.md.

### Data storage and backups

- Drafts, annotations, per-session involvement lists, and pending auto-open events live in each workspace's own `.dsh/discussion/store.json`; visualisation HTML lives under `visuals/` in the same directory. Every session in a workspace shares these files; other workspaces cannot see them.
- Discussion data is written only under the workspace's `.dsh/discussion/`, never into source files. The plugin does not edit the workspace's `.gitignore`; this repository's own `.gitignore` ignores `.dsh/`.
- Uninstalling the plugin does not delete existing discussion data. To clear a workspace's discussion data, delete its `.dsh/discussion/` directory; back it up first. The data format and handling of damaged files are under [Data storage](docs/DETAIL.md#data-storage) in DETAIL.md.

### Known limits

- The interface, tool descriptions, and skill listing description are available in Simplified Chinese and English only. A Chinese host language uses Simplified Chinese; every other language falls back to English. Host reads only the persisted interface language preference, so if it was never set explicitly the host may show a browser-derived Chinese interface while tool descriptions and the skill description fall back to English.
- Host-side tool descriptions and the skill description lag the interface by one settings write and take effect from the next model step or next skill read. The cached description in the `/` skill menu can stay in the old language until the page is refreshed, the preset changes, or the connection is reset. Skill content already loaded into the conversation history is not rewritten.
- The body can be edited directly in the interface with Live Preview and auto-save, and annotations can be added, edited, resolved, and undone within five seconds via Undo. Drafts cannot be created, deleted, or archived in the interface, and there is no per-draft version history. If manual edits remove the text an annotation quotes, that annotation moves to the “Unlocated source” group with its quote and body kept, and the model can still read and act on it.
- The interface refreshes by polling about every 900 milliseconds; it does not poll while the page is hidden.
- There is no cross-process lock when several Host processes write the same workspace's data, so the last writer may overwrite earlier changes.
- The full list of limits is under [Known limits](docs/DETAIL.md#known-limits) in DETAIL.md.

## Documentation

- [DETAIL.md](docs/DETAIL.md): behaviour in detail, including terminology, model tools, the bundled skill, interface behaviour, data storage, browser routes, host dependencies, and known limits.
- [CHANGELOG.md](CHANGELOG.md): release history.
- Simplified Chinese: [README.zh.md](README.zh.md), [docs/DETAIL.zh.md](docs/DETAIL.zh.md), [CHANGELOG.zh.md](CHANGELOG.zh.md).

## Development and testing

Client source lives in `src/client/` (`app.js` for the interface and annotations, `editor.js` for the CodeMirror 6 Live Preview and auto-save wrapper). Build before running tests after editing client source; `npm test` builds first and then runs the suite in single-process mode:

```powershell
npm run build
npm test
```

The build script `scripts/build-client.mjs` uses esbuild to bundle CodeMirror 6, KaTeX, and their dependencies into the root `client.js` (leaving `react`, `react-dom`, `react-dom/client`, and `@deepseek-ai/dsh-client-ui-primitives/client` to the host module table), wrapped in the host's `window.__ModuleLoader__.load` single-file format. KaTeX woff2 fonts sit under `lib/assets/katex/fonts/` and are served through the `./assets/*` package export on the host `/plugins/dsh-discussion-and-plan/assets/` route. The `--test-isolation=none` flag avoids `spawn EPERM` from Node's test-process isolation in restricted Windows sandboxes.

The tests cover data rules and version tracking, manual-save optimistic locking and 409 conflicts, incremental reading and diff, persistence, session and workspace isolation, HTTP routes, visualisation file reading and path validation, Markdown parsing, draft references and Enter recognition, drag data, visualisation fences and sandbox documents, annotation anchoring (source and plain-text fallback) and floating placement, minimal change ranges and highlight merging, late registration of the right-sidebar tab, skill registration, and the package manifest. In addition, `test/live-preview.test.mjs` uses `playwright-core` to launch a separate local headless Edge/Chrome instance for a real browser end-to-end run (marker expansion, IME text insertion and auto-save, incremental model reads, annotation highlights, and conflict handling); it skips automatically when no browser is installed or the sandbox forbids child-process pipes. The full coverage list is under [Testing](docs/DETAIL.md#testing) in DETAIL.md.

## Licence

[MIT](LICENSE)
