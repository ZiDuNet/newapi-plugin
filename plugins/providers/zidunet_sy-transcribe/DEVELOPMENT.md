---
locale: en
---
# Shengyun Transcription — Development

How an asynchronous vendor job becomes one synchronous call, which upstream behaviours are counter-intuitive, and what breaks when you touch them. The user-facing page is [README.md](README.md).

## What it is

A provider plugin with one relay route that uses the `convertResponse` continuation hooks to wrap "submit, then poll" into a single request.

```
client ── POST /v1/audio/transcriptions (multipart) ──▶ gateway
       ── convertRequest ──▶ POST /ajax/video_transcription  (input_type=file, file)
       ◀─ {"state":"Success","result":{"task_id":"202612/01/05/xxx.txt", …}}
       ── convertResponse → {next} ──▶ POST /ajax/check_transcription_result (task_id=…, delayMs 6000)
       ◀─ {"result":{"status":"Processing", …}}  → next again
       ◀─ {"result":{"status":"completed","transcription":{…}}}
       ── convertResponse ──▶ client json / text / verbose_json / srt / vtt
```

## Upstream contract

Base `https://talented.sinicloud.com`, no auth, two endpoints.

### Submit: `POST /ajax/video_transcription`

`multipart/form-data` with `input_type=file` and `file`. Answer:

```json
{"state":"Success","result":{"success":true,"task_id":"202612/01/05/testtc_0247.46132.txt",
 "result_path":"202612/01/05/testtc_0247.46132.txt","message":"转录任务已提交，正在处理中..."}}
```

`task_id` is a **server-side relative path** (`YYYYMM/DD/HH/testtc_HHMM.NNNNN.txt`), not a UUID.

### Poll: `POST /ajax/check_transcription_result`

`task_id` may travel as multipart or urlencoded (a GET query answers 405). Answer:

```json
{"state":"Success","result":{"status":"completed","task_id":"…","transcription":{
  "s":0,"e":4219,
  "segments":[{"s":0,"e":2100,"text":"今天下午三点开会,"},{"s":2100,"e":4219,"text":"请大家提前准备材料。"}],
  "text":"今天下午三点开会,请大家提前准备材料。"}}}
```

Only `completed` was observed live (jobs finish in seconds); "processing" exists in the demo site's documentation. The code treats `status` case-insensitively and treats anything that is neither completed nor a failure as "keep polling".

Measured on 2026-12-01:

| Input | Answer |
| --- | --- |
| 4.2 s TTS WAV | submit `200`, poll `completed` immediately, `e=4219` (milliseconds), one correct segment |
| 5 s mp4 with no speech | submit `200`, poll `completed`, empty `text` and an empty segment |
| `task_id` by GET | `405` |
| submit without a file | `400` plus an HTML page |

## Six decisions that must not drift

1. **Only `state.polls` tells a submit answer from a poll answer.** Both come back as `{"state":"Success","result":{…}}`, and the first poll answer may carry no `transcription` either, so "has transcription?" misreads a running job as a fresh submit, resets the counter and never finishes.
2. **Timings are milliseconds.** `s` and `e` are milliseconds; `verbose_json` and the subtitles divide by 1000, so `e=4219` is 4.219 s and nothing else.
3. **The continuation budget is finite.** The host allows at most 32 `next` requests and 10000 ms per `delayMs`. This plugin spends 1.5 s on the first poll, then 6 s × 28 ≈ 3 minutes and keeps four in reserve; the timeout answers 504 with the vendor task id. Do not turn it into an endless poll.
4. **Subtitles prefer fewer cues over empty ones.** The vendor emits `text: ""` segments (a silent video is one such segment); srt/vtt drop them, and when every segment is empty but the whole `text` is not, that text becomes a single cue.
5. **The submit field names are not guessable.** It is `input_type=file` and the part is `file`; anything else is a 400 with an HTML page.
6. **No usage.** There is no token or billed-duration field; `duration` in `verbose_json` is for humans only. Never invent `usage`.

## Relation to `zidunet_sy-asr`

Both plugins declare `/v1/audio/transcriptions`, but each type-61 channel binds one plugin key, and the model names differ (`sy-asr` / `sy-transcribe`). Registering both raises no routing error (`DefaultRegistry.RoutingErrors()` stays empty). The client's `model` picks the channel, so price the two plugins separately.

## Hooks

| Hook | Job |
| --- | --- |
| `meta.relay[]` | `/v1/audio/transcriptions` → `/ajax/video_transcription`, `converter: "plugin"`, `auth: none` |
| `convertRequest` | Validates the multipart form, the file and `response_format`, rebuilds the form, sets `state = {format, polls: 0}` |
| `convertResponse` | At `polls === 0` takes the task id and starts polling; afterwards follows `status`, renders the chosen format, and fails with a distinct code for rejection, failure, timeout and non-JSON |
| `convertStreamEvent` | Empty export, required by `converter: "plugin"` |

## Before shipping

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-transcribe/1.0.1/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-transcribe/1.0.1/plugin.js dev/fixtures/zidunet_sy-transcribe.golden.json
cd tools/pluginindex && go run . check ../..
```

The fixture holds 21 cases: the default submit body, `verbose_json` with a WAV, a file known only by MIME, JSON body refusal, missing file, `report.pdf`, `diarized_json`, the first poll, a running job, all five render formats, the empty-segments fallback, a rejected job, a `failed` status, a non-200, an exhausted poll budget, a completion without a transcript, and a 200 without JSON.

A real call:

```bash
curl https://your-gateway/v1/audio/transcriptions -H "Authorization: Bearer $TOKEN" \
  -F file=@anything.mp4 -F model=sy-transcribe -F response_format=srt
```

## Shipping a version

1. Any edit inside `<version>/` needs a new version directory; published ones are immutable.
2. Add `CHANGELOG.md` and `CHANGELOG.zh-CN.md` beside the new `plugin.js`.
3. Regenerate `index.json` with `tools/pluginindex` and commit it with the plugin.
