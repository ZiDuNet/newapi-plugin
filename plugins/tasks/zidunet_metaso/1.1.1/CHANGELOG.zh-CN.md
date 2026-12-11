---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.1"
locale: "zh-CN"
---
# 更新记录

## [1.1.1]

### 新增

- 原生路由同时挂在 `/mt/v2/video_generation` 和 `/mt/v2/query/video_generation/{task_id}`，对外路径不再带供应商名。旧的 `/metaso/v2/...` 保留为兼容别名，老调用不受影响。

### 变更

- 行为、模型、计费均不变。
