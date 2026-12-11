---
changelogVersion: 1
plugin: "zidunet_cmb-video"
version: "1.8.2"
locale: "zh-CN"
---
# 更新记录

## [1.8.2]

### 变更

- Seedance 2.0 上限放宽到 20 秒。上游对这个家族没有公开区间，2026-12-12 实测 16 秒可跑通，插件不再拒绝上游本来就接受的时长。
- MiniMax H3 下限保持 4 秒，并在文档里记为“实测通过”：官方页写 10–15，实测 4 秒任务正常完成。
