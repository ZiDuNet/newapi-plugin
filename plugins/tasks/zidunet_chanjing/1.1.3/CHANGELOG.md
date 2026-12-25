---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.1.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.3]

### Added

- `cj-wan2.2-t2i` is available again. 1.1.2 removed it after a submission answered that the model had been withdrawn, but that answer came from the wrong model code: the withdrawn one is `wan2.2-t2i-flash`, while the code this model forwards to, `wan2.2-t2i`, still creates image tasks. A submission against the live API now returns a task id. It takes 16:9, 9:16, 1:1, 4:3 and 3:4, not 21:9; clarity accepts 1024, 2048 and 4096; a request may ask for one to four images.

### Fixed

- A `cj-wan2.2-t2i` request naming an aspect ratio or clarity tier the model does not accept is now refused locally with the accepted set, in the same way as the other image models.
