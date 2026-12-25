---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.2.3] - 2026-12-26

### Added

- Official Metaso task plugin for New API. It serves `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0` and `seedance-2.5` through the OpenAI Video and OpenAI Responses protocols, including streamed, synchronous and background Responses modes.
- Accepts text, image, video and audio reference content, uploaded files and pixel or tier resolution values, with local validation of per-model duration, resolution, reference count and first/last frame rules.
- Reports billable usage facts for pricing: `seconds`, `resolution`, `input_video_seconds` and `image_count_after_free` for `MiniMax-H3`; other models use a per-model usage profile with `video_input` and `input_image_count`.
- Supports `context_ir_enabled`, `generate_audio`, `generate_tail_frame`, `aigc_watermark`, `billing_policy`, `model_parameters` and `callback_url` where the selected model allows them.

[1.2.3]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/minimax-meta/1.2.3/plugin.js
