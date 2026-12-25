---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.2.3] - 2026-12-26

### 新增

- 秘塔官方 New API 任务插件。通过 OpenAI Video 与 OpenAI Responses 协议提供 `MiniMax-H3`、`happywan`、`seedance-2.0-mini`、`seedance-2.0-fast`、`seedance-2.0` 和 `seedance-2.5`，支持 Responses 的流式、同步与后台模式。
- 接受文本、图片、视频和音频参考素材、上传文件，以及像素尺寸或档位分辨率，并在本地校验各模型的时长、分辨率、素材数量与首尾帧规则。
- 上报计费用量事实：`MiniMax-H3` 为 `seconds`、`resolution`、`input_video_seconds` 和 `image_count_after_free`；其他模型使用各自档位的 `video_input` 与 `input_image_count`。
- 在模型允许的范围内支持 `context_ir_enabled`、`generate_audio`、`generate_tail_frame`、`aigc_watermark`、`billing_policy`、`model_parameters` 和 `callback_url`。

[1.2.3]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/minimax-meta/1.2.3/plugin.js
