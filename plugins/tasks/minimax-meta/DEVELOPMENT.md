---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- This directory mirrors the official Metaso `minimax-meta` plugin. Keep `plugin.js` identical to the official release; do not change behaviour in this repository.
- Upstream root is `https://metaso.cn/api`; submit with `POST /minimax/v2/video_generation` and poll `GET /minimax/v2/query/video_generation/{task_id}`.
- Exported driver hooks: `buildSubmitRequest`, `parseSubmitResponse`, `buildQueryRequest`, `parseTaskResult`, `extractUsage`, `extractUsageOnComplete`, `extractMediaSources`, `listArtifacts`, `buildContentRequest`. Declared protocols are `openai_video` and `openai_responses`.
- Usage facts depend on the model: `MiniMax-H3` uses `seconds`, `resolution`, `input_video_seconds`, `image_count_after_free`; other models use `video_input`, `input_image_count` and the same numeric facts. Changing the schema breaks saved price expressions with `model_price_error`.
- Model names match upstream: `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0`, `seedance-2.5`; `sora-2` is accepted as a legacy alias for `MiniMax-H3`.

## Local checks

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/minimax-meta/1.2.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```
