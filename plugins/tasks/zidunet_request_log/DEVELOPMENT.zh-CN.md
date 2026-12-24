---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

- **只导出 `report`。** `report` 不是阶段钩子：它无法修改或中断请求，返回值被忽略，且在响应与计费日志都完成后、由宿主的上报 worker 池执行。不要给这个插件加 `ingress`/`egress`/`reply`。
- **载荷被刻意压到极小。** 这是本插件存在的意义：agent 客户端每次请求都会重发整段对话，原样上传请求体等于把同一份系统提示词和历史重复上传几十遍。现在只上传 `lastUserText`，回复拼成一段字符串。不要把全量文本采集"恢复"回来。
- **`lastUserText` 只从真实用户消息里取。** `isRealUserMessage` 会排除 content 里带 `tool_result` 片段的（Claude），`pickLastUserMessage` 会跳过 `function_call` / `function_call_output` 项（Responses）与 `functionResponse` 片段（Gemini）。缺了这些判断，工具结果就会被当成用户输入上报——这正是本版修的 bug。
- **`turnKind` 存在是因为一次提问会产生多个请求。** 一个 agent 轮次是 `user_turn` 加 N 次 `tool_continuation`。这个标记让采集服务只展示一次提问，而不是每个工具调用展示一次。不要用 `sessionId` 去推断它，会话标识是尽力而为的。
- **回复是拼接出来的，不是逐条枚举。** `buildResponse` 按顺序连接采集到的片段，不同候选之间用 `---` 分隔。它复用原有的采集函数（`collectResponseEvent` / `collectResponseBody`），协议覆盖不变；变的只是输出形态，从 `texts: [{path,text}]` 变成单个字符串。
- **上限是承重的。** `MAX_USER_CHARS`（8000）与 `MAX_REPLY_CHARS`（20000）用来兜住异常超长粘贴和超长流。调大它只会成倍增加采集侧存储，对监控没有收益。
- **上传结果被有意忽略。** `utils.fetch` 包在 try/catch 里，返回值不检查，也不重试。
- **不做脱敏。** 管理员要的就是提交原文，不要把脱敏加回上传路径。

## 被否决的方案

- 上传完整体、在采集端去重：可行，但每次请求仍要在网络上搬运同样的 100 KB。客户端筛选是免费的。
- 上传增量、让采集端拼接：字节数约为 9 倍（每个 delta 都重复一遍自己的 JSON Pointer），而且把协议知识推给了每一个采集端。
- 按消息存历史加哈希引用：采集端需要一个 blob 存储才能还原，比不发送更糟。

## 本地验证

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_request_log/1.0.5/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

任何改动后都值得复查的行为：普通多轮 `messages` 请求体只产出最后一句用户文本；末尾是 `role: "tool"` 时产出 `tool_continuation`；Claude 把 `tool_result` 放在 user 消息里时产出 `tool_continuation` 且工具输出不会漏进 `lastUserText`；60 个 delta 的流会收敛成一段 `response.text`。
