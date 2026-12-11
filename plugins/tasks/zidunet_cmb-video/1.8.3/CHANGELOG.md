---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.8.3]

### Changed

- The native routes declare their own error presenter, the same pattern the built-in plugins use: a failed call answers `{error:{code,message}}`, with the code taken from the status (400/401/402/403/404/413/429 and `api_error` otherwise). Behaviour, models and billing are unchanged.
