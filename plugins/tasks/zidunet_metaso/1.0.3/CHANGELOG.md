---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.3]

### Added

- `context_ir_enabled` is forwarded to the vendor, so a caller can switch the H3 prompt-enhancement pass off per task with `false`. It costs a flat 8.74 credits per request, independent of duration, resolution and image count, and it used to be dropped by the plugin: the field fell back to the vendor console's global switch, which then charged every task. Accepted as a top-level field or under `metadata`; a non-boolean value is ignored instead of being forwarded as truthy.
- `generate_tail_frame` is forwarded the same way, for callers that want the tail frame extracted after the task completes.

## [1.0.2]

### Fixed

- `input_images` and `input_video_seconds` are always reported, as `0` when the vendor leaves them out, so a price expression that multiplies them can never fail with nil arithmetic.

## [1.0.1]

### Changed

- Each model carries its own usage profile, so the pricing page lists only the tiers that model renders.

## [1.0.0]

### Added

- Metaso video generation on its own MiniMax-compatible v2 endpoints, six models, per-second billing facts, native routes and the OpenAI video protocol.
