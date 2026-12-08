---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.1.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.1.0

### Added

- `sy-summary` on `POST /v1/chat/completions`: the transcript goes in a user message, the summary comes back as an OpenAI chat completion. Synchronous, up to 20000 characters, no streaming.

### Notes

- Replaces `zidunet_sy-tts`, `zidunet_sy-asr` and `zidunet_sy-transcribe`. The three remain installable; a channel built on them keeps working, but new deployments should use this one.
