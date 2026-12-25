---
translations:
  zh-CN: README.zh-CN.md
---
# RouterBox Video

Task plugin that generates video through RouterBox (算力魔方) and serves it on the standard OpenAI Video endpoints.

## Setup

- Install the plugin and add a **Task Plugin** channel (type 61).
- `Base URL` may stay empty: the plugin's default is `https://api.routerbox.cc` and is copied onto the channel once, when you leave the field blank.
- Fill in the RouterBox API key. The key needs the `视频` group permission and enough balance.
- Pick the models you want to sell and set their groups and prices.

## Models

Twenty models are declared. Each row is the model's own limit, taken from the RouterBox video documentation; a request outside it is refused locally with the accepted values in the message.

**Per-job billing** — one price per job, the duration does not change it.

| Model | Seconds | Resolution | Media limits |
| --- | --- | --- | --- |
| `seedance2.6-flash-d-fixed` | 4–30 | 480p / 720p | 10 img / 5 vid / 5 aud |
| `happywan-40s` | 4–40 | 480p | 50 / 10 / 10 |
| `happywan-20s` | 4–20 | 720p | 50 / 10 / 10 |
| `seedance2.5-full-ci-j` | 5–30 | 720p / 1080p / 2k / 4k | 30 / 10 / 10 |
| `seedance2.5-flash-ci-j` | 5–30 | 720p | 10 / 5 / 5 |
| `seedance2.5-flash-jw` | 4–30 | 1080p | 10 / 5 / 5 |
| `seedance2.0-fast-ci-j` | 4–15 | 720p | 9 / — / — |
| `seedance2.0-fast-720p-933tr` | 4–15 | 720p | 9 / 3 / 3 |
| `seedance2.0-fast-cn` | 5–15 | 720p | 9 / — / — |
| `seedance2.0-fast-cn1` | 5–15 | 720p | 9 / — / — |

**Per-second billing** — the duration is the multiplier.

| Model | Seconds | Resolution | Aspect ratios |
| --- | --- | --- | --- |
| `seedance2.6-flash-d` | 4–30 | 480p / 720p / 1080p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `magi-2` | 4–30 | 480p / 720p / 1080p | 16:9 · 9:16 · 1:1 |
| `happywan-seconds` | 4–45 | 480p / 720p / 1080p | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 · adaptive |
| `seedance2.5-d` | 4–30 | 480p / 720p / 1080p / 4k | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 · 21:9 |
| `seedance2.5-flash-d` | 4–30 | 720p / 480p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance2.0-d` | 4–15 | 480p / 720p / 1080p / 4k | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 · 21:9 · Auto |
| `seedance2.0-fast-d` | 5–15 | 480p / 720p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance2.0-mini-d` | 5–15 | 480p / 720p | 16:9 · 4:3 · 1:1 · 3:4 · 9:16 |
| `seedance-2.5` | 4–30 | 480p / 720p / 1080p | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 · adaptive |
| `pixverse-v7` | 4–60 | 480p / 720p / 1080p / 2k | 16:9 · 9:16 · 4:3 · 3:4 · 1:1 · 21:9 |

## Billing

The plugin reports facts and never computes money, so every model needs a price on your side. RouterBox prices two things differently, and the plugin mirrors that:

- **Per-second models** report `seconds` and `resolution`. On 720p and 1080p a reference video costs more than a plain text run, so a request with a reference video reports its seconds in `reference_seconds` and leaves `seconds` at zero. Price both fields on the same resolution row: the normal rate on `seconds`, the higher rate on `reference_seconds`. The two are exclusive, so a job is never charged twice.
- **Per-job models** report `jobs` fixed at 1 plus the resolution tier. One job, one price.

A price expression is per unit, for example `u("seconds") * 0.16 + u("reference_seconds") * 0.20`. A model without a price fails with `model_price_error`.

## Example

```bash
# Submit
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"seedance2.6-flash-d","prompt":"清晨的海边，镜头缓慢向前推进","seconds":5,"size":"1280x720"}'

# Poll
curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"

# Download
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

`size` may be pixels (`1280x720`) or a tier (`720p` / `1080p` / `2k` / `4k`); the plugin turns it into the `ratio` and `resolution` RouterBox expects.

## Notes

- `-d` models require an `@图片1` / `@视频1` / `@音频1` marker in the prompt whenever media is attached. The plugin refuses such a request locally, because RouterBox answers with an error that does not name the missing marker.
- `happywan-seconds`, `seedance-2.5` and `pixverse-v7` always generate audio; `enable_audio: false` is refused. `happywan-40s` and `happywan-20s` do not accept the field.
- `seedance2.0-fast-ci-j`, `seedance2.0-fast-cn` and `seedance2.0-fast-cn1` accept images only, no video or audio references.
- `pixverse-v7` accepts a first frame only, no last frame.
- A task whose status the plugin cannot read is reported as a poll failure, so it eventually fails and refunds instead of polling until the gateway timeout.
