---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.1]

### Fixed

- The content type of a synthesis answer now follows `response_format` instead of the upstream header, which labelled raw audio `audio/basic` and riff audio `audio/x-wav`. A client asking for `wav`, `opus` or `pcm` now gets `audio/wav`, `audio/ogg` or `audio/pcm`.
- `verbose_json` reports the locale the recogniser detected when the request asked for `auto`, instead of echoing the word `auto`.
