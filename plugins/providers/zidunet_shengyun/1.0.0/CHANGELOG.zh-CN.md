---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.0.0"
locale: "zh-CN"
---
# 更新日志

## 1.0.0

### 新增

- 一个渠道接入整套声云服务：`sy-tts`、`sy-tts-clone`、`sy-asr`、`sy-asr-zh-en-yue`、`sy-asr-multilingual`、`sy-transcribe`，每个能力一个模型名。
- 四条路由共用 `/v1/audio/transcriptions`，由模型名决定上游端点。
- 17 个固定音色：普通话、闽南语（厦门 / 晋江 / 漳州 / 台湾）、台湾普通话、英语，并支持用 `language` 取分组默认音色。
- 用参考 WAV 克隆音色，一次客户端请求内部走两步上游调用。
- 119 语种表，支持别名匹配与 `language=auto` 自动检测。

### 说明

- 取代 `zidunet_sy-tts`、`zidunet_sy-asr`、`zidunet_sy-transcribe`。三个旧插件仍可安装，已有渠道继续可用，但新部署建议用本插件。
