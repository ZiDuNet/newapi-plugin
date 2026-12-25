---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.1"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.1]

### 修复

- `size` 现在在任务接口上同样生效。1.0.0 只在请求走 `/v1/videos` 时翻译 `size`，从 `/v1/tasks/zidunet_routerbox` 提交并改用 `size` 代替 `ratio` 与 `resolution` 的请求，该字段会被丢弃并静默回落到模型默认值。现在 `size` 接受像素（`1280x720`）或档位（`720p` / `1080p` / `2k` / `4k`）两种写法，推导出的值会按该模型自己的档位校验——`3840x2160` 不会再被送到只提供 480p 和 720p 的模型上。显式传入的 `ratio` 或 `resolution` 仍然优先。

### 新增

- 接受厂商文档里的两个字段别名：`faceProcessing`（对应 `face_processing`）与 `omni_reference_task_type`（对应 `task_mode`）。
- 自行拼好 `references` 的调用方，现在可以在支持该字段的模型上直接透传这个数组，不再只能由插件从 `images` / `videos` / `audios` 构造。向不接受该字段的模型传 `references` 会被本地拒绝，`@图片N` 标记的要求同样适用。
