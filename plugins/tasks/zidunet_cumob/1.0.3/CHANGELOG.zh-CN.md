---
changelogVersion: 1
plugin: "zidunet_cumob"
version: "1.0.3"
locale: "zh-CN"
---
# Changelog

## [1.0.2]

### 新增

- 通过 CUMOB 生成图片，对外提供十八个 `cmb-` 模型：`gpt-image-2` 系列、`gpt-image-2.5`、`gpt-image-2.6` 及其 `-lite`、`-pro`、`-vip`、`-flare-vip`、`-sunburst-vip` 变体，另含四个 Gemini 图像模型。
- 支持用公网 `http(s)` 地址做参考图改造。地址原样转发；带 base64 或本地文件的请求在预扣额度之前就被拒绝。
- 按张计费：上报 `count` 用量事实，并按上游实际返回的张数结算。

### 修复

- 请求带 `stream` 或 `partial_images` 时不再报「stream is not supported」，两个字段会被丢弃，接口一次性返回完整图片。

### 迁移

- 新建 **Task Plugin（61）** 渠道，Key 填 CUMOB 的 API Key，接口地址留空即使用 `https://api.cumob.com`。
- 每个模型的 `endpoints` 字段要写成对象，例如 `{"image-generation": "/v1/images/generations"}`；写成数组能通过校验，但价格页不会归类。
- 按张定价，价格表达式写 `u("count") * 0.01`（美元/张）。只填一个数字则是每次调用一口价，生成两张也只收一份。
