---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.6.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.6.1]

### Fixed

- The URL guard refused text the vendor accepts. Measured against the live service: a 8187-character URL answered 200, a 9087-character one answered 414, so the real limit is nginx's 8 KB header — the guard sat at 7000 and cut off around 770 Chinese characters. It now allows 8192, about 900 Chinese characters, and the message states the measured boundary.

### Note

- Long text is slow and heavy: 600 Chinese characters took about 22 s and returned 3.5 MB, 900 took about 31 s and 5.4 MB. Keep client timeouts at 120 s or more.
