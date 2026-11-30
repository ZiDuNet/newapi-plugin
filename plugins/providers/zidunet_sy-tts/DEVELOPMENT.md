---
locale: en
---
# Shengyun Text to Speech — Development

How the plugin is put together, which parts of the upstream contract are frozen, and what breaks when you touch them. The user-facing page is [README.md](README.md).

## What it is

A provider plugin with a single relay route. The client sends OpenAI-shaped JSON; the vendor wants a GET with a query string; the plugin translates both ways and hands the audio bytes back.

```
client ── POST /v1/audio/speech (JSON) ──▶ gateway
       ── convertRequest ──▶ GET /ajax/proxy_tts?lanid=&content=&spkid=&speed=&volume=
       ◀─ audio bytes (audio/wav)
       ── convertResponse ──▶ client audio/wav
```

## Upstream contract

Base `https://talented.sinicloud.com`, no auth, **GET only**.

| Parameter | Meaning |
| --- | --- |
| `lanid` | Language id: `0` Mandarin, `2` Taiwan Mandarin, `5` English US, `6` English UK (`1`/`3`/`7` Southern Min, `4` Taiwan Southern Min, unused) |
| `spkid` | Voice id: `0`–`6` for Mandarin, `0` elsewhere |
| `content` | Text, 1–1000 characters |
| `speed` | 0.2–5, the demo centre defaults to 0.8 |
| `volume` | 0–1.5, default 1 |

None of this is a guess. The values were lifted from the demo centre's own bundle (`assets/index-Bdu1efbP.js`) and measured on 2026-12-01:

| Probe | Answer |
| --- | --- |
| `lanid=0&spkid=0..3&speed=1&volume=1` | `200 audio/wav`, `RIFF … 16 bit, mono 16000 Hz` |
| `lanid=5` / `lanid=6` | `200 audio/wav`, length follows the language |
| `spkid=99` | `200 audio/wav` — the vendor never validates a voice, it falls back silently |
| `speed=5` | `200`, notably shorter audio |
| empty `content` | `500 {"state":"Error","msg":"TTS服务请求失败: 没有正常返回音频流"}` |
| 1400 characters (URL ≈ 12.6 KB) | `414`, the web server rejects the URL first |
| 900 characters (URL ≈ 8.2 KB) | `200` |
| `/ajax/multi_tts` | `500` plus an HTML page; broken, do not use |

## Six decisions that must not drift

1. **Text travels in the query string, so length is a hard limit.** Do not "just" raise it to 5000 characters: past roughly 8 KB of URL the vendor answers 414. The plugin refuses at `MAX_URL = 7000` and reports the length it computed.
2. **No chunked concatenation.** The host's `utils` has no standard base64 decode and no reliable byte slicing, so stitching WAV parts would be string surgery on binary data. Clients split long text instead.
3. **WAV only.** The vendor renders 16 kHz mono PCM WAV and nothing else; every other `response_format` is refused rather than faked.
4. **Business failures can arrive with 200.** An empty text is a 500, but a 2xx can still carry `{"state":"Error"}`; `convertResponse` checks both, never the status alone.
5. **Voices are validated locally.** The vendor silently falls back on a wrong `spkid`, which reads as "the new voice sounds the same"; `VOICES` is the contract, anything else is an error.
6. **No usage.** There is no token or duration field upstream, and the bytes go back untouched, so token billing records 0. Price per call or per character.

## Model table

| Model | Upstream | Notes |
| --- | --- | --- |
| `sy-tts` | `GET /ajax/proxy_tts` | Mandarin and English, WAV |

## Hooks

| Hook | Job |
| --- | --- |
| `meta.relay[]` | `/v1/audio/speech` → `/ajax/proxy_tts`, `converter: "plugin"`, `auth: none` |
| `convertRequest` | Validates the JSON, voice, format, speed, volume and length, builds the GET path, remembers the choice in `state` |
| `convertResponse` | Maps non-200 to 502 with the status and the JSON `msg`, returns `bodyBase64` with `audio/wav`, and refuses a 200 without audio |
| `convertStreamEvent` | Empty export: the host requires it on a `converter: "plugin"` plugin and fails to compile without it |

`method: "GET"` is explicit on purpose. With a `path` and no body the host would default to GET anyway, but the default also changes with a body, so state it.

## Before shipping

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-tts/1.0.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-tts/1.0.0/plugin.js dev/fixtures/zidunet_sy-tts.golden.json
cd tools/pluginindex && go run . check ../..
```

The fixture holds 19 cases: default voice and speed, an English voice, the `wave` alias, trimming, multipart refusal, empty text, over 1000 characters, an over-long URL, unknown voices including a dialect name, mp3, both range violations, a non-numeric speed, the WAV pass-through, a 200 business failure, non-200 with and without a JSON `msg`, and a 200 without audio.

A real call:

```bash
curl https://your-gateway/v1/audio/speech -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"sy-tts","input":"One short sentence."}' -o /tmp/t.wav
ffprobe -v error -show_entries stream=codec_name,sample_rate,channels -of default=nw=1 /tmp/t.wav
```

## Shipping a version

1. Any edit inside `<version>/` needs a new version directory; published ones are immutable.
2. Add `CHANGELOG.md` and `CHANGELOG.zh-CN.md` beside the new `plugin.js`.
3. Regenerate `index.json` with `tools/pluginindex` and commit it with the plugin.
