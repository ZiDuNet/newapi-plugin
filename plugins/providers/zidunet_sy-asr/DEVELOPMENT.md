---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Shengyun Speech to Text — development notes

How the plugin is built, which parts of the upstream contract are load-bearing, and how to ship the next version. The user guide is [README.md](README.md); this file is for whoever maintains the code.

## What the plugin is

A provider plugin (API v1) with one relay route. The gateway keeps the client's OpenAI-shaped multipart request, the plugin rewrites the form, and the vendor's `{state, msg}` envelope is turned back into `{"text": ...}`.

```
client ── POST /v1/audio/transcriptions (multipart) ──▶ gateway
       ── convertRequest ──▶ vendor POST /ajax/asrfile   (fields: file_type, type; file: wav_file)
       ◀─ {"state":"Success","msg":"..."} 
       ── convertResponse ──▶ client {"text": "..."}
```

## Upstream contract

Base URL `https://talented.sinicloud.com`, no authentication, `multipart/form-data`.

| Field | Value |
| --- | --- |
| `wav_file` | the client's audio file |
| `file_type` | always `upload_file` (the `record_file` branch belongs to browser recordings) |
| `type` | `asr` for Mandarin |

Behavior verified against the live service on 2026-12-01 (this is the part worth not re-litigating):

| Sent | Got |
| --- | --- |
| 2 s silent WAV | `HTTP 200 {"state":"Success","msg":"没有没有没有没有异有。"}` |
| 5 s WAV | `HTTP 200 {"state":"Success","msg":"the 啦啦…"}` |
| mp3 | `HTTP 200 {"state":"Error","msg":"Server error."}` |
| m4a | `HTTP 200 {"state":"Success", ...}` (decoder quirk — not promised) |
| `type=bogus` | `HTTP 200 {"state":"Error","msg":"Server error."}` |
| no file part | `HTTP 400` and an HTML error page |

## Decisions a maintainer must not undo

1. **Business errors arrive as HTTP 200 with `state: "Error"`.** `convertResponse` must check `state`, not only `resp.status`. Missing this returns a success with the body `Server error.`.
2. **A non-JSON body is normal.** A missing form field produces an HTML 400 page, so the parse must be guarded and mapped to a 502 with a message a client can act on.
3. **WAV is enforced before the call.** The vendor accepts m4a by accident and rejects mp3; neither is a contract. `convertRequest` throws unless the file name ends in `.wav` or the content type is `audio/wav`, which turns a silent `Server error.` into an actionable message.
4. **Only `json` and `text` response formats exist here.** `/ajax/asrfile` returns a single sentence with no timings, so `verbose_json`, `srt` and `vtt` are refused rather than filled with fake zeros. `sy-transcribe` (a separate plugin) is where timings live.
5. **No usage is reported.** The vendor has no token or duration field, and the STT handler falls back to the request's prompt estimate (0 for audio). Pricing is per call via `model_price`; do not inject invented `usage` to make token billing "work".
6. **`language` is ignored on purpose.** `/ajax/asr` and `/ajax/asrfile` both label `mn-asr` differently (Minnan vs. English) and the dialects are out of scope; leaving one `type` mapping keeps the model table honest.

## Model table

| Model | Upstream `type` | Notes |
| --- | --- | --- |
| `sy-asr` | `asr` | Mandarin, no timings |

## Hook map

| Hook | Role |
| --- | --- |
| `meta.relay[]` | `/v1/audio/transcriptions` → `/ajax/asrfile`, `converter: "plugin"`, `auth: none` |
| `convertRequest` | Validates the multipart request, rebuilds the form, stores `response_format` in `state` |
| `convertResponse` | Checks `state`, maps failures to 502, returns `{text}` or plain text |

`prepareRequest`, signing, credentials and balance hooks are not used: the upstream has no key and no balance endpoint.

## Verify before a release

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-asr/1.0.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-asr/1.0.0/plugin.js dev/fixtures/zidunet_sy-asr.golden.json
cd tools/pluginindex && go run . check ../..
```

Fixtures live in `dev/fixtures/zidunet_sy-asr.golden.json` (13 cases: form rebuild, two content-type shapes, mp3 refusal, unsupported format, missing file, JSON body, json/text/empty transcripts, business failure on 200, HTML 400, missing message).

Then one live call against the installed channel:

```bash
ffmpeg -i any.mp3 -ar 16000 -ac 1 /tmp/t.wav
curl https://your-gateway/v1/audio/transcriptions -H "Authorization: Bearer $TOKEN" \
  -F file=@/tmp/t.wav -F model=sy-asr
```

## Release steps

1. Any change to the form fields, the error mapping or the model table needs a new version directory — published versions are immutable.
2. Add `CHANGELOG.md` and `CHANGELOG.zh-CN.md` beside the new `plugin.js`.
3. Regenerate `index.json` with `tools/pluginindex` and commit it with the plugin.
