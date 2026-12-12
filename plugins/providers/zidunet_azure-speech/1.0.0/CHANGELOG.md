---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.0]

### Added

- Text to speech as `azure-tts` on `POST /v1/audio/speech`, with mp3, wav, opus and pcm output, 0.25–4 speed, optional `style` and `pitch`, and every one of the 1 041 voices reachable by its full name.
- Speech to text as `azure-stt` on `POST /v1/audio/transcriptions`, synchronous, up to 5 hours and 500 MB per file, answering json, text, verbose_json, srt or vtt.
- `auto` language detection when a request names no locale, hot words through `prompt`, and speaker separation through `diarization` with the speaker written into each `verbose_json` segment.
- OpenAI voice names (`alloy`, `nova`, `echo` …) keep working: each maps to a Chinese voice, while a misspelt name fails instead of silently changing the voice.
- Both directions share one channel and one subscription key; the two upstream hosts are channel settings (`Synthesis URL`, `Transcription URL`), so another region is a configuration change with `eastus` as the default.

### Known limits

- One synthesis call reads at most 10 000 characters. Longer text must be sent in several calls, because the plugin cannot join audio parts.
- There is no streaming and no translation: recognition returns one synchronous answer, so long recordings need a client timeout above 120 seconds.
