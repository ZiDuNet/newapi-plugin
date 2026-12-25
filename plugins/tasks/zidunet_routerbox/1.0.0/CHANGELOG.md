---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- Initial release. Generates video through RouterBox and serves it on the standard OpenAI Video endpoints: submit, poll, then download the finished file.
- Twenty video models are declared. The Seedance, HappyWan, MAGI-2 and PixVerse families are all covered, each with its own duration range, resolution tiers and aspect ratios. A request outside a model's range is refused locally with the accepted values in the message, instead of being forwarded to an upstream error.
- Two billing shapes are reported separately, because RouterBox prices them differently. Per-second models report `seconds` and `resolution`; on 720p and 1080p a reference video costs more, so the seconds are reported in `reference_seconds` instead of `seconds`, which lets the two rates be priced on separate rows. Per-job models report `jobs` fixed at one and the resolution tier.

### Notes

- `-d` models require an `@图片1` / `@视频1` / `@音频1` reference in the prompt whenever media is attached. A request that attaches media without a reference marker is refused locally, since the upstream answers with an error that does not name the missing marker.
- `happywan-seconds`, `seedance-2.5` and `pixverse-v7` always generate audio and reject `enable_audio: false`; the two HappyWan per-job models do not accept the field at all.
