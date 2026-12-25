---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.4"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.4]

### Changed

- The Seedance 2.5 per-second model is now called `seedance-2.5-rb`. It keeps the upstream name in the channel model mapping (`seedance-2.5-rb` → `seedance-2.5`), so what is sent to RouterBox is unchanged.
- Why: `zidunet_minimax-meta` declares a model of the same name, and one model name can belong to only one usage schema. With both plugins declaring `seedance-2.5`, the pricing layer read this plugin's usage through the other plugin's schema, which has no `reference_seconds` field. A task submitted with a reference video reports its seconds there, so the price evaluated to zero and the job ran free.

### Migration

- Re-select the models on every RouterBox channel: `seedance-2.5` is gone and `seedance-2.5-rb` replaces it. Keep or add the model mapping `seedance-2.5-rb` → `seedance-2.5` so requests still reach the upstream name.
- Set a price for `seedance-2.5-rb` per resolution tier.
