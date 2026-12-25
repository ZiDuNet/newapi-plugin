---
translations:
  en: README.md
---
# 秘塔 AI 视频（minimax-meta）

秘塔官方插件，把 `MiniMax-H3`、`happywan`、`seedance-2.0-mini`、`seedance-2.0-fast`、`seedance-2.0`、`seedance-2.5` 接进 New API。所有模型同时提供 `-mt` 后缀别名（例如 `MiniMax-H3-mt`、`seedance-2.5-mt`），调用时转发到同一个上游模型。支持 OpenAI Video（`/v1/videos`）、OpenAI Responses（`/v1/responses`，流式 / 同步 / 后台）和通用任务接口（`/v1/tasks/zidunet_minimax-meta`）。

## 接入

1. 安装插件，新建 Task Plugin 类型渠道，插件选「MiniMax-Meta」，Base URL 留空即用 `https://metaso.cn/api`。
2. 渠道密钥填秘塔 API Key，勾选需要的模型。
3. 按模型配置价格表达式；使用 `-mt` 别名时，需要为别名模型名单独配置价格表达式。

## 模型

| 模型 | 分辨率 | 时长 | 参考素材上限 |
| --- | --- | --- | --- |
| `MiniMax-H3` | 480p / 768P / 1080p / 2K（2K 最长 15 秒） | 4–30 秒 | 图 9 / 视频 3 / 音频 3 |
| `happywan` | 480p / 720p / 1080p | 2–45 秒 | 图 50 / 视频 10 / 音频 10 |
| `seedance-2.0-mini` / `seedance-2.0-fast` | 480p / 720p | 4–15 秒 | 图 9 / 视频 3 / 音频 3 |
| `seedance-2.0` | 480p / 720p / 1080p / 4k | 4–15 秒 | 图 9 / 视频 3 / 音频 3 |
| `seedance-2.5` | 480p / 720p / 1080p | 4–30 秒 | 图 30 / 视频 10 / 音频 10 |

## 用量字段与定价

- `MiniMax-H3`：`seconds`（输出秒数）、`resolution`、`input_video_seconds`（参考视频秒数）、`image_count_after_free`（超过前 5 张的图片数）。
- 其他模型：`seconds`、`resolution`、`video_input`（`none` / `video`）、`input_video_seconds`、`input_image_count`。

价格表达式示例：`u("resolution") == "2K" ? tier("2K", u("seconds") * 单价 + u("input_video_seconds") * 单价 + u("image_count_after_free") * 图片单价) : ...`

## 行为说明

插件识别不了的任务状态会按轮询失败上报，而不是当作"仍在排队"，所以卡住的任务会在网关重试上限后失败并退款，不会一直轮询数天。被主动取消的任务会说明是取消，而不是上游错误。
