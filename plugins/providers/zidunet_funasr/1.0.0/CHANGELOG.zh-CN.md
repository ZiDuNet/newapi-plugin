---
changelogVersion: 1
plugin: "zidunet_funasr"
version: "1.0.0"
locale: "zh-CN"
---
# 更新记录

## [1.0.0]

### 新增

- 一个渠道接入自建 FunASR 网关的语音转写，入口 `POST /v1/audio/transcriptions`。
- `funasr` 每段音频跑一遍；`funasr-2pass` 要求网关走精修模式，保留逐字时间戳。
- `response_format` 支持 `json`、`text`、`srt`、`vtt`、`verbose_json`。
- `prompt` 作为热词透传；`language` 除 `auto` 外都透传。
