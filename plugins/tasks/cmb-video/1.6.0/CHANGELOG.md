---
changelogVersion: 1
plugin: "cmb-video"
version: "1.6.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.6.0]

### Added

- Seedance models accept `-1` seconds and let the model pick a length inside its own range.
- MiniMax H3 accepts `generate_audio` like every other model. Its output already carries an audio track.

### Migration

- Clone the twelve `cmb-` models into the Task Plugin channel, grant them to the token clients will use, and set the video price per second for each. A model whose price is left at zero is free.
- Set each model's `endpoints` field as an object, for example `{"openai-video": "/v1/videos"}`, so the model appears under the video category. An array form passes validation but is skipped by the pricing view.
