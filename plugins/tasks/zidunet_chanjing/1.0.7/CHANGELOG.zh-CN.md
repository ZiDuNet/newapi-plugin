---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.0.7"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.7]

### 修复

- 参考模型（`minmax-h3-r2v` 这类）没带素材时，在网关本地就拒绝，并写明该填哪些字段。原来会照发出去，等上游回一句「MiniMax H3缺少参考素材」，而提交已经计费了。
- 素材列表现在既认纯 url，也认上游返回的 `{url}` 对象。原来对象会被字符串化成 `[object Object]`。
