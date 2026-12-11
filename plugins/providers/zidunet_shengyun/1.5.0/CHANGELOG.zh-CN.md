---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.5.0"
locale: "zh-CN"
---
# 更新记录

## [1.5.0]

### 变更

- `sy-asr-multilingual` 的 `language: "auto"` 现在直接返回转写：插件先探测语种，再用探测到的 id 对同一份音频识别（多一次上游调用）。之前只返回 `{language, confidence}`，客户端得自己再传一次文件。JSON 响应里转写文本旁边会带上探测到的 `language`。

### 已验证

2026-12-12 对着真实服务逐个端点跑通：合成、克隆、三套识别、带时间戳与 SRT 的转写、降噪、摘要，返回均与文档一致。
