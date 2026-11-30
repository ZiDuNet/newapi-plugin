---
locale: en
---
# Shengyun Text to Speech

Reads text aloud through the Shengyun (TalentedSoft) demo service. One model, `sy-tts`: Mandarin and English, 16 kHz mono WAV.

## Channel setup

- Channel type **Task Plugin (61)**. The plugin declares no legacy channel types.
- Base URL `https://talented.sinicloud.com`. It is a public demo host, so the plugin does not make it a default.
- Any key works: the upstream asks for none.
- Add `sy-tts` to the models of your token.

## Model and endpoint

| Endpoint | Purpose | Model |
| --- | --- | --- |
| `POST /v1/audio/speech` | Takes JSON, answers `audio/wav` bytes. | `sy-tts` |

## Request fields

| Field | Required | Notes |
| --- | --- | --- |
| `input` | yes | 1–1000 characters; about 700 Chinese characters is the real ceiling, see Limits. |
| `model` | yes | `sy-tts` |
| `voice` | no | Default `xiaoying`; see the table. |
| `response_format` | no | `wav` only (`wave` is accepted as an alias). |
| `speed` | no | 0.2–5, default 1. |
| `volume` | no | 0–1.5, default 1. Not part of the OpenAI schema; it exists for the vendor. |

### Voices

| `voice` | Language | Upstream `lanid` / `spkid` |
| --- | --- | --- |
| `xiaoying` | Mandarin, warm | 0 / 0 |
| `xiaotian` | Mandarin, bright | 0 / 1 |
| `xiaoguo` | Mandarin, playful child | 0 / 2 |
| `xiaozhi` | Mandarin, formal | 0 / 3 |
| `xiaoman` | Mandarin, lively | 0 / 4 |
| `xiaoya` | Mandarin, poised | 0 / 5 |
| `xiaotong` | Mandarin, sunny | 0 / 6 |
| `zh-tw` | Taiwan Mandarin | 2 / 0 |
| `en-us` | English (US) | 5 / 0 |
| `en-gb` | English (UK) | 6 / 0 |

Southern Min and the other dialects the demo centre offers are out of scope; `voice` accepts only the table above.

```bash
curl https://your-gateway/v1/audio/speech \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"sy-tts","input":"The review starts in ten minutes.","voice":"en-us","response_format":"wav"}' \
  -o out.wav
```

## Limits

- **WAV only.** The vendor renders 16 kHz mono PCM WAV and nothing else; convert downstream with `ffmpeg -i out.wav -b:a 64k out.mp3`.
- **1000 characters per call, about 700 Chinese ones.** The text rides in the query string, and the vendor's web server answers 414 once the URL gets long. The plugin refuses locally with the number it computed.
- **No translation.** Asking for `en-us` with Chinese text reads Chinese words in an English voice; neither side stops you.
- The vendor does not validate `spkid` and silently falls back; this plugin validates locally, so a wrong voice is an error.
- The demo host is a public one with the credential `test123` baked in: no quota promise.
