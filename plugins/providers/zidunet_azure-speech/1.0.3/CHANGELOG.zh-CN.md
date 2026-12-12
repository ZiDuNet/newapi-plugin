---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.3"
locale: "zh-CN"
---
# 更新记录

## [1.0.3]

### 修复

- `zh-CN-Xiaoxiao:DragonHDFlashLatestNeural`、`zh-CN-Bo:MAI-Voice-2.1` 这类 HD 音色名之前被判成非法音色，原因是音色名校验不允许冒号。现在可以用了，两个都对着上游实测过。
