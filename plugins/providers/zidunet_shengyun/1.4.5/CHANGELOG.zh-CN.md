---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.5"
locale: "zh-CN"
translations:
  en: CHANGELOG.md
---
# 更新日志

## 1.4.5

### 修复

- `sy-transcribe-result` 改成 POST 并在 form body 里带 `task_id`，与同步转写的内部轮询用同一形状。原来那次 POST 没有 body，宿主直接拒了；上游对 GET 回 405。
