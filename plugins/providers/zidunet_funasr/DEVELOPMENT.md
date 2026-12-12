# Development notes

## Upstream contract

The channel base URL is a self-hosted gateway that fronts a WebSocket-only FunASR service. The gateway is `funasr-asr-gateway/server.py`: it accepts OpenAI multipart, decodes with ffmpeg to 16 kHz mono PCM16, cuts long audio at silence points, opens one WebSocket session per chunk and returns OpenAI shapes.

| Request | Meaning |
| --- | --- |
| `POST {base}/v1/audio/transcriptions` | multipart: `file` required, `mode` (`offline`/`2pass`), `response_format`, `language`, `prompt` |
| `GET {base}/health` | liveness, also reports the upstream address and default mode |

Replies: `{"text": "..."}` for `json`, plain text for `text`/`srt`/`vtt`, and the verbose transcription object for `verbose_json`. Failures come as `{"error": {"message": "..."}}` with 4xx for a bad upload and 502/504 for the upstream.

## Hook map

| Hook | Role |
| --- | --- |
| `convertRequest` | validates the multipart upload and the format, maps the model to `mode`, forwards `language` and `prompt` |
| `convertResponse` | passes `json`/`verbose_json` through, renders text-like formats, turns failures into gateway errors |

No task hooks, no polling, no artifact hooks: transcripts are synchronous.

## Decisions not to undo

- Provider plugin, not task. New API gives task plugins `/v1/videos`, `/v1/images` and `/v1/responses` only; audio is relay-only.
- The plugin never speaks the upstream WebSocket. A plugin cannot read client upload bytes (`req.form.files` carries field, filename, type and size only), and `/v1/realtime` passes frames through without conversion, so the gateway process is the only place the protocol can be translated.
- `mode` is a form field rather than an environment setting so one gateway can serve both models.
- Errors are reported with the gateway's own message appended: the gateway distinguishes a bad upload (400) from an upstream failure (502) and a timeout (504), and that detail is worth keeping.

## Checks

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_funasr/1.0.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_funasr/1.0.0/plugin.js dev/fixtures/zidunet_funasr.golden.json
```

Live check: start the gateway on 8099, then call a model with a real clip before publishing.

## Release

New version directory, changelogs beside `plugin.js`, regenerate `index.json` from `tools/pluginindex`, push.
