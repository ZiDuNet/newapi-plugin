---
translations:
  zh-CN: README.zh-CN.md
---
# CMB Video

Task plugin that generates video through CMB and serves it on the standard OpenAI Video endpoints. It converts the request into a CMB job, polls the job, then lets the client download the finished file.

## Setup

- Install the plugin and add a **Task Plugin** channel (type 61).
- `Base URL` may stay empty: the plugin's default is `https://api.cumob.com` and is copied onto the channel once, when you leave the field blank.
- Fill in the CMB API key. The key is sent as the channel credential.
- Pick the models you want to sell and set their groups and prices.
- Optional channel setting `archive`: when enabled, every submission is sent with `archive: true` so CMB keeps a long-term copy of the output. A request that sets `archive` itself overrides the channel default. Long-term storage is billed by CMB and may need a subscription there.

## Models and endpoints

Every model is prefixed with `cmb-`. The `-enterprise` variants are the same upstream models under the enterprise billing tier.

| Endpoint | Purpose | Models |
| --- | --- | --- |
| `POST /v1/videos` | Create a video task (OpenAI Video) | all 12 |
| `GET /v1/videos/{task_id}` | Query a task | all 12 |
| `GET /v1/videos/{task_id}/content` | Download the result | all 12 |
| `POST /v1/cmb/videos` | Create a task on the native route | all 12 |
| `GET /v1/cmb/videos/{task_id}` | Query on the native route | all 12 |

Both routes are also served under the plugin prefix, so a relay channel that addresses the plugin by key can call `/{key}/v1/videos`.

| Model | Output | Notes |
| --- | --- | --- |
| `cmb-seedance-2.0` | 480p / 720p / 1080p / 4k | Seedance 2.0 |
| `cmb-seedance-2.0-mini` | 480p / 720p / 1080p / 4k | cheaper Seedance 2.0 tier |
| `cmb-seedance-2.0-fast` | 480p / 720p / 1080p / 4k | faster Seedance 2.0 tier |
| `cmb-seedance-2.0-enterprise` | 480p / 720p / 1080p / 4k | enterprise billing |
| `cmb-seedance-2.0-mini-enterprise` | 480p / 720p / 1080p / 4k | enterprise billing |
| `cmb-seedance-2.0-fast-enterprise` | 480p / 720p / 1080p / 4k | enterprise billing |
| `cmb-seedance-2.5` | 480p / 720p / 1080p | Seedance 2.5 |
| `cmb-seedance-2.5-enterprise` | 480p / 720p / 1080p | enterprise billing |
| `cmb-minimax-h3` | 480p / 768p / 1080p | MiniMax H3 |
| `cmb-minimax-h3-enterprise` | 480p / 768p / 1080p | enterprise billing |
| `cmb-minimax-h3-2k` | 2K | H3 at 2K |
| `cmb-minimax-h3-2k-enterprise` | 2K | enterprise billing |

## Billing

The plugin reports two facts and nothing else: `seconds` (video duration) and `resolution` (output tier). It does not compute money, so every model needs a price on your side.

Because the upstream unit price differs per resolution tier, each model family declares its own usage profile, and the pricing page shows that family's tiers:

| Profile | Models | Tiers |
| --- | --- | --- |
| Seedance 2.0 family | all six `cmb-seedance-2.0*` | 480p / 720p / 1080p / 4k |
| Seedance 2.5 | both `cmb-seedance-2.5*` | 480p / 720p / 1080p |
| MiniMax H3 | both `cmb-minimax-h3*` | 480p / 768p / 1080p |
| MiniMax H3 2K | both `cmb-minimax-h3-2k*` | 2K |

A price expression is per second, for example `u("seconds") * 0.08` for a model whose 480p rate is 0.08 per second, or with tiers `tier("1080p", u("seconds") * 0.12, u("seconds") * 0.05)`. If a model has no price, the request fails with `model_price_error`.

## Example

```bash
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"cmb-seedance-2.0","prompt":"一只猫在窗台打盹，午后阳光","seconds":5,"size":"1280x720"}'

curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

## Limits

- The plugin polls one task per query; it does not batch.
- A task that CMB reports in an unrecognized state is reported as a poll failure, so it eventually fails and refunds instead of polling forever.
- The result copy lives on CMB's storage. `archive` decides whether it is kept long term; without it the file is subject to CMB's own retention.
