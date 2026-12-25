---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- This directory mirrors the official Metaso `zidunet_minimax-meta` plugin; since 1.2.4 this repository adds `-mt` model aliases on top of the official release while keeping the rest of the behaviour unchanged.
- Upstream root is `https://metaso.cn/api`; submit with `POST /minimax/v2/video_generation` and poll `GET /minimax/v2/query/video_generation/{task_id}`.
- Exported driver hooks: `buildSubmitRequest`, `parseSubmitResponse`, `buildQueryRequest`, `parseTaskResult`, `extractUsage`, `extractUsageOnComplete`, `extractMediaSources`, `listArtifacts`, `buildContentRequest`. Declared protocols are `openai_video` and `openai_responses`.
- Usage facts depend on the model: `MiniMax-H3` uses `seconds`, `resolution`, `input_video_seconds`, `image_count_after_free`; other models use `video_input`, `input_image_count` and the same numeric facts. Changing the schema breaks saved price expressions with `model_price_error`.
- Model names match upstream: `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0`, `seedance-2.5`; every model also declares a `-mt` suffix alias (for example `MiniMax-H3-mt`), normalized internally to the official upstream name, and `sora-2` remains accepted as a legacy alias for `MiniMax-H3`.
- `usageProfiles` list both canonical names and `-mt` aliases so billing schema selection keeps the matching model profile.
- **Unrecognized task status must return `UNKNOWN`.** Upstream sends `queued`, `running`, `processing`, `succeeded`, `failed` and `cancelled`. Anything else — a new upstream state, an empty `task`, a spelling change — has to be reported as a poll failure. Treating it as `queued` (the pre-1.2.6 bug) makes the task poll forever until `TASK_TIMEOUT_MINUTES` (three days by default). `UNKNOWN` counts toward the gateway's retry limit, so the task fails and refunds after 20 consecutive polls.
- **`cancelled` is not an upstream error.** Metaso sends no `error` object for it, so it gets its own reason text instead of the generic failure wording. Do not fold it back into the `failed` branch.

## Local checks

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_minimax-meta/1.2.6/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```
