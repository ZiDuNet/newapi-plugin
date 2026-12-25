---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.1]

### Fixed

- `size` now works on the task endpoints as well as on the OpenAI Video path. 1.0.0 only translated `size` when the request came through `/v1/videos`, so a call to `/v1/tasks/zidunet_routerbox` that used `size` instead of `ratio` and `resolution` had the field dropped and silently fell back to the model defaults. `size` now accepts either pixels (`1280x720`) or a tier (`720p` / `1080p` / `2k` / `4k`), and the derived values are checked against the model's own tiers — a `3840x2160` request no longer reaches a model that only offers 480p and 720p. An explicit `ratio` or `resolution` still takes precedence.

### Added

- The two field aliases the vendor documents are accepted: `faceProcessing` for `face_processing`, and `omni_reference_task_type` for `task_mode`.
- A caller that builds `references` itself can now pass that array straight through on the models that accept it, instead of the plugin only building it from `images` / `videos` / `audios`. Passing `references` to a model that does not take it is refused locally, and the `@图片N` marker requirement still applies.
