---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.0.3

### Added

- Model `sy-asr-zh-en-yue`: Mandarin, English and Cantonese, selected with `language` `zh` / `en` / `yue`, mapped to the vendor's `/ajax/asrfile` `type=asr` / `mn-asr` / `sex-asr`.
- Model `sy-asr-multilingual`: 119 languages plus 19 Chinese dialects; `language` takes an id, a common ISO alias or a name. `language=auto` calls `/multilingual_asr/api/detect_language` and returns the language with its confidence only.
- All three models share `POST /v1/audio/transcriptions` and split by `model`.

### Changed

- `sy-asr` now uses the vendor's one-shot endpoint `/ajax/wechat/dotcasr_proxy` (`wav_file` + `asr_type`) and accepts `language=putonghua|minnanyu`.
- An unknown `language` fails loudly instead of silently defaulting.

### Migration

- Base URL unchanged; `sy-asr` keeps `model` / `file` / `response_format`; `language` is additive.
- The token must list `sy-asr-zh-en-yue` and `sy-asr-multilingual` to call the new models.
