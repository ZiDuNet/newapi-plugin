---
changelogVersion: 1
plugin: "zidunet_cmb-image"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.3]

### Changed

- **Breaking**: the plugin key is now `zidunet_cmb-image` (was `zidunet_cumob`), so it lines up with `zidunet_cmb-video`. A key is a plugin's identity: an installed gateway will not migrate on its own, reinstall the plugin and rebuild the channel and prices.
- Model names and behaviour are unchanged, so the 18 `cmb-` image models keep working after the reinstall.
- Display name is now "CMB Image", matching the CMB video plugin.
