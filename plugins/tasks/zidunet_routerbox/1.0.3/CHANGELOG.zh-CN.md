---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.3"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.3]

### 修复

- 下载已完成的视频现在指向成片真正所在的地址。插件原先构造的是 `/v1/videos/{id}/content`，也就是厂商文档里写的那个，但实际产物地址是任务产物路由 `/v1/tasks/{id}/artifacts/{artifact}/content`——与本网关对外暴露的形状一致，也正是从 RouterBox 直接下载时解析出的地址。按文档那个路径取不到文件。
- 产物请求现在尊重 `HEAD` 探测，不再一律用 `GET`，只查响应头的客户端拿到的就是响应头。

### 说明

- 产物路由接受渠道 Key 或签名的 `access` 参数两种鉴权。插件发的是渠道 Key，因此不需要自行计算签名。
