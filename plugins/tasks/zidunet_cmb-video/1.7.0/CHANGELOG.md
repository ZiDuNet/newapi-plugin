---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.7.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.7.0]

### Changed

- The key is now `zidunet_cmb-video` so it carries the GitHub account prefix the marketplace expects. A channel built on the old `cmb-video` key must be recreated with the same models and settings.

### Added

- `hd` is forwarded to CMB as its 1080p switch, so a client can ask for a high-definition render without moving to the `-2k` model ids.
- `first_frame` and `last_frame` accept a one-element array as well as a plain URL, matching the example CMB publishes for those fields.

### Fixed

- A `first_frame` or `last_frame` array holding more than one URL is refused instead of being stringified into a comma-joined value the vendor rejects.
