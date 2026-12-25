---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.2"
locale: "en"
translations:
  zh-CN: "CHANGELOG.zh-CN.md"
---
# Changelog

## [1.0.2]

### Fixed

- Downloading a finished video works. The artifact hook read a `taskId` field the host does not provide at that stage — it passes `upstreamTaskId` — so the lookup came back empty, the host fell back to its own download address, and its loop guard answered `502 artifact_request_proxy_loop` instead of the file. Every task could be created and polled to `completed`, and none of them could be downloaded.
- A task submitted with a reference video now settles at the higher rate. Settlement ran on the polling context, which has no `requestBody`, so the reference-video check always saw zero and billed the plain-text rate — on 720p and 1080p that undercharges by the difference between the two tiers. Whether a reference video was attached is now recorded when the task is submitted and read back at settlement.
