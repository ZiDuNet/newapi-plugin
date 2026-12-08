---
locale: en
---
# Shengyun Text to Speech — Development

How the plugin is put together, which parts of the upstream contract are frozen, and what breaks when you touch them. The user-facing page is [README.md](README.md).

## What it is

A provider plugin with two relay routes: fixed-voice synthesis and voice cloning from a reference recording.

```
fixed voice
client ── POST /v1/audio/speech (JSON) ──▶ gateway
       ── convertRequest ──▶ GET /ajax/proxy_tts?lanid=&content=&spkid=&speed=&volume=
       ◀─ audio bytes (audio/wav)
       ── convertResponse ──▶ client audio/wav

voice clone
client ── POST /v1/audio/translations (multipart: file + prompt) ──▶ gateway
       ── convertRequest ──▶ POST /ajax/voice_clone/upload (wav_file + file_type)
       ◀─ {"code":0,"path":"/work/voxcpm/uploads/vc_wavs/xxx.wav"}
       ── convertResponse returns next ──▶ POST /ajax/voice_clone (text + wav_file=path)
       ◀─ audio bytes (audio/wav)
       ── convertResponse ──▶ client audio/wav
```

## Upstream contract

Base `https://talented.sinicloud.com`, no auth, **GET only**.

| Parameter | Meaning |
| --- | --- |
| `lanid` | Language id: `0` Mandarin, `1` Southern Min (Jinjiang), `2` Taiwan Mandarin, `3` Southern Min (Xiamen), `4` Taiwan Southern Min, `5` English US, `6` English UK, `7` Southern Min (Zhangzhou) |
| `spkid` | Voice id: `0`–`6` Mandarin, `10`–`12` Xiamen, `0`/`1` Jinjiang, `0` elsewhere, `70` Zhangzhou |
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

## Clone contract

Two POST multipart calls, same host, no auth.

| Step | Endpoint | Fields | Answer |
| --- | --- | --- | --- |
| 1 | `/ajax/voice_clone/upload` | `wav_file` (reference audio), `file_type=upload_file` | `{"code":0,"msg":"上传成功","path":"/work/voxcpm/uploads/vc_wavs/record_xxx.wav"}` |
| 2 | `/ajax/voice_clone` | `text` (1–1000 characters), `wav_file` (**the path string from step 1**, not a file) | `audio/wav` bytes |

Measured 2026-12-09 with a roughly 6-second Mandarin `spkid=0` recording:

| Probe | Answer |
| --- | --- |
| upload `wav_file=@ref.wav` | `200 {"code":0,"path":"/work/voxcpm/uploads/vc_wavs/record_….wav"}` |
| synth `text=…&wav_file=<path>` | `200 audio/wav`, 143 KB, `16 bit, mono 16000 Hz` |
| synth with a nonexistent path | `500` plus an **HTML page**, not JSON |
| missing `text` | `400 {"code":1,"msg":"缺少文本或音频"}` |

The design point: **`next` chains the two calls inside one client request.** On the upload answer `convertResponse` returns `{state, next: {path: "/ajax/voice_clone", method: "POST", form: {fields: {text, wav_file}}}}`; the host issues the second call and the WAV comes back. One client request stays one vendor invocation and one billing unit, and the reference path never reaches the client.

Step 1 cannot be skipped: `wav_file` takes a server-side path only, not bytes and not a URL.

## Eight decisions that must not drift

1. **Text travels in the query string, so length is a hard limit.** Do not "just" raise it to 5000 characters: past roughly 8 KB of URL the vendor answers 414. The plugin refuses at `MAX_URL = 7000` and reports the length it computed.
2. **No chunked concatenation.** The host's `utils` has no standard base64 decode and no reliable byte slicing, so stitching WAV parts would be string surgery on binary data. Clients split long text instead.
3. **WAV only.** The vendor renders 16 kHz mono PCM WAV and nothing else; every other `response_format` is refused rather than faked.
4. **Business failures can arrive with 200.** An empty text is a 500, but a 2xx can still carry `{"state":"Error"}`; `convertResponse` checks both, never the status alone.
5. **Voices are validated locally.** The vendor silently falls back on a wrong `spkid`, which reads as "the new voice sounds the same"; `VOICES` is the contract, and the raw `lanid-spkid` form only passes for pairs already in the table.
6. **No usage.** There is no token or duration field upstream, and the bytes go back untouched, so token billing records 0. Price per call.
7. **Cloning is not split into two client endpoints.** Splitting it would allow "one upload, N syntheses", which upstream bills per call while we would need a separate price for the upload; the `next` chain keeps one request equal to one call.
8. **References are WAV only, judged by name and MIME.** `ConvertRequestForm.files[]` carries no file bytes (`pluginkit/v1.d.ts`: "its files without their content"), so the plugin cannot sniff the header or transcode — it can only refuse.

## Model table

| Model | Upstream | Notes |
| --- | --- | --- |
| `sy-tts` | `GET /ajax/proxy_tts` | Fixed voice, 17 voices, WAV |
| `sy-tts` | `POST /ajax/voice_clone/upload` → `/ajax/voice_clone` | Voice cloning from a WAV reference, WAV |

## Hooks

| Hook | Job |
| --- | --- |
| `meta.relay[]` | ① `/v1/audio/speech` → `/ajax/proxy_tts`; ② `/v1/audio/translations` → `/ajax/voice_clone/upload`. Both `converter: "plugin"`, `auth: none` |
| `convertRequest` | Branches: with `form` it is a clone (validate `file`/`prompt`, rebuild the upload form); without, fixed voice (validate JSON, voice, format, speed, volume, length, build the GET path). The choice goes into `state` |
| `convertResponse` | Clone branch: pass WAV through, turn the upload `code=0` into `next`, map failures to 502. Fixed branch: non-200 to 502 with status and JSON `msg`, `bodyBase64` with `audio/wav`, refuse a 200 without audio |
| `convertStreamEvent` | Empty export: the host requires it on a `converter: "plugin"` plugin and fails to compile without it |

`method: "GET"` is explicit on purpose. With a `path` and no body the host would default to GET anyway, but the default also changes with a body, so state it.

## Before shipping

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-tts/1.1.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-tts/1.1.0/plugin.js dev/fixtures/zidunet_sy-tts.golden.json
cd tools/pluginindex && go run . check ../..
```

The fixture holds 28 cases. Fixed voice, 17: default voice and speed, an English voice, the `wave` alias, trimming, empty text, over 1000 characters, an over-long URL, unknown voice, a raw `lanid-spkid` pair, a pair outside the table, mp3, range violations, a non-numeric speed, WAV pass-through, a 200 business failure, non-200 with and without a JSON `msg`, a 200 without audio. Clone, 11: the Xiamen female voice, the rebuilt upload form, a missing file part, an mp3 reference, a missing prompt, the upload answer turned into `next`, the cloned WAV, a rejected reference, an HTML 502, a failed synthesis.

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
