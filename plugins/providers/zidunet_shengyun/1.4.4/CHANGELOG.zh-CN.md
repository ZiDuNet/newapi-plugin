---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.4"
locale: "zh-CN"
translations:
  en: CHANGELOG.md
---
# 更新日志

## 1.4.4

### 修复

- `sy-transcribe-result` 的输出格式改由 system 消息给（`srt`、`format=srt` 都认），不再依赖 `response_format`。chat 路径那一栏只收对象，传字符串直接 400，请求根本到不了插件。

### 说明

- `messages[user].content` 放任务号；`format` 可选，默认 json。
