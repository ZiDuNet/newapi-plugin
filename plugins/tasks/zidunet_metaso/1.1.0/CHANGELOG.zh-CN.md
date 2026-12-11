---
changelogVersion: 1
plugin: "zidunet_metaso"
version: "1.1.0"
locale: "zh-CN"
---
# 更新记录

## [1.1.0]

### 变更

- **不兼容**：所有模型名加 `mt-` 前缀：`mt-minimax-h3`、`mt-happywan`、`mt-seedance-2.0-mini`、`mt-seedance-2.0-fast`、`mt-seedance-2.0`、`mt-seedance-2.5`。旧的无前缀名已移除，令牌和渠道模型列表需要同步改。
- 加前缀是为了不和后来上同名模型的厂商撞车：New API 里模型名全局唯一，重名会让路由生成失败。
- 发给上游时仍用上游自己的写法，映射在插件里；请求体里直接写上游写法的也照旧能解析。

## [1.0.4]

### 新增

- 渠道级 Context IR 开关，默认关闭。
