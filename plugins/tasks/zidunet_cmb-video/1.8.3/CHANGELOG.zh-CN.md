---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.3"
locale: "zh-CN"
---
# 更新记录

## [1.8.3]

### 变更

- 原生路由补上自己的错误呈现，与官方内置插件同一种写法：失败时返回 `{error:{code,message}}`，code 按状态映射（400/401/402/403/404/413/429，其余 `api_error`）。行为、模型、计费不变。
