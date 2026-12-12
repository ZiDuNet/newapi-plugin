---
plugin: "zidunet_funasr"
translations:
  zh-CN: "README.zh-CN.md"
---
# FunASR speech recognition gateway

One channel for speech transcripts from a self-hosted FunASR gateway: the small HTTP service that speaks the upstream's WebSocket protocol, splits long recordings at silence points and returns OpenAI-shaped replies.

## Before you start

Run the gateway (`funasr-asr-gateway`, a single Python file plus ffmpeg). It exposes `POST /v1/audio/transcriptions`, `GET /v1/models` and `GET /health`, and honors `AUTH_TOKEN` when set.

## Channel setup

1. Add a channel, choose the type that lists this plugin, and bind the key `zidunet_funasr`.
2. Base URL: where the gateway listens. The default `http://funasr-gateway:8099` is the compose service name and resolves inside the same compose network; on another network use the host address, for example `http://10.0.0.5:8099`.
3. Key: the gateway's `AUTH_TOKEN`; any value when the gateway sets none.
4. Models: `funasr`, `funasr-2pass`.
5. Price: charge per request. A transcript has no billable output tokens, and text length would need a character rule the gateway does not report.

## Models

| Model | Behaviour |
| --- | --- |
| `funasr` | One pass over each chunk: fastest, no punctuation refresh, whole-file timing only |
| `funasr-2pass` | Streaming pass with sentence polish: slower, keeps per-word timings for subtitles |

## Calling it

```bash
curl http://gateway-host:8099/v1/audio/transcriptions \
  -H "Authorization: Bearer sk-xxx" \
  -F "file=@meeting.mp3" \
  -F "model=funasr" \
  -F "response_format=json"
```

- `file` is required and may be any container ffmpeg reads; the gateway converts it to 16 kHz mono itself.
- `response_format`: `json` (`{"text": "..."}`), `text`, `srt`, `vtt`, `verbose_json`.
- `language` is advisory; `auto` leaves detection to the gateway.
- `prompt` carries hotwords, space- or line-separated, at most 200 characters.

Long recordings stay one request: the gateway splits them at silence and runs the chunks in parallel, so a two-hour file answers in about five minutes. Give clients ten minutes of timeout, and keep `RELAY_TIMEOUT` at 0 on the gateway host.
