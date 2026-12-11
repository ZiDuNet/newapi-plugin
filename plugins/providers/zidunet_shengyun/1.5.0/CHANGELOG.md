---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.5.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.5.0]

### Changed

- `language: "auto"` on `sy-asr-multilingual` now returns a transcript: the plugin detects the language and immediately transcribes the same audio with the detected id in one extra upstream call. Before, the client got `{language, confidence}` and had to send the file a second time. The JSON reply carries the detected `language` beside the text.

### Verified against the live service

Every route was exercised end to end on 2026-12-12: synthesis, cloning, the three recognition families, transcription with timestamps and SRT, denoise and summary all answered as documented.
