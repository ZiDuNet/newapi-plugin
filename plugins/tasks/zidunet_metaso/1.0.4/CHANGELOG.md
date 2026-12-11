---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.4"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.4]

### Added

- A channel setting for Context IR, next to the API key on the channel page: follow the vendor console, always on, or always off, defaulting to always off. It removes the flat 8.74 credits per request without touching the vendor console, and every task of that channel obeys it.
- Precedence is request body, then channel setting, then the vendor console, so a caller can still opt in on a single task by sending `context_ir_enabled: true`.

## [1.0.3]

### Added

- `context_ir_enabled` and `generate_tail_frame` are forwarded to the vendor per request.

## [1.0.2]

### Fixed

- Numeric usage facts are always reported, as `0` when absent, so price expressions never fail with nil arithmetic.

## [1.0.1]

### Changed

- Each model carries its own usage profile, so the pricing page lists only that model's tiers.

## [1.0.0]

### Added

- Metaso video generation on its own MiniMax-compatible v2 endpoints, six models, per-second billing, native routes and the OpenAI video protocol.
