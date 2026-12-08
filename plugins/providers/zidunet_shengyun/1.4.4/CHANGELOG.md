---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.4"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## 1.4.4

### Fixed

- `sy-transcribe-result` takes the output format from a system message (`srt`, `format=srt`, …) instead of `response_format`. The chat route only accepts an object there and answers 400 to a string, so a client asking for `srt` never reached the plugin.

### Notes

- `messages[user].content` carries the task id; `format` is optional and defaults to json.
