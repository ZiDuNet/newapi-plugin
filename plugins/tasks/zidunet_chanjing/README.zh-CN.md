---
translations:
  en: README.md
---
# 蝉镜 AI 创作

通过蝉镜生成视频与图片的任务插件。请求经 Cloudflare Worker 中转，因为蝉镜的 MCP 端点依赖会话头，普通 HTTP 调用带不了。

## 配置

- 安装插件，新增 **任务插件** 渠道（类型 61）。
- 填入蝉镜控制台的 App Id 与 App Secret。插件把它们交给 Worker，由 Worker 维持 MCP 会话。
- `Worker 上游地址` 可以留空：默认就是已部署的 Worker 地址。Worker 换域名时在这里改，渠道无需重装插件即可继续工作。
- 选择要卖的模型，设置分组与价格。

## 模型

插件声明七个模型。之前另有三个（`cj-seedance-2.0-lite-wetoken`、`cj-seedance-2.0-lite-mini`、`cj-seedance-fast-2.0-lite-wetoken`）已移除，原因是线上接口实际提交时提示所选参数的蝉豆价格未配置。

| 模型 | 类型 | 时长 | 宽高比 |
| --- | --- | --- | --- |
| `cj-kling-v3-0-text2video` | 文生视频 | 5–15 秒 | `auto` · 16:9 · 9:16 · 1:1 |
| `cj-kling-v3-0-turbo-text2video` | 文生视频 | 5–15 秒 | `auto` · 16:9 · 9:16 · 1:1 |
| `cj-wan3.0-video` | 文生视频 | 2–30 秒 | `auto` · `adaptive` · 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |
| `cj-minimax-h3-r2v` | 参考生视频 | 5–15 秒 | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 · 21:9 |
| `cj-seedream-4.0` | 文生图 | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |
| `cj-seedream5.0-pro` | 文生图 | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 · 21:9 |
| `cj-wan2.2-t2i` | 文生图 | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |

上表是各模型自己的边界，逐条打线上接口实测得出。超出边界的请求会在本地被拒绝，错误消息里带上模型名和它的区间，不再转发出去等上游报错。

`cj-minimax-h3-r2v` 必须带参考素材：传一个图片 URL，否则会被拒绝。

图片清晰度只接受整数，且每个模型有各自的上限——`cj-seedream-4.0` 接受 2048 或 4096，`cj-seedream5.0-pro` 接受 1024 或 2048，`cj-wan2.2-t2i` 接受 1024、2048 或 4096。超出该模型支持集的值会被收敛到最近的可用档，而不是直接失败。

## 接口

| 接口 | 用途 |
| --- | --- |
| `POST /v1/videos` | 创建视频任务（OpenAI Video） |
| `GET /v1/videos/{task_id}` | 查询视频任务 |
| `GET /v1/videos/{task_id}/content` | 下载结果 |
| `POST /v1/images/generations` | 生成图片（OpenAI Images） |

插件同时声明 `openai_video` 与 `openai_image`，客户端对两类都可以用标准 OpenAI 的写法。

## 计费

- 视频模型上报 `seconds`，按上游计费的时长结算。结算用上游回报的时长，不是请求里写的时长。
- 图片模型上报 `count`。

价格表达式按单位计，例如 `u("seconds") * 0.5` 或 `u("count") * 0.2`。没配价的模型请求会报 `model_price_error`。

## 示例

```bash
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"cj-kling-v3-0-text2video","prompt":"海边日落，镜头缓慢推进","seconds":5,"size":"1280x720"}'

curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

## 说明

- MCP 会话由 Worker 持有，插件不直接访问 MCP 端点。
- 插件读不懂的任务状态按轮询失败上报，而不是进度，任务最终失败并退款，不会无限轮询。
- 如果所有调用同时失败，先查 Worker 再查渠道：Worker 换了地址或丢了路由时，每个模型都会以同样的方式失败。

## 清晰度档位

视频清晰度传的是长边像素数，每个模型接受的档位不同。传了该模型不支持的档位会在本地被拒绝，错误消息里列出可用值。

| 模型 | 接受的清晰度 | 默认 |
| --- | --- | --- |
| `cj-kling-v3-0-text2video` | 720 / 1080 / 1440 / 2160 | 1080 |
| `cj-kling-v3-0-turbo-text2video` | 720 / 1080 / 1440 / 2160 | 1080 |
| `cj-wan3.0-video` | 480 / 720 / 1080 | 1080 |
| `cj-minimax-h3-r2v` | 480 / 768 / 1440 | 1440 |

`clarity` 接受数字、像素名（`720p`、`1080p`）或档位名（`2k` 即 1440，`4k` 即 2160）。
`cj-minimax-h3-r2v` 不提供 1080 与 2160：上游对这两个值回「分辨率配置未同步」，因此不开放。
