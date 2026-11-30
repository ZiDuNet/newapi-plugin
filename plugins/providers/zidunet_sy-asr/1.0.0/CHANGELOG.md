---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- First release. `POST /v1/audio/transcriptions` returns a Mandarin transcript of an uploaded WAV file through the Shengyun (TalentedSoft) service, as `json` (`{"text": "..."}`) or `text`.
- Uploads that are not WAV are refused before the call: the service decodes WAV only and answers other formats with an unhelpful `Server error.`
- `response_format=verbose_json`, `srt` and `vtt` are refused, because this endpoint returns no timings.

### Migration

- The channel needs Base URL `https://talented.sinicloud.com`; the key field takes any value because the upstream asks for none.
- Price `zidunet_sy-asr`: the upstream reports no usage, so token billing records 0.
