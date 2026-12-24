---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.4] - 2026-12-24

### Added

- Each uploaded record now includes a `response` object with the text the model returned: `status`, `contentType`, `stream`, `truncated` and `texts` (`[{path, text}]`). It covers Chat Completions, Responses, Claude Messages and Gemini, both non-stream bodies and streamed events; reasoning, tool calls and `[DONE]` markers are not included.
- Streamed responses report incremental text deltas once; a final completed snapshot is used only when no deltas were seen, so the same text is not uploaded twice.

## [1.0.3] - 2026-12-19

### Added

- Each uploaded record now includes a `sessionId`. It is taken from a session identifier the client sends in the request body (`session_id`, `sessionId`, `conversation`, `conversation_id`, `conversationId`, `chat_id`, `chatId`, `prompt_cache_key`, or the OpenAI `user` field, and the same keys under `metadata` or `meta`). When none is present it falls back to `requestId`.
- Every uploaded record carries the caller's user information (`user.id`, `user.username`) and API token (`token.id`, `token.name`), including the trimmed fallback payload.

## [1.0.2] - 2026-12-19

### Changed

- The report now uploads the user-submitted text extracted with the same text-collection logic as the built-in Request redaction plugin, each item with its JSON Pointer path (`messages`, `instructions`, `input`, `system`, `contents`, `prompt` and task prompts).
- Redaction of the uploaded copy is removed; text is sent as submitted.

## [1.0.1] - 2026-12-19

### Changed

- The report uploads only the request side; the model reply, token usage, cost and task result are left out.

## [1.0.0] - 2026-12-19

### Added

- A `report` hook that POSTs each finished request to an administrator-configured URL as JSON, with an optional Bearer token.

[1.0.4]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.4/plugin.js
[1.0.3]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.3/plugin.js
[1.0.2]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.2/plugin.js
[1.0.1]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.1/plugin.js
[1.0.0]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.0/plugin.js
