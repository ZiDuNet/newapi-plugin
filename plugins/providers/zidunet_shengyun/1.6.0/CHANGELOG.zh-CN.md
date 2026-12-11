---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.6.0"
locale: "zh-CN"
---
# 更新记录

## [1.6.0]

### 新增

- 渠道设置两项：默认音色；以及「不论 response_format 都回 WAV」开关。此前 OpenAI 客户端用默认值调用（`voice: "alloy"`、`response_format: "mp3"`）会被连拒两次。
- OpenAI 音色名（alloy、echo、fable、onyx、nova、shimmer、ash、ballad、coral、sage、verse、marin、cedar）改为回落到渠道默认音色，不再报错。真正拼错的名字仍然拒绝，避免静默选错音色。

### 变更

- 非 WAV 格式的报错现在直接给出 ffmpeg 命令和可以绕开它的渠道开关。
