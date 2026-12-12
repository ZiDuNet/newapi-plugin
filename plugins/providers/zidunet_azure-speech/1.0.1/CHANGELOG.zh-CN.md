---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.1"
locale: "zh-CN"
---
# 更新记录

## [1.0.1]

### 修复

- 合成响应的 content-type 改成按 `response_format` 给，不再照抄上游头：上游把裸 PCM 标成 `audio/basic`、把 riff 标成 `audio/x-wav`。现在要 `wav`、`opus`、`pcm` 分别拿到 `audio/wav`、`audio/ogg`、`audio/pcm`。
- 请求用 `auto` 时，`verbose_json` 回真实探测到的语种，而不是把 `auto` 原样回显。
