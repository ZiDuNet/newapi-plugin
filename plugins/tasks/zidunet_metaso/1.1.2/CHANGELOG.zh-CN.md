---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.2"
locale: "zh-CN"
---
# 更新记录

## [1.1.2]

### 修复

- 原生查询路由补上自己的错误呈现函数，查询失败时返回 `{error:{code,message}}` 并沿用宿主的 HTTP 状态，不再落到宿主默认响应体。两条 lint 告警随之消失。

### 变更

- 行为、模型、计费均不变。
