---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.0"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.0]

### 新增

- 首个版本。通过算力魔方（RouterBox）生成视频，对外走标准 OpenAI Video 接口：提交、轮询、下载成品。
- 声明 20 个视频模型，覆盖 Seedance、HappyWan、MAGI-2 与 PixVerse 各系列，每个模型都有自己的时长区间、分辨率档位与宽高比。超出模型范围的请求会在本地被拒绝，错误消息里给出该模型接受的取值，不再转发出去等上游报错。
- 按两种计费形态分别上报用量，因为算力魔方对两者的定价方式不同。按秒模型上报 `seconds` 与 `resolution`；720p 和 1080p 带参考视频时单价更高，此时秒数记在 `reference_seconds` 而不是 `seconds`，两个价目因此能各占一行。按条模型上报固定为 1 的 `jobs` 与分辨率档位。

### 说明

- `-d` 系列在带参考素材时，prompt 里必须写出 `@图片1` / `@视频1` / `@音频1` 引用。带了素材却没写引用标记的请求会在本地被拒，因为上游返回的错误不会指明缺的是引用标记。
- `happywan-seconds`、`seedance-2.5` 与 `pixverse-v7` 固定生成音轨，传 `enable_audio: false` 会被上游拒绝；两个 HappyWan 按条模型完全不接受该字段。
