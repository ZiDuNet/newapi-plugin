---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.2.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.2.0

### Added

- `language` picks the default voice of a language group: `zh`, `zh-tw`, `nan` (Southern Min, Xiamen female), `nan-xm`, `nan-jj`, `nan-zz`, `nan-tw`, `en`, `en-us`, `en-gb`. Ignored when `voice` is given. An unknown language fails loudly instead of falling back to Mandarin.
- Chinese aliases work too: `普通话`, `台湾普通话`, `闽南语`, `英语`.

### Changed

- Nothing breaking: `POST /v1/audio/speech` and the clone route behave exactly as in 1.1.0.

### Migration

- No channel change. The `language` field is additive; existing clients are unaffected.
