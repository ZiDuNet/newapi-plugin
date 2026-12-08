---
translations:
  zh-CN: README.zh-CN.md
---
# Shengyun Speech to Text

Short-clip transcription, three models on one client endpoint, routed by `model`:

| Model | Capability | Upstream |
| --- | --- | --- |
| `sy-asr` | Mandarin and Southern Min short clips | `POST /ajax/wechat/dotcasr_proxy` |
| `sy-asr-zh-en-yue` | Mandarin, English, Cantonese | `POST /ajax/asrfile` |
| `sy-asr-multilingual` | 119 languages + 19 Chinese dialects, `auto` language detection | `POST /multilingual_asr/api/recognize` / `detect_language` |

Timings and subtitles come from `sy-transcribe`.

## Channel setup

- Channel type **Task Plugin (61)**.
- Base URL `https://talented.sinicloud.com`. It is a public demo host.
- Any key works. `test123` is fine.
- Add all three models to your token.

## Endpoint

`POST /v1/audio/transcriptions`, multipart upload, JSON answer.

| Field | Required | Notes |
| --- | --- | --- |
| `model` | yes | One of the three |
| `file` | yes | Audio, **WAV only** |
| `response_format` | no | `json` (default, `{"text":"…"}`) or `text`; `verbose_json`, `srt`, `vtt` need timings this vendor does not return here |

### `language` per model

- `sy-asr`: `putonghua` (default; aliases mandarin / zh / 普通话) or `minnanyu` (minnan / 闽南语).
- `sy-asr-zh-en-yue`: `zh` (default; chinese / mandarin / 中文 / 普通话), `en` (english / 英文 / 英语), `yue` (cantonese / 粤语 / 广东话). Three separate vendor models — no auto-detection; choosing wrong returns transliterated text (measured: English model on Chinese audio returns pinyin).
- `sy-asr-multilingual`: required. A language id (`"0"` Chinese, `"1"` English, `"2"` Japanese, `"4"` Cantonese, `"102"` Sichuan…), a common alias (`zh en ja ko yue fr de ru ar es it vi th id ms hi`), or a name (`"Chinese 汉语"`, `"四川话"`). `auto` runs language detection only and answers `{language:{id,code,name}, confidence}`; call again with that id for the text.

```bash
curl https://your-gateway/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F "model=sy-asr" -F "file=@clip.wav" -F "language=putonghua"
```

```json
{"text": "Today's product review starts at three in meeting room two."}
```

## Limits

- **WAV only.** mp3 comes back as HTTP 200 with `Server error.`; the plugin refuses by name and MIME first.
- **No audio URL.** The plugin forwards client uploads only; it cannot download.
- **Short clips.** For long audio and video use `sy-transcribe`.
- No speaker diarisation.
- Vendor failures often arrive as HTTP 200 with `{"state":"Error","msg":…}`; the plugin maps them to 502 with the vendor text.

## Billing

**Per call.** Give each model a fixed price (per call); no ratio — the vendor charges per invocation regardless of audio length.

## Self-check

```bash
curl -sS -X POST https://talented.sinicloud.com/ajax/wechat/dotcasr_proxy -F "wav_file=@clip.wav;type=audio/wav" -F "asr_type=putonghua"
curl -sS -X POST https://talented.sinicloud.com/ajax/asrfile -F "wav_file=@clip.wav;type=audio/wav" -F "file_type=upload_file" -F "type=asr"
curl -sS -X POST https://talented.sinicloud.com/multilingual_asr/api/recognize -F "audio_file=@clip.wav;type=audio/wav" -F "language_id=0"
```
