---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.2"
locale: "zh-CN"
translations:
  en: CHANGELOG.md
---
# 更新日志

## 1.4.2

### 修复

- 降噪取文件与转写结果查询不再把上游路径里的斜杠编码成 `%2F`：原来上游收到的是被编码过的文件名，直接回 404。已在线上实测通过。
- `sy-transcribe-result` 现在也能从 `messages[user].content` 里读任务号，因为 chat 路径会把顶层的 `task_id` 丢掉。

### 说明

- 同步转写内部轮询仍用 form body 传 `task_id`，上游接受这种形式。
