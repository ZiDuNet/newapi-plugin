---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.0.0

### Added

- One channel for the whole Shengyun service: `sy-tts`, `sy-tts-clone`, `sy-asr`, `sy-asr-zh-en-yue`, `sy-asr-multilingual`, `sy-transcribe`, each on its own model name.
- Four routes share `/v1/audio/transcriptions`; the model name decides the upstream endpoint.
- 17 fixed voices across Mandarin, Southern Min (Xiamen, Jinjiang, Zhangzhou, Taiwan), Taiwan Mandarin and English, plus `language` group defaults.
- Cloning from a reference WAV, two vendor calls behind one client request.
- 119-language table with alias matching and `language=auto` detection.

### Notes

- Replaces `zidunet_sy-tts`, `zidunet_sy-asr` and `zidunet_sy-transcribe`. The three remain installable; a channel built on them keeps working, but new deployments should use this one.
