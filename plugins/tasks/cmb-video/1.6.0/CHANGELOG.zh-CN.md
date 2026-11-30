---
changelogVersion: 1
plugin: "cmb-video"
version: "1.6.0"
locale: "zh-CN"
---
# Changelog

## [1.6.0]

### Added

- Seedance 各模型接受 `-1` 秒，由模型在自己的区间内自行选择长度。
- MiniMax H3 与其它模型一样接受 `generate_audio`。它的成片本来就带音轨。

### Migration

- 把 12 个 `cmb-` 模型加入任务插件渠道、授权给客户端使用的令牌，并逐个设置视频每秒单价。单价留 0 会被当作免费。
- 把每个模型的 `endpoints` 字段写成对象，例如 `{"openai-video": "/v1/videos"}`，模型才会出现在视频分类下。写成数组能通过校验，但定价视图会跳过。
