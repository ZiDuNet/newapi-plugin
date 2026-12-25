---
changelogVersion: 1
plugin: "zidunet_chanjing"
version: "1.1.2"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.1.2]

### 移除

- 移除四个在当前上游账号上跑不通的模型：`cj-seedance-2.0-lite-wetoken`、`cj-seedance-2.0-lite-mini`、`cj-seedance-fast-2.0-lite-wetoken`、`cj-wan2.2-t2i`。四个都对着线上接口实际提交过：三个 Seedance 返回「当前模型所选参数的蝉豆价格未配置」，`wan2.2-t2i` 返回「该模型已下架」。插件现在只声明实测能创建任务的六个模型：Kling 3.0、Kling 3.0 turbo、Wan 3.0、MiniMax H3 r2v、Seedream 4.0、Seedream 5.0 pro。

### 修复

- 时长改为按接收它的模型校验。旧代码对所有模型统一接受 1 到 60 秒，超出模型真实范围的值会发给上游，再以上游错误的形式返回，看起来像插件故障而不是参数传错。实测区间：两个 Kling 模型 5–15 秒，Wan 3.0 为 2–30 秒，MiniMax H3 r2v 为 5–15 秒。
- 宽高比改为按模型校验。旧代码把同一套六值列表套在所有模型上，导致 Kling、Wan 3.0、Seedream 4.0 的 `21:9`，以及 Kling 的 `4:3`、`3:4` 都被放过去，而这三个值上游一律拒绝；同时视频模型接受的 `auto`、`adaptive` 反而在本地被拦下。
- 由 `size` 推导出的比例现在与显式 `aspect_ratio` 走同一套校验。之前 `size: "1024x768"` 能绕过 `aspect_ratio: "4:3"` 所受的检查。
- 未传时长时默认取该模型自己的下限，不再固定为 5 秒，避免无 `seconds` 的请求落到模型下界之外。

### 文档

- `README.md` 之前是空文件，现已补齐渠道配置、六个模型、接口、计费与各模型参数边界。
