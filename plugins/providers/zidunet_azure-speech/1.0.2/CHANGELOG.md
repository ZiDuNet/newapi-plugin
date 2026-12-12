---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.2]

### Fixed

- An English, Japanese or other non-Chinese voice now speaks its own locale: SSML `xml:lang` follows the voice name instead of the channel's default `zh-CN`.
- Chinese text sent to a non-Chinese voice is refused with an explanation. Azure answers that combination with HTTP 200 and zero bytes, so the caller paid for silence; the same case now comes back as a clear request error, and an empty upstream body names the language mismatch as its likely cause.
