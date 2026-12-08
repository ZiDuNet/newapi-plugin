---
locale: en
---
# Shengyun Transcription

Transcribes a whole audio or video file into text with millisecond timings. The vendor runs the job asynchronously and keeps the result under a task id; the plugin turns that into a single synchronous call. One model, `sy-transcribe`.

It shares `/v1/audio/transcriptions` with [`zidunet_sy-asr`](../zidunet_sy-asr) and splits by model: `sy-asr` is short synchronous audio with no timings, `sy-transcribe` is long audio or video with segments.

## Channel setup

- Channel type **Task Plugin (61)**.
- Base URL `https://talented.sinicloud.com`. A public demo host, so the plugin does not make it a default.
- Any key works: the upstream asks for none.
- Add `sy-transcribe` to the models of your token.

## Model and endpoint

| Endpoint | Purpose | Model |
| --- | --- | --- |
| `POST /v1/audio/transcriptions` | Uploads audio or video as `multipart/form-data`, answers text, timings or subtitles. | `sy-transcribe` |

## Request fields

| Field | Required | Notes |
| --- | --- | --- |
| `file` | yes | Audio or video: `wav`, `mp3`, `m4a`, `aac`, `flac`, `ogg`, `opus`, `webm`, `mp4`, `mov`, `mkv`, `avi`, `m4v`, `3gp`, `amr`. |
| `model` | yes | `sy-transcribe` |
| `response_format` | no | `json` (default), `text`, `verbose_json`, `srt`, `vtt` |
| `language` | no | Ignored: the model does Mandarin only |
| `prompt`, `temperature` | no | Ignored |

```bash
curl https://your-gateway/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@meeting.mp4 \
  -F model=sy-transcribe \
  -F response_format=verbose_json
```

```json
{
  "task": "transcribe",
  "language": "zh",
  "duration": 4.219,
  "text": "今天下午三点开会,请大家提前准备材料。",
  "segments": [
    { "id": 0, "start": 0, "end": 2.1, "text": "今天下午三点开会," },
    { "id": 1, "start": 2.1, "end": 4.219, "text": "请大家提前准备材料。" }
  ]
}
```

`srt` and `vtt` come back as subtitle text with seconds (the vendor reports milliseconds). Silent segments are dropped; when the vendor only fills the whole text and leaves the segments empty, that text becomes a single cue.

## Limits

- **One call waits about three minutes at most.** The job is asynchronous upstream, so the plugin polls for you: 1.5 s first, then every 6 s, at most 28 times (the host allows 32 `next` requests). A timeout answers 504 with the vendor's task id — cut long media into smaller pieces.
- **Mandarin only.** The demo centre has other languages and dialects; this plugin does not claim them.
- **Cue boundaries come from the vendor's own segments,** not from re-splitting on punctuation; when the vendor collapses a whole file into one segment, the subtitle has one cue.
- A container the vendor cannot decode does not raise an error: it returns an **empty transcript** (a video without an audio track, for instance).
- Public demo host with `test123` baked in; no quota promise.

## Billing

The upstream reports no usage, so one call records 0 tokens. Price this model per call (or per minute you compute yourself) rather than with a token multiplier.
