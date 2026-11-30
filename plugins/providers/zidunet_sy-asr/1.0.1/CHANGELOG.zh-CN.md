---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.1"
locale: "zh-CN"
---
# Changelog

## [1.0.1]

### Added

- 以社区标识 `zidunet_sy-asr` 首发。`POST /v1/audio/transcriptions` 把上传的 WAV 交给声云（天聪）服务，返回普通话文本，支持 `json`（`{"text": "..."}`）与 `text` 两种格式。
- 非 WAV 上传在发请求前就被拒绝：服务只解 WAV，其它格式只会回一句没用的 `Server error.`。
- `response_format=verbose_json`、`srt`、`vtt` 会被拒绝，因为这个接口不返回时间戳。

### Migration

- 本插件曾以 `sy-asr` 发布过。请改装 `zidunet_sy-asr` 并把渠道指过来：key 就是插件身份，旧插件、它的渠道和价格都不会自动带过来。
- 渠道的 API 地址要填 `https://talented.sinicloud.com`；密钥随便填，上游不需要密钥。
- `zidunet_sy-asr` 请按次定价：上游不返回用量，按 token 计费只会记 0。
