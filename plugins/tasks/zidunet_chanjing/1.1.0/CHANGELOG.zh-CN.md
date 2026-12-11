---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.1.0"
locale: "zh-CN"
---
# 更新记录

## [1.1.0]

### 变更

- **不兼容**：所有模型名加 `cj-` 前缀，拼错的 `minmax-h3-r2v` 同时改名为 `cj-minimax-h3-r2v`。旧名已移除，令牌和渠道模型列表要同步改。
- 图片模型也不再沿用厂商写法：`cj-seedream-4.0`、`cj-seedream5.0-pro`、`cj-wan2.2-t2i`。
- 发给 Worker 的仍是蝉镜自己的模型码，映射在插件里；请求里直接写厂商写法的照旧能解析。
