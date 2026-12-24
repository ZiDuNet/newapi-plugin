---
translations:
  en: CHANGELOG.md
---
# 更新日志

## [1.0.6] - 2026-12-24

### 新增

- 每条记录可以携带 `conversation`，即请求的结构化尾部：`[{role, text, thinking?, toolCalls?, toolResults?}]`。采集端据此把请求还原成对话气泡（system 块、用户气泡、助手气泡、工具调用、可折叠的工具结果），而不是一串文本片段。只上传最后 `conversationTail` 条消息。
- 新增 `conversationTail` 配置，控制这个窗口，默认 8 条，上限 40。设为 0 则只上传 `lastUserText`。
- 上游暴露推理文本时，`response.thinking` 携带该内容（`reasoning_content`、Claude 的 `thinking` 块、Responses 的推理摘要），上限 4000 字。
- `response.toolCalls` 携带模型请求的工具调用，含工具名与最多 300 字参数。流式分片下发的参数按工具序号合并。

### 修复

- 只包含工具调用的回复以前会被上传成空：此时 `content` 为 null，整个回答都在 `tool_calls` 里，而这正是 agent 一轮的常见形态。某生产网关的 250 条此类记录里有 242 条丢了回复。现在记为 `[调用工具 name] 参数`。
- 客户端压缩历史后会注入一条形如 “The conversation history before this point was compacted into the following summary:” 的消息，角色仍是 `user`。它以前会被当成 `lastUserText` 上传，把真正的问题盖掉。现在能识别并跳过这类注入摘要。

### 变更

- 工具结果不再并入回复正文，工具调用也不再混进正文：两者各自上报，采集端可以把它们渲染成独立元素。
- `response.text` 现在只包含模型输出的自然语言部分。

### 迁移

- 无需重新配置。新字段是追加的；忽略它们的采集端仍然可以靠 `lastUserText` 与 `response.text` 正常工作。
- 要用对话气泡视图，采集端需要读取 `conversation`，缺失时回退到 `lastUserText` 加 `response.text`。
- 默认 8 条的 `conversationTail` 会把上报体积从约 1 KB 提到约 10 KB。带宽敏感的场景可以调低，或设为 0。

[1.0.6]: https://github.com/ZiDuNet/newapi-plugin/blob/main/plugins/tasks/zidunet_request_log/1.0.6/plugin.js
