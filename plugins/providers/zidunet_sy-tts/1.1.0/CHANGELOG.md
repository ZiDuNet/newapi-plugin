---
changelogVersion: 1
plugin: "zidunet_sy-tts"
version: "1.1.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.1.0

### Added

- Voice cloning on `POST /v1/audio/translations`: the reference WAV arrives as the multipart part `file`, the text to read as `prompt`. The plugin uploads the reference to `/ajax/voice_clone/upload` and issues the synthesis to `/ajax/voice_clone` as a `next` request, so one client call stays one vendor invocation and one billing unit.
- Seven voices the demo centre has but the plugin refused before: `nan-xm-f`, `nan-xm-m`, `nan-xm-k`, `nan-jj-f`, `nan-jj-m`, `nan-zz`, `nan-tw`. 17 voices in total.
- `voice` accepts the vendor's raw `lanid-spkid` pair, validated against the table so a typo still fails loudly.

### Changed

- README and DEVELOPMENT list the full voice table and the clone contract; billing is documented as per call.

### Migration

- No channel change: base URL, model name and `POST /v1/audio/speech` behave as in 1.0.0.
- The clone route is new, so a token that could only reach `sy-tts` keeps working untouched.
- Price this model per call. A ratio-based price still runs, but the audio token figure is derived from duration and does not match per-call upstream cost.
