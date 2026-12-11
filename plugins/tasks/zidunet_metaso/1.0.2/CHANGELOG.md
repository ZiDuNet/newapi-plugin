---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.2]

### Fixed

- `input_images` and `input_video_seconds` are always reported, as `0` when the vendor leaves them out. `task.usage.input_image_count` is optional upstream, and a price expression that multiplies a missing fact fails outright with `invalid operation: <nil> * number`, which leaves the task unsettled. A zero is inert for any expression and keeps `u("input_images") * price` safe.
- `seconds` falls back to the submitted duration and then to `0`, so the field is always present as well.

## [1.0.1]

### Changed

- Each model now carries its own usage profile, so the pricing page lists only the resolution tiers that model actually renders. `MiniMax-H3` shows five rows (480p, 512p, 768P, 1080p, 2K) instead of the union of every model, which also carried 720p and 4k that H3 never produces.
- All four usage fields (`seconds`, `resolution`, `input_images`, `input_video_seconds`) are declared in every profile, because a profile replaces the default schema and a price saved against a missing field would fail with `model_price_error`.

## [1.0.0]

### Added

- Metaso video generation on its own MiniMax-compatible v2 endpoints, six models, per-second billing facts, native routes under `/metaso` and the OpenAI video protocol.

### Fixed

- `processing` maps to a running task; the resolution tier is cached from the submission; resolution spellings follow the vendor; `2K` is held to 15 seconds.
