---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.7.0"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.7.0]

### 变更

- 插件 key 改为 `zidunet_cmb-video`（市场要求以 GitHub 账号名开头）。已装旧 `cmb-video` 的渠道需要删除并重新创建，模型与配置照原样填。

### 新增

- 新增 `hd` 入参，作为 CMB 的 1080p 高清开关透传，不必为了高清输出另选 `-2k` 模型 id。
- `first_frame` 与 `last_frame` 现在同时接受单元素数组，与 CMB 文档给出的示例一致。

### 修复

- 元素多于一个的 `first_frame` / `last_frame` 数组会被直接拒绝，不再被拼成上游无法识别的逗号串。
