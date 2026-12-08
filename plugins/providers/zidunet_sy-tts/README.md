---
translations:
  zh-CN: README.zh-CN.md
---
# Shengyun Text to Speech

Reads text aloud through the Shengyun (TalentedSoft) demo service. One model, `sy-tts`, with two modes: a fixed built-in voice, and voice cloning from a reference recording. Both answer 16 kHz mono WAV.

## Channel setup

- Channel type **Task Plugin (61)**. The plugin declares no legacy channel types.
- Base URL `https://talented.sinicloud.com`. It is a public demo host, so the plugin does not make it a default.
- Any key works: the upstream asks for none. `test123` is fine.
- Add `sy-tts` to the models of your token.

## Model and endpoints

| Endpoint | Purpose | Model |
| --- | --- | --- |
| `POST /v1/audio/speech` | Fixed-voice synthesis. JSON in, `audio/wav` out. | `sy-tts` |
| `POST /v1/audio/translations` | Voice cloning. Multipart reference recording in, `audio/wav` out. | `sy-tts` |

The second route borrows OpenAI's translations path because it is a host-registered audio endpoint that accepts multipart. It does not translate; it clones.

## Fixed-voice synthesis

| Field | Required | Notes |
| --- | --- | --- |
| `input` | yes | 1–1000 characters; Chinese runs out at about 700, see Limits. |
| `model` | yes | `sy-tts` |
| `voice` | no | Default `xiaoying`, see the table below; a raw `lanid-spkid` pair such as `5-0` also works. |
| `language` | no | Language shortcut: with no `voice`, the language's default voice is used. One of `zh` `zh-tw` `nan` `nan-xm` `nan-jj` `nan-zz` `nan-tw` `en` `en-us` `en-gb`. |
| `response_format` | no | `wav` only (`wave` is accepted as an alias). |
| `speed` | no | 0.2–5, default 1. |
| `volume` | no | 0–1.5, default 1. Not an OpenAI field; kept for the vendor. |

```bash
curl https://your-gateway/v1/audio/speech \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"sy-tts","input":"Hello there.","voice":"en-us","response_format":"wav"}' \
  -o out.wav
```

### Voices

The vendor publishes no list; the ids come from the demo site's own front-end bundle. 8 groups, 17 voices.

| `voice` | Language | `lanid`/`spkid` |
| --- | --- | --- |
| `xiaoying` | Mandarin · female, warm | 0 / 0 |
| `xiaotian` | Mandarin · male, bright | 0 / 1 |
| `xiaoguo` | Mandarin · child-like | 0 / 2 |
| `xiaozhi` | Mandarin · formal | 0 / 3 |
| `xiaoman` | Mandarin · playful | 0 / 4 |
| `xiaoya` | Mandarin · elegant | 0 / 5 |
| `xiaotong` | Mandarin · cheerful | 0 / 6 |
| `nan-xm-f` | Southern Min (Xiamen) · female | 3 / 10 |
| `nan-xm-m` | Southern Min (Xiamen) · male | 3 / 11 |
| `nan-xm-k` | Southern Min (Xiamen) · child | 3 / 12 |
| `nan-jj-f` | Southern Min (Jinjiang) · female | 1 / 0 |
| `nan-jj-m` | Southern Min (Jinjiang) · male | 1 / 1 |
| `nan-zz` | Southern Min (Zhangzhou) · default | 7 / 70 |
| `nan-tw` | Southern Min (Taiwan) | 4 / 0 |
| `zh-tw` | Mandarin (Taiwan) | 2 / 0 |
| `en-us` | English (US) | 5 / 0 |
| `en-gb` | English (UK) | 6 / 0 |

A voice the vendor adds later needs no release: `voice` takes any `lanid-spkid` pair whose combination exists in the table, which blocks typos.

## Voice cloning

One client request does two vendor calls: upload the reference to get a server-side path, then synthesise with it. The plugin chains them internally, so a clone costs one invocation.

```bash
curl https://your-gateway/v1/audio/translations \
  -H "Authorization: Bearer $TOKEN" \
  -F "model=sy-tts" \
  -F "file=@ref.wav" \
  -F "prompt=This is a clone test." \
  -o clone.wav
```

| Field | Required | Notes |
| --- | --- | --- |
| `model` | yes | `sy-tts` |
| `file` | yes | Reference recording, **WAV only**; 3–15 s, one speaker, no background music works best. |
| `prompt` | yes | Text to read, 1–1000 characters. The field name follows translations. |

The answer is `audio/wav` too. The vendor keeps the reference for a while; the plugin neither returns nor caches its path, so every clone re-uploads.

## Limits

- **WAV only.** The vendor emits 16 kHz mono PCM WAV and converts nothing; `ffmpeg -i out.wav -b:a 64k out.mp3` if you need mp3.
- **1000 characters per call, about 700 Chinese in practice.** The text rides in the query string; past roughly 8 KB of URL the vendor answers a bare 414. The plugin refuses locally and tells you the number.
- **References must be WAV.** Convert first: `ffmpeg -i ref.mp3 -ar 16000 -ac 1 ref.wav`.
- **No translation.** `en-us` reading Chinese gives a foreign accent; neither the plugin nor the vendor stops you.
- The vendor accepts a wrong `spkid` and silently falls back to the default voice; the plugin validates against its own table, so a bad value fails loudly.
- Silence and punctuation-only input are accepted and may return very short audio.
- This is a public demo host with the identity fixed at `test123` and no quota promise; add a second channel if you care about uptime.

## Billing

**Per call.** Set the model's fixed price (per call), e.g. `0.05` for ¥0.05 each; do not set a ratio.

Cost is per invocation upstream: 1 character and 1000 characters cost the same, so a token conversion distorts it (the speech route's audio tokens are derived from duration by the host, and the clone route has no duration field to read). Use one of the two price modes on a model, not both.

## Self-check

```bash
# fixed voice
curl -sS "$BASE/ajax/proxy_tts?lanid=0&spkid=0&speed=1&volume=1&content=test" -o t.wav
# clone, two steps
curl -sS -X POST "$BASE/ajax/voice_clone/upload" -F "wav_file=@t.wav;type=audio/wav" -F "file_type=upload_file"
curl -sS -X POST "$BASE/ajax/voice_clone" -F "text=clone test" -F "wav_file=<path from above>" -o c.wav
```
