---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.6] - 2026-12-24

### Added

- Each record can carry `conversation`, a structured tail of the request: `[{role, text, thinking?, toolCalls?, toolResults?}]`. It lets a collector render the request as chat bubbles — system block, user bubbles, assistant bubbles, tool calls and collapsible tool results — instead of a list of text fragments. Only the last `conversationTail` messages are uploaded.
- A `conversationTail` setting controls that window, default 8 messages and capped at 40. Set it to 0 to upload only `lastUserText`.
- `response.thinking` carries the reasoning text when the upstream exposes it (`reasoning_content`, Claude `thinking` blocks, Responses reasoning summaries), capped at 4000 characters.
- `response.toolCalls` carries the tool calls the model asked for, with the name and up to 300 characters of arguments. Streamed argument fragments are merged per tool index.

### Fixed

- A reply that consists only of tool calls used to be uploaded as empty: `content` is null while `tool_calls` holds the whole answer, which is the common shape for an agent turn. 242 of 250 such records on a production gateway had lost their reply. They are now recorded as `[调用工具 name] arguments`.
- A client that compacts its history injects a message such as "The conversation history before this point was compacted into the following summary:" in a `user` role. It was uploaded as `lastUserText`, hiding the real question. Injected summaries are now recognized and skipped.

### Changed

- Tool results are no longer folded into the reply text, and tool calls are no longer mixed into it: both are reported on their own so a collector can render them as separate elements.
- `response.text` now holds only the model's natural-language output.

### Migration

- Nothing to reconfigure. The new fields are additive; a collector that ignores them keeps working with `lastUserText` and `response.text`.
- To use the chat-bubble view, a collector must read `conversation` and fall back to `lastUserText` plus `response.text` when it is absent.
- `conversationTail` raises the upload size from about 1 KB to roughly 10 KB at the default of 8. Lower it, or set it to 0, on gateways where bandwidth matters.

[1.0.6]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.6/plugin.js
