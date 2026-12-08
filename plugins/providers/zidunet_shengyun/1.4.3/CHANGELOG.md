---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.4.3

### Fixed

- Denoise now waits 1.5 s before fetching the result. Measured against the live service: an immediate GET answers 404 with a 63-byte body, the same path 1 s later answers 200 with the WAV. The previous 0 ms delay guaranteed the 404.
