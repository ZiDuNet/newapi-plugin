---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.3]

### Fixed

- Downloading a finished video now targets the address the artifacts actually live at. The plugin built `/v1/videos/{id}/content`, which is what the vendor's guide documents, but the real artifact address is the task artifact route `/v1/tasks/{id}/artifacts/{artifact}/content` — the same shape the gateway exposes, and the one a direct download from RouterBox resolves to. A download against the documented path does not return the file.
- The artifact request now honours a `HEAD` probe instead of always using `GET`, so a client asking only for headers gets headers.

### Notes

- The artifact route authenticates with either the channel key or a signed `access` parameter. The plugin sends the channel key, so no signature has to be derived.
