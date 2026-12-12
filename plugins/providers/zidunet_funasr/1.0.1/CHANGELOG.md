---
changelogVersion: 1
plugin: "zidunet_funasr"
version: "1.0.1"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.1]

### Changed

- The default Base URL is `http://funasr-gateway:8099`, the service name of the documented compose file, instead of loopback. A loopback default only works when the gateway shares the host with New API, and fails silently behind a container network.

### Migration

- A channel created from 1.0.0 keeps the address it saved. Edit the channel's Base URL to the gateway address you actually run: the compose service name resolves inside the same compose network, otherwise use the host address and port.
