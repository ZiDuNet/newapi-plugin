---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.0.2"
locale: "zh-CN"
---
# 更新记录

## [1.0.2]

### 修正

- `input_images` 与 `input_video_seconds` 改为始终上报，上游不给就报 `0`。`task.usage.input_image_count` 在上游是可选字段，价格表达式一旦对缺失的事实做乘法，会直接报 `invalid operation: <nil> * number`，整个任务结算失败。补 0 之后 `u("input_images") * 单价` 这种写法在任何任务上都安全。
- `seconds` 增加回落：上游没给输出秒数就用提交时的时长，再没有就报 `0`，保证这个字段永远存在。

## [1.0.1]

### 变更

- 每个模型带自己的用量档位，定价页只列它真正会输出的分辨率行。`MiniMax-H3` 现在只有五行（480p、512p、768P、1080p、2K），不再混进 720p 和 4k。
- 每份档位都声明全部四个用量字段，因为档位会替换默认 schema，少一个字段就会让已存的价格表达式报 `model_price_error`。

## [1.0.0]

### 新增

- 接入秘塔视频生成，六个模型，按秒计价，`/metaso` 原生路由加 OpenAI Video 协议。

### 修正

- `processing` 映射为进行中；分辨率改为提交时缓存；分辨率写法照抄上游；`2K` 限制 15 秒。
