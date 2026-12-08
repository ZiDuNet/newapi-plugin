---
changelogVersion: 1
plugin: "zidunet_cumob"
version: "1.0.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.2]

### Added

- Image generation through CUMOB for eighteen `cmb-` models: the `gpt-image-2` family, `gpt-image-2.5`, `gpt-image-2.6`, their `-lite`, `-pro`, `-vip`, `-flare-vip` and `-sunburst-vip` variants, plus four Gemini image models.
- Reference-image editing from public `http(s)` URLs. The URL is forwarded as-is; a request that carries a base64 payload or a local file is rejected before any quota is reserved.
- Per-image billing through the `count` usage fact, settled against the number of images the vendor actually returns.

### Fixed

- A request carrying `stream` or `partial_images` no longer fails with "stream is not supported". Both fields are dropped and the complete image is returned once.

### Migration

- Create a **Task Plugin (61)** channel with the CUMOB API key as its key, and leave the API address empty to use `https://api.cumob.com`.
- Set each model's `endpoints` field as an object, for example `{"image-generation": "/v1/images/generations"}`. An array form passes validation but is skipped by the pricing view.
- Price each model per image with an expression such as `u("count") * 0.01`, in US dollars per image. A plain number charges once per request, so two images cost the same as one.
