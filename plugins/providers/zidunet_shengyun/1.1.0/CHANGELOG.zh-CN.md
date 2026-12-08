---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.1.0"
locale: "zh-CN"
---
# 更新日志

## 1.1.0

### 新增

- `sy-summary` 挂在 `POST /v1/chat/completions`：转写文本放进 user 消息，摘要以 OpenAI chat completion 形状返回。同步接口，单次 ≤20000 字，不支持流式。

### 说明

- 取代 `zidunet_sy-tts`、`zidunet_sy-asr`、`zidunet_sy-transcribe`。三个旧插件仍可安装，已有渠道继续可用，但新部署建议用本插件。
