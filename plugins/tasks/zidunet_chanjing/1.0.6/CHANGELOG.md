---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.0.6"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.6]

### Fixed

- A duration below one second is now billed and submitted as one second instead of rounding to zero, which submitted `video_duration: 0` and settled the task at no cost.
- A duration above 60 seconds is refused with the limit in the message instead of being silently shortened, so a client asking for a longer video no longer pays for a shorter one.
- Image tasks keep the model they were submitted with, so their outputs are listed as images even when the query reply carries no `model_code`. Previously a multi-image task could be reported as a single video artifact.
- A task that still reports `generating` stays in progress even after the first output URL appears. It no longer settles early and returns a partial set of images.
- Video `clarity` is checked locally against the only tier the vendor accepts, `1080p`, instead of forwarding values such as `720p` that the vendor rejects with an unrelated error.

### Added

- Settlement now uses the duration and image count the vendor reports when the task finishes, rather than the values sent at submission.

### Migration

- Install version 1.0.5 and switch the plugin's target version. No channel setting changes are needed.
