---
changelogVersion: 1
plugin: "zidunet_sy-transcribe"
version: "1.0.1"
locale: "zh-CN"
---
# Changelog

## [1.0.1]

### Changed

- 第一次轮询从 6 秒提前到 1.5 秒。实测绝大多数片段不到一秒就转完，4 秒的音频经网关要 6.7 秒才回来；改成 1.5 秒后同样的调用约 2 秒返回。后续轮询仍是 6 秒。

## [1.0.0]

### Added

- 首个版本。`POST /v1/audio/transcriptions` 把音频或视频交给声云（天聪）的异步转录任务，插件在网关里用续请求轮询，最终返回一次同步结果。
- 支持 `json`、`text`、`verbose_json`、`srt`、`vtt` 五种输出；字幕按上游毫秒分段换算，空段自动丢弃。
- 与 `zidunet_sy-asr` 共用入口，按模型名分流：`sy-asr` 短音频无时间轴，`sy-transcribe` 长音频/视频带时间轴。
- 轮询每 6 秒一次、最多 28 次（约 3 分钟），超时返回 504 并带上游 task id。
- `meta` 里显式声明 `models: ["sy-transcribe"]`，避免宿主把 `models` 序列化成 `null` 打崩控制台渠道页。

### Migration

- 渠道的 API 地址要填 `https://talented.sinicloud.com`；密钥随便填，上游不需要密钥。
- 上游不返回用量，按 token 计费只会记 0，请改用按次定价。
