---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.1.0"
locale: "zh-CN"
---
# 更新日志

## 1.1.0

### 新增

- 声音克隆，走 `POST /v1/audio/translations`：参考录音作为 multipart 的 `file`，要读的文字放在 `prompt`。插件先把参考录音上传到 `/ajax/voice_clone/upload` 拿到服务端路径，再用 `next` 请求把该路径连同文本发给 `/ajax/voice_clone` 合成。客户端只发一次请求，上游也只算一次调用、一次计费。
- 补齐演示站有、而旧版直接拒绝的 7 个音色：`nan-xm-f`、`nan-xm-m`、`nan-xm-k`、`nan-jj-f`、`nan-jj-m`、`nan-zz`、`nan-tw`，共 17 个。
- `voice` 支持上游原始 `lanid-spkid` 组合，仍按表校验，填错会明确报错而不是静默回落默认音色。

### 变更

- README 与 DEVELOPMENT 补全音色表与克隆契约；计费口径明确为按次。

### 迁移

- 渠道无需改动：Base URL、模型名、`POST /v1/audio/speech` 的行为与 1.0.0 一致。
- 克隆是新增路径，只开通了 `sy-tts` 的令牌照旧可用。
- 该模型请按次定价。倍率定价也能跑，但音频 token 由宿主按时长折算，与上游按次的成本对不上。
