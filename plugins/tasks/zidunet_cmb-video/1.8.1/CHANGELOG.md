---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.8.1]

### Fixed

- `duration: -1` no longer turns into a negative billing fact. The vendor bills the produced length but its status endpoint never reports that length, so an auto-length task could not be settled; it is now refused with a clear message instead of reserving `-1` seconds.
- The billing fact is guarded: a reservation that is not a positive number raises instead of silently settling for nothing.
- The header comment no longer claims the status endpoint returns a duration.

## [1.8.0]

### Added

- A `resolution` usage fact with per-family tiers.
