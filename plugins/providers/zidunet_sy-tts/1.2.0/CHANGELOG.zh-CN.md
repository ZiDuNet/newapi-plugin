---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.2.0"
locale: "zh-CN"
---
# 更新日志

## 1.2.0

### 新增

- `language` 参数：`zh` / `zh-tw` / `nan`（闽南语厦门女声）/ `nan-xm` / `nan-jj` / `nan-zz` / `nan-tw` / `en` / `en-us` / `en-gb`。只给语言时取该语言默认音色；给了 `voice` 时忽略。未知语言直接报错，不会静默回落普通话。
- 中文别名同样可用：`普通话`、`台湾普通话`、`闽南语`、`英语`。

### 变更

- 无破坏性改动：`POST /v1/audio/speech` 与克隆路由的行为、字段与 1.1.0 完全一致。

### 迁移

- 渠道无需改动。用 `language` 的客户端是新能力，老客户端不受影响。
