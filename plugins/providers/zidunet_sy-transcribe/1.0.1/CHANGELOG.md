---
changelogVersion: 1
plugin: "zidunet_sy-transcribe"
version: "1.0.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.1]

### Changed

- The first poll now waits 1.5 s instead of 6 s. Most clips finish in under a second, so a 4 s file came back in 6.7 s through the gateway; the same call now returns in about 2 s. Later polls stay at 6 s.

## [1.0.0]

### Added

- First release. `POST /v1/audio/transcriptions` hands audio or video to the Shengyun (TalentedSoft) asynchronous transcription job, and the plugin polls it with continuation requests so the client still sees one synchronous answer.
- Five output formats: `json`, `text`, `verbose_json`, `srt`, `vtt`. Subtitles use the vendor's millisecond segments; empty segments are dropped.
- Shares the endpoint with `zidunet_sy-asr` and splits by model: `sy-asr` is short audio without timings, `sy-transcribe` is long audio or video with them.
- Polls every 6 s, at most 28 times (about three minutes), then answers 504 with the vendor task id.
- `meta` declares `models: ["sy-transcribe"]` so the host never serialises `models` as `null`, which broke the console's channel pages.

### Migration

- Set the channel Base URL to `https://talented.sinicloud.com`; the key can be any value, the upstream asks for none.
- The upstream reports no usage, so token billing records 0. Price per call instead.
