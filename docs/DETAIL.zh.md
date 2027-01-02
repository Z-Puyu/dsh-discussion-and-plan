# 讨论区：功能与行为

[English](DETAIL.md) | **简体中文**

本文说明“讨论区”插件（包名 `dsh-discussion-and-plan`，版本 1.5.0）的功能与行为，面向使用插件的用户和基于插件继续开发的人。安装与使用说明见 [README.zh.md](../README.zh.md)，版本记录见 [CHANGELOG.zh.md](../CHANGELOG.zh.md)。

## 术语

- **草稿**：一段由模型维护的 Markdown 正文，有标题和稳定的 id。草稿是讨论的权威记录。
- **批注**：用户针对草稿写下的意见，分两种。**文字批注**针对草稿中选中的文字，保存选中的原文、批注内容，以及选中位置前后的上下文；界面保存前后各至多 32 个字符。**文档级批注**针对整份草稿，不引用具体文字，`anchor` 为 `document`，原文与前后文为空。
- **未解决批注**：尚未处理的批注。界面用虚线下划线和角标标出文字批注，模型通过工具读取。
- **已解决批注**：用户或模型标记为已处理的批注。模型处理正文后标记时可以带一段处理说明；界面标记时没有处理说明。已解决批注默认折叠在批注总览里，模型读取未解决批注时不再返回。
- **批注角标**：文字批注最后一行引用文字右上角的圆形小按钮。默认显示批注图标，同一处有多条批注时显示数量。
- **批注浮卡**：悬停批注引文或角标时浮出的卡片，展示该处批注，可编辑未解决批注或标为已解决。
- **批注总览**：右侧“讨论区”标签内的覆盖面板，列出全部未解决批注（按正文位置、文档级批注、未定位原文分组）和折叠的已解决批注。
- **草稿列表页**：右侧“讨论区”标签内的二级页面，以卡片列出当前工作区的草稿，支持搜索和筛选。
- **涉及列表**：每个会话各自维护的草稿 id 列表，最近的在最前，记录该会话创建、读取、更新、批注、处理或查看过的草稿。右上角会话面板只显示这个列表里的草稿。
- **自动打开事件**：模型在当前会话新建或实际更新草稿时，Host 为这个会话记下的待打开请求，包含草稿 id 和一个递增序号。
- **讨论区**：右侧边栏的“讨论区”标签，显示当前工作区的草稿正文与批注。
- **会话面板**：宿主在右上角显示环境、上下文等信息的悬浮卡片，本插件在其中增加“讨论草稿”区。

## 工作区与会话

讨论数据属于工作区，不属于单个会话。模型工具与浏览器接口共用同一套工作区解析逻辑，实现在 [src/workspace.js](../src/workspace.js)。

1. 如果宿主的工作区注册表里有一个工作区的 `sessionIds` 包含当前会话，直接使用这个工作区。
2. 否则确定会话的工作目录：依次尝试宿主的工作目录服务、调用代理所在会话的 `cwd`、宿主会话服务中该会话的 `cwd`。
3. 用目录匹配工作区注册表。已登记的工作区使用登记信息；未登记时把目录解析为规范路径（解析符号链接，失败则取绝对路径），标题取目录名。

找不到会话信息时报 `INVALID_INPUT`；无法确定工作目录时报 `WORKSPACE_UNRESOLVED`。这两种情况都不会写入数据。

同一工作区的所有会话读写同一份数据，不同工作区互不可见。会话只决定两件事：该会话的涉及列表，以及发给该会话的自动打开事件。模型工具从调用它的代理所在会话取会话 id，浏览器接口从请求中的 `sessionId` 取。

## 草稿规则

- **新建**：标题去掉首尾空白后不能为空，最多 200 个字符；正文可以为空，UTF-8 编码最多 400 KB。id 由 `d-` 加 8 位十六进制数组成。新草稿排在工作区草稿列表的最前，并写入创建者的涉及列表。新建总会为创建者的会话产生自动打开事件。
- **读取**：按下面的规则定位草稿，把草稿记入读取者的涉及列表。模型工具 `discussion_read` 返回标题、id、更新时间、正文（正文未变时省略全文）和当前未解决批注，规则见下文“模型工具”。
- **更新**：`title`、`content`、`edits` 至少传入一个，`content` 与 `edits` 互斥。`content` 整体替换正文；`edits` 是 `{ old, new }` 列表，每条的 `old` 必须在当时正文里恰好出现一次，按顺序应用（后一条作用在前一条的结果上），找不到或不唯一时整次报错、不写入。只传标题时正文不变，只传正文或 `edits` 时标题不变。应用后的值与当前值相同视为没有变化，不更新时间、不调整顺序、不递增序号，也不产生自动打开事件。模型更新正文时有实际变化则更新更新时间、把草稿移到最前、记入操作者的涉及列表并产生自动打开事件；用户从界面手动保存正文时不置顶、不产生自动打开事件。
- **顺序与时间**：`updatedAt` 只反映标题或正文的实际更新。新建或模型更新的草稿排在草稿列表最前；用户手动编辑保存与添加批注不改变草稿在列表中的位置。
- **版本跟踪**：每份草稿带 `contentRev`（正文每次实际变化加 1，空初始正文为 0）和 `agentSeen`（对象，按会话 id 记录该会话模型最近一次读取或写入时的 `contentRev`）。模型新建、成功写入、`discussion_read` 返回或注入快照写进会话历史时更新本会话的 `agentSeen[sessionId]`（见“上下文注入”）；用户通过浏览器接口保存正文只递增 `contentRev`，不修改 `agentSeen`。用于给模型生成变更 diff 的上次全文快照只保存在 Host 的 `DiscussionService` 内存中（按工作区路径、草稿 id 和会话 id 记录，最多缓存 64 份），不写入 `store.json`；进程重启后没有快照时只回最新全文、省略 diff。每个会话是否已见过当前草稿的标题与未解决批注集合同样只记在内存里（`contextSeen`，同样的 64 条上限）；重启后首次注入只发一条“正文未变、当前未解决批注”的同步，之后照常去重。
- 草稿不能删除或归档，也没有草稿级版本历史。标题可以更新，id 始终不变。

### 定位草稿

模型工具用 `ref` 指定草稿，解析规则实现在 [src/store.js](../src/store.js) 的 `resolveDraft`：

1. `ref` 非空时，先按 id 精确匹配，再按标题精确匹配，最后按标题忽略大小写匹配。同一步命中多份草稿时报 `AMBIGUOUS_REF`，列出候选标题与 id；都不命中时报 `DRAFT_NOT_FOUND`，列出当前工作区的全部草稿。
2. `ref` 省略或只含空白时，取该会话涉及列表中第一份仍然存在的草稿。没有时，工作区只有一份草稿就用这一份，没有草稿报 `NO_DRAFTS`，有多份报 `AMBIGUOUS_REF` 并提示用 `ref` 指明。

界面内部始终按 id 操作，不经过标题解析。

## 批注规则

- **添加**：草稿必须存在；`anchor` 缺省或为 `text` 时，选中的原文去掉空白后不能为空，最多 4000 个字符，`before` 只保留末尾的 200 个字符，`after` 只保留开头的 200 个字符；`anchor` 为 `document` 时，`quote`、`before`、`after` 都存为空字符串，传入的内容被忽略。批注内容去掉首尾空白后不能为空，最多 5000 个字符；`anchor` 只能是 `text` 或 `document`。id 由 `c-` 加 8 位十六进制数组成。新批注为未解决状态，没有处理说明。添加批注把草稿记入当前会话的涉及列表，不产生自动打开事件，也不修改草稿正文。
- **编辑**：按草稿 id 与批注 id 定位；批注必须存在且仍未解决，否则分别报 `COMMENT_NOT_FOUND` 或 `COMMENT_RESOLVED`。批注内容校验同添加，去掉首尾空白后 1 到 5000 个字符。内容不变时不修改数据；有变化时只替换批注内容，递增序号并把草稿记入操作者的涉及列表。不修改草稿更新时间与顺序，不产生自动打开事件。
- **模型解决**：一次可以传入多个批注 id，Host 按 id 去重后分别处理。不存在的列入未找到；已经解决过的列入原本就已解决；未解决的写入解决时间和处理说明。说明去掉首尾空白后最多保留 1000 个字符，没有说明时为空。解决批注不改正文，也不重新打开已解决的批注。至少有一条批注从没解决变为已解决时，把草稿记入操作者的涉及列表。
- **界面解决与撤销**：界面按草稿 id 与批注 id 解决单条批注，批注不存在时报 `COMMENT_NOT_FOUND`；已经解决时幂等返回，不递增序号。新解决时写入解决时间，处理说明为空，并记入操作者的涉及列表。撤销把已解决批注恢复为未解决，同时清空处理说明（包括模型原先写下的说明）；本来就是未解决时幂等返回。编辑、解决、撤销都不改变草稿正文、更新时间、顺序，也不产生自动打开事件。
- **读取未解决批注**：只返回 `resolvedAt` 为空的批注，包含 id、`anchor`、选中的原文（文档级批注为空）和批注内容，并把草稿记入读取者的涉及列表。模型输出中，文档级批注显示为“文档级批注”，不再输出空的引文。已解决的批注只保留在数据和界面中，模型工具读不到。
- 已解决的时间只保存在数据里；界面在批注总览里展示创建时间和处理说明。

### 定位与失效

批注不绑定固定偏移量，而是靠引用原文和前后文在最新正文中重新定位。客户端在源码 `src/client/app.js` 与 `src/client/editor.js` 中实现（打包进根目录 `client.js`），核心匹配函数 `locateQuote` 与封装 `locateInDraft`：

1. 手动编辑在同屏 Live Preview 中进行，新文字批注的 `quote`、`before`、`after` 直接取自 Markdown 源码选区片段（可能带 `**` 等标记，模型可直接对照正文理解）。定位时先在最新 `draft.content` 源码中查找 `quote` 的所有出现位置，按前后文逐字符匹配的数量计分，取分数最高的位置。
2. 选中原文只出现一次时直接定位。出现多次时，最高分必须大于零且不与第二名并列，否则视为找不到，不猜测位置。
3. 若源码中找不到（例如旧版本保存的不含标记的纯文本引文跨越了 `**` 标记，或用户手动编辑改写了被批注的文字），回退使用 `stripMarkdownForAnchor` 剥去 Markdown 标记并记录纯文本字符对应的源码下标，在纯文本投影中再跑一次 `locateQuote` 后映射回源码区间。仍找不到时批注保留并进入“未定位原文”分组，界面标为“原文已变更”；`discussion_read` 仍会把它的 `quote` 和批注内容返回给模型。文档级批注不参与定位，已解决批注使用同一规则。

Live Preview 渲染时，被未解决文字批注命中的源码区间用 CodeMirror 的 `Decoration.mark` 包成 `.dsp-mark` 元素并带 `data-comment-ids` 属性（重叠批注先切分再合并属性），默认显示虚线下划线，不铺常驻底色；悬停或对应浮卡打开时显示浅色底并变为实线。定位批注会滚动到该处、选中对应源码区间并加 `.dsp-mark-focus` 背景色约 1.8 秒；正在编写的批注引文区间用 `.dsp-mark-editing` 标出。

保存新的文字批注前，界面会用引用原文与前后文在最新正文中试定位一次。若这段文字在正文中出现多次且前后文无法区分（例如很长的重复行），界面不提交批注，保留输入并提示无法唯一定位，提供“存为文档级批注”或取消后扩大选区。这样不会产生一条刚保存就显示“未定位原文”的文字批注。

用户正在写文字批注期间，同一份草稿的正文被更新时：引用仍能唯一重新定位就更新定位上下文，可以继续保存；找不到时编辑器保留已经写下的文字和引用原文，提示“正文刚被更新，引用文字已找不到。”，保存按钮禁用，并提供“存为文档级批注”（保留输入并改为针对整份草稿）或取消。正文更新时若正在编辑已有批注且该批注已被解决，编辑器退出并提示不能再编辑。不在编辑时，旧选区直接作废，需要重新选择。

## 模型工具

插件在 `tools` 服务上注册 5 个工具，实现在 [src/tools.js](../src/tools.js)。工具名以下划线分隔，返回纯文本，参数必须符合声明的 JSON 结构，不接受未声明的字段。

| 工具 | 参数 | 行为 |
| --- | --- | --- |
| `discussion_create` | `title`（必填）、`content`（可选，默认空） | 在当前工作区新建草稿，返回标题、id 与后续引用提示。记入涉及列表并产生自动打开事件。 |
| `discussion_read` | `ref`（可选）、`full`（可选，布尔值） | 一次返回标题、id、更新时间、正文状态和当前全部未解决批注（来自同一次数据快照）。若 `agentSeen[sessionId]` 与 `contentRev` 相等（正文自本会话模型上次读取或写入后未变），通常省略正文全文并说明“正文未变化”；但如果模型此前只收到过 diff 注入、还没有当前版本的全文（`fullTextSeen` 记录的版本不等于 `contentRev`），直接给出当前完整正文。不等时返回“正文已被修改”提示、相对本会话上次所读版本的行级 diff（`src/diff.js` 生成，有缓存快照且中间改动不超过 400 行时提供）和最新完整正文。传 `full: true` 时强制返回完整正文（供上下文压缩后对齐底稿）。调用后把本会话 `agentSeen` 推进到当前 `contentRev`。记入涉及列表。 |
| `discussion_update` | `ref`、`title`、`content`、`edits`（均可选，`title`、`content`、`edits` 至少一个；`content` 为完整 Markdown，`edits` 为 `{ old, new }` 列表，与 `content` 互斥） | 保存实际变化并触发右侧讨论区刷新/打开。`edits` 逐条把 `old` 替换为 `new`，`new` 为空串表示删除；每条 `old` 必须在当时正文里恰好出现一次，找不到（`EDIT_NOT_FOUND`）或不唯一（`EDIT_NOT_UNIQUE`）时整次报错、不写入。写入正文前检查防覆盖保护：若当前会话的 `agentSeen[sessionId]` 与草稿 `contentRev` 不一致（说明自模型上次读取后用户手动改过正文），拒绝写入并返回 `【未写入】` 文本提示先调用 `discussion_read` 合并用户改动（不设强制覆盖参数）。成功写入后同步推进本会话 `agentSeen` 与 `contentRev`。 |
| `discussion_list_comments` | `ref`（可选） | 列出未解决批注的 id、选中的原文和批注内容；文档级批注输出为“文档级批注”。没有时返回提示。记入涉及列表。 |
| `discussion_resolve_comments` | `ref`（可选）、`comment_ids`（必填，字符串数组）、`note`（可选） | 把其中未解决的批注标为已解决并附上说明，返回已解决、原本已解决、未找到三类 id。有批注被解决时记入涉及列表。 |

没有列出全部草稿的工具。同一会话通常只讨论一个话题；换一个会话继续时，用户把草稿 id 或标题告诉模型即可，讨论区顶部可以复制 id。

`discussion_read` 合并返回正文与未解决批注，避免模型分两次非原子调用之间正文又变、读到旧正文配新批注，也避免漏调批注工具。`discussion_list_comments` 仍保留可用（例如只想查看批注而不改变模型正文已读游标时）。`discussion_resolve_comments` 只改批注状态，不改正文；正文由 `discussion_create`、`discussion_update`（模型）或 `POST /discussion/draft/update`（用户手动编辑）写入。版本号比较按会话隔离，因此同一草稿被多个会话讨论时，A 会话写过正文不会让 B 会话误判为“已有最新全文”。

## 上下文注入

草稿注入是插件自己的一条快照消息（`src/context.js`）。`agent/pre-step` 每步检查当前会话最近活跃草稿（`sessionDrafts[sessionId][0]`，回退到工作区唯一的草稿），有变化才在本次投递的消息末尾追加一条 `source.kind === 'discussion-plan'`、`form: 'snapshot'` 的 user 消息，段落名 `discussion-plan:draft`，界面单独显示为一行「上下文注入 · discussion-plan」。它不进入宿主的 runtime-context 联合快照，草稿变化不会连带重发工作目录、沙箱策略等其它未变的动态上下文。没有可用草稿、草稿状态没变或本步本来没有要投递的消息时不追加；最近一条快照继续有效，新快照的文本声明取代先前的草稿快照。旧快照被上下文压缩替换后，草稿没有新变化时不会自动重发，模型用 `discussion_read` 取回。

注入内容按会话的已见状态决定（`DiscussionService.contextText`）：

- **正文有变化**（`draft.agentSeen[sessionId]` 不等于 `contentRev`）：基准是本会话上次已读版本的正文快照（Host 内存）；用 `src/diff.js` 的 `sectionedDiff` 生成行级 diff，每处改动前有一行 `§ 小节标题`。改动段超过 400 行或 diff 文本超过 `MAX_DIFF_CHARS`（4000 字符）时只发一句不带正文的提示，让模型调用 `discussion_read`；没有可对比的旧版本时同样只发读取全文的提示。
- **正文未变、未解决批注有变化**：注入正文未变的提示与当前全部未解决批注。
- **只有标题变化**：提示标题已更新，同样带上当前全部未解决批注。
- 每条新快照都带当前全部未解决批注，不只带变化的条目；没有未解决批注时写明 0 条。注入文本末尾带 `[discussion-plan:draft=<id> rev=<rev> state=<指纹>]` 标记，`state` 是正文版本、标题与未解决批注集合（`commentsDigest`）的指纹，占位 16 位十六进制。

“已见”分两部分：正文版本 `agentSeen` 持久化在 `store.json` 中，与 `discussion_read` 共用；标题与未解决批注集合的指纹只记在 Host 内存里（`contextSeen`，每个工作区、草稿、会话一条，最多 64 条）。模型工具 `discussion_create`、`discussion_read`、`discussion_update`、`discussion_list_comments`、`discussion_resolve_comments` 成功后会把 `contextSeen` 推进到当前状态；用户从界面保存正文、添加或编辑批注、解决或重开批注不推进，于是下一步按上面的规则注入相应变化。模型自己刚创建或写入的内容不会紧接着再被注入。

注入只读，不推进任何已见状态：只有本插件的快照消息写进会话历史（`session/event` 的 `user/message`，`source.kind === 'discussion-plan'`、`form === 'snapshot'`，且 sections 里有 `discussion-plan:draft` 条目）且其中标记的 `rev` 仍是当前 `contentRev` 时，服务才把该会话的 `agentSeen` 推进到 `rev`，并像 `discussion_read` 一样记录涉及列表与 diff 快照（`DiscussionService.acknowledge`）；标记里的 `state` 等于当前草稿状态指纹时，同时更新 `contextSeen`。被拒绝、取消或重试的组装不会推进；版本或状态过期、重复的回执不改动。只有标题或批注变化时 `agentSeen` 已是当前版本，回执只更新 `contextSeen`。

`discussion_read` 是取完整正文的入口：注入不含全文，模型在注入提示、改动过大、改动缺失、查看别的草稿、上下文压缩后取回全文或用户明确要求时调用它。它照旧返回正文状态、最新全文与未解决批注。

## 内置技能

插件随包提供一个技能，名称为 `discuss-and-plan`（意为“讨论与计划”）。技能名在中文界面中也保持英文；DSH 的 `/` 技能菜单只按这个名称过滤，只有技能列表描述跟随界面语言切换。技能提供者的 name 为 `discussion-plan`，来源为 `bundled`，模型与用户都可以调用，rank 为 600。实现在 [src/skills.js](../src/skills.js)，正文是 [skills/discuss-and-plan/SKILL.md](../skills/discuss-and-plan/SKILL.md)。

技能内容改编自 Codex 随附的 plan 技能 0.45.2，适配为使用 `discussion_*` 工具与 DSH 的 API 和机制。提供者在读取时解析 frontmatter 的 `name`、`description`、可选的 `descriptionEn`（以及可选的 `whenToUse`），返回去掉 frontmatter 的正文，并把技能目录作为资源目录交给模型。技能文件缺失或无法解析时提供者返回空列表；按名字取技能时名字必须是 `discuss-and-plan`，带 locator 时必须指向本包的技能目录。

技能的列表描述跟随 Host 侧读取到的界面语言偏好：中文环境返回 `description`，英文环境返回 `descriptionEn`（缺失时回退 `description`），其它语言回退英文。两种语言使用同一个技能名、同一份 `SKILL.md` 正文和同一个资源目录，不维护英文正文或参考指南。Host 侧通过设置服务读取并监听持久化的语言偏好；偏好实际改变时让技能目录缓存失效，使下一步的模型技能目录与下一次技能读取使用新语言的描述。

技能目录随包的八份中文参考指南：

- [讨论草稿的格式与维护](../skills/discuss-and-plan/references/brief/markdown.md)
- [讨论区的使用约定](../skills/discuss-and-plan/references/brief/page.md)
- [软件规划](../skills/discuss-and-plan/references/disciplines/software.md)
- [示意图](../skills/discuss-and-plan/references/visualizations/diagrams.md)
- [图片与插图](../skills/discuss-and-plan/references/visualizations/images.md)
- [交互式可视化](../skills/discuss-and-plan/references/visualizations/interactive.md)
- [界面线框与示意](../skills/discuss-and-plan/references/visualizations/interface.md)
- [终端界面示意](../skills/discuss-and-plan/references/visualizations/terminal.md)

技能是写给模型的流程指引，不是插件强制执行的规则。它约定的大致做法如下：

- 规划期间不实施项目的任何部分，只有用户明确要求开始后才动手；规划可以停在讨论阶段。
- 默认一次只问一个最有价值的问题；用户要求时可以一次列出全部待定问题。提问节奏由对话决定，不写入数据。
- 新的讨论默认新建草稿，只有用户明确指出已有草稿的 id 或标题时才继续那一份。正文有变化时，注入到达的是相对模型上次已读版本的行级 diff（标明所在小节）；每条注入都带当前全部未解决批注；草稿没变化时不会追加新快照。模型以已读版本与注入的 diff 为底稿，结合聊天消息和用户手动改动推进讨论；需要完整正文时（改动过大、注入缺失、上下文压缩后、查看别的草稿或工具返回【未写入】）调用 `discussion_read`，正文未变而上下文缺少全文时传 `full: true`。
- 用户明确选择之后才记为决定，之前只记为提议；决定变化时替换过时内容。用户通过聊天、批注或直接手动编辑正文表达意见；手动改动与聊天、批注一样作为正式输入保留，冲突时保留双方说法并向用户确认。
- 常驻需求研究员：涉及代码、技术方案或外部事实查证的讨论，在首轮 `discussion_create` 的同时必须用 `subagent`（固定 `name: plan-researcher`）启动背景“需求研究员”；后续轮次出现新的待查证事实问题时，优先用 `send_message` 发给同一个研究员继续查（`send_message` 可唤醒待命中的代理），纯偏好或拍板轮次不硬派。启动调研时模型在回复开头输出 `🔎 正在调研：…（影响：…）`；工具不存在或多次启动失败时向用户说明原因并继续对话，不静默跳过或死循环重试。
- 处理完一条批注后先把结果写进正文，再用 `discussion_resolve_comments` 标记并附简短说明；没处理完、仍有疑问或与聊天冲突的保持未解决。
- 讨论区按 Markdown 显示正文，并把合法的 `visualize` 围栏显示为沙箱 HTML 卡片。图片、静态示意图和渲染后的图表保存为工作区文件，在草稿中用行内代码写出相对路径，由用户从宿主文件面板打开；Mermaid 以代码块保留，不直接渲染成图。需要交互或可操作的页面写成自包含 HTML，按技能正文“可视化 HTML”的约定用 `visualize` 围栏引用，在讨论区和聊天消息中显示为可展开的卡片，页面交互不回传模型。
- 用户批准后仍使用同一份草稿整理最终范围、决定、遗留的不确定性和下一步，只实施已批准的部分。

## 界面行为

客户端源码在 `src/client/`（入口 `index.js`、界面与批注 `app.js`、Live Preview 编辑器 `editor.js`、纯工具函数 `markdown-utils.js`），通过 esbuild 脚本 [scripts/build-client.mjs](../scripts/build-client.mjs) 预构建为根目录 [client.js](../client.js)，再通过 DSH 的模块加载器注册。CodeMirror 6 与 KaTeX 等依赖内联在 `client.js` 中，运行时通过模块表 `require` 的只有 `react`、`react-dom`、`react-dom/client` 以及外部模块 `@deepseek-ai/dsh-client-ui-primitives/client`（在 `package.json` 的 `dsh.client.external` 声明，提供代码块卡片 `<CodeBlock>`），并使用宿主的公开槽位和服务。KaTeX 的 20 个 woff2 字体随包放在 `lib/assets/katex/fonts/`，通过包导出 `./assets/*` 和宿主 `/plugins/dsh-discussion-and-plan/assets/` 资产路由加载；KaTeX 样式在运行时把 `woff2` 的 `url(...)` 改写为该资产路由地址并注入页面（剔除 `woff`/`ttf` 后备引用），不依赖宿主是否全局注入 KaTeX 样式。修改客户端源码后需运行 `npm run build`（`npm test` 会自动先构建）重新生成 `client.js`，不要直接手改构建产物。客户端注入宿主的 `locale` 服务，以命名空间 `discussion-plan` 注册中英两套界面字典；文案、按钮、提示、确认框、校验错误与相对时间都按当前界面语言显示。Host 返回并直接展示给用户的错误在界面按错误码取当前语言文案，不直接透传服务端的中文文本；自动保存失败时，编辑器底部在本地化提示后附加的原始错误详情除外。宿主界面语言为中文时使用简体中文，其它语言回退英文。

已打开的讨论区与会话面板通过 `ctx.locale` 的订阅和组件自带的语言订阅重新渲染；右侧标签标题另外注册到 `sidebar.right.pane.tab.title` 标题席位，不依赖标签打开时捕获的初始标题。Host 侧读取的是设置服务中持久化的界面语言偏好，所以工具说明与技能列表描述比客户端界面晚一次设置写入，从下一个模型步骤或下一次技能读取生效。

### 右侧“讨论区”标签

客户端等待宿主提供 `sidebarRightTabs` 与 `sidebarRight` 后，注册标签类型 `discussion-plan`，标题为“讨论区”（英文界面为 “Discussion area”），设置 `keepMounted: true`，在 `sidebar.right.pane.tab` 槽中渲染标签内容，并在 `sidebar.right.pane.tab.title` 槽中注册随语言切换的标题组件。注册挂在服务作用域下：宿主服务晚于插件启动时仍会补上，服务重建时会自动重新注册。

- **阅读视图头部与批注工具栏**：头部在桌面宽度下排成两行。第一行左侧是带列表图标、圆角边框和底色的“全部草稿”按钮，点击进入草稿列表页；紧接在按钮右侧是当前草稿的标题。标题前有一个点阵拖拽手柄：16 像素的握把点阵图标放在带边框与底色的小方块里，使用不透明的次级文字色，不带文字标签；悬停标题时手柄变为品牌色。整行标题可拖到输入框插入引用（见“拖拽草稿到输入框”），悬停标题文字或手柄时的提示都是“可拖拽标题到会话输入框中引用本草稿”。标题过长时以省略号收尾，没有草稿时这一行只显示“讨论区”标识。第二行依次是工作区标题（悬停显示完整路径）、当前草稿 id 和批注工具栏：点击 id 复制成功时显示“已复制”，失败时显示“复制失败”，约 1.5 秒后恢复。批注工具栏紧接在草稿 id 右边，是一张带边框与底色的圆角小卡片，内含三个带图标和文字的按钮：“文档级批注”（加号）、“批注总览”（气泡；有未解决批注时在文字后显示数量徽标）和“在会话中引用本草稿”（链环图标，把当前草稿的引用芯片插入当前会话输入框的光标处）。工具栏放不下时按钮可换行。“全部草稿”与工具栏按钮悬停时使用宿主的交互悬停背景色（`--dsw-alias-interactive-bg-hover`），文字或图标同时变为品牌色；浅色主题下宿主的分层背景色相同，不用它们表现悬停。头部保持吸顶，工具栏随头部固定，不随正文滚动；面板过窄时第二行可以换行，工作区标题先收缩省略。打开批注总览时工具栏被总览覆盖，关闭后焦点回到“批注总览”按钮。正在写批注或编辑批注时，“全部草稿”按钮与这两个入口暂时禁用，草稿标题也不可拖，先保存或取消才能离开。
- **当前草稿**：标签的导航参数带 `draftId`、从会话面板打开草稿或模型自动打开时，都选中对应草稿并切回阅读视图。否则保留已有选择；所选草稿不在列表中时，依次回退到该会话涉及列表中的第一份草稿、工作区最近更新的草稿。切换草稿会清空临时选区、关闭批注编辑器与浮卡、关闭批注总览、清空提示，并滚回顶部。
- **记入涉及列表**：标签可见并显示了某份草稿时，界面会调用 `POST /discussion/touch` 把它记入当前会话的涉及列表；它已经在最前时数据不变。切换草稿或会话后显示到的草稿也按同样方式记入。因此在右侧查看或切换到工作区里的另一份草稿，也会让它出现在该会话的会话面板中。
- **正文（Live Preview 编辑）**：使用 CodeMirror 6 直接编辑 Markdown 源码并做实时装饰（基于 Lezer 语法树节点与自定义 LaTeX 数学扩展）：未展开节点隐藏 `#`、`**`、列表 `-`、代码围栏、公式定界符、链接括号 URL 等标记并渲染为对应排版样式或块级 Widget，光标或选区触及、或与批注区间重叠的语法节点展开原始标记，移开且与批注无重叠后收起；不提供纯代码模式界面或左右分栏。选区使用浏览器原生选区（未启用 `drawSelection` 的负 z-index 图层），并通过高优先级 `::selection` 规则把背景设为宿主选区色 `--dsw-alias-bg-document-selection`，确保在代码底色与行内代码背景上仍然清晰可见。任务标记渲染为可点击勾选框（点击 dispatch 修改 `[ ]`/`[x]` 并触发自动保存）；`visualize` 围栏在光标不在块内时挂载 `VisualCard` 卡片；普通代码块在光标不在块内时挂载宿主 `<CodeBlock>` 卡片，点击卡片代码区把光标放回对应源码行并展开源码编辑。支持 800 毫秒防抖自动保存与 `Ctrl+S`（macOS 为 `⌘+S`）立即保存（底部小字提示“等待自动保存…”/“正在保存…”/“已保存”，失败时可点“重试”）。正文排版默认 `calc(var(--dsh-content-font-size, 14px) + 1px)` 字号（默认 15px，随宿主正文字号设置缩放）与 1.7 行高，标题按层级放大并以行 `padding` 拉开上方间距（首行顶部收敛），引用使用正文主色。没有草稿时显示“这个工作区还没有讨论草稿”和使用提示；正文为空时显示编辑器占位提示“在这里直接输入或修改 Markdown 正文…”，顶部入口仍可使用。顶部刷新失败时保留旧内容并在正文上方提示“暂时无法刷新，稍后会自动重试。”。
- **正文远端同步与 409 冲突提示**：本地无未保存输入（非 dirty）时，轮询或保存响应带来的模型新正文通过最小变更区间（公共前后缀裁剪）事务写入编辑器，并标记不进入用户的撤销历史（光标随 changeset 映射平移）。本地有未落盘输入时先等自动保存，不应用远端文本。若自动保存收到 409 `DRAFT_CONFLICT`（模型在防抖窗口内写过正文），保留编辑器本地文本并暂停自动保存，在编辑器上方显示扁平提示条，提供“查看模型版本”（展开只读全文）、“采用模型版本”（替换为模型版，可 `Ctrl+Z`，macOS 为 `⌘+Z`，撤销找回）与“保留本地修改并覆盖保存”（以最新 `contentRev` 为基准带 `force: true` 保存本地文本）。冲突期间编辑器内容不被后续轮询覆盖。
- **正文内批注标注**：未解决文字批注引用的文字带品牌色虚线下划线；悬停或对应浮卡打开时加浅色底并变为实线。每条文字批注在最后一段引用文字的最后一个行框右上角放一个 16px 圆形角标，显示气泡图标；位置相近（纵向相差小于 12px、横向相差小于 20px）的角标合并成一个，并显示批注数量。角标是真实按钮，可点击、可键盘聚焦。已解决批注不在正文标注；失效批注和文档级批注不在正文标注。
- **批注浮卡**：鼠标悬停在引文或角标上约 200 毫秒后，在锚点下方 8px 处浮出卡片（空间不足时翻到上方，左右夹紧在侧栏内，始终让出吸顶头部）。浮层高度不超过头部以下的可用区域，内容较多时在浮层内部滚动，保证底部的“编辑”“解决”或保存按钮可达。鼠标可以移入卡片继续查看、编辑或解决，移出后约 220 毫秒收起；点击角标会把卡片固定住。查看状态下点击外部或按 Esc 关闭卡片，按 Esc 时把焦点还给触发它的角标；编辑状态下点击外部会保留输入、不关闭卡片，按 Esc 取消编辑并回到查看状态，保存进行中不响应 Esc。卡片内每条批注显示引文（最多两行，文档级批注显示“文档级批注”标签）、批注全文、相对时间、“原文已变更”提示（找不到时）以及“编辑”“解决”按钮；同一角标下的多条批注纵向排列。卡片内的编辑区包含引文、自动聚焦的多行输入框、`已输入/5000` 字数提示、“取消”和“保存”；支持 Ctrl/⌘+Enter 保存。保存失败保留输入并显示错误；编辑中的批注被模型解决时退出编辑并提示。
- **选区浮条与编辑器**：在正文中选中非空文字后，选区上方浮出“批注”按钮（贴边时翻到下方，放不下时夹在可视区域内），不再固定在页面底部。选中文字超过 4000 个码点时按钮禁用并显示“选区过长（最多 4000 字）”。点击“批注”后，原处浮出编辑器：显示引用预览（最多两行）、自动聚焦的输入框、`已输入/5000` 字数提示、“取消”和“保存批注”。支持 Ctrl/⌘+Enter 保存、Esc 取消；内容为空或超过 5000 字符时不能保存。编辑期间用编辑色标出引用范围；点击编辑器外不关闭；保存中按钮禁用并显示“保存中…”。保存成功后关闭编辑器、清除原生选区，立即用响应中的数据刷新视图：文字批注的虚线下划线和角标出现并短暂高亮；文档级批注通过“已添加文档级批注”提示确认。保存失败保留输入并显示错误。
- **文档级批注**：草稿 id 右侧工具栏里的“文档级批注”按钮常驻，不依赖选区或滚动位置。点击后在头部下方打开编辑器，内容顶部显示“文档级批注”标签；保存时提交 `anchor: 'document'`，不保存引文与前后文。
- **草稿列表页**：点击阅读视图顶部的“全部草稿”进入。头部是“返回正文”和“讨论区 · N 份草稿”；下面是搜索框（标题与正文全文，不区分大小写，即时过滤，有内容时显示清除按钮）和三个单选筛选：“全部”“有未解决批注”“本会话”，各带数量。草稿以按钮卡片列出：标题最多两行、纯文本摘要最多两行、相对更新时间（超过 7 天显示日期，悬停显示完整时间）和未解决批注数量徽标；当前草稿带品牌色细边框和左侧色条。无结果时显示原因和“清除搜索”或“显示全部”。点击卡片选中该草稿并回到正文顶部；点“返回正文”回到阅读视图并恢复进入列表前的滚动位置。草稿卡片也可以拖到输入框插入引用。搜索词、筛选和当前视图在会话内保留；从会话面板或自动打开进入时总是切回阅读视图。
- **批注总览**：点击草稿 id 右侧工具栏的“批注总览”按钮打开，覆盖整个讨论区标签（`role="dialog"`），不丢阅读上下文。头部是“批注”、“＋ 文档级批注”和关闭按钮；正文先显示“N 条未解决 · N 条已解决”，随后按顺序列出：按正文出现位置排序的未解决文字批注、“文档级批注”分组、带警示色的“未定位原文”分组，最后是默认折叠的“已解决 N 条”。每条显示引文（最多两行）或“文档级批注”标签、批注全文、创建时间、处理说明（有则显示）和“原文已变更”提示；未解决条目提供“定位”“编辑”“解决”，已解决条目只保留“定位”（能找到时）。总览内点“编辑”会关闭总览并在该批注的浮卡里进入编辑；点“解决”直接标记并保留在总览中；点“定位”关闭总览、滚动到原文并临时高亮约 1.8 秒，未解决批注同时打开浮卡。Esc 关闭总览并把焦点还给触发按钮。
- **解决、撤销与提示**：在浮卡或总览里点“解决”后，批注从正文标注和未解决分组中消失，底部弹出“已解决一条批注”，右侧提供“撤销”，5 秒内有效；撤销后批注恢复未解决，标注重新出现，提示“已恢复批注”。操作失败时用同样的提示位显示错误信息，较长错误最多显示两行。提示不会抢占焦点，读屏器通过 `aria-live="polite"` 获知。
- **键盘与读屏**：角标是约 24px 命中区域的按钮（视觉圆点 16px）。键盘聚焦角标会打开对应浮卡，按 Enter 或空格后焦点进入浮卡的第一个操作；Tab 离开角标时收起由聚焦打开的浮卡；Esc 关闭浮卡并把焦点送回角标。批注总览是全屏模态覆盖层（`aria-modal="true"`），打开时焦点落在关闭按钮，Tab 在面板内循环，Esc 关闭并送回原按钮。输入框的错误状态设置 `aria-invalid`，错误文本使用 `role="alert"`。所有主要按钮、筛选与提示操作的最小高度为 24px。中文输入法组合输入期间的 Esc 与 Ctrl/⌘+Enter 不会触发关闭或保存；保存进行中忽略 Esc，并校验异步响应仍属于发起时的编辑器或批注编辑，避免旧响应清空新输入。

### 会话面板的“讨论草稿”区

客户端在 `conversation.session.panel.section` 槽注册 id 为 `discussion-plan.drafts`、order 为 150、标题为“讨论草稿”的区，并在 `conversation.session.panel.section.actions` 槽显示本会话涉及的草稿数量。

- 只显示当前会话涉及列表中仍然存在的草稿，按涉及列表的顺序排列，最近涉及的在最前。列表为空时整个区不渲染。
- 默认最多显示 5 条，超过时提供“展开其余 N 份”，展开后可以“收起”。
- 每行显示会话图标和草稿标题；有未解决批注时尾部显示数量。
- 点击一行会调用 `sidebarRight.openTab` 在右侧打开讨论区标签并定位到该草稿，同时通知讨论区切回阅读视图、关闭列表页或批注总览并滚回顶部，最后调用宿主传入的关闭回调收起悬浮面板。

### 轮询、自动打开与确认

浏览器端的轮询枢纽（`createHub`）跟随宿主右侧边栏当前挂载的会话。每 900 毫秒在页面可见时请求一次 `GET /discussion/state`；页面隐藏时不轮询，重新可见时立即同步并刷新；切换挂载的会话时立即为新会话拉取状态。

- **快照新旧**：每个状态快照带单调递增的 `seq`。请求返回时，如果响应属于已被替换的会话，或响应序号小于当前已应用的序号，就丢弃这份快照，避免较晚返回的轮询覆盖刚由 POST 响应应用的新数据。序号与当前已应用的相同且没有待清除的错误时也直接跳过，不替换状态对象、不触发重渲染；此前刷新失败过则仍应用一次以清掉错误提示。
- **自动打开**：快照中的 `autoOpen` 序号大于该会话已处理的序号、且没有被下面的“未保存输入守卫”拦截时，界面调用 `sidebarRight.openTab('discussion-plan', { params: { draftId } })`。打开成功后记录已处理序号，并发送 `POST /discussion/ack`（带会话 id 与事件序号）；Host 只清除序号匹配的事件。打开失败不前进游标，下一次轮询继续尝试。确认请求失败时，本页面不会重复打开，Host 中的事件保留，页面重新加载后会再次触发。
- **未保存输入守卫**：正在写新批注且输入框非空，或正在编辑已有批注且内容有改动时，若自动打开指向另一份草稿，界面不切换、不确认事件、不前进已处理序号；头部下方显示“《草稿标题》有更新”和“丢弃并查看”。点“丢弃并查看”才打开目标草稿、前进游标并发送 `ack`，同时丢弃当前未保存的输入。用户从右上角会话面板点另一份草稿时走同一个守卫：界面不立即切换，提示“打开《草稿》会丢弃未保存的批注”，提供“留在这里”和“丢弃并查看”；前者只清除这条手动切换请求，保留输入。正在编辑时当前草稿会被固定住，不会因为新草稿置顶导致回退目标漂移而清空输入。指向当前正在查看的同一份草稿的自动打开不会被拦截，只刷新正文，不强制滚动到顶部，也不关闭批注总览；文字批注编辑器按“定位与失效”里的规则重定位或引导转为文档级批注。
- **只处理当前会话**：只有右侧边栏当前挂载的会话会被处理。模型在后台会话创建或更新草稿时，事件保存在那个会话名下，不会打断当前页面；等那个会话重新挂载时再打开。每个会话只保存最新的一条待处理事件，同一会话的新事件覆盖旧的未确认事件。
- **不触发自动打开的操作**：读取正文、读取未解决批注、添加批注、编辑批注、解决或撤销解决批注、单纯记入涉及列表。它们在实际改变数据时仍会递增序号，打开着同一工作区会话的其它页面随之在下一次轮询中刷新。
- **错误与重试**：首次加载失败时显示“讨论区暂时读不出来”、错误信息和“重试”按钮。已有内容而刷新失败时保留旧内容，在顶部显示“暂时无法刷新，稍后会自动重试。”，下一次轮询自动重试，成功后清除提示。

### 支持的 Markdown

讨论区正文由基于 CodeMirror 6 的 Live Preview 显示（见上文“正文（Live Preview 编辑）”），装饰由 Lezer Markdown 语法树和自定义数学扩展驱动。所有隐藏标记和块级 Widget 共用一个展开判断：光标/选区触碰区间，或区间与任一未解决批注、`editRange`（正在编辑的引文）、`focusRange`（聚焦区间）相交时展开源码。展开源码后所有批注高亮 `.dsp-mark`、角标锚点与源码偏移保持一致。块级 widget 的竖直留白一律用 `padding` 而不用 `margin`：CodeMirror 用量到的元素矩形作为行块高度，`margin` 不计入，累积后会让高度树比实际 DOM 矮，鼠标点击或拖选就会落到下一行。

- **标题与行内样式**：ATX 1 到 6 级标题和 Setext 一级/二级标题显示标题字号（随 `--dsh-content-font-delta` 调整的 23/20/17/15.5px）与字重，并通过 `.cm-line` 的 `padding-top`/`padding-bottom`（不用 `margin`，避免影响 CodeMirror 行高测量与点击定位）留出层级呼吸间距，正文首行 `padding-top` 收敛（Setext 的下划线行在非展开态隐藏标记并压缩行高）；粗体（700 字重）、斜体、删除线、行内代码（`--dsw-alias-markdown-inline-code` 底色加细边框）和引用左边框直接渲染，引用文字使用 `--dsw-alias-label-primary` 正文色。转义标点（`Escape` 节点，如 `\*`）在非展开态隐藏反斜杠、保留标点本身。
- **代码块**：顶层普通围栏代码块在非展开态整块替换为 React portal 渲染的宿主 `<CodeBlock>`（shiki 语法高亮支持 C# 等全语言，语言名取自 `CodeInfo` 首个词，自带语言标签与“复制”按钮，文案键 `code.copy`/`code.copied`），不执行代码。点击卡片代码区域（非按钮）按点击位置估算行号把空光标 dispatch 到对应源码行首并聚焦，展开为 `.dsp-cm-code-line` 源码行；展开态对 JavaScript/TypeScript/JSX/TSX/CSS/HTML/Markdown 等已随 `lang-markdown` 内联的语言通过 `codeLanguages` 叠加 Lezer `classHighlighter` 着色，其他语言展开态为等宽源码。块引用或列表内嵌套的代码块不做整块替换，退回源码行样式。
- **列表与分隔线**：`ListMark` 所在行统一加 `dsp-cm-list-line` 与按 `BulletList`/`OrderedList` 祖先数量划分的深度 class（`dsp-cm-list-l1/l2/l3`，分别对应 22/40/58px `padding-left`、`-20px` `text-indent` 与上下各 3px `padding`），形成悬挂缩进使折行对齐正文起点。无序列表的 `-`、`*`、`+` 标记在非展开态替换为固定 16px 宽 `•` 圆点 widget（非引用块且行首到标记间仅源码空格时从 `line.from` 起替换，吞掉前导源码空格），圆点加后随空格占约 20px 标记槽位；有序列表 `ListMark` 保留数字序号并弱化着色（`min-width:14px`），行首源码缩进空白保留；任务列表的 `- ` 在非展开态连同前导空格一起隐藏（同样按条件从 `line.from` 起），只留宽 13px、外边距对齐 20px 槽位的可点击勾选框。`HorizontalRule` 在非展开态替换为 `<hr>` 横线 widget。
- **链接**：`Link` 节点用 `Decoration.mark` 给 `[` 与 `]` 之间的文字加 `.dsp-cm-link` 样式（宿主链接色 `--dsw-alias-link`）和 `data-dsp-href` 属性，保留真实字符 DOM 以支持部分选中加批注。非展开态隐藏 `[` 和 `](url)`；`http:`/`https:` 链接在按住 `Ctrl` 或 `Cmd` 单击时通过容器事件委托调用 `window.open(url, '_blank', 'noopener,noreferrer')`（桌面端 Electron 主窗口拦截后转系统默认浏览器打开），普通单击只移动光标并展开链接源码。非 `http(s)` 链接（含 `mailto:`，桌面端 `window.open` 不支持）不加下划线与 `data-dsp-href`。
- **表格**：顶层独立 GFM 表格（首末行前缀仅空白）在非展开态整块替换为 `<table>` widget（表头 `<th>`、数据行 `<td>`，按分隔行冒号解析 `textAlign` 对齐；单元格内用安全 DOM 渲染粗斜体、行内代码、删除线、转义与行内公式，文本一律用 `textContent`/`createTextNode` 防 XSS）。点击单元格 dispatch 空光标到该 `TableCell.from` 位置并展开源码编辑。`widget.eq` 比较完整表格源码和锚点偏移，防止源码变化后复用旧 DOM。容器内表格或展开态退回等宽源码行样式。
- **图片**：`Image` 节点提取 `URL` 子节点，经 `resolveImageSrc` 解析：`http(s)` 原样使用；相对路径基于客户端 `state.workspace.path` 解析为绝对路径（拒绝 `..` 逃逸工作区、控制字符、`file:` 等非 http 协议与协议相对 `//`），拼到 `new URL('api/file?path=' + encodeURIComponent(absPath), document.baseURI)`（与宿主 `fileMediaUrl` 一致，同源自动带鉴权）。解析成功且非展开态时替换为缩略图 widget（最大高 280px，加载失败显示带 alt 的虚线占位块），点击缩略图展开图片源码。
- **数学公式**：`mathMarkdownExtension` 向 Lezer 注册 `InlineMath`、`DisplayMath`、`MathMark` 三类节点。`InlineMath` 排在 `InlineCode` 之后（天然跳过行内代码与 `\$` 转义），要求首尾非空白且闭合 `$` 后不接数字（排除金额），内部不含换行；`DisplayMath` 在 `FencedCode` 前匹配单行 `$$...$$` 或定界符独占行的多行块，匹配失败零副作用回退段落。非展开态用 `katex.renderToString(tex, { displayMode, throwOnError: false, strict: 'ignore' })` 渲染为 KaTeX HTML widget，点击进入 TeX 源码编辑；坏公式显示 KaTeX 错误样式而不抛异常。
- **其他限制**：原始 HTML 以纯文本显示不执行脚本；Mermaid 围栏按普通代码块显示为代码卡片，不渲染图表；数学公式不支持块引用内多行 `$$` 的 `> ` 前缀剥离（安全回退为普通段落）。

`parseBlocks`、`parseInline` 与 `plainFromBlocks` 仅用于草稿列表的纯文本摘要与全文搜索（`draftPlainText`），不再负责阅读视图渲染；旧的 `renderBlocks`/`renderInline` 渲染路径与对应死 CSS 已删除。

### 输入框里的草稿引用

客户端在宿主提供 `inputTriggers` 服务时注册一个 `/` 候选来源（名称 `discussion-draft`，`showGroupTitle: false`）。

- **候选**：输入框里光标前的词是 `/plan`（还没有输入冒号）或以 `/plan:` 开头时，来源调用 `GET /discussion/state` 取当前会话所在工作区的草稿，按最近更新排序列出。只输入 `/plan` 时列出全部草稿，冒号后的片段才参与过滤，同时匹配草稿 id 与标题，不区分大小写。每个候选的 `name` 与值是草稿 id，标题作为显示名，描述显示相对更新时间与未解决批注数，分组小标题为“讨论草稿”（英文界面为 “Discussion drafts”）。其他 `/` 输入返回空。宿主的命令与技能分组照常显示，草稿分组排在其后（来源 order 为 40）。
- **数据缓存**：每个会话的草稿目录缓存约 1 秒，期间连续输入只过滤本地数据；过期后的再次输入重新请求。
- **选中**：返回宿主的 `ReferenceInsert`，`source` 为 `discussion-draft`，`ref` 为草稿 id，`label` 为草稿标题，`appearance` 为 `file`，`clipboardText` 为 `/plan:<id>`。宿主把触发片段原地换成引用芯片并补空格，之后可以继续输入。芯片由宿主保存与恢复。
- **点击芯片**：来源的 `openReference` 调用右侧边栏的 `openTab('discussion-plan', { params: { draftId } })` 打开对应草稿；正有未保存批注时沿用宿主的未保存输入守卫。
- **发送与复制**：发送时宿主对每个芯片调用来源的 `codec.serialize`，按当前界面语言返回 `讨论草稿《标题》（id：d-xxxx）` 或 `Discussion draft “标题” (id: d-xxxx)`；标题取自最近一次拉取的草稿目录，没有标题时使用对应语言的无标题格式。复制或持久化时的文本是 `/plan:d-xxxx`。
- **直接回车**：菜单打开时回车选中高亮的候选。菜单已关闭时，宿主把以 `/` 开头的整行交给各来源的 `matchEnter`：这一行恰好是 `/plan:<完整 id>`，或与唯一一份草稿的标题完全一致（不区分大小写）时，来源认领这一行并返回“已处理”，等输入状态回到可编辑后，用宿主的 `insertReference` 把行首片段换成芯片，不发送；找不到或对应多份时在输入框里提示并保留原输入。输入已经改动（修订号变化）时不再插入。
- **工具栏按钮**：点击工具栏的“在会话中引用本草稿”会在当前会话的输入框上调用 `focus()` 与 `addReferences`，在光标处插入与 `/plan:`、拖拽完全相同的引用芯片。输入框正在发送、属于不可续的子代理会话等不能插入时会拒绝，并在讨论区底部提示，不改变输入框内容。
- **边界**：触发字符只能是 `/` 或 `@`；`plan:` 是本插件在 query 里约定的前缀，不是宿主命令。只输入 `/plan` 未输入冒号时，宿主内置的 `/plan` 命令仍在“指令”分组排在最前，默认高亮的是它，直接回车会切换计划模式；要引用草稿，可用方向键或鼠标选择后面的“讨论草稿”条目，或直接输入 `/plan:` 过滤。本插件不认领整行裸 `/plan` 的回车。键入 `/plan:片段` 时片段里不能有空格，空格会结束当前候选；直接回车或整行粘贴时按完整标题匹配。已有命令芯片领起输入时，宿主抑制 `/` 菜单。

### 拖拽草稿到输入框

- **可拖拽处**：草稿列表页的每张卡片、阅读视图头部的草稿标题（编辑批注时不可拖）、右上角会话面板“讨论草稿”区的每一行。
- **拖拽数据**：拖动开始时向 `dataTransfer` 写入自定义类型 `application/x-dsh-discussion-draft`，值是 `{ id, workspace }`（草稿 id 与工作区路径），`effectAllowed` 为 `copy`。不写 `text/plain`。
- **投放**：客户端在 `conversation.input.overlay` 槽注册一个隐藏探针，借它找到所在会话的输入框卡片 `[data-composer-card]` 并登记；在 `shell.overlay` 槽渲染投放层。文档级 `dragstart` 读到本插件的拖拽数据后，遍历已登记、可见、内容可编辑且 `canInsertReferences()` 为真的输入框，排除被遮挡的，并用已缓存的会话状态排除工作区不同的输入框；命中的输入框上显示虚线高亮与“松手插入草稿引用”。拖拽结束、松手或没有按键的鼠标移动时撤掉投放层。
- **松手**：先让输入框恢复焦点（宿主的保留光标），再刷新当前会话的草稿目录，确认草稿仍存在且属于同一工作区，然后用宿主的 `addReferences` 插入与 `/plan:` 相同的引用芯片。输入框正在发送、属于不可续的子代理会话或已移除而不能插入，或草稿不属于同一工作区时，在输入框里提示并保留原内容。
- **位置**：插入点是输入框当前或最后保留的光标，与 DSH 自带的会话拖拽一致，不是鼠标松手坐标。

### 可视化 HTML

- **触发**：草稿正文与聊天消息里标注 `visualize` 的围栏。围栏内容去掉首尾空白后必须是单行、由若干路径段组成的相对路径（每段匹配 `[A-Za-z0-9][A-Za-z0-9._-]*`，最多 120 个字符），最后一段以 `.html` 结尾；不能是绝对路径，不能有 `.` 或 `..` 路径段；总长最多 240 个字符，最多 8 段。不满足时按普通代码块显示。
- **文件位置**：草稿里的写在 `<工作区>/.dsh/discussion/visuals/drafts/<草稿 id>/<路径>.html`，围栏写相对该草稿目录的路径；聊天消息里的写在 `<工作区>/.dsh/discussion/visuals/shared/<路径>.html`，围栏写相对 `shared` 的路径。单个文件不超过 1 MB。文件由模型用普通写文件工具创建，插件只读取。
- **讨论区**：正文里的合法 `visualize` 围栏渲染成可视化卡片：标题栏显示相对路径，下方是 iframe。它不计入草稿列表摘要的纯文本；iframe 内部文字是沙箱文档内容，不参与正文文字批注。若用户在展开的围栏源码上添加批注（或批注区间与该块源码相交），与代码块一样保持源码展开以显示 `.dsp-mark` 高亮与角标；光标与批注均离开块后收回卡片。
- **高度**：注入 iframe 的引导脚本用 `ResizeObserver`、加载与窗口尺寸变化事件测量正文内容高度，并以 `dsh-visual-height` 消息经 `postMessage` 上报给父窗口；卡片只接受自己这个 iframe（`event.source` 等于它的 `contentWindow`）发来的数值。上报高度取整后受下限 60、上限 20000 像素约束。iframe 的高度设为内容高度，`max-height` 在未展开时为 360 像素、展开后为 `min(78vh, 1000px)`：内容不超过 361 像素时卡片贴合内容，标题栏不显示“展开”；超过 361 像素才出现“展开/收起”（对 360 像素上限留 1 像素容差），展开后显示内容直到上限，仍超出则在 iframe 内滚动。因此展开不会只拉出一段空白。
- **聊天消息**：客户端向 `conversation.chat.markdown.fence` 槽注册键为 `visualize` 的层。消息仍在流式生成时返回默认代码块；定稿后，内容合法且拿得到会话 id 时换成同一个卡片，否则仍显示代码块。
- **沙箱**：iframe 使用 `sandbox="allow-scripts"`，不带 `allow-same-origin`，脚本拿不到宿主页面与本地存储。卡片先向本机接口取文件文本，再包成完整文档写入 `srcdoc`：文档头注入内容安全策略 `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`，并注入主题变量与引导脚本：引导脚本只接受父窗口的主题消息，并向父窗口上报内容高度。片段里的脚本可以运行；网络请求、外部资源、表单提交与嵌套页面会被拦下。片段应只含正文内容，不带 `html`、`head`、`body` 外壳。
- **主题**：父组件从 body 的计算样式读取宿主主题令牌（背景、文字、边框、品牌色与状态色等 `--dsw-alias-*`），写入 iframe 的 `:root`，并提供 `--background`、`--foreground`、`--card`、`--card-foreground`、`--border`、`--primary`、`--muted`、`--muted-foreground` 别名。监听 body 与根元素的属性变化及系统明暗变化，变化时用 `postMessage` 把新变量推给已加载的页面，不重新加载 iframe。
- **不回传、不跨卡同步**：页面里的交互只留在页面内，没有把选择或状态写回对话的接口。讨论区与聊天消息里的同一份文件是两个独立的 iframe 实例，各自运行脚本、各自保存页面内状态（计数、表单、时钟等），互相不同步；刷新或重新挂载卡片后页面状态也回到初始值。

## 数据存储

每个工作区一份数据文件：`<工作区>/.dsh/discussion/store.json`。目录在首次保存时创建。文件只包含本插件的数据：草稿、批注、会话涉及列表和待确认的自动打开事件。插件不写入用户源码，也不会自动修改工作区的 `.gitignore`；本仓库的 [.gitignore](../.gitignore) 忽略了自身运行数据所在的 `.dsh/`。

可视化 HTML 不存放在数据文件里，而是位于工作区的 `.dsh/discussion/visuals/` 目录：草稿用 `drafts/<草稿 id>/`，聊天消息用 `shared/`。文件由模型用普通写文件工具创建，插件只读。删除 `.dsh/discussion/` 会一并删除这些文件。

```json
{
  "version": 1,
  "seq": 12,
  "drafts": [
    {
      "id": "d-1a2b3c4d",
      "title": "讨论范围",
      "content": "# 目标\n…",
      "updatedAt": 1790000000000,
      "contentRev": 3,
      "agentSeen": { "session-1": 2 },
      "comments": [
        {
      "id": "c-5e6f7a8b",
          "anchor": "text",
          "quote": "选中的原文",
          "before": "前文",
          "after": "后文",
          "body": "补充一个边界情况",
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
          "body": "整体范围需要再收窄",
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

- `version` 固定为 1。
- `seq` 是工作区级的变更序号，从 0 开始，在数据实际变化时递增。
- `drafts` 是工作区的草稿，最近创建或实际更新的在前。每条草稿包含完整的批注数组，已解决批注仍在其中。
- `sessionDrafts` 把会话 id 映射到该会话的涉及列表。
- `autoOpen` 把会话 id 映射到该会话最新一条尚未确认的自动打开事件。
- `anchor` 为 `text` 或 `document`；旧数据缺少该字段时按 `text` 读取。文档级批注的 `quote`、`before`、`after` 为空字符串。
- 时间字段是 Unix 毫秒时间戳；未解决批注的 `resolvedAt` 与没有说明时的 `note` 为 `null`。
- `contentRev` 是非负整数，正文每次变化递增；旧数据缺少该字段时按正文非空补 1、空正文补 0。`agentSeen` 把会话 id 映射到该会话模型上次读取或写入时的 `contentRev`，旧数据缺少时按空对象读取。

### 限制

| 项目 | 限制 | 超出时的行为 |
| --- | --- | --- |
| 草稿标题 | 去掉首尾空白后 1 到 200 个字符 | `INVALID_INPUT` |
| 草稿正文 | UTF-8 编码最多 400 KB | `INVALID_INPUT` |
| 选中的原文 | 去掉空白后非空，最多 4000 个字符 | `INVALID_INPUT` |
| 批注的 `anchor` | `text` 或 `document`，缺省为 `text` | `INVALID_INPUT` |
| 批注内容 | 去掉首尾空白后 1 到 5000 个字符 | `INVALID_INPUT` |
| 处理说明 | 去掉首尾空白后最多 1000 个字符 | 截断到 1000 个字符 |
| `before` 与 `after` | 分别只保留末尾、开头 200 个字符 | 截断 |
| 数据文件 | 序列化后最多 2 MB | `STORE_TOO_LARGE`，本次不保存 |
| HTTP 请求体 | 最多 512 KB | `INVALID_INPUT` |
| 可视化文件 | 路径最多 8 段，每段最多 120 个字符，总长最多 240 个字符；单个 `.html` 文件最多 1 MB | 路径不合法时报 `INVALID_INPUT`；超过大小时报 `VISUAL_TOO_LARGE`，不返回内容 |

### 写入与损坏处理

- **串行与原子写入**：同一工作区的写操作在同一个 Host 进程内排成队列，每个操作都重新读取磁盘上的最新内容，修改后再保存。保存时先写同目录的临时文件，再重命名替换目标文件；Windows 上目标被占用或已存在时先删除目标再重命名。最后总会清理临时文件。
- **读取**：文件不存在时视为空状态。JSON 无法解析、`version` 不是 1、序号或草稿、批注的必要字段不合法时，报 `STORE_CORRUPT`。载入时把缺失的可选字段补为默认值，并忽略不合法的 `sessionDrafts` 条目；结构错误不会被静默修补。
- **损坏不改写**：报 `STORE_CORRUPT` 后读取和写入都停止，磁盘上的原文件保持原样，直到人工修复、移走或还原该文件。
- **清空**：删除该工作区的 `.dsh/discussion/` 目录即可清空讨论区数据。该操作不可恢复。

## 浏览器数据接口

Host 在 `webServer` 服务可用时，以路径前缀 `/discussion` 注册路由，实现在 [src/http.js](../src/http.js)。所有响应为 UTF-8 编码的 JSON，带 `cache-control: no-store`。

接口只接受本机回环地址发起的请求，并校验 `Origin` 与 `Host` 同源；没有 `Origin` 头时视为同源，不满足时返回 403 `FORBIDDEN`。这是面向宿主浏览器页面的访问限制，不是本机多用户之间的身份认证。

成功响应为 `{ "ok": true, "value": ... }`，失败响应为 `{ "ok": false, "error": { "code": "...", "message": "..." } }`，`message` 是中文的可读说明。

| 方法和路径 | 请求 | 成功时的 `value` |
| --- | --- | --- |
| `GET /discussion/state?sessionId=...` | 查询参数 `sessionId` | `{ workspace: { title, path }, seq, drafts, sessionDraftIds, autoOpen }`。`drafts` 是当前工作区全部草稿及各自全部批注，包含已解决批注；`sessionDraftIds` 是该会话涉及列表中仍然存在的草稿 id；`autoOpen` 是该会话待确认的事件或 `null`。不修改数据。 |
| `GET /discussion/visual?sessionId=...[&draftId=...]&path=...` | 查询参数 `sessionId`、可选 `draftId`（属于该工作区的草稿）、相对 `path` | `{ path, html }`：可视化文件的安全相对路径与 UTF-8 文本。不带 `draftId` 时读共享的 `shared/` 目录；带 `draftId` 时读该草稿的目录。不修改数据。 |
| `POST /discussion/comment` | JSON：`sessionId`、`draftId`、`anchor`（可选）、`quote`、`before`、`after`、`body` | `{ comment, state }`：新批注和状态快照。`anchor` 缺省为 `text`；为 `document` 时忽略并清空引文与前后文。 |
| `POST /discussion/comment/edit` | JSON：`sessionId`、`draftId`、`commentId`、`body` | `{ comment, state }`：修改后的未解决批注和状态快照。已解决时报 `COMMENT_RESOLVED`，找不到批注时报 `COMMENT_NOT_FOUND`。 |
| `POST /discussion/comment/resolve` | JSON：`sessionId`、`draftId`、`commentId` | `{ comment, state }`：被标为已解决的批注和状态快照；已解决时幂等。 |
| `POST /discussion/comment/reopen` | JSON：`sessionId`、`draftId`、`commentId` | `{ comment, state }`：恢复为未解决的批注和状态快照，`note` 被清空；未解决时幂等。 |
| `POST /discussion/touch` | JSON：`sessionId`、`draftId` | 更新后的状态快照。把草稿移到该会话涉及列表最前；已在最前时不变。 |
| `POST /discussion/ack` | JSON：`sessionId`、`seq`（可选） | 更新后的状态快照。清除该会话待确认的自动打开事件；提供 `seq` 时必须与事件序号一致，否则不清除。 |
| `POST /discussion/draft/update` | JSON：`sessionId`、`draftId`、`content`（完整 Markdown）、`baseRev`（开始编辑时的 `contentRev`）、`force`（可选，默认 false） | `{ draft, changed, state }`：保存用户手动编辑的正文并返回最新草稿与状态快照。只递增 `contentRev` 和 `updatedAt`，不推进模型的 `agentSeen`，不置顶、不写 `autoOpen`；正文无变化时幂等返回 `changed: false` 和最新草稿（不报冲突）。非幂等保存时若 `contentRev` 不等于 `baseRev` 且 `force` 不为 true，返回 409 `DRAFT_CONFLICT`，`error.draft` 附带当前最新草稿供前端提示处理。 |

错误码与 HTTP 状态：

| 错误码 | 状态 | 含义 |
| --- | --- | --- |
| `INVALID_INPUT` | 400 | 缺少或不合法的参数、请求体不是 JSON 对象、请求体过大、批注内容为空等 |
| `WORKSPACE_UNRESOLVED` | 400 | 无法确定会话所属的工作区 |
| `AMBIGUOUS_REF` | 400 | 草稿引用对应多份草稿 |
| `DRAFT_NOT_FOUND` | 404 | 指定的草稿不存在 |
| `COMMENT_NOT_FOUND` | 404 | 指定的批注不存在 |
| `COMMENT_RESOLVED` | 409 | 想编辑的批注已经解决 |
| `DRAFT_CONFLICT` | 409 | 用户手动保存时正文在编辑期间已被模型更新（`error.draft` 带最新草稿） |
| `NO_DRAFTS` | 404 | 当前工作区还没有草稿 |
| `STORE_TOO_LARGE` | 413 | 保存后超过 2 MB，本次未写入 |
| `ID_EXHAUSTED` | 500 | 连续 32 次生成的草稿或批注 id 都与已有 id 重复，本次未写入 |
| `VISUAL_NOT_FOUND` | 404 | 可视化文件不存在 |
| `VISUAL_TOO_LARGE` | 413 | 可视化文件超过 1 MB，未读取 |
| `FORBIDDEN` | 403 | 不是本机回环请求，或请求跨源 |
| `NOT_FOUND` | 404 | 没有这个接口 |
| `STORE_CORRUPT` | 500 | 数据文件损坏或版本不受支持 |

其它未预期的错误返回 500，错误码取自错误对象，没有时用 `INTERNAL_ERROR`。

## 宿主依赖与降级

- [package.json](../package.json) 声明包名 `dsh-discussion-and-plan`、MIT 许可证与图标，`repository` 指向本仓库。`dsh.bundle.patch` 指向 [cordis.patch.yml](../cordis.patch.yml)，以 id `discussion-plan` 插入本插件。`dsh.client` 声明 Web 客户端立即加载，`external` 包含 `@deepseek-ai/dsh-client-ui-primitives/client`，并注入 `@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-sidebar-right`、`@deepseek-ai/dsh-client-ui-session-panel`。`exports` 声明 `./assets/*` 指向 `./lib/assets/*`，`files` 包含 `lib/assets`、`client.js`、双语文档与更新日志。`engines.dsh` 为 `^0.4.0-rc.1`。`scripts.build` 构建 `client.js`，`scripts.test` 先构建再跑测试；CodeMirror、KaTeX 与 esbuild 声明在 `devDependencies`（构建产物已内联这些运行库，用户安装包无需安装这些开发依赖；`package.json` 的运行时 `dependencies` 仍只有 Host 侧使用的 `js-yaml`）。
- Host 入口 [index.js](../index.js) 依赖 `tools` 服务。`webServer` 可用时挂载 HTTP 路由，`skills` 可用时注册技能，缺少对应服务时只是不挂载那一部分。Host 侧通过 `ctx.get('settings').describe()` 读取 `locale` 命名空间的 `preference` 字段并监听 `settings/document-updated`；工具说明在语言实际变化后卸载旧定义并重新注册全部 `discussion_*` 工具，新定义从下一个模型步骤生效。技能提供者在同一事件后调用 `invalidate()` 使目录缓存失效。
- 客户端依赖 `slots` 与 `locale`。右侧标签类型、内容槽与标题槽通过 `ctx.inject(['sidebarRightTabs', 'sidebarRight'])` 等宿主服务就绪后注册；宿主不提供右侧边栏时跳过，服务重建时自动重新注册。自动打开依赖 `sidebarRight.openTab` 与 `sidebarRight.mounted`；服务不可用时打开失败，事件留在数据中等待重试。插件不依赖 better-sidebar 或上下文统计插件。
- 客户端在 `inputTriggers` 可用时注册 `/` 候选来源；在 `conversation.chat.markdown.fence` 槽声明后注册 `visualize` 围栏层；在 `conversation.input.overlay` 与 `shell.overlay` 槽注册拖拽探针与投放层。这些服务或槽不存在时只跳过对应功能。输入框的读写依赖宿主的 `sessions` 与 `conversation.input` 服务。可视化 iframe 依赖宿主页面允许 `sandbox="allow-scripts"` 的 `srcdoc`。
- 插件管理条目的名称、描述和详情文档来自 [locale/zh.json](../locale/zh.json) 与 [locale/en.json](../locale/en.json)。中文条目指向本文，英文条目指向 [DETAIL.md](DETAIL.md)。

## 目录结构

| 路径 | 内容 |
| --- | --- |
| [index.js](../index.js) | Host 入口：注册工具、HTTP 路由与技能提供者 |
| [src/workspace.js](../src/workspace.js) | 会话到工作区的解析 |
| [src/store.js](../src/store.js) | 草稿与批注规则、校验、版本字段与手动保存乐观锁、文件持久化、错误类型 |
| [src/service.js](../src/service.js) | 业务入口，合并工作区解析与数据层，供工具和 HTTP 共用 |
| [src/diff.js](../src/diff.js) | 模型增量读取用的轻量行级 diff（公共前后缀裁剪加 LCS） |
| [src/tools.js](../src/tools.js) | 5 个模型工具 |
| [src/http.js](../src/http.js) | 浏览器数据接口 |
| [src/visual.js](../src/visual.js) | 可视化文件的路径校验与读取 |
| [src/language.js](../src/language.js) | Host 侧语言偏好读取与变化监听 |
| [src/skills.js](../src/skills.js) | 内置技能提供者 |
| [skills/discuss-and-plan/](../skills/discuss-and-plan/SKILL.md) | 技能正文、frontmatter 与 8 份参考指南 |
| [client.js](../client.js) | Web 客户端构建产物（由 `npm run build` 生成）：含内联的 CodeMirror 6 与本插件全部界面代码，请勿手改 |
| [src/client/](../src/client/index.js) | 客户端源码：`index.js` 入口、`app.js` 界面/批注/轮询枢纽、`editor.js` Live Preview 装饰与自动保存组件 |
| [scripts/build-client.mjs](../scripts/build-client.mjs) | esbuild 构建脚本：内联 CodeMirror 与 KaTeX（`.css` 以文本加载），`react`/`react-dom`/`react-dom/client`/`@deepseek-ai/dsh-client-ui-primitives/client` 走 external，包装为 `__ModuleLoader__.load` 单文件格式 |
| [locale/](../locale/zh.json) | 插件管理条目的中文与英文文案 |
| [docs/](DETAIL.zh.md) | 详细文档的中英文版本与 README 使用的界面截图 |
| [screenshots.json](../screenshots.json) | 插件市场详情页展示的截图清单 |
| [test/](../test/host.test.mjs) | 自动化测试 |
| [CHANGELOG.zh.md](../CHANGELOG.zh.md) | 更新日志 |

## 已知边界

- 界面支持以 Live Preview 直接编辑正文并自动保存，批注可以添加、编辑、解决和撤销；不能直接新建、删除、归档草稿，没有草稿级版本历史、附件、子页面或专用图表渲染（Live Preview 视觉以当前 Markdown 语法树装饰为准，跨行复杂嵌套结构按行内标记展开）。可视化 HTML 由模型写文件，经 `visualize` 围栏在讨论区与聊天消息中以沙箱卡片显示；页面内的交互不回传模型。
- 草稿拖到输入框时插入在输入框当前光标处，不是鼠标松手的位置；要把这两种位置合在一起，需要 DSH 的输入框提供按坐标插入引用芯片的接口。`/plan:` 使用 `/` 触发器加本插件约定的 `plan:` 前缀，不是宿主命令；键入过滤时片段不能含空格。
- 可视化文件只从工作区的 `.dsh/discussion/visuals/` 读取，大小上限 1 MB；片段必须自包含，不能引用外部脚本、样式或图片。iframe 里的主题更新通过 `postMessage` 推送，只覆盖明暗切换时会重新读取计算样式的范围。
- 批注浮卡依赖鼠标悬停；触屏、键盘和读屏用户可通过角标按钮（聚焦打开、Enter 进入操作）、草稿 id 右侧工具栏的“文档级批注”入口和批注总览完成查看、编辑与解决。原生划选文字后到选区浮条之间没有专用快捷键或焦点迁移，需要经过正文中的角标；批注总览有焦点循环，浮卡与新建/编辑浮层本身不设焦点陷阱。
- 界面、工具说明与技能列表描述只提供中文和英文；中文宿主语言使用简体中文，其它语言回退英文。Host 侧只读取持久化的界面语言偏好：从未明确设置过时，宿主可能按浏览器语言显示中文界面，而工具说明与技能描述回退英文。
- Host 侧的工具说明与技能描述比界面晚一次设置写入，从下一个模型步骤或下一次技能读取生效。`/` 菜单中的技能描述由官方客户端按会话缓存，可能保持旧语言，刷新页面、切换预设或重连后更新；已进入会话历史的旧语言技能正文不会被改写。
- 界面通过约 900 毫秒的轮询刷新，不是推送；页面隐藏时不轮询。
- 写操作的串行队列只在单个 Host 进程内有效。多个进程同时写同一工作区的数据文件时没有跨进程锁，后写者可能覆盖先写者的修改。
- 数据文件损坏或版本不受支持时拒绝继续读写，需要人工修复或移走文件后重建。
- Live Preview 对顶层独立代码块、表格和块级公式做整块 widget 替换；块引用或列表内嵌套的表格与代码块退回源码行样式。`http(s)` 链接需按 `Ctrl/Cmd` 单击才在浏览器打开，非 `http(s)` 链接不提供点击跳转；原始 HTML 只按纯文本显示，Mermaid 不渲染成图。图片本地路径必须是工作区内的安全相对路径（经宿主 `/api/file` 读取，受宿主图片大小上限约束）。`visualize` 卡片是独立的沙箱 iframe，规则见上文“可视化 HTML”。

## 测试

测试使用 Node.js 内置测试运行器，本机以 Node v24.14.0 验证：

```powershell
npm test
```

`npm test` 先执行 `node scripts/build-client.mjs` 用 esbuild 重新构建根目录 `client.js`，再以单进程模式运行 `node --test --test-isolation=none test/*.test.mjs`（避免受限 Windows 沙箱中测试子进程的 `spawn EPERM`）。客户端测试同时读取构建产物验证模块加载契约，并读取未压缩的 `src/client/app.js` 做源码结构断言。

- [test/host.test.mjs](../test/host.test.mjs)：草稿与批注规则、文档级批注、批注编辑/解决/撤销、旧数据归一、自动打开事件、草稿解析、文件持久化、串行写入、工作区隔离与工具面；行级 diff、版本跟踪、手动保存幂等与 409 冲突、模型未读拒绝写入与重读后放行、`discussion_read` 合并批注与 `full: true`、不同会话已读状态隔离。
- [test/context.test.mjs](../test/context.test.mjs)：分小节 diff 与变化小节清单；注入渲染的 diff、过大提示、批注、标题形态（每条都带全部未解决批注）与状态指纹标记解析；未变不注入、用户改正文给 diff、模型写入后不重发、只改标题也带批注、批注变化全量注入、批注清空写明 0 条、改动过大只发一句提示；回执只在状态匹配时记已见、`agent/pre-step` 有变化才追加本插件自己的快照消息、快照写入后触发已读并停止重发。
- [test/http.test.mjs](../test/http.test.mjs)：HTTP 路由、`POST /discussion/draft/update` 正常保存与 409 冲突、批注编辑/解决/撤销、文档级批注、同源校验与错误返回；可视化文件的相对路径校验与越界/大小/缺失处理。
- [test/client.test.mjs](../test/client.test.mjs)：客户端模块 id 与打包契约、Markdown 解析、批注定位、`plainFromBlocks` 纯文本投影、浮层定位、相对时间（中英文）、草稿搜索筛选、角标合并、右侧标签注册与语言切换；`/plan:` 候选与回车识别、引用数据、拖拽数据、可视化路径与沙箱文档、字典键集合；`minimalChanges`、`mergeCommentRanges`、`stripMarkdownForAnchor` 与 `locateInDraft` 的源码优先和纯文本回退定位。
- [test/markdown-utils.test.mjs](../test/markdown-utils.test.mjs)：纯 Node 单测，覆盖数学语法扩展对金额、代码内 `$`、转义 `\$` 的排除与行内/块级公式精确节点偏移、与 GFM 表格/Setext 标题/代码块共存、`codeLanguageForInfo` 语言白名单、`parseTableAligns` 对齐解析、`resolveImageSrc` 的工作区相对路径解析与越界/危险协议拦截。
- [test/skills.test.mjs](../test/skills.test.mjs)：技能注册、参考文档完整性、包声明、图标与本地化详情路径。
- [test/i18n.test.mjs](../test/i18n.test.mjs)：语言偏好解析与回退、工具说明中英文对照与语言变化的重新注册、技能列表描述的语言选择与目录失效，以及未设置偏好时的英文回退。
- [test/live-preview.test.mjs](../test/live-preview.test.mjs)：真实浏览器端到端测试。用 `playwright-core` 驱动本机 Edge/Chrome 启动独立无头浏览器，在临时工作区上同时运行生产构建的 `client.js`、生产 HTTP 路由（`registerHttp`）与 `DiscussionService` 以及模型工具。除 Live Preview 标记展开收起、自动保存、模型增量读取、批注高亮与 409 冲突外，还验证：行内代码底色边框与隐藏反斜杠、拖选行内代码和代码源码时 `::selection` 背景非透明且原生选区非空、代码卡片隐藏围栏并点击展开源码、列表圆点与任务框无残留 `-`、正文计算字号（默认 15px）、标题上方留白与嵌套列表缩进 class、`<hr>` 分隔线、普通单击与 `Ctrl+单击` 链接手势、Setext 标题样式、表格对齐与点击单元格展开、本地图片经 `/api/file` 真实解码加载、KaTeX 公式与字体文件真实加载、含批注的代码块在光标离开后保持展开显示高亮。测试夹具为宿主 `<CodeBlock>` 提供轻量桩组件并伺服插件自有字体路由；真实 shiki 配色已在宿主 `ui-primitives` 真实包预演中确认。找不到本机浏览器或受限沙箱禁止子进程管道通信（`spawn EPERM`）时自动 `t.skip` 跳过，不会误判失败。

界面交互在开发时另外用真实 React 组件、jsdom 和真实数据服务做过一轮挂载验证（选中文字→浮条→编辑器→保存、悬停浮卡、编辑、解决与撤销、文档级批注、批注总览、草稿列表页、模型自动打开与会话面板手动切换的未保存输入守卫、引用失效转文档级批注、重复文字无法唯一定位时拒绝保存并转文档级批注、已有批注草稿首次挂载与切换后立即显示角标、编辑已有批注时角标不可操作且输入不丢）。该验证不计入仓库内的自动化测试。真实 DSH 窗口里的视觉、排版、滚动与指针行为仍需要在安装后的宿主中手动确认。
- 版本 0.3.0 新增的输入框候选、拖拽与可视化尚未在真实 DSH 窗口内手动验收：需确认 `/plan:` 菜单中的草稿分组与键盘选择、拖拽投放层与光标处插入、`visualize` 卡片在讨论区和聊天消息里的渲染、主题跟随与沙箱隔离。
