---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.1"
locale: "zh-CN"
---
# 更新记录

## [1.0.1]

### 变更

- 每个模型带自己的用量档位，定价页只列它真正会输出的分辨率行。`MiniMax-H3` 现在只有五行（480p、512p、768P、1080p、2K），不再混进 H3 根本不会输出的 720p 和 4k。
- 每份档位都声明全部四个用量字段（`seconds`、`resolution`、`input_images`、`input_video_seconds`）。档位会替换默认 schema，少一个字段就会让已存的价格表达式报 `model_price_error`。

## [1.0.0]

### 新增

- 接入秘塔的视频生成，走它自己的 MiniMax 兼容 v2 接口：`POST /v2/video_generation` 提交，`GET /v2/query/video_generation/{taskId}` 轮询，Base URL 默认 `https://metaso.cn/api/minimax`。
- 六个模型各自的分辨率档与时长区间：`MiniMax-H3`、`happywan`、`seedance-2.0-mini`、`seedance-2.0-fast`、`seedance-2.0`、`seedance-2.5`。
- 按秒计价的事实字段：`seconds`、`resolution`、`input_images`、`input_video_seconds`，价格可以写成「秒数 × 分辨率档位」。
- 支持文本、首尾帧、参考图、参考视频、参考音频；上游各模型的素材上限在请求离开网关前就校验掉。
- `/metaso` 下的原生路由，可以直接发秘塔自己的请求体；同时声明 OpenAI Video 协议，支持 `/v1/videos`。

### 修正

- 上游的 `processing` 状态映射为进行中。少了这一条，任务会落到未知状态，在厂商还在渲染时就被判失败。
- 分辨率档位改为提交时缓存。查询响应里没有 `resolution` 字段，原来从查询结果读，等于所有结算都落到同一档。
- 分辨率写法完全照抄上游：`768P` 和 `2K` 是大写，`4k` 是小写。客户端传小写也接受，发出去前统一成规范写法。
- `MiniMax-H3` 的 `2K` 限制在 15 秒，同模型其它档位可以到 30 秒。
