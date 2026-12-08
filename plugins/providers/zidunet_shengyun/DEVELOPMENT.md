---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

Eight decisions that must not be relaxed; each rests on a measurement or on host source, not preference.

1. **Endpoint per model, not per URL.** New API registers only `/v1/audio/speech`, `/v1/audio/translations` and `/v1/audio/transcriptions` (`router/relay-router.go`), and `meta.relay[].incoming_path` can only take over an existing path. Inventing `/shengyun/*` returns 404. Four routes therefore share the transcription path, each with an exact model name and its own fallback.
2. **Cloning lives on `/v1/audio/translations`.** It is the only native audio path that accepts text plus a file (`prompt` + `file`), mapped to the vendor's `text` + `wav_file`.
3. **The plugin never downloads or transcodes.** `ConvertedForm.files[]` forwards client files only; the host cannot fetch a URL or convert mp3 → wav for the provider. WAV is therefore validated up front, and a URL input is refused with a message pointing at ffmpeg.
4. **Recognition takes WAV only.** mp3 against `/ajax/asrfile` returns HTTP 200 with `Server error.`, which would bill the user for nothing.
5. **No URL transcription.** `input_type=url` and `video_url` both answer `请先下载视频`. Real-time URL jobs are socket.io SSE and cannot be relayed.
6. **Language ids are validated.** A wrong id does not error, it returns a wrong-language transcript; ids and aliases come from the vendor's own front-end table.
7. **Cloning billing is one unit.** The upload → synthesise chain runs inside one hook cycle via `next`; the client is charged once.
8. **No translation endpoint.** Upstream exposes only `wss://tc.talentedsoft.com:58120/<namespace>` socket events for translation; a bridge service would be required.
