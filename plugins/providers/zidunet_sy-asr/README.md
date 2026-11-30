---
translations:
  zh-CN: README.zh-CN.md
---
# Shengyun Speech to Text

Turns a WAV recording into text through the Shengyun (TalentedSoft) service. One model, `sy-asr`, serving Mandarin.

## Channel setup

- Choose the **Task Plugin (61)** channel type. This plugin declares no other channel type.
- Set the API address to `https://talented.sinicloud.com`. It is not the plugin default because the service ships as a public demo.
- The key field takes any value: the upstream asks for no key. Use `test123` to keep it obvious.
- Grant `sy-asr` to the token clients will call.

## Models and endpoints

| Endpoint | What it does | Models |
| --- | --- | --- |
| `POST /v1/audio/transcriptions` | Uploads audio as `multipart/form-data` and returns the transcript. | `sy-asr` |

`sy-asr` is Mandarin only. It has no timings, so `response_format=verbose_json`, `srt` and `vtt` are refused; use `json` or `text`.

## Request fields

| Field | Required | Notes |
| --- | --- | --- |
| `file` | yes | **WAV only.** The upstream rejects mp3 with `Server error.`; the plugin refuses it before the call. |
| `model` | yes | `sy-asr` |
| `response_format` | no | `json` (default, `{"text": "..."}`) or `text` (plain text) |
| `language` | no | Ignored: the model is Mandarin |
| `prompt`, `temperature` | no | Ignored |

```bash
curl https://your-gateway/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@meeting.wav \
  -F model=sy-asr \
  -F response_format=json
```

```json
{ "text": "今天下午三點開會。" }
```

## Limits

- WAV only; convert mp3, m4a or mp4 audio first (`ffmpeg -i in.mp3 -ar 16000 -ac 1 out.wav`).
- No punctuation control and no timings: the service returns one sentence string.
- Silence returns a hallucinated sentence rather than an empty result, so do not read an empty transcript as "no speech".
- The service is a public demo with a hardcoded `test123` identity and no quota contract; keep a second channel if availability matters.

## Billing

The upstream reports no usage, so a call bills 0 tokens. Price the model per call with the model price setting instead of a per-token expression.
