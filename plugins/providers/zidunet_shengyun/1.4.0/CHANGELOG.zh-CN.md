---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.0"
locale: "zh-CN"
---
# 更新日志

## 1.4.0

### 新增

- 插件名改为中文「声云语音平台」。
- `sy-transcribe-submit` 挂在 `POST /v1/audio/transcriptions`：立刻返回上游任务号，不再把请求挂几分钟。
- `sy-transcribe-result` 挂在 `POST /v1/chat/completions`：用任务号查询，结果形状与 `sy-transcribe` 一致，支持 `json` / `text` / `verbose_json` / `srt` / `vtt`。
- 等待改由客户端控制，长音频不再有 60–100 秒网关超时被截断的风险。

### 说明

- 取代 `zidunet_sy-tts`、`zidunet_sy-asr`、`zidunet_sy-transcribe`。三个旧插件仍可安装，已有渠道继续可用，但新部署建议用本插件。
