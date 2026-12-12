---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.3]

### Fixed

- HD voice names such as `zh-CN-Xiaoxiao:DragonHDFlashLatestNeural` and `zh-CN-Bo:MAI-Voice-2.1` were rejected as invalid, because the voice-name check did not allow a colon. They are accepted now, and both were verified against the upstream.
