---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- **Only `report` is exported.** `report` is not a stage: it cannot alter or stop a request, its return value is ignored, and it runs on the host's bounded report worker pool after the response and the consume log are finished. Do not add `ingress`/`egress`/`reply` hooks to this plugin.
- **The payload is deliberately bounded.** An agent client re-sends the entire conversation on every request, so uploading the request body verbatim means uploading the same system prompt and history dozens of times. `lastUserText` carries the question, and `conversation` carries only a truncated tail for the bubble view. Do not "restore" the full text collection.
- **`conversation` exists for rendering, not for archive.** It is `[{role, text, thinking?, toolCalls?, toolResults?}]`, capped by `CONV_TEXT_CAP` (2000), `CONV_TOOL_ARG_CAP` (300), `CONV_TOOL_RESULT_CAP` (600) and `CONV_TOTAL_CAP` (24000) characters, and by `conversationTail` messages (default 8, max 40, 0 disables). The caps are what keep the field from becoming the full history again; raising them silently undoes 1.0.5.
- **The bubble taxonomy is fixed by the collector side.** Roles are `system`, `user`, `assistant`, `tool`; a Claude `tool_result` inside a `user` message must stay a `tool` entry, never a user turn. A collector renders `system` centered, `user` right-aligned and `assistant` left-aligned with `thinking`, `toolCalls` and `toolResults` as separate elements. Do not merge tool output into `text`.
- **A reply can be nothing but tool calls.** `content` is null and `tool_calls` holds the whole answer — the normal shape of an agent turn. `collectToolCallLines` and `collectReplyToolCalls` therefore run on every response; without them the reply uploads as empty. Streamed `arguments` arrive as fragments and must be merged per tool `index`, not emitted per fragment.
- **`response.thinking` is separate from `response.text`.** Reasoning is capped at 4000 characters and never mixed into the answer text; a collector shows it collapsed.
- **Injected compaction summaries are not user messages.** A client that compacts its history puts "The conversation history before this point was compacted into the following summary:" in a `user` role. `isInjectedText` filters `INJECTED_PREFIXES` in `isRealUserMessage`; without it `lastUserText` becomes an 8 KB summary and hides the real question.
- **`lastUserText` is picked from real user messages.** `isRealUserMessage` rejects messages whose content carries a `tool_result` part (Claude) and `pickLastUserMessage` skips `function_call` / `function_call_output` items (Responses) and `functionResponse` parts (Gemini). Without these checks a tool result is uploaded as if the user had typed it — that was the bug this version fixes.
- **`turnKind` exists because one question produces several requests.** An agent turn is `user_turn` then N × `tool_continuation`. The flag lets a collector show the question once instead of once per tool call. Do not infer it from `sessionId`; sessions are best effort.
- **Reply text is assembled, not enumerated.** `buildResponse` concatenates collected fragments in order, separating distinct choices/candidates with `---`. It reads the same collectors as before (`collectResponseEvent` / `collectResponseBody`), so protocol coverage is unchanged; only the output shape changed from `texts: [{path,text}]` to a single string.
- **Caps are load-bearing.** `MAX_USER_CHARS` (8000) and `MAX_REPLY_CHARS` (20000) bound a pathological paste or a very long stream. Raising them multiplies collector storage for no monitoring benefit.
- **The upload result is ignored on purpose.** `utils.fetch` is wrapped in a try/catch and its return value is not inspected; there is no retry.
- **No redaction.** The administrator asked for the original submitted text. Do not add redaction back into the upload path.

## Rejected alternatives

- Uploading the whole body and de-duplicating on the collector: works, but transfers the same 100 KB over the network on every request. Client-side selection is free.
- Uploading deltas and letting the collector join them: costs ~9× the bytes (each delta repeats its JSON Pointer) and pushes protocol knowledge into every collector.
- Per-message history with hashes: the collector would need a blob store to reassemble anything, which is worse than not sending it.

## Verify locally

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_request_log/1.0.6/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

Behaviour worth re-checking after any change: a plain multi-turn `messages` body yields only the last user text; a `role: "tool"` tail yields `tool_continuation`; a Claude `tool_result`-in-user body yields `tool_continuation` and does not leak the tool output into `lastUserText`; a 60-delta stream collapses into one `response.text`; a reply that is only `tool_calls` still produces a non-empty `response.text`; a body whose `user` message is an injected compaction summary yields the real question as `lastUserText`; `conversationTail: 0` omits `conversation` entirely.
