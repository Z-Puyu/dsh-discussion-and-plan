# @local/dsh-discussion-plan

DSH 0.3 插件：按工作区保存的讨论草稿、文字批注、右侧「讨论区」标签，以及右上角会话面板中的草稿入口。

## 组成

- `index.js`：Host 入口，注册 5 个工具、HTTP 数据路由与内置技能。
- `src/workspace.js`：会话与工作区解析。
- `src/store.js`：草稿、批注与文件存储（每个工作区一个 `.dsh/discussion/store.json`）。
- `src/tools.js`：`discussion_create`、`discussion_read`、`discussion_update`、`discussion_list_comments`、`discussion_resolve_comments`。
- `src/http.js`：`/discussion/state`、`/discussion/comment`、`/discussion/touch`。
- `client.js`：官方右侧边栏标签、会话面板 `conversation.session.panel.section` 区、轮询枢纽与自动打开。
- `skills/discuss-and-plan/`：从 Codex plan 技能翻译并适配的「讨论与计划」技能。

## 安装与卸载

用宿主插件管理安装本地目录：**插件 → 添加插件**，选择本目录。安装后在任意会话打开右侧「讨论区」标签；右上角会话面板会自动出现「讨论草稿」区（有涉及草稿时）。卸载插件不会自动删除各工作区已有的 `.dsh/discussion/` 数据。

## 测试

```powershell
node --test test/*.test.mjs
```

测试覆盖 Host 的数据规则、持久化、会话/工作区隔离、工具面无 list、Markdown 解析与批注引用定位。界面与自动打开流程需要在真实 DSH 窗口里验证。

## 行为边界

- 用户不直接编辑草稿正文，只通过聊天让模型更新、通过选区添加批注。
- 没有已解决批注重新打开、草稿删除/归档、版本历史、附件或专用图表渲染。
- 只使用 DSH 官方扩展点，不依赖 better-sidebar。
- 更完整的说明见 [docs/DETAIL.md](docs/DETAIL.md)。
