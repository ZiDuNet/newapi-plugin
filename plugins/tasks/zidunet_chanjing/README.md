---
translations:
  zh-CN: README.zh-CN.md
---
# Chanjing AI Creation

Task plugin that generates video and images through Chanjing. Requests are relayed by a Cloudflare Worker, because Chanjing's MCP endpoint expects session headers that a plain HTTP call cannot carry.

## Setup

- Install the plugin and add a **Task Plugin** channel (type 61).
- Fill in the App Id and App Secret from the Chanjing console. The plugin sends them to the Worker, which maintains the MCP session.
- `Worker Base URL` may stay empty: the plugin's default is the deployed Worker address. Set it when you move the Worker to another domain, then the channel keeps working without reinstalling the plugin.
- Pick the models you want to sell and set their groups and prices.

## Models

Seven models are declared. Three earlier ones (`cj-seedance-2.0-lite-wetoken`, `cj-seedance-2.0-lite-mini`, `cj-seedance-fast-2.0-lite-wetoken`) were removed because submissions against the live API report that the bean price for the selected parameters is not configured.

| Model | Kind | Seconds | Aspect ratios |
| --- | --- | --- | --- |
| `cj-kling-v3-0-text2video` | text to video | 5–15 | `auto` · 16:9 · 9:16 · 1:1 |
| `cj-kling-v3-0-turbo-text2video` | text to video | 5–15 | `auto` · 16:9 · 9:16 · 1:1 |
| `cj-wan3.0-video` | text to video | 2–30 | `auto` · `adaptive` · 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |
| `cj-minimax-h3-r2v` | reference to video | 5–15 | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 · 21:9 |
| `cj-seedream-4.0` | text to image | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |
| `cj-seedream5.0-pro` | text to image | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 · 21:9 |
| `cj-wan2.2-t2i` | text to image | — | 16:9 · 9:16 · 1:1 · 4:3 · 3:4 |

The ranges above are the model's own limits, measured by submitting to the live API. A request outside them is rejected locally with a message naming the model and its range, instead of being forwarded and failing upstream.

`cj-minimax-h3-r2v` requires reference material: pass an image URL, otherwise the call is rejected.

Image clarity takes integers only, and each model has its own ceiling — `cj-seedream-4.0` accepts 2048 or 4096, `cj-seedream5.0-pro` accepts 1024 or 2048, `cj-wan2.2-t2i` accepts 1024, 2048 or 4096. A value outside the model's set is clamped to the nearest supported tier rather than failing.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/videos` | create a video task (OpenAI Video) |
| `GET /v1/videos/{task_id}` | query a video task |
| `GET /v1/videos/{task_id}/content` | download the result |
| `POST /v1/images/generations` | create images (OpenAI Images) |

The plugin declares both `openai_video` and `openai_image`, so a client can use the standard OpenAI shapes for either kind.

## Billing

- Video models report `seconds`, billed by the vendor. A settlement uses the duration the upstream reports, not the requested one.
- Image models report `count`.

A price expression is per unit, for example `u("seconds") * 0.5` or `u("count") * 0.2`. A model without a price fails with `model_price_error`.

## Example

```bash
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"cj-kling-v3-0-text2video","prompt":"海边日落，镜头缓慢推进","seconds":5,"size":"1280x720"}'

curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

## Notes

- The Worker holds the MCP session; the plugin never talks to the MCP endpoint directly.
- A task the plugin cannot read is reported as a poll failure rather than progress, so it eventually fails and refunds instead of polling forever.
- If every call fails at once, check the Worker before the channel: a Worker that has moved or lost its route fails the same way for every model.

## Clarity tiers

Video clarity takes the long-edge pixel count, and each model accepts a different set. A tier the model
does not list is refused locally with the accepted values in the message.

| Model | Accepted clarity | Default |
| --- | --- | --- |
| `cj-kling-v3-0-text2video` | 720 / 1080 / 1440 / 2160 | 1080 |
| `cj-kling-v3-0-turbo-text2video` | 720 / 1080 / 1440 / 2160 | 1080 |
| `cj-wan3.0-video` | 480 / 720 / 1080 | 1080 |
| `cj-minimax-h3-r2v` | 480 / 768 / 1440 | 1440 |

`clarity` accepts a number, a pixel name (`720p`, `1080p`), or a tier name (`2k` = 1440, `4k` = 2160).
`cj-minimax-h3-r2v` does not offer 1080 or 2160: the vendor answers "resolution configuration not
synchronised" for both, so neither is exposed.
