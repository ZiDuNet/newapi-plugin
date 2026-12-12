---
translations:
  zh-CN: README.zh-CN.md
---
# Azure Speech

Azure AI Speech behind one channel, with the OpenAI audio protocol on the outside: **synthesis** on `POST /v1/audio/speech`, **recognition** on `POST /v1/audio/transcriptions`. Two models, one subscription key.

## Channel setup

- Channel type **Task Plugin (61)**.
- Base URL: any value; both real addresses are channel settings (`Synthesis URL`, `Transcription URL`), so change the region there.
- Key: the resource's **subscription key** (not a 10-minute token). It travels upstream in `Ocp-Apim-Subscription-Key`.
- Add `azure-tts` and/or `azure-stt` to the channel, the token and its group.

Defaults, measured against `eastus`:

| Setting | Default |
| --- | --- |
| Synthesis URL | `https://eastus.tts.speech.microsoft.com/cognitiveservices/v1` |
| Transcription URL | `https://eastus.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2024-11-15` |
| Default voice | `zh-CN-XiaoxiaoNeural` |
| Default locale | `zh-CN` |

The two directions sit on different hosts, which is why the plugin keeps them in the channel config instead of one Base URL. Anything other than `eastus` also needs the host in the plugin's `allowedHosts` list if you want other hooks to reach it; the relay itself is not restricted.

## `azure-tts` — `POST /v1/audio/speech`

```json
{ "model": "azure-tts", "input": "今天下午三点开会。", "voice": "zh-CN-XiaoxiaoNeural", "response_format": "mp3", "speed": 1 }
```

| Field | Meaning |
| --- | --- |
| `input` | 1–10 000 characters |
| `voice` | Azure voice name, or an OpenAI name (below) |
| `language` | Locale for `xml:lang`, e.g. `zh-CN`, `en-US` |
| `response_format` | `mp3` (default), `wav`, `opus`, `pcm` |
| `speed` | 0.25–4, written as SSML `prosody rate` |
| `style` | Optional SSML style, e.g. `cheerful`, `newscast` (not every voice has styles) |
| `pitch` | Optional `prosody pitch`, e.g. `+2st` |

Output formats: `mp3` → 24 kHz 96 kbps, `wav` → 24 kHz 16-bit mono PCM, `opus` → Ogg Opus, `pcm` → raw 24 kHz 16-bit mono.

OpenAI voice names map onto Chinese neural voices, so an existing client keeps working: `alloy`/`nova` → `zh-CN-XiaoxiaoNeural`, `echo` → `zh-CN-YunxiNeural`, `onyx` → `zh-CN-YunjianNeural`, `fable` → `zh-CN-XiaoyiNeural`, `shimmer` → `zh-CN-XiaohanNeural`, and the rest of the 13 names to neighbouring `zh-CN` voices. A misspelt name fails instead of silently changing the voice.

### Length, latency and size, measured

| Characters | Time | Audio |
| --- | --- | --- |
| 1 500 | 4.8 s | 2.8 MB |
| 3 000 | 5.8 s | 5.7 MB |
| 6 000 | 12.5 s | 11 MB |
| 20 000 | 40 s | 37 MB |

`eastus` accepted 22 000 Chinese characters (66 KB of SSML), so neither the documented 64 KB body nor the 10-minute output cap is enforced there. The plugin still refuses past 10 000 characters: past that, latency and the response body hurt more than the character count does. Longer text belongs in several calls; the plugin cannot concatenate audio, because the host gives it no base64 decoder.

## `azure-stt` — `POST /v1/audio/transcriptions`

multipart: `file` plus form fields.

| Field | Meaning |
| --- | --- |
| `file` | The recording, under 5 hours and 500 MB; mp3, wav, flac, ogg/opus, m4a, wma, aac, amr, webm |
| `language` | Locale (`zh-CN`, `en-US`, `ja-JP`) or a short form (`zh`, `en`, `yue`); `auto` or empty lets Azure detect it |
| `response_format` | `json` (default), `text`, `verbose_json`, `srt`, `vtt` |
| `prompt` | Free text sent as `biasing.phrases`, useful for names and jargon |
| `diarization` | `true` adds `diarization.enabled` with up to 8 speakers; `verbose_json` then carries `speaker` per segment |

This is the **fast transcription** API: synchronous, faster than real time, display text with punctuation, per-word offsets. Measured: a 3.5-minute mp3 answered in 3.8 s. It is also the cheapest path at $0.36 per audio hour.

`verbose_json` returns `{task, language, duration, text, segments[]}`; `phraseList` is refused by `api-version=2024-11-15` (400 Invalid JSON format) and the same phrases go under `biasing`, which the plugin does; `srt`/`vtt` are built from the phrase offsets with millisecond precision. There is no streaming and no `translate`: Azure's translation needs another endpoint, and the host's `/v1/realtime` cannot relay binary frames anyway.

## Pricing (Azure S0, USD)

| Capability | List price |
| --- | --- |
| Neural TTS (real-time and batch) | $15 / 1M characters |
| Neural HD TTS | $30 / 1M characters |
| Fast transcription | $0.36 / audio hour |
| Real-time transcription | $1 / audio hour |

Free tier per month: 0.5M TTS characters, 5 audio hours of real-time recognition.

### Billing in New API

- `azure-tts`: price the **input** side per token (1 character = 1 input token, the host estimates it) and set the audio output price to 0. A per-request price would overcharge a 20-character greeting and undercharge a 10 000-character article by three orders of magnitude.
- `azure-stt`: there is no token count in the response, so price it **per request**. At $0.36/hour a per-request price matching your usual clip length keeps the margin honest; a 3-minute clip costs about $0.018.

## Failure modes

| Symptom | Cause |
| --- | --- |
| `azure_unauthorized` | Wrong key, or the key belongs to another region than the URL host |
| `azure_rate_limited` | 30 transactions per second on S0, 20 per minute on F0 |
| `azure_upstream_error` with a `definition` message | The STT form was rejected; check `language` |
| 500 `convert_request_failed` | The plugin refused the request; the message names the field |
| Empty audio | The voice has no styles, or `style` does not exist for that voice |

## Self-check

```bash
# upstream shape, no gateway
curl -sS -X POST "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1" \
  -H "Ocp-Apim-Subscription-Key: $KEY" -H 'Content-Type: application/ssml+xml' \
  -H 'X-Microsoft-OutputFormat: audio-24khz-96kbitrate-mono-mp3' \
  --data-binary '<speak version="1.0" xml:lang="zh-CN"><voice name="zh-CN-XiaoxiaoNeural">测试</voice></speak>' -o out.mp3
curl -sS -X POST "https://eastus.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2024-11-15" \
  -H "Ocp-Apim-Subscription-Key: $KEY" -F 'audio=@out.mp3;type=audio/mpeg' -F 'definition={"locales":["zh-CN"]}'
```

## Voice and language list

`docs/voices/azure-speech-voices.md` lists all 1 041 voices and 154 locales (99 Chinese voices, with gender, voice type and styles); `docs/voices/azure-speech-voices.json` holds the same as data. Refresh it with the `voices/list` curl in that file.
