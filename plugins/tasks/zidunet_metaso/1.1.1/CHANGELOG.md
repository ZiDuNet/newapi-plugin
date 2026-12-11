---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.1]

### Added

- Native routes are also served at `/mt/v2/video_generation` and `/mt/v2/query/video_generation/{task_id}`, so client-facing paths no longer carry the vendor name. The old `/metaso/v2/...` paths keep working as aliases; nothing breaks.

### Changed

- Behaviour, models and billing are unchanged.
