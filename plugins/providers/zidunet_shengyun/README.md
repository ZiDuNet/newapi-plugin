---
translations:
  zh-CN: README.zh-CN.md
---
# Shengyun Voice Platform

The whole Shengyun (TalentedSoft) demo service behind one channel: synthesis, voice cloning, recognition in 119 languages and dialects, and transcription with timings. **One model per capability** — the OpenAI-compatible URL stays native (`/v1/audio/speech`, `/v1/audio/translations`, `/v1/audio/transcriptions`), and the model name picks the endpoint.

## Channel setup

- Channel type **Task Plugin (61)**. The plugin declares no legacy channel types.
- Base URL `https://talented.sinicloud.com` (public demo host, so not a default).
- Any key works: the upstream asks for none. `test123` is fine.
- Add every model you sell to the channel and to the token: `sy-tts`, `sy-tts-clone`, `sy-asr`, `sy-asr-zh-en-yue`, `sy-asr-multilingual`, `sy-transcribe`, `sy-transcribe-submit`, `sy-transcribe-result`, `sy-summary`, `sy-denoise`.

## Models and endpoints

| Model | Endpoint | Purpose |
| --- | --- | --- |
| `sy-tts` | `POST /v1/audio/speech` | Fixed-voice synthesis, 17 voices |
| `sy-tts-clone` | `POST /v1/audio/translations` | Voice cloning from a reference WAV |
| `sy-asr` | `POST /v1/audio/transcriptions` | One sentence: Mandarin or Southern Min |
| `sy-asr-zh-en-yue` | `POST /v1/audio/transcriptions` | Mandarin / English / Cantonese |
| `sy-asr-multilingual` | `POST /v1/audio/transcriptions` | 119 languages, or `auto` detect-then-transcribe |
| `sy-transcribe` | `POST /v1/audio/transcriptions` | Audio or video, with timings and subtitles |
| `sy-transcribe-submit` | `POST /v1/audio/transcriptions` | Two-phase: submit, get a task id |
| `sy-transcribe-result` | `POST /v1/chat/completions` | Two-phase: poll the task id for the transcript |
| `sy-summary` | `POST /v1/chat/completions` | Transcript to summary, OpenAI chat shape |
| `sy-denoise` | `POST /v1/audio/translations` | Noise reduction, audio in and WAV out |

Four routes share `/v1/audio/transcriptions`; each claims one exact model name, so a request always lands on the endpoint its model names.

### `sy-tts` — JSON body

```json
{ "model": "sy-tts", "input": "今天下午三点开会。", "voice": "xiaoying", "response_format": "wav", "speed": 1, "volume": 1 }
```

- `input` 1–1000 characters. Longer text comes back as a clear URL-length error.
- `voice` — alias or a raw `lanid-spkid` pair:

| Group | Voices |
| --- | --- |
| Mandarin | `xiaoying`, `xiaotian`, `xiaoguo`, `xiaozhi`, `xiaoman`, `xiaoya`, `xiaotong` |
| Southern Min, Xiamen | `nan-xm-f`, `nan-xm-m`, `nan-xm-k` |
| Southern Min, Jinjiang | `nan-jj-f`, `nan-jj-m` |
| Southern Min, Zhangzhou | `nan-zz` |
| Southern Min, Taiwan | `nan-tw` |
| Mandarin, Taiwan | `zh-tw` |
| English | `en-us`, `en-gb` |

- `language` picks a group's default voice when `voice` is absent: `zh`, `zh-tw`, `nan`, `nan-xm`, `nan-jj`, `nan-zz`, `nan-tw`, `en`, `en-us`, `en-gb`. Unknown values fail loudly; the vendor would silently fall back to Mandarin.
- `response_format` — `wav` only. `speed` 0.2–5, `volume` 0–1.5. Output is 16 kHz mono 16-bit WAV.
- OpenAI voice names (`alloy`, `nova`, `shimmer` …) fall back to the channel's **default voice** instead of failing; a misspelt voice still fails. Turn on the channel switch **answer WAV whatever response_format says** if your client insists on mp3.

### `sy-tts-clone` — multipart

| Part | Content |
| --- | --- |
| `file` | Reference recording, **WAV** (3–15 s suggested) |
| `prompt` | Text to read in the cloned voice, 1–1000 characters |

The plugin uploads the reference, then synthesises; one client request is still one upstream call chain and one charge. Convert mp3 with `ffmpeg -i ref.mp3 -ar 16000 -ac 1 ref.wav` — the vendor takes WAV only, and the host cannot transcode for you.

### `sy-asr` — multipart, WAV only

| Part / field | Content |
| --- | --- |
| `file` | WAV clip |
| `language` | `putonghua` (default) or `minnanyu` |
| `response_format` | `json` (default) or `text` |

Aimed at short clips (one sentence); for long recordings use `sy-transcribe`.

### `sy-asr-zh-en-yue` — multipart, WAV only

| Part / field | Content |
| --- | --- |
| `file` | WAV clip |
| `language` | `zh` (default), `en`, `yue` |
| `response_format` | `json` or `text` |

### `sy-asr-multilingual` — multipart, WAV only

| Part / field | Content |
| --- | --- |
| `file` | WAV clip |
| `language` | id from the 119-entry table, an alias such as `en`, or `auto` |
| `response_format` | `json` or `text` |

With `auto` the plugin detects the language first and then transcribes the same audio with the detected id, so the client gets a transcript; the JSON reply also carries the detected `language`. A wrong language does not error; it returns a plausible-looking transcript in the wrong language, so ids are validated against the table.

Long text does not fit one call: the vendor keeps the text in a GET URL, so about 650 Chinese characters (6000 encoded characters) is the ceiling and 1000 characters is the hard limit. Split it the way the vendor's own front end does — accumulate characters until the encoded length approaches the budget, prefer breaking after `。！？.!?；;` or a newline — synth each piece, then concatenate the PCM (all pieces are 16 kHz mono 16 bit). `docs/shengyun-tts-long-text.py` in the API document folder does exactly that with three concurrent calls and a wave merge.

### `sy-transcribe` — multipart, audio or video

| Part / field | Content |
| --- | --- |
| `file` | wav, mp3, m4a, aac, flac, ogg, opus, webm, mp4, mov, mkv, avi, m4v, 3gp, amr |
| `response_format` | `json` (default), `text`, `verbose_json`, `srt`, `vtt` |

Two-phase alternative: `sy-transcribe-submit` takes the same multipart request and answers `{task_id, status, poll}` in about a second; poll `sy-transcribe-result` on `POST /v1/chat/completions` with `{"task_id": "..."}` for the transcript. The client owns the wait, so a long recording never holds a request past a gateway timeout.

The vendor accepts files only; a URL is refused upstream (`请先下载视频`) and real-time URL jobs live on a socket, so download the media first. Long jobs are polled up to 28 times (~3 minutes); a still-running job fails with its task id.

## Billing

Recommend `model_price` (per-request) on all six models: every request is one vendor call chain regardless of length. Suggested shape — see the API document for the price table.

## Limits worth knowing

- Recognition and cloning take **WAV only**; mp3 uploads are refused before spending a vendor call.
- The clone route uses `/v1/audio/translations` because it is the only registered audio path that accepts text plus a file.
- Translation (source → target language) has no HTTP endpoint upstream; it runs over socket.io and needs a bridge. It is not part of this plugin.
- Denoise, voiceprint, spoof detection and video summary exist upstream but are not exposed yet.

## 计费

`sy-tts` 与 `sy-tts-clone` 按**输入文本字符**计：宿主把文本估成输入 token，字符数即输入 token 数，所以给「输入」定价、把「音频输出」设为 0。别按次固定价——单次上限 1000 字，长短文本成本差几十倍。
识别、转写、降噪、摘要没有可计的输出量，按次定价。
