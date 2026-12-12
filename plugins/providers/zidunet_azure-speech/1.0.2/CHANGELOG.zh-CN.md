---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.2"
locale: "zh-CN"
---
# 更新记录

## [1.0.2]

### 修复

- 英语、日语等非中文发音人现在按自己的语种朗读：SSML 的 `xml:lang` 跟随音色名，不再用渠道默认的 `zh-CN`。
- 中文文本配非中文音色会被直接拒绝并说明原因。这个组合 Azure 返回 HTTP 200 但音频是 0 字节——用户付了钱听不到声；现在网关侧就报明确的请求错误，上游回空音频时也会指出语种不匹配。
