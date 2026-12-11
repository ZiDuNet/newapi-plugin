---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.8.2]

### Changed

- Seedance 2.0 accepts up to 20 seconds. The vendor publishes no range for this family; 16 seconds was verified end to end on 2026-12-12, so the plugin no longer refuses a length the vendor accepts.
- The MiniMax H3 floor stays at 4 seconds, now recorded as verified rather than inferred: the vendor page says 10-15, a 4 second job completed.
