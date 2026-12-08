---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.0.7"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.7]

### Fixed

- A reference model such as `minmax-h3-r2v` without any material is now refused before the request leaves the gateway, naming the fields that carry it. It used to slip through and come back as the vendor's "MiniMax H3缺少参考素材" after a submission was already billed.
- Media lists accept the `{url}` objects the vendor returns as well as plain urls. They used to be stringified into `[object Object]`.
