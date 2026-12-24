---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.5] - 2026-12-24

### Changed

- The upload no longer carries the full conversation history. Each record now includes only `lastUserText`, the last message the user actually wrote in this request, capped at 8000 characters. A 130 KB request that previously uploaded 103 text fragments now uploads about 1 KB, which is roughly 0.7% of the previous size. Everything a coding agent re-sends every turn — the system prompt, earlier turns, file contents and tool output — is no longer uploaded.
- The model reply is now uploaded as one assembled string in `response.text` instead of `response.texts` (`[{path, text}]`). Streamed deltas are concatenated in order, and separate choices or candidates are divided by `---`. The reply is capped at 20000 characters; longer replies are cut and marked `truncated`.
- `response` no longer includes `contentType`, since the assembled text does not depend on it.

### Added

- Each record carries `turnKind`, which is `user_turn` when the request ended with a real user message and `tool_continuation` when an agent continued after a tool call. One user question that triggers several tool calls therefore produces one `user_turn` and several `tool_continuation` records, instead of appearing as the same question repeated.
- Records include `toolCalls` when the request asks the model to call tools: the tool name and up to 300 characters of its arguments, per call.
- Tool results are no longer mistaken for user input. Claude sends them inside a `role: "user"` message, and Gemini sends them as `functionResponse` parts; both are now recognized and excluded from `lastUserText`.

### Removed

- The `texts` field is gone. Collectors that read it must read `lastUserText` and `response.text` instead.

### Migration

- Update your collector before installing this version. Records from 1.0.5 have no `texts` field and a string `response.text`, so a collector that reads `texts` or iterates `response.texts` will store empty request text and no reply.
- Records already stored by earlier versions keep their old shape. A collector that must read both generations should fall back to `texts` and `response.texts` when `lastUserText` and `response.text` are absent.
- Dashboards that grouped requests by session will see one `user_turn` per user message and the tool follow-ups marked `tool_continuation`. Group on `turnKind` to avoid listing the same question once per tool call.

[1.0.5]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.5/plugin.js
