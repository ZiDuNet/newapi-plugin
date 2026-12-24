---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- **Only `report` is exported.** `report` is not a stage: it cannot alter or stop a request, its return value is ignored, and it runs on the host's bounded report worker pool after the response and the consume log are finished. Do not add `ingress`/`egress`/`reply` hooks to this plugin.
- **Text collection is copied from the built-in `request-redact` plugin** (`collectTexts`, `collectContent`, `TASK_TEXT_KEYS`). When that plugin's extraction changes, sync the copy. It reads the decoded request body after ingress, which is what the host gives the report record.
- **No redaction.** The administrator asked for the original submitted text. Do not add redaction back into the upload path.
- **The upload result is ignored on purpose.** `utils.fetch` is wrapped in a try/catch and its return value is not inspected; there is no retry.
- **Reply text is uploaded too.** `record.response` contributes only model output text (bodies and streamed deltas); reasoning, tool calls and `[DONE]` markers are skipped, and `usage`, `cost` and task results are still left out. Collection is wrapped in try/catch and keeps whatever was collected on error.
- **Size guard.** `utils.fetch` rejects bodies over 1 MiB, so the payload is trimmed at 900 KB: each text is shortened to 8000, 2000, 500, then 100 characters; if it still does not fit, a minimal record with `requestId`, `sessionId`, `user`, `startedAt`, `model`, `path` is sent.
- **Session ID is best effort.** New API has no native conversation session in the report record; `pickSessionId` reads common client-supplied fields from the body and falls back to `requestId`.

## Verify locally

```bash
node scripts/plugin_lint.mjs plugins/tasks/zidunet_request_log/1.0.4/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```
