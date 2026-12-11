---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- Metaso video generation on its own MiniMax-compatible v2 endpoints: `POST /v2/video_generation` to submit and `GET /v2/query/video_generation/{taskId}` to poll, with the base URL defaulting to `https://metaso.cn/api/minimax`.
- Six models with their own resolution set and duration range: `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0`, `seedance-2.5`.
- Per-second billing facts: `seconds`, `resolution`, `input_images` and `input_video_seconds`, so a price can be written as seconds times the resolution tier.
- Text, first and last frame, reference image, reference video and reference audio inputs, with the vendor's per-model material limits enforced before the request leaves the gateway.
- A native route pair under `/metaso` so callers can send Metaso's own body verbatim, plus the OpenAI video protocol for `/v1/videos`.

### Fixed

- The vendor's `processing` status maps to a running task. Without it a task would fall through to an unknown status and be failed while the vendor was still rendering.
- The resolution tier is cached from the submission, because the query response carries no `resolution` field. It used to be read from the query reply, so every settlement fell back to one tier.
- Resolution spellings follow the vendor exactly: `768P` and `2K` are upper case, `4k` is lower case. Case-insensitive input is accepted and normalised before sending.
- `2K` on `MiniMax-H3` is held to 15 seconds while the same model runs 30 seconds at other tiers.
