---
translations:
  en: "README.md"
---
# 蝉镜 AI 创作

把蝉镜的视频与图片创作能力接进 New API，一个 Task Plugin 同时提供两类能力。
上游不是蝉镜 MCP 本身，而是自建的 Cloudflare Worker：MCP 需要先 `initialize` 拿会话，
插件钩子只能发一个请求，握手由 Worker 维持。

## 安装之前

蝉镜不能直连，必须经过 Worker。

1. 把 `worker/index.js` 部署到 Cloudflare Workers（见仓库里的部署说明）。
2. 验活：`GET {worker}/health` 应返回 `{"ok":true}`。
3. 记下域名，它就是渠道的 Base URL。

没有自己的 Worker，插件没有可调用的上游。

## 渠道配置

| 项 | 值 |
|---|---|
| 渠道类型 | Task Plugin（`61`） |
| Base URL | 你的 Worker 域名，如 `https://chanjing-proxy.example.workers.dev` |
| 密钥 | Worker 的 `WORKER_TOKEN` |
| 渠道配置 | 可选 `base_url`，Worker 换域名时在这里改 |

然后添加要卖的模型、授权给客户使用的令牌、逐个定价。

每个模型都要设 `endpoints` 字段，否则模型广场和价格页会把它们全归到对话分类：

```json
{"openai-video": "/v1/videos"}                 // 7 个视频模型
{"openai-image": "/v1/images/generations"}     // 3 个图片模型
```

必须写成对象；数组形式能通过校验，但价格页会跳过。

## 模型

| 模型 | 类型 |
|---|---|
| `tx_kling-v3-0-text2video` | 视频 |
| `tx_kling-v3-0-turbo-text2video` | 视频 |
| `wan3.0-video` | 视频 |
| `minmax-h3-r2v` | 视频，支持参考图与参考视频 |
| `seedance-2.0-lite-wetoken` | 视频 |
| `seedance-2.0-lite-mini` | 视频 |
| `seedance-fast-2.0-lite-wetoken` | 视频 |
| `doubao-seedream-4.0` | 图片 |
| `doubao-seedream5.0-pro` | 图片 |
| `wan2.2-t2i` | 图片 |

三个 `seedance` 型号在蝉镜上查不到报价，上架前先实测一次。

## 调用方式

任务入口：`POST /v1/tasks/zidunet_chanjing`，之后用标准任务接口查状态、取产物。

OpenAI 风格入口：视频模型走 `POST /v1/videos`，图片模型走 `POST /v1/images/generations`。

## 请求参数

| 参数 | 适用 | 说明 |
|---|---|---|
| `prompt` | 全部 | 必填；也接受 `ref_prompt` 别名 |
| `seconds` / `duration` | 视频 | 1 到 60，默认 5。超出范围直接拒绝，不会被截短 |
| `aspect_ratio` | 全部 | `16:9` `9:16` `1:1` `4:3` `3:4` `21:9`；视频默认 `16:9`，图片默认 `1:1` |
| `size` | 全部 | `宽x高`，按最接近的比例换算 |
| `clarity` | 视频 | 只能是 `1080p`。不传则由上游按默认出片 |
| `quality_mode` | 视频 | 原样透传 |
| `start_frame` / `end_frame` | 视频 | 图生视频的首尾帧 |
| `image` / `input_reference` | 全部 | 单个 URL 或数组；参考类模型会转成 `ref_img_url` |
| `videos` / `ref_videos` | 视频 | 转成 `ref_resources: [{url}]` |
| `n` | 图片 | 1 到 4，默认 1 |

## 限制

- 视频清晰度只有 `1080p` 一档，其它取值在本地就被拒，不会上送换回一句“参数无效”。
- 图片清晰度是像素档：`1024`、`2048`、`4096`，每个模型有各自上限，请求超过上限会降到上限。
- 宽高比只支持上表六种；不支持的 `size` 会被提示改用 `aspect_ratio`。
- 单次图片最多 4 张。

## 计费

- 视频：上报一个 `seconds` 用量，按秒定价。
- 图片：上报一个 `count` 用量，按张定价。

提交时报的是预扣，任务完成后按上游回报的真实时长与实际出图张数结算。

## 产物

任务成功后，视频返回一个 `video` 产物，图片每张一个 `image-N` 产物，统一从任务内容接口取回。
