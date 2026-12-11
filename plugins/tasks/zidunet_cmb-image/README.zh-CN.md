---
translations:
  zh-CN: README.zh-CN.md
---
# CUMOB 图像

通过 CUMOB 按提示词生成图片，也可以用公网参考图做风格改造。共十八个模型：`gpt-image-2` 到 `gpt-image-2.6` 全系，以及四个 Gemini 图像模型。

## 渠道配置

- 渠道类型选 **Task Plugin（61）**，本插件不声明其他渠道类型。
- 渠道 Key 填 CUMOB 的 API Key。接口地址留空即使用 `https://api.cumob.com`。
- 渠道的模型栏只填你要卖的模型，不要点「填入相关模型」——那会把全部声明模型灌进来，没上架的模型对客户就是不可用。

## 接口

| 接口 | 作用 | 适用模型 |
| --- | --- | --- |
| `POST /v1/images/generations` | 按提示词生成 1–3 张图，或对参考图做改造 | 全部 |
| `POST /v1/tasks/zidunet_cmb-image` | 同一件事的任务入口，适合自己轮询的客户端 | 全部 |
| `GET /v1/tasks/{id}` | 查任务：`QUEUED`、`IN_PROGRESS`、`SUCCESS`、`FAILURE` | 全部 |
| `GET /v1/tasks/{id}/artifacts/image-0/content` | 取图，后续图片用 `image-1`、`image-2` | 全部 |

对外模型带 `cmb-` 前缀，避免与其他插件的同名模型冲突：

- `gpt-image` 系 —— `cmb-gpt-image-2`、`cmb-gpt-image-2.5`、`cmb-gpt-image-2.6`，以及各自的 `-lite`、`-pro`、`-vip`、`-flare-vip`、`-sunburst-vip` 变体。
- Gemini 系 —— `cmb-gemini-3-pro-image-preview`、`cmb-gemini-3.1-flash-image-preview`、`cmb-gemini-2.5-flash-image-fast`、`cmb-gemini-nano-banana-2.1`。

客户端始终调用对外名，插件转发前会剥掉前缀，上游看不到 `cmb-`。

## 请求字段

| 字段 | 含义 |
| --- | --- |
| `prompt` | 必填，支持中文与长提示词 |
| `n` | 张数，1–3。上游一次最多稳定给三张，传更大值直接报错，不会静默少给 |
| `size` | 如 `1024x1024`，只用来推算比例，不会按像素出图 |
| `aspect_ratio` | `1:1`、`16:9`、`9:16`、`4:3`、`3:4`、`3:2`、`2:3`、`21:9`，优先级高于 `size` |
| `images` | 参考图的公网 `http(s)` 地址，也接受 `image`、`input_reference` 作为别名 |
| `resolution` 或 `quality` | `1K` / `2K` / `4K`，仅 Gemini 系有效，`gpt-image` 系会忽略 |
| `response_format` | 只支持 `url` |
| `stream`、`partial_images` | 会被忽略，接口一次性返回完整结果 |

`size` 折算出的比例误差超过 8% 会直接报错，否则上游会把图拉变形。

## 模型与定价配置

Task Plugin 渠道的模型在模型列表和价格页里默认归到 `openai` 类。要让图像模型出现在图像分类下，模型的 `endpoints` 字段要写成对象：

```json
{"image-generation": "/v1/images/generations", "openai": "/v1/chat/completions"}
```

写成数组（如 `["image-generation"]`）能通过校验，但价格页不会归类，图像分类会是空的。

按张定价：表达式写 `u("count") * 0.01`（美元/张）。只填一个数字则是每次调用一口价，`n=2` 也只收一份。插件提交时按 `n` 预扣，完成时按上游实际交付张数结算，少给会自动退。

## 输出尺寸

长边由上游决定，插件只控比例：`1024x1024` 实际得到约 `1254x1254`，`3840x2160` 约 `1672x941`。本插件没有 Seedream 那种 clarity 档位。

## 限制

- 参考图必须能被公网直接拉到。base64 与 multipart 上传都会被拒；CUMOB 侧未开通 inbound transfer 时会回 `local media requires inbound transfer to be enabled on this channel`。
- 图片地址落在上游域名，不保证长期有效，需要留存请自行转存。
- 同步出图耗时 20–30 秒，客户端与反向代理的读超时请设置到 60 秒以上。
