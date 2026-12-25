---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.1.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.1.2]

### Removed

- Four models that cannot run on the current upstream account are no longer declared: `cj-seedance-2.0-lite-wetoken`, `cj-seedance-2.0-lite-mini`, `cj-seedance-fast-2.0-lite-wetoken` and `cj-wan2.2-t2i`. All four were submitted against the live API and rejected — the three Seedance entries answer "当前模型所选参数的蝉豆价格未配置", and `wan2.2-t2i` answers "该模型已下架". The plugin now declares the six models that were confirmed to create tasks: Kling 3.0, Kling 3.0 turbo, Wan 3.0, MiniMax H3 r2v, Seedream 4.0 and Seedream 5.0 pro.

### Fixed

- Seconds are now checked against the range of the model that receives them. The old code accepted 1 to 60 seconds for every model, so a value outside a model's real range reached the upstream and came back as an upstream error, which reads as a plugin fault rather than a bad parameter. The measured ranges are 5–15 for both Kling models, 2–30 for Wan 3.0 and 5–15 for MiniMax H3 r2v.
- Aspect ratio is now checked per model. One six-value list was applied to every model, which let through `21:9` for Kling, Wan 3.0 and Seedream 4.0, plus `4:3` and `3:4` for Kling — all rejected upstream. `auto` and `adaptive`, which the video models do accept, were previously rejected locally.
- An aspect ratio derived from `size` is now checked the same way as an explicit `aspect_ratio`. Previously `size: "1024x768"` bypassed the check that `aspect_ratio: "4:3"` was subject to.
- A missing duration now defaults to the model's own minimum instead of a fixed 5 seconds, so a request without `seconds` cannot fall below the model's lower bound.

### Docs

- `README.md` had been committed as an empty file; it now documents the channel setup, the six models, the endpoints, billing and the per-model parameter limits.
