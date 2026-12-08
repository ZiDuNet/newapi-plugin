---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- First release. `POST /v1/audio/speech` reads text aloud through the Shengyun (TalentedSoft) service and answers 16 kHz mono WAV.
- Ten voices: seven Mandarin ones plus Taiwan Mandarin and English (US and UK). Dialects are out of scope.
- `speed` (0.2–5) and `volume` (0–1.5) are checked against the upstream ranges; `response_format` accepts `wav` and `wave` only.
- Text length is refused locally: past 1000 characters, or a URL past 7000 characters once encoded, is an error rather than the vendor's 414.
- `meta` declares `models: ["sy-tts"]` so the host never serialises `models` as `null`, which used to break the console's channel pages.

### Migration

- Set the channel Base URL to `https://talented.sinicloud.com`; the key can be any value, the upstream asks for none.
- The upstream reports no usage, so token billing records 0. Price per call or per character instead.
