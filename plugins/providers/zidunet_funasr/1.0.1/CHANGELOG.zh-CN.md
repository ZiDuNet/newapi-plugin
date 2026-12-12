---
changelogVersion: 1
plugin: "zidunet_funasr"
version: "1.0.1"
locale: "zh-CN"
---
# 更新记录

## [1.0.1]

### 变更

- 默认 Base URL 改成 `http://funasr-gateway:8099`，也就是文档里 compose 的服务名，不再用回环地址。回环地址只在网关与 New API 同机时有效，放进容器网络会静默失败。

### 迁移

- 从 1.0.0 建的渠道仍保留它保存的地址。把渠道的 Base URL 改成你实际运行的网关地址：同属一个 compose 网络时填服务名，否则填主机地址加端口。
