---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.2]

### Fixed

- Declare `models: ["sy-asr"]` in `meta` as well. A provider-only plugin may omit it, but then `GET /api/task_plugin_options` serialises `models` as `null`,
  and the console's channel pages read `plugin.models.length`, so the whole page failed with a TypeError as soon as the plugin was listed.

### Added

- First release under the community key `zidunet_sy-asr`. `POST /v1/audio/transcriptions` returns a Mandarin transcript of an uploaded WAV file through the Shengyun (TalentedSoft) service, as `json` (`{"text": "..."}`) or `text`.
- Uploads that are not WAV are refused before the call: the service decodes WAV only and answers other formats with an unhelpful `Server error.`
- `response_format=verbose_json`, `srt` and `vtt` are refused, because this endpoint returns no timings.

### Migration

- The plugin was published once as `sy-asr`. Install `zidunet_sy-asr` instead and point the channel at it: a key is a plugin identity, so the old plugin, its channel and its prices do not carry over.
- The channel needs Base URL `https://talented.sinicloud.com`; the key field takes any value because the upstream asks for none.
- Price `zidunet_sy-asr`: the upstream reports no usage, so token billing records 0.
