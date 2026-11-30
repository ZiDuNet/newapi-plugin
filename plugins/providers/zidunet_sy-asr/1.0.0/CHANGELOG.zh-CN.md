---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.0"
locale: "zh-CN"
---
# Changelog

## [1.0.0]

### Added

- 首个版本。`POST /v1/audio/transcriptions` 把上传的 WAV 交给声云（天聪）服务，返回普通话文本，支持 `json`（`{"text": "..."}`）与 `text` 两种格式。
- 非 WAV 上传在发请求前就被拒绝：服务只解 WAV，其它格式只会回一句没用的 `Server error.`。
- `response_format=verbose_json`、`srt`、`vtt` 会被拒绝，因为这个接口不返回时间戳。

### Migration

- 渠道的 API 地址要填 `https://talented.sinicloud.com`；密钥随便填，上游不需要密钥。
- `zidunet_sy-asr` 请按次定价：上游不返回用量，按 token 计费只会记 0。
