---
changelogVersion: 1
plugin: "zidunet_routerbox"
version: "1.0.4"
locale: "zh-CN"
translations:
  en: "CHANGELOG.md"
---
# 更新日志

## [1.0.4]

### 变更

- Seedance 2.5 按秒模型改名为 `seedance-2.5-rb`。渠道的模型映射里仍保留上游原名（`seedance-2.5-rb` → `seedance-2.5`），因此发给 RouterBox 的模型名不变。
- 原因：`zidunet_minimax-meta` 声明了同名模型，而一个模型名只能归属一套用量 schema。两个插件都声明 `seedance-2.5` 时，计价时会用另一个插件的 schema 读取本插件的用量，那套 schema 没有 `reference_seconds` 字段。带参考视频的任务把秒数记在这个字段上，价格于是算成 0，任务等于免费跑。

### 迁移

- 每个 RouterBox 渠道都要重新勾选模型：`seedance-2.5` 已不存在，由 `seedance-2.5-rb` 替代。保留或补上模型映射 `seedance-2.5-rb` → `seedance-2.5`，请求才会落到上游原名。
- 为 `seedance-2.5-rb` 按分辨率档位设置价格。
