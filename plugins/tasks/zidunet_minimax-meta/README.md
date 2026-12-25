---
translations:
  zh-CN: README.zh-CN.md
---
# Metaso video (minimax-meta)

The official Metaso plugin for New API. It serves `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0` and `seedance-2.5`, plus a `-mt` alias for every model (for example `MiniMax-H3-mt` and `seedance-2.5-mt`), through the OpenAI Video (`/v1/videos`), OpenAI Responses (`/v1/responses`, stream / sync / background) and generic task (`/v1/tasks/zidunet_minimax-meta`) interfaces.

## Setup

1. Install the plugin and create a Task Plugin channel with the MiniMax-Meta plugin. Leave Base URL empty to use `https://metaso.cn/api`.
2. Put the Metaso API key in the channel key field and select the models to sell.
3. Configure price expressions per model; when selling a `-mt` alias, configure a price expression for the alias model name as well.

## Models

| Model | Resolutions | Duration | Reference limits |
| --- | --- | --- | --- |
| `MiniMax-H3` | 480p / 768P / 1080p / 2K (2K up to 15s) | 4–30s | 9 images / 3 videos / 3 audios |
| `happywan` | 480p / 720p / 1080p | 2–45s | 50 images / 10 videos / 10 audios |
| `seedance-2.0-mini` / `seedance-2.0-fast` | 480p / 720p | 4–15s | 9 images / 3 videos / 3 audios |
| `seedance-2.0` | 480p / 720p / 1080p / 4k | 4–15s | 9 images / 3 videos / 3 audios |
| `seedance-2.5` | 480p / 720p / 1080p | 4–30s | 30 images / 10 videos / 10 audios |

## Usage facts and pricing

- `MiniMax-H3`: `seconds`, `resolution`, `input_video_seconds` and `image_count_after_free` (images beyond the first five).
- Other models: `seconds`, `resolution`, `video_input` (`none` / `video`), `input_video_seconds` and `input_image_count`.

Example expression: `u("resolution") == "2K" ? tier("2K", u("seconds") * rate + u("input_video_seconds") * rate + u("image_count_after_free") * imageRate) : ...`

## Behaviour notes

A task state the plugin does not recognize is reported as a failed poll instead of "still queued", so a stuck task fails and refunds after the gateway's retry limit rather than polling for days. A cancelled task is reported as cancelled, not as an upstream error.
