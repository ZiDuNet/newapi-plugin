---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.2.6] - 2026-12-26

### 修复

- 插件识别不了的任务状态现在按失败处理，不再一直停在排队。上游只发送 `queued`、`running`、`processing`、`succeeded`、`failed` 和 `cancelled`；其余取值过去会被当成"仍在排队"，任务会一直轮询到网关超时（默认三天），这段时间一直占着资源。现在按轮询失败处理，达到网关的重试上限后任务失败并退款。
- 主动取消的任务不再被报成上游失败。秘塔对取消不返回 error 对象，现在会明确说明任务已被取消。
- 任务失败但没有错误消息时，会带上上游的错误码，不再只显示笼统的"任务失败"。

[1.2.6]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_minimax-meta/1.2.6/plugin.js
