---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.0.4] - 2026-12-24

### 新增

- 每条上报记录新增 `response` 对象，携带模型返回的文本：`status`、`contentType`、`stream`、`truncated` 和 `texts`（`[{path, text}]`）。覆盖 Chat Completions、Responses、Claude Messages 和 Gemini 的非流式响应体与流式事件；不包含推理内容、工具调用和 `[DONE]` 标记。
- 流式响应逐段上报文本增量；只有当全程没有增量时才使用最终的完整快照，同一段文本不会重复上报。

## [1.0.3] - 2026-12-19

### 新增

- 每条上报记录新增 `sessionId`。优先取客户端在请求体里带的会话标识（`session_id`、`sessionId`、`conversation`、`conversation_id`、`conversationId`、`chat_id`、`chatId`、`prompt_cache_key` 或 OpenAI 的 `user` 字段，以及 `metadata`/`meta` 下的同名键）；都没有时退回 `requestId`。
- 每条上报记录携带调用方的用户信息（`user.id`、`user.username`）与 API 令牌（`token.id`、`token.name`），瘦身后的兜底载荷也保留。

## [1.0.2] - 2026-12-19

### 变更

- 改为上报用户提交的文本，采集方式与内置「请求脱敏」插件的 `collectTexts` 一致，每项带 JSON Pointer 路径（`messages`、`instructions`、`input`、`system`、`contents`、`prompt` 以及任务提示词）。
- 去掉上报副本的脱敏，原文上报。

## [1.0.1] - 2026-12-19

### 变更

- 只上报请求侧；模型返回、token 用量、费用与任务结果不再上报。

## [1.0.0] - 2026-12-19

### 新增

- 新增 `report` 钩子，把每个已结束请求以 JSON POST 到管理员配置的地址，可选 Bearer 令牌。

[1.0.4]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.4/plugin.js
[1.0.3]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.3/plugin.js
[1.0.2]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.2/plugin.js
[1.0.1]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.1/plugin.js
[1.0.0]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.0/plugin.js
