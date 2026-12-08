---
changelogVersion: 1
plugin: "zidunet_sy-asr"
version: "1.0.3"
locale: "zh-CN"
---
# 更新日志

## 1.0.3

### 新增

- 模型 `sy-asr-zh-en-yue`：中文 / 英文 / 粤语识别，`language` 取 `zh` / `en` / `yue`，对应上游 `/ajax/asrfile` 的 `type=asr` / `mn-asr` / `sex-asr`。
- 模型 `sy-asr-multilingual`：119 种语言 + 19 种中文方言，`language` 接受语言 id、常用 ISO 别名或语言名；`language=auto` 走 `/multilingual_asr/api/detect_language` 只返回语种与置信度。
- 三个模型共用 `POST /v1/audio/transcriptions`，按 `model` 分流，互不干扰。

### 变更

- `sy-asr` 改为走上游一句话识别端点 `/ajax/wechat/dotcasr_proxy`（`wav_file` + `asr_type`），并支持 `language=putonghua|minnanyu`。
- `language` 的非法值直接报错，不再静默按默认语种处理。

### 迁移

- 渠道 Base URL 不变，`sy-asr` 的请求字段 `model` / `file` / `response_format` 不变；只新增了 `language`。
- 令牌需把 `sy-asr-zh-en-yue`、`sy-asr-multilingual` 也加进可用模型才能调用新模型。
