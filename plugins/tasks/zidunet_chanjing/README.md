---
translations:
  zh-CN: "README.zh-CN.md"
---
# Chanjing AI Creation

Brings Chanjing (蝉镜) video and image creation into New API as one Task Plugin.
Both capabilities speak through a self-hosted Cloudflare Worker, because the Chanjing MCP needs an
`initialize` handshake that a single plugin hook cannot perform.

## Before you install

Chanjing is reached through a Relay Worker, not directly.

1. Deploy `worker/index.js` to Cloudflare Workers (see the repository's install note).
2. Health-check it: `GET {worker}/health` should answer `{"ok":true}`.
3. Note its domain; that is the channel Base URL.

Without your own Worker the plugin has nothing to call.

## Channel setup

| Field | Value |
|---|---|
| Channel type | Task Plugin (`61`) |
| Base URL | your Worker domain, e.g. `https://chanjing-proxy.example.workers.dev` |
| Key | the Worker's `WORKER_TOKEN` |
| Channel config | optional `base_url`, set it when the Worker moves |

Then add the models you sell, grant them to the token your clients use, and price them.

Set each model's `endpoints` field so it appears under the right category in the model and pricing views:

```json
{"openai-video": "/v1/videos"}                 // the seven video models
{"openai-image": "/v1/images/generations"}     // the three image models
```

An object is required; the array form passes validation but the pricing view skips it.

## Models

| Model | Kind |
|---|---|
| `tx_kling-v3-0-text2video` | video |
| `tx_kling-v3-0-turbo-text2video` | video |
| `wan3.0-video` | video |
| `minmax-h3-r2v` | video, reference images plus reference video |
| `seedance-2.0-lite-wetoken` | video |
| `seedance-2.0-lite-mini` | video |
| `seedance-fast-2.0-lite-wetoken` | video |
| `doubao-seedream-4.0` | image |
| `doubao-seedream5.0-pro` | image |
| `wan2.2-t2i` | image |

The three `seedance` ids are listed by the vendor without a published price. Try one before selling it.

## Calling it

Task entry: `POST /v1/tasks/zidunet_chanjing`, then poll and fetch artifacts through the standard task endpoints.

OpenAI-style entries: `POST /v1/videos` for the video models and `POST /v1/images/generations` for the image models.

## Request fields

| Field | Applies to | Notes |
|---|---|---|
| `prompt` | both | required; `ref_prompt` is accepted as an alias |
| `seconds` / `duration` | video | 1 to 60, default 5. Values outside the range are refused, never shortened |
| `aspect_ratio` | both | `16:9` `9:16` `1:1` `4:3` `3:4` `21:9`; video defaults to `16:9`, image to `1:1` |
| `size` | both | `WIDTHxHEIGHT` picks the nearest ratio |
| `clarity` | video | only `1080p`. Omit it to let the vendor render its default |
| `quality_mode` | video | forwarded as-is |
| `start_frame` / `end_frame` | video | image-to-video endpoints |
| `image` / `input_reference` | both | single URL or array; reference models receive it as `ref_img_url` |
| `videos` / `ref_videos` | video | sent as `ref_resources: [{url}]` |
| `n` | image | 1 to 4, default 1 |

## Limits

- Video `clarity` has exactly one tier, `1080p`. Any other value is refused locally instead of being passed on.
- Image `clarity` is a pixel tier: `1024`, `2048` or `4096`, capped per model. A requested size larger than the cap is lowered to the cap.
- Aspect ratios are limited to the six listed above; an unsupported `size` asks for `aspect_ratio` instead.
- At most four images per image request.

## Billing

- Video: one `seconds` fact, priced per second.
- Image: one `count` fact, priced per image.

Facts submitted at request time are the reservation; the settlement uses the duration and image count
the vendor reports when the task finishes.

## Artifacts

A finished task exposes one `video` artifact or one `image-N` artifact per delivered image, all fetched
through the standard task content endpoint.
