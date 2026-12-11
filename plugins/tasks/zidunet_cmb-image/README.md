---
translations:
  zh-CN: README.zh-CN.md
---
# CUMOB Image

Generates images through CUMOB from a prompt, optionally restyled from a public reference image. Eighteen models: the `gpt-image-2` family up to `gpt-image-2.6`, and four Gemini image models.

## Channel setup

- Choose the **Task Plugin (61)** channel type. This plugin declares no other channel type.
- The key is a CUMOB API key. Leave the API address empty to use `https://api.cumob.com`.
- List only the models you sell in the channel's model field. Do not use the "fill related models" action: it copies every declared model and the ones you did not enable stay unusable.

## Endpoints

| Endpoint | What it does | Models |
| --- | --- | --- |
| `POST /v1/images/generations` | Generates one to three images from a prompt, or restyles reference images. | All models |
| `POST /v1/tasks/zidunet_cmb-image` | Same work through the task route, for clients that poll tasks themselves. | All models |
| `GET /v1/tasks/{id}` | Reads a task: `QUEUED`, `IN_PROGRESS`, `SUCCESS` or `FAILURE`. | All models |
| `GET /v1/tasks/{id}/artifacts/image-0/content` | Streams a finished image. Later images use `image-1`, `image-2`. | All models |

The models are declared with a `cmb-` prefix so they cannot collide with a same-named model from another plugin:

- `gpt-image` family — `cmb-gpt-image-2`, `cmb-gpt-image-2.5`, `cmb-gpt-image-2.6`, and the `-lite`, `-pro`, `-vip`, `-flash-vip`-style variants of each.
- Gemini family — `cmb-gemini-3-pro-image-preview`, `cmb-gemini-3.1-flash-image-preview`, `cmb-gemini-2.5-flash-image-fast`, `cmb-gemini-nano-banana-2.1`.

Clients always call the declared name. The plugin strips the prefix before forwarding, so it never reaches the vendor.

## Request fields

| Field | Meaning |
| --- | --- |
| `prompt` | Required. Supports Chinese and long prompts. |
| `n` | Number of images, 1 to 3. The vendor returns at most three; a larger value is rejected rather than silently truncated. |
| `size` | Such as `1024x1024`. Used only to derive an aspect ratio; the vendor does not render the exact pixel size. |
| `aspect_ratio` | `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9`. Wins over `size`. |
| `images` | Public `http(s)` URLs of reference images. `image` and `input_reference` are accepted as aliases. |
| `resolution` or `quality` | `1K`, `2K` or `4K` for the Gemini family; the `gpt-image` family ignores it. |
| `response_format` | Only `url`. |
| `stream`, `partial_images` | Ignored. The complete response is returned once. |

A request whose `size` has no supported ratio within eight percent is rejected, because the vendor would otherwise distort the image.

## Model and pricing setup

Task Plugin channels classify their models as `openai` in the model list and on the pricing page. To make an image model appear under the image category, set the model's `endpoints` field to an object, not an array:

```json
{"image-generation": "/v1/images/generations", "openai": "/v1/chat/completions"}
```

An array form such as `["image-generation"]` passes validation but is skipped by the pricing view, so the image category stays empty.

Price by image: `u("count") * 0.01` in US dollars per image. A plain number charges once per request regardless of `n`. The plugin reserves `n` images at submit and settles against the count the vendor actually delivers, so a short delivery is refunded.

## Output size

The vendor decides the long edge; the plugin only controls the ratio. A `1024x1024` request returns about `1254x1254`, and a `3840x2160` request returns about `1672x941`. Seedream-style clarity tiers do not exist in this plugin.

## Limits

- Reference images must be reachable from the internet. Base64 payloads and multipart uploads are rejected; CUMOB answers `local media requires inbound transfer to be enabled on this channel` when its inbound transfer is off.
- Image URLs live on vendor hosts and are not permanent. Store a copy if you need one.
- Synchronous generation takes twenty to thirty seconds. Client and proxy read timeouts must allow at least sixty.
