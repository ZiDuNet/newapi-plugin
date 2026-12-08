---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.2.0"
locale: "zh-CN"
---
# 更新日志

## 1.2.0

### 新增

- `sy-denoise` 挂在 `POST /v1/audio/translations`：上传音频，返回降噪后的 16 kHz 单声道 WAV。支持 wav、mp3、flac、m4a、aac、ogg、opus、amr；上游先存文件再取，同一个客户端请求内完成，只计一次费。

### 说明

- 取代 `zidunet_sy-tts`、`zidunet_sy-asr`、`zidunet_sy-transcribe`。三个旧插件仍可安装，已有渠道继续可用，但新部署建议用本插件。
