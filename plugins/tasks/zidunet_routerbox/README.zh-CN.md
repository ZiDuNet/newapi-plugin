---
translations:
  en: README.md
---
# 算力魔方视频

通过算力魔方（RouterBox）生成视频的任务插件，对外走标准 OpenAI Video 接口。

## 配置

- 安装插件，新增 **任务插件** 渠道（类型 61）。
- `Base URL` 可以留空：插件默认 `https://api.routerbox.cc`，留空时会在建渠道那一刻复制到渠道上。
- 填入算力魔方的 API Key。该 Key 需要有 `视频` 分组权限和足够余额。
- 选择要卖的模型，设置分组与价格。

## 模型

插件声明 20 个模型。下表数值是该模型自己的边界，取自算力魔方视频文档；超出范围的请求会在本地被拒绝，错误消息里给出可用取值。

**按条计费**——一条一个价，时长不影响金额。

| 模型 | 时长 | 分辨率 | 素材上限 |
| --- | --- | --- | --- |
| `seedance2.6-flash-d-fixed` | 4–30 秒 | 480p / 720p | 10 图 / 5 视 / 5 音 |
| `happywan-40s` | 4–40 秒 | 480p | 50 / 10 / 10 |
| `happywan-20s` | 4–20 秒 | 720p | 50 / 10 / 10 |
| `seedance2.5-full-ci-j` | 5–30 秒 | 720p / 1080p / 2k / 4k | 30 / 10 / 10 |
| `seedance2.5-flash-ci-j` | 5–30 秒 | 720p | 10 / 5 / 5 |
| `seedance2.5-flash-jw` | 4–30 秒 | 1080p | 10 / 5 / 5 |
| `seedance2.0-fast-ci-j` | 4–15 秒 | 720p | 9 / — / — |
| `seedance2.0-fast-720p-933tr` | 4–15 秒 | 720p | 9 / 3 / 3 |
| `seedance2.0-fast-cn` | 5–15 秒 | 720p | 9 / — / — |
| `seedance2.0-fast-cn1` | 5–15 秒 | 720p | 9 / — / — |

**按秒计费**——时长就是计费乘数。

| 模型 | 时长 | 分辨率 | 宽高比 |
| --- | --- | --- | --- |
| `seedance2.6-flash-d` | 4–30 秒 | 480p / 720p / 1080p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `magi-2` | 4–30 秒 | 480p / 720p / 1080p | 16:9 · 9:16 · 1:1 |
| `happywan-seconds` | 4–45 秒 | 480p / 720p / 1080p | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 · adaptive |
| `seedance2.5-d` | 4–30 秒 | 480p / 720p / 1080p / 4k | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 · 21:9 |
| `seedance2.5-flash-d` | 4–30 秒 | 720p / 480p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance2.0-d` | 4–15 秒 | 480p / 720p / 1080p / 4k | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 · 21:9 · Auto |
| `seedance2.0-fast-d` | 5–15 秒 | 480p / 720p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance2.0-mini-d` | 5–15 秒 | 480p / 720p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance-2.5` | 4–30 秒 | 480p / 720p / 1080p | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 · adaptive |
| `pixverse-v7` | 4–60 秒 | 480p / 720p / 1080p / 2k | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 |

## 计费

插件只报事实、不算钱，所以每个模型都要你自己定价。算力魔方对两种计费方式定价不同，插件照此上报：

- **按秒模型**上报 `seconds` 与 `resolution`。720p 和 1080p 带参考视频时比纯文生贵，所以带参考视频的请求把秒数记在 `reference_seconds`，`seconds` 记 0。在同一档分辨率行里给两个字段分别填价：`seconds` 填普通价、`reference_seconds` 填带参考视频的高价。两者互斥，不会重复计费。
- **按条模型**上报固定为 1 的 `jobs` 与分辨率档位。一条一个价。

价格表达式按单位计，例如 `u("seconds") * 0.16 + u("reference_seconds") * 0.20`。没配价的模型请求会报 `model_price_error`。

## 示例

```bash
# 提交
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"seedance2.6-flash-d","prompt":"清晨的海边，镜头缓慢向前推进","seconds":5,"size":"1280x720"}'

# 轮询
curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"

# 下载
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

`size` 可以传像素（`1280x720`）或档位（`720p` / `1080p` / `2k` / `4k`），插件会翻译成算力魔方要的 `ratio` 与 `resolution`。

## 说明

- `-d` 系列带参考素材时，prompt 里必须写出 `@图片1` / `@视频1` / `@音频1` 标记。这类请求会在本地被拒，因为算力魔方返回的错误不会指明缺的是标记。
- `happywan-seconds`、`seedance-2.5` 与 `pixverse-v7` 固定生成音轨，传 `enable_audio: false` 会被拒。`happywan-40s` 与 `happywan-20s` 完全不接受该字段。
- `seedance2.0-fast-ci-j`、`seedance2.0-fast-cn`、`seedance2.0-fast-cn1` 只接受图片，不接受视频或音频参考。
- `pixverse-v7` 只接受首帧，不接受尾帧。
- 插件读不懂的任务状态按轮询失败上报，任务最终失败并退款，不会一直轮询到网关超时。
