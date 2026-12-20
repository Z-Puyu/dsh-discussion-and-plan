# 更新日志

本文件记录“讨论区”插件的版本变更，新版本写在最前。英文版见 [CHANGELOG.md](CHANGELOG.md)。

## 2026-12-20 · v0.1.0 首次发布

首个版本，面向 DSH 0.3，包含以下内容：

- 新增插件包 `@local/dsh-discussion-plan`（0.1.0）：Host 入口、Web 客户端声明、Cordis 挂载补丁、图标，以及插件管理条目的中英文文案。
- 草稿与批注按工作区保存在 `.dsh/discussion/store.json`：同一工作区的会话共享，不同工作区隔离；同一进程内串行、原子写入，校验大小上限，数据文件损坏时保持原文件不动。
- 新增 5 个模型工具：`discussion_create`、`discussion_read`、`discussion_update`、`discussion_list_comments`、`discussion_resolve_comments`。正文与未解决批注分开读取，没有列出全部草稿的工具。
- 新增内置技能 `discuss-and-plan`（“讨论与计划”）：由 Codex 随附的 plan 技能 0.45.2 翻译为中文并适配本插件，含 8 份中文参考指南，模型与用户均可调用。
- 新增右侧“讨论区”标签：只读 Markdown 渲染、草稿下拉切换、id 复制、未解决批注高亮、点击定位原文、已解决批注折叠、选区批注编辑器，以及原文变更后的失效提示。
- 新增右上角会话面板的“讨论草稿”区：只列当前会话涉及的草稿，显示未解决批注数量，点击后在右侧打开并定位。
- 新增自动打开与刷新：模型在当前会话新建或实际更新草稿时自动打开并选中该草稿；约 900 毫秒轮询；自动打开事件按会话保存，确认后清除，后台会话的改动不打断当前页面。
- 新增浏览器数据接口 `/discussion/state`、`/discussion/comment`、`/discussion/touch`、`/discussion/ack`，只接受本机同源请求。
- 新增中英双语文档：README、DETAIL 与 CHANGELOG 均提供简体中文版和英文版；中文插件条目指向中文 DETAIL，英文条目指向英文 DETAIL。
- 新增自动化测试：覆盖数据规则、持久化、串行写入、会话与工作区隔离、HTTP 路由、Markdown 解析、批注定位、技能注册与包声明。
