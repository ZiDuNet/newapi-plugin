---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.8.0]

### Added

- A `resolution` usage fact, so one model can price each tier separately. It is reported at submit, cached on the task because the status endpoint does not return it, and reported again when the task settles.
- Per-family usage profiles carrying that tier: Seedance 2.0 with 480p / 720p / 1080p / 4k, Seedance 2.5 with three tiers, and one row each for the MiniMax H3 and H3-2K models, whose tier is fixed by the model id.
- Tiers a model does not list are still reported verbatim, so a price expression can charge its most expensive fallback instead of silently undercharging.

## [1.7.0]

### Changed

- Earlier releases of this line.
