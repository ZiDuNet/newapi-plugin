---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.0.5] - 2026-12-24

### 变更

- 上报不再携带整段对话历史。每条记录只保留 `lastUserText`，也就是这次请求里用户真正写的最后一句话，上限 8000 字。一条原本要上传 103 个文本片段、约 130 KB 的请求，现在只上传约 1 KB，约为原来的 0.7%。编码 agent 每轮重发的系统提示词、往期对话、文件内容和工具输出都不再上传。
- 模型回复改为 `response.text` 里一段拼好的字符串，不再是 `response.texts`（`[{path, text}]`）。流式增量按顺序直接相连，不同的候选之间用 `---` 分隔。回复上限 20000 字，超长会被截断并标记 `truncated`。
- `response` 不再包含 `contentType`，因为拼好的文本与它无关。

### 新增

- 每条记录新增 `turnKind`：请求以真实用户消息结尾时为 `user_turn`，agent 在工具调用之后继续时为 `tool_continuation`。一次用户提问即使触发多次工具调用，也只会产生一条 `user_turn` 和若干条 `tool_continuation`，不会被记成同一个问题重复多次。
- 请求要求模型调用工具时，记录里会有 `toolCalls`：每次调用的工具名与其参数（最多 300 字）。
- 工具结果不再被误当成用户输入。Claude 把工具结果放在 `role: "user"` 的消息里，Gemini 用 `functionResponse` 片段，这两种情况现在都能识别，不会进入 `lastUserText`。

### 移除

- `texts` 字段已移除。读取该字段的采集服务需要改为读取 `lastUserText` 与 `response.text`。

### 迁移

- 先升级采集服务，再安装这个版本。1.0.5 的记录没有 `texts` 字段，`response.text` 是字符串；仍然读取 `texts` 或遍历 `response.texts` 的采集服务会存下空的请求文本和空回复。
- 旧版本已存的记录保持原有结构。需要同时读取两代数据的采集服务，在缺少 `lastUserText` 和 `response.text` 时应回退到 `texts` 和 `response.texts`。
- 按会话分组的看板会看到每条用户消息一条 `user_turn`，工具后续请求标记为 `tool_continuation`。按 `turnKind` 分组即可避免把同一个问题按工具调用次数重复列出。

[1.0.5]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.5/plugin.js
