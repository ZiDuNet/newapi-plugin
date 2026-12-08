---
translations:
  zh-CN: README.zh-CN.md
---
# CMB Video

Generates videos through CMB (CUMOB) from a prompt, optionally guided by reference images, videos and audio. Twelve models: Seedance 2.0, Seedance 2.5 and MiniMax H3.

## Channel setup

- Choose the **Task Plugin (61)** channel type. This plugin declares no other channel type.
- The key is a CMB API key. Leave the API address empty to use `https://api.cumob.com`.
- To use another New API gateway as the upstream, keep the Task Plugin channel and set the plugin's upstream kind to New API: that gateway needs this plugin too.

## Models and endpoints

| Endpoint | What it does | Models |
| --- | --- | --- |
| `POST /v1/videos` | Creates a video task from a prompt. Reference images, videos and audio go in the JSON body; a multipart body with `input_reference` or `image` also works. | All models below |
| `GET /v1/videos/{id}` | Reads a task: `queued`, `in_progress`, `completed` or `failed`, with `progress`, `video_url` and `duration`. | All models below |
| `GET /v1/videos/{id}/content` | Streams the finished MP4. | All models below |

The models are declared with a `cmb-` prefix so they cannot collide with a same-named model from another plugin:

- Seedance 2.0 series — `cmb-seedance-2.0`, `cmb-seedance-2.0-mini`, `cmb-seedance-2.0-fast`, and the `-enterprise` variants of all three.
- Seedance 2.5 series — `cmb-seedance-2.5`, `cmb-seedance-2.5-enterprise`.
- MiniMax H3 series — `cmb-minimax-h3`, `cmb-minimax-h3-enterprise`, `cmb-minimax-h3-2k`, `cmb-minimax-h3-2k-enterprise`.

Clients always call the declared name. The plugin translates it to CMB's own model id before forwarding, so the prefix never reaches the vendor.

## Model and pricing setup

Task Plugin channels classify their models as `openai` in the model list and on the pricing page. To make a video model appear under the video category, set the model's `endpoints` field to an object, not an array:

```json
{"openai-video": "/v1/videos", "openai": "/v1/chat/completions"}
```

An array form such as `["openai-video"]` passes validation but is skipped by the pricing view, so the video category stays empty.

## Billing

The price field is "Video duration unit price", charged per second of output video.

- The request's duration is reserved at submit time and settled on the duration CMB reports when the task finishes.
- Seedance 2.0 defaults to 5 seconds, Seedance 2.5 and MiniMax H3 default to 10 seconds. A request that omits the duration is charged for the default.
- Seedance 2.0 also accepts `-1`, which lets the model choose the length. The charge then follows the reported duration and is not predictable in advance.
- A failed task releases the reservation.

## Example

```bash
curl https://your-gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model": "cmb-minimax-h3", "prompt": "A paper boat drifting down a rain-soaked street", "seconds": 5, "aspect_ratio": "16:9"}'
```

Poll the task with the `id` from the reply, then download the video:

```bash
curl https://your-gateway.example.com/v1/videos/{task_id} \
  -H "Authorization: Bearer sk-..."

curl -o video.mp4 https://your-gateway.example.com/v1/videos/{task_id}/content \
  -H "Authorization: Bearer sk-..."
```

## Limits

- Seedance 2.0 series makes videos from 4 to 15 seconds, Seedance 2.5 from 4 to 30, MiniMax H3 from 4 to 15. Any other integer is refused before it reaches the vendor; nothing is silently clamped.
- Aspect ratios are `16:9`, `9:16`, `1:1`, `2:3` and `3:2`; MiniMax H3 also takes `21:9`. Sending `size` as `WIDTHxHEIGHT` picks the closest ratio instead.
- Reference media: Seedance 2.0 and MiniMax H3 take up to 9 images, 3 videos (15 seconds each) and 3 audio clips. Seedance 2.5 takes up to 50 references in total.
- `first_frame` and `last_frame` are MiniMax H3 only, and cannot be combined with `images` in one request — CMB drops the frames whenever images are present, so the plugin refuses the ambiguous request instead of losing an input.
- MiniMax H3 output size is fixed by the model id: 768p for `cmb-minimax-h3` and `cmb-minimax-h3-enterprise`, 2K for the `-2k` ids. `resolution` is ignored for this family.
- `hd` is forwarded as CMB's 1080p switch, so high-definition output no longer needs a separate model id. Whether a model honours it is decided upstream; for MiniMax H3 the model id already fixes the output size.
- `first_frame` and `last_frame` also accept a one-element array, matching the example CMB publishes. An array holding more than one URL is refused rather than stringified into a value the vendor rejects.
- `generate_audio` is forwarded whatever the model. MiniMax H3 already renders an audio track; a vendor that does not use the field answers with its own error.
- There is no webhook or push channel. `webhook` is dropped and `async` is owned by the gateway; poll `GET /v1/videos/{id}`.
