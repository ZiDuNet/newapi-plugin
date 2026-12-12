---
changelogVersion: 1
plugin: "zidunet_funasr"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- One channel serves speech transcripts from a self-hosted FunASR gateway at `POST /v1/audio/transcriptions`.
- `funasr` runs one pass per audio chunk; `funasr-2pass` asks the gateway for the polished pass that keeps word timings.
- `response_format` accepts `json`, `text`, `srt`, `vtt` and `verbose_json`.
- `prompt` is forwarded as hotwords, and `language` is forwarded unless it says `auto`.
