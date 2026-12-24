---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- **Only `report` is exported.** `report` is not a stage: it cannot alter or stop a request, its return value is ignored, and it runs on the host's bounded report worker pool after the response and the consume log are finished. Do not add `ingress`/`egress`/`reply` hooks to this plugin.
- **The payload is deliberately tiny.** This is the plugin's whole point: an agent client re-sends the entire conversation on every request, so uploading the request body verbatim means uploading the same system prompt and history dozens of times. Only `lastUserText` is uploaded, and the reply is assembled into one string. Do not "restore" the full text collection.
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
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_request_log/1.0.5/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

Behaviour worth re-checking after any change: a plain multi-turn `messages` body yields only the last user text; a `role: "tool"` tail yields `tool_continuation`; a Claude `tool_result`-in-user body yields `tool_continuation` and does not leak the tool output into `lastUserText`; a 60-delta stream collapses into one `response.text`.
