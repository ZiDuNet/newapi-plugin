---
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.2.6] - 2026-12-26

### Fixed

- A task whose status the plugin does not recognize now reports failure instead of staying queued. Upstream sends `queued`, `running`, `processing`, `succeeded`, `failed` and `cancelled`; anything else used to be treated as "still queued", which kept the task polling until the gateway's timeout (three days by default) and held its resources the whole time. It is now reported as a poll failure, so the task fails and refunds after the gateway's retry limit.
- A cancelled task no longer reports that the upstream failed. It says the task was cancelled, since Metaso sends no error object for it.
- A failed task now includes the upstream error code when there is no error message, so the reason is not the generic "task failed" text.

[1.2.6]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_minimax-meta/1.2.6/plugin.js
