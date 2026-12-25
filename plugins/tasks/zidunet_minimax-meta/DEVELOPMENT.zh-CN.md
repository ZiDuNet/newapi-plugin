---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

- 这是秘塔官方插件 `zidunet_minimax-meta` 的仓库镜像；1.2.4 起在官方版本上增加 `-mt` 后缀模型别名，其余逻辑保持官方原样。
- 上游根地址 `https://metaso.cn/api`，提交 `POST /minimax/v2/video_generation`，查询 `GET /minimax/v2/query/video_generation/{task_id}`。
- 导出 driver：`buildSubmitRequest`、`parseSubmitResponse`、`buildQueryRequest`、`parseTaskResult`、`extractUsage`、`extractUsageOnComplete`、`extractMediaSources`、`listArtifacts`、`buildContentRequest`；协议声明为 `openai_video` 与 `openai_responses`。
- 计费用量字段随模型分档：`MiniMax-H3` 使用 `seconds`、`resolution`、`input_video_seconds`、`image_count_after_free`；其他模型使用 `video_input`、`input_image_count` 等。修改 schema 会让已存价格表达式报 `model_price_error`。
- 模型名与上游一致：`MiniMax-H3`、`happywan`、`seedance-2.0-mini`、`seedance-2.0-fast`、`seedance-2.0`、`seedance-2.5`；所有模型同时声明 `-mt` 后缀别名（如 `MiniMax-H3-mt`），插件内部归一化为官方模型名后发给上游，`sora-2` 作为旧别名映射到 `MiniMax-H3`。
- `usageProfiles` 同时列出原名和 `-mt` 别名，保证别名模型的计费 schema 按对应模型档位选择。

## 本地校验

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_minimax-meta/1.2.5/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```
