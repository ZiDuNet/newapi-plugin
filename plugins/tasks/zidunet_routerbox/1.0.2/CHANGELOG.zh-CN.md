---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.2"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.2]

### 修复

- 已完成的视频现在能下载了。产物钩子读的是 `taskId`，而宿主在那一阶段不提供这个字段——它传的是 `upstreamTaskId`——取值为空后宿主回落到自己的下载地址，又被自己的环路检测拦下，客户端拿到的是 `502` 而不是文件。在此之前，任务能创建、能轮询到 `completed`，但一个都下载不下来。
- 带参考视频的任务现在按更高单价结算。结算跑在轮询上下文上，那里没有 `requestBody`，参考视频判断因此永远为假，一律按纯文生的价格计费——在 720p 和 1080p 上少收的正是两档之间的差价。现在改为在提交时记下是否带参考视频，结算时读回。
