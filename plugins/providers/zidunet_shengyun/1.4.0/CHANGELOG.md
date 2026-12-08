---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.4.0

### Added

- The marketplace name is Chinese: 声云语音平台.
- `sy-transcribe-submit` on `POST /v1/audio/transcriptions`: returns a vendor task id at once instead of holding the request for minutes.
- `sy-transcribe-result` on `POST /v1/chat/completions`: polls that task id and returns the transcript, with `json`, `text`, `verbose_json`, `srt` and `vtt` the same way `sy-transcribe` does.
- The client owns the wait now, so long recordings no longer risk a 60–100 s gateway timeout.

### Notes

- Replaces `zidunet_sy-tts`, `zidunet_sy-asr` and `zidunet_sy-transcribe`. The three remain installable; a channel built on them keeps working, but new deployments should use this one.
