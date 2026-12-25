---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.2.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.2.0]

### Added

- Video models now report an output clarity tier alongside the seconds, so 720p and 4K can carry different prices. Before this, every video was billed on seconds alone and a 4K job cost the same as a 720p one.
- Clarity is validated per model. Each family accepts a different set — Kling 720/1080/1440/2160, Wan 3.0 480/720/1080, MiniMax H3 r2v 480/768/1440 — and a tier outside the model's set is refused with the accepted values in the message. `clarity` accepts a number, `720p` / `1080p`, or `2k` / `4k`.
- A request that omits clarity now gets the model's default tier recorded for settlement, instead of leaving the billed tier undetermined.

### Migration

- Set a price for each resolution tier on every video model. The usage schema gained a `resolution` field, so any price expression saved for these models that does not account for it will fail with `model_price_error`. Video models without a per-tier price cannot be ordered.

### Fixed

- Video clarity was sent as the string `"1080p"`, which the vendor rejects with "invalid parameter" — every video request that named a clarity failed, and one that omitted it silently produced whatever the vendor defaults to. Clarity is the long-edge pixel count and goes out as a number.
- Only 1080p was accepted locally and every other tier was refused, so 720p, 2K and 4K could not be ordered at all.
