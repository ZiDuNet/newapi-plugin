---
translations:
  en: README.md
---
# 请求日志上报

面向**请求处理**流程的观测插件：每个请求结束后，把用户最后写的那句话和模型返回的回复 POST 到你自己的采集服务。它不修改请求，并且刻意把上报量压到最小。

## 配置

- 安装插件，在**请求处理插件**里新增实例。
- `url`：采集服务的完整 `http(s)` 地址，例如 `http://10.0.0.5:8080/api/ai-log`。该地址的主机会自动加入 `utils.fetch` 白名单。
- `token`（可选）：以 `Authorization: Bearer <token>` 发送。
- `conversationTail`（可选）：上报多少条尾部消息用于对话气泡，默认 8，最大 40。填 0 只上报最新一条用户输入。
- 实例可以绑定到全局，也可以只绑定指定分组或渠道。

## 上报什么

每个已结束请求一次 JSON POST，典型请求约 1 KB：

| 字段 | 含义 |
| --- | --- |
| `requestId` | 请求 ID，与 New API 使用日志里的 `request_id` 一致 |
| `sessionId` | 客户端在请求体里带会话标识时取该值（`session_id`、`sessionId`、`conversation`、`conversation_id`、`conversationId`、`chat_id`、`chatId`、`prompt_cache_key`、`user`，以及 `metadata` / `meta` 下的同名键）；都没有时退回 `requestId` |
| `startedAt` / `durationMs` | 开始时间（Unix 毫秒）与耗时 |
| `format` / `path` / `model` / `upstreamModel` / `group` / `channel` | 路由信息 |
| `user` / `token` | 调用方的 `{id, username}` 与令牌的 `{id, name}` |
| `lastUserText` | 这次请求里用户真正写的最后一句话，最多 8000 字 |
| `turnKind` | 请求以用户消息结尾时为 `user_turn`；agent 在工具调用之后继续时为 `tool_continuation` |
| `toolCalls` | 请求要求调用工具时存在：`[{index, name, args}]`，参数最多 300 字 |
| `conversation` | 供对话气泡视图使用的结构化尾部：`[{role, text, thinking?, toolCalls?, toolResults?}]`，最多 `conversationTail` 条 |
| `response` | `{status, stream, truncated, text, thinking?, toolCalls?}`：回复正文（最多 20000 字）、推理文本（最多 4000 字）、模型请求的工具调用 |
| `media` | 内联图片或音频的元信息（若有）。Base64 内容由宿主替换成 `[media:N]`，不会上传 |
| `form` | 仅在没有用户文本的表单请求里出现：表单的标量字段 |

## 不上报什么

- 超过 `conversationTail` 条以外的对话历史。聊天客户端每次请求都会重发之前所有轮次，这里只原文上传最新的用户消息，另加一份截断后的尾部用于气泡视图。
- 该窗口之外的系统提示词与 `instructions`。
- 文件内容与工具输出，包括 Claude 的 `tool_result` 块和 Gemini 的 `functionResponse` 片段。
- token 用量、费用、任务结果，以及模型没有展示出来的推理内容。

原本要上传约 130 KB、绝大部分是重复历史的一条请求，因此降到约 1 KB。若一次用户提问触发多次工具调用，第一条记为 `user_turn`，其余为 `tool_continuation`，看板可以把同一个问题只显示一次。

## 行为与限制

- 插件只导出 `report`。它在宿主的上报 worker 上执行，此时客户端已拿到完整响应、计费已落账；失败或超时都不会影响请求。
- 上报结果被忽略：不重试、不记日志。
- 上报副本不做脱敏。管理员选择了采集原文。
- 拿不到请求头、渠道密钥和客户端 IP。
- `lastUserText` 上限 8000 字，`response.text` 上限 20000 字；被截断时回复会标记 `response.truncated: true`。整个请求体另有 900 KB 的上传上限保护，触发时标记 `payloadTruncated: true`。

## 采集服务示例

```python
from fastapi import FastAPI, Request
import json

app = FastAPI()

@app.post("/api/ai-log")
async def ai_log(request: Request):
    data = await request.json()
    record = {
        "requestId": data.get("requestId"),
        "sessionId": data.get("sessionId"),
        "turnKind": data.get("turnKind"),
        "model": data.get("model"),
        "request": data.get("lastUserText", ""),
        "reply": (data.get("response") or {}).get("text", ""),
    }
    with open("/var/log/newapi/ai-log.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return {"ok": True}
```

上面的写法只处理 1.0.5 的结构。若还要读取旧版本的记录，在缺少 `lastUserText` 和 `response.text` 时回退到 `texts` 与 `response.texts`。
