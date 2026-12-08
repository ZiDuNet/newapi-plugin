---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.4.2

### Fixed

- Denoise download and transcription-result lookup no longer percent-encode the slashes in vendor paths: `/` was becoming `%2F` and the vendor answered 404. Verified against the live service.
- `sy-transcribe-result` now also reads the task id from `messages[user].content`, because the chat route drops a top-level `task_id`.

### Notes

- The synchronous transcription route still polls with `task_id` in the form body, which the vendor accepts.
