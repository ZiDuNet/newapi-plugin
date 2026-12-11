---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.0]

### Changed

- **Breaking**: every model name carries an `mt-` prefix: `mt-minimax-h3`, `mt-happywan`, `mt-seedance-2.0-mini`, `mt-seedance-2.0-fast`, `mt-seedance-2.0`, `mt-seedance-2.5`. The old unprefixed names are gone, so tokens and channel model lists must be updated.
- The prefix keeps this plugin from colliding with another vendor that later ships a model of the same name: model names are global in New API and a clash fails routing generation.
- The upstream still receives its own spelling; the mapping lives in the plugin, and a request that already carries the vendor spelling still resolves.

## [1.0.4]

### Added

- A channel setting for Context IR, defaulting to off.
