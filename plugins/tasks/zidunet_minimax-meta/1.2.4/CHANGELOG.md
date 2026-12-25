---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.2.4] - 2026-12-26

### Added

- Community plugin `zidunet_minimax-meta`, using the author-prefixed key required for this repository, serves `MiniMax-H3`, `happywan`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0` and `seedance-2.5` through the OpenAI Video (`/v1/videos`), OpenAI Responses (`/v1/responses`) and generic task (`/v1/tasks/zidunet_minimax-meta`) interfaces.
- Added `-mt` aliases for every supported model: `MiniMax-H3-mt`, `happywan-mt`, `seedance-2.0-mini-mt`, `seedance-2.0-fast-mt`, `seedance-2.0-mt` and `seedance-2.5-mt`.
- Requests using an alias are sent to the same upstream model and report the same billing usage fields as the canonical name; the alias remains the client-facing and billing model name.

### Migration

- If you installed the earlier unprefixed `minimax-meta` plugin, install `zidunet_minimax-meta` as a new plugin and recreate its channels and model prices; the gateway does not migrate a renamed plugin key.
- If you plan to sell an alias model, configure a price expression for the `-mt` model name as well; existing prices for the canonical model names do not automatically apply to the alias names.

[1.2.4]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_minimax-meta/1.2.4/plugin.js
