---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.2]

### Fixed

- Native query routes now declare their own error presenter, so a failed query returns `{error:{code,message}}` with the host's status instead of the host default body. The two lint warnings are gone.

### Changed

- Behaviour, models and billing are unchanged.
