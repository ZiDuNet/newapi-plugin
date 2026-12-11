---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.6.0"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.6.0]

### Added

- Channel settings: a default voice, and a switch that answers WAV whatever `response_format` asks for. Before, an OpenAI client sending its defaults (`voice: "alloy"`, `response_format: "mp3"`) was refused twice over.
- OpenAI voice names (alloy, echo, fable, onyx, nova, shimmer, ash, ballad, coral, sage, verse, marin, cedar) now fall back to the channel's default voice instead of failing. Unknown names still fail, so a typo never silently picks a wrong voice.

### Changed

- The refusal for a non-WAV format now names the ffmpeg command and the channel switch that avoids it.
