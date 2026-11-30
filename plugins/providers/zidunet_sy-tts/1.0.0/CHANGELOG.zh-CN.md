---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.0.0"
locale: "zh-CN"
---
# Changelog

## [1.0.0]

### Added

- 首个版本。`POST /v1/audio/speech` 把文字交给声云（天聪）服务，返回 16 kHz 单声道 WAV。
- 10 个音色：普通话 7 个，另有台湾普通话与英语（美式/英式）。方言不在范围内。
- `speed` 0.2–5、`volume` 0–1.5 按上游范围校验；`response_format` 只接受 `wav`/`wave`。
- 文本长度在本地就挡住：超过 1000 字或编码后 URL 超过 7000 字符直接报错，不等上游 414。
- `meta` 里显式声明 `models: ["sy-tts"]`，避免宿主把 `models` 序列化成 `null` 打崩控制台渠道页。

### Migration

- 渠道的 API 地址要填 `https://talented.sinicloud.com`；密钥随便填，上游不需要密钥。
- 上游不返回用量，按 token 计费只会记 0，请改用按次或按字数定价。
