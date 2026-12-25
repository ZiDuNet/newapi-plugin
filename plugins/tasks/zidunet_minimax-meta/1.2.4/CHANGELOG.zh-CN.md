---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.2.4] - 2026-12-26

### 新增

- 社区插件 `zidunet_minimax-meta`，使用本仓库要求的作者前缀 key，通过 OpenAI Video（`/v1/videos`）、OpenAI Responses（`/v1/responses`）和通用任务接口（`/v1/tasks/zidunet_minimax-meta`）提供 `MiniMax-H3`、`happywan`、`seedance-2.0-mini`、`seedance-2.0-fast`、`seedance-2.0`、`seedance-2.5`。
- 为所有支持模型增加 `-mt` 后缀别名：`MiniMax-H3-mt`、`happywan-mt`、`seedance-2.0-mini-mt`、`seedance-2.0-fast-mt`、`seedance-2.0-mt`、`seedance-2.5-mt`。
- 使用别名调用时会转发到同一个上游模型，并上报与原名相同的计费用量字段；别名仍作为客户端可见和计费模型名保留。

### 迁移

- 如果安装过此前的无前缀插件 `minimax-meta`，请将 `zidunet_minimax-meta` 作为新插件安装，并重建渠道与模型价格；网关不会自动迁移插件 key。
- 如果需要对外售卖别名模型，请同时为对应的 `-mt` 模型名配置价格表达式；原名上已配置的价格不会自动应用到别名。

[1.2.4]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_minimax-meta/1.2.4/plugin.js
