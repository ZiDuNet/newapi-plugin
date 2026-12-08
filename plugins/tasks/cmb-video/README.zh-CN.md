---
locale: zh-CN
---
# CMB Video

通过 CMB（CUMOB）生成视频，支持纯文字提示，也支持参考图片、视频与音频。共 12 个模型：Seedance 2.0、Seedance 2.5 与 MiniMax H3。

## 渠道设置

- 渠道类型选 **任务插件 (61)**。本插件不声明其它渠道类型。
- 密钥填 CMB 的 API Key。API 地址留空时使用 `https://api.cumob.com`。
- 如果要用另一台 New API 网关做上游，保持任务插件类型，并把插件的上游类型设为 New API；那台网关同样需要安装本插件。

## 模型与接口

| 接口 | 作用 | 适用模型 |
| --- | --- | --- |
| `POST /v1/videos` | 根据提示词创建视频任务。参考图片、视频、音频放在 JSON 体里；也接受带 `input_reference` 或 `image` 的 multipart 请求。 | 下列全部 |
| `GET /v1/videos/{id}` | 读取任务：`queued`、`in_progress`、`completed`、`failed`，附带 `progress`、`video_url`、`duration`。 | 下列全部 |
| `GET /v1/videos/{id}/content` | 流式下载成片 MP4。 | 下列全部 |

模型名统一带 `cmb-` 前缀，避免与其它插件的同名模型冲突：

- Seedance 2.0 系 —— `cmb-seedance-2.0`、`cmb-seedance-2.0-mini`、`cmb-seedance-2.0-fast`，以及这三个的 `-enterprise` 版本。
- Seedance 2.5 系 —— `cmb-seedance-2.5`、`cmb-seedance-2.5-enterprise`。
- MiniMax H3 系 —— `cmb-minimax-h3`、`cmb-minimax-h3-enterprise`、`cmb-minimax-h3-2k`、`cmb-minimax-h3-2k-enterprise`。

客户端始终调用声明名，插件在转发前翻译成 CMB 自己的模型 id，前缀不会传到上游。

## 模型与定价配置

任务插件渠道的模型在模型列表和定价页里会被归类为 `openai`。要让视频模型出现在视频分类下，把模型的 `endpoints` 字段写成对象而不是数组：

```json
{"openai-video": "/v1/videos", "openai": "/v1/chat/completions"}
```

写成数组（如 `["openai-video"]`）能通过校验，但定价视图会跳过，视频分类仍然是空的。

## 计费

价格字段是「视频时长单价」，按成片秒数收费。

- 提交时按请求的时长预扣，任务结束时按 CMB 回报的真实时长结算。
- Seedance 2.0 默认 5 秒，Seedance 2.5 与 MiniMax H3 默认 10 秒。不传时长就按默认值收费。
- Seedance 2.0 还接受 `-1`，表示由模型自选长度。此时按回报时长计费，费用无法事先预估。
- 任务失败会释放预扣。

## 示例

```bash
curl https://your-gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model": "cmb-minimax-h3", "prompt": "雨夜街道上一只纸船顺水漂流", "seconds": 5, "aspect_ratio": "16:9"}'
```

用返回的 `id` 轮询任务，再下载成片：

```bash
curl https://your-gateway.example.com/v1/videos/{task_id} \
  -H "Authorization: Bearer sk-..."

curl -o video.mp4 https://your-gateway.example.com/v1/videos/{task_id}/content \
  -H "Authorization: Bearer sk-..."
```

## 限制

- Seedance 2.0 系生成 4 到 15 秒、Seedance 2.5 生成 4 到 30 秒、MiniMax H3 生成 4 到 15 秒。其它整数会在到达上游之前被拒，不会被静默截断。
- 宽高比为 `16:9`、`9:16`、`1:1`、`2:3`、`3:2`，MiniMax H3 另支持 `21:9`。传 `WIDTHxHEIGHT` 形式的 `size` 会自动选最接近的比例。
- 参考素材：Seedance 2.0 与 MiniMax H3 最多 9 张图片、3 段视频（单段 15 秒）、3 段音频；Seedance 2.5 三类合计最多 50 个。
- `first_frame` 与 `last_frame` 仅 MiniMax H3 支持，且不能与 `images` 同时出现 —— 有图片时 CMB 会丢弃首尾帧，所以插件直接拒绝这种有歧义的请求，而不是丢掉一个输入。
- MiniMax H3 的成片尺寸由模型 id 决定：`cmb-minimax-h3`、`cmb-minimax-h3-enterprise` 为 768p，`-2k` 系列为 2K。该家族忽略 `resolution`。
- `hd` 会作为 CMB 的 1080p 开关原样透传，高清输出不再需要另选模型 id。模型是否真正采纳由上游决定；MiniMax H3 的成片尺寸本来就由模型 id 决定。
- `first_frame` 与 `last_frame` 同时接受单元素数组，与 CMB 文档给出的示例一致；元素多于一个的数组会被拒绝，不会拼成上游无法识别的逗号串。
- `generate_audio` 对所有模型原样透传。MiniMax H3 本身就会生成音轨；上游若不使用该字段，会用自己的错误响应说明。
- 没有 webhook 或推送通道。`webhook` 会被丢弃，`async` 由网关接管，请轮询 `GET /v1/videos/{id}`。
