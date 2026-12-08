---
changelogVersion: 1
plugin: "zidunet_shengyun"
version: "1.4.3"
locale: "zh-CN"
translations:
  en: CHANGELOG.md
---
# 更新日志

## 1.4.3

### 修复

- 降噪取结果前先等 1.5 秒。线上实测：上传后立刻 GET 返回 404 和 63 字节的 body，同一条路径等 1 秒就是 200 加 WAV。原来的 0 毫秒等待必然撞上 404。
