---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.5"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.4.5

### Fixed

- `sy-transcribe-result` now POSTs with `task_id` in a form body, the same shape the synchronous transcription poll uses. A POST with no body was refused by the host, and the vendor answers 405 to GET.
