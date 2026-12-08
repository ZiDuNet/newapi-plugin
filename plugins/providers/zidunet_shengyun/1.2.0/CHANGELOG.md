---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.2.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.2.0

### Added

- `sy-denoise` on `POST /v1/audio/translations`: upload audio, get noise-reduced 16 kHz mono WAV. Takes wav, mp3, flac, m4a, aac, ogg, opus, amr; the vendor stores the result and the plugin fetches it in the same request, so one client call is one charge.

### Notes

- Replaces `zidunet_sy-tts`, `zidunet_sy-asr` and `zidunet_sy-transcribe`. The three remain installable; a channel built on them keeps working, but new deployments should use this one.
