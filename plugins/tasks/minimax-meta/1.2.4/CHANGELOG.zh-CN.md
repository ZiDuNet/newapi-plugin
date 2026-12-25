---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.2.4] - 2026-12-26

### 新增

- 为所有支持模型增加 `-mt` 后缀别名：`MiniMax-H3-mt`、`happywan-mt`、`seedance-2.0-mini-mt`、`seedance-2.0-fast-mt`、`seedance-2.0-mt`、`seedance-2.5-mt`。
- 使用别名调用时会转发到同一个上游模型，并上报与原名相同的计费用量字段；别名仍作为客户端可见和计费模型名保留。

### 迁移

- 如果需要对外售卖别名模型，请同时为对应的 `-mt` 模型名配置价格表达式；原名上已配置的价格不会自动应用到别名。

[1.2.4]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/minimax-meta/1.2.4/plugin.js
