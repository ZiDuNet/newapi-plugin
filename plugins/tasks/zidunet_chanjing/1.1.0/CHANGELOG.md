---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.1.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.0]

### Changed

- **Breaking**: every model carries a `cj-` prefix, and the misspelled `minmax-h3-r2v` is now `cj-minimax-h3-r2v`. Old names are gone, so tokens and channel model lists must be updated.
- Image models lose their vendor spelling too: `cj-seedream-4.0`, `cj-seedream5.0-pro`, `cj-wan2.2-t2i`.
- The Worker still receives the vendor's own model code; the mapping stays inside the plugin, and a request that already carries the vendor spelling still resolves.
