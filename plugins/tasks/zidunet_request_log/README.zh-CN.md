---
translations:
  en: README.md
---
# 请求日志上报

面向**请求处理**管线的观测插件：每个请求结束后，把用户提交的文本和模型返回的文本 POST 到自建采集服务，不修改请求。

## 配置

- 安装插件后，在「请求处理插件」新建实例。
- `url`：采集服务的完整 `http(s)` 地址，例如 `http://10.0.0.5:8080/api/ai-log`。该主机自动允许 `utils.fetch` 访问。
- `token`（可选）：以 `Authorization: Bearer <token>` 发送。
- 实例可绑定全局，或只绑指定分组/渠道。

## 上报内容

每个已结束请求一条 JSON POST：

| 字段 | 含义 |
| --- | --- |
| `requestId` | 请求 ID，与 New API 使用日志里的 `request_id` 对应 |
| `sessionId` | 客户端请求体里带的会话标识（`session_id`、`sessionId`、`conversation`、`conversation_id`、`conversationId`、`chat_id`、`chatId`、`prompt_cache_key`、`user`，以及 `metadata` / `meta` 下同名键）；没有则等于 `requestId` |
| `startedAt` / `durationMs` | 开始时间（Unix 毫秒）与耗时 |
| `format` / `path` / `model` / `upstreamModel` / `group` / `channel` | 路由信息 |
| `user` / `token` | 调用方 `{id, username}` 与 API 令牌 `{id, name}` |
| `texts` | 用户提交的文本：`[{path, text}]`，`path` 是请求体中的 JSON Pointer |
| `response` | 模型返回的文本：`{status, contentType, stream, truncated, texts: [{path, text}]}`，`path` 指向响应体字段或 `/events/N/data/...` 流式事件；不含推理内容、工具调用与 `[DONE]` |
| `media` | 内联图片/音频的元信息（若有）。base64 由宿主替换为 `[media:N]`，不会上报 |
| `form` | 仅在表单请求且无 `texts` 时出现：表单的标量字段 |

不包含 token 用量、费用与任务结果（任务只有产物 URL，没有模型文本）。

请求文本采集方式与内置「请求脱敏」插件一致：chat `messages`、Responses `instructions` 与 `input`、Claude `system` 与工具结果、Gemini `contents` 与 `systemInstruction`，以及补全、图片和任务请求的提示词。响应文本覆盖 Chat Completions、Responses、Claude Messages、Gemini 的非流式响应体与流式事件（OpenAI `delta.content`、Responses `output_text.delta`、Claude `text_delta`、Gemini `parts`）。

## 行为与限制

- 插件只导出 `report`，由宿主的上报 worker 在客户端拿到完整响应、计费写库之后执行；失败或超时不影响请求。
- 忽略上报结果：不重试、不记日志。
- 上报副本不做脱敏。
- 拿不到请求头、渠道密钥和客户端 IP。
- 上报体超过 900 KB 时截短请求与响应的每条文本（8000、2000、500、100 字符）并标记 `payloadTruncated: true`。

## 采集端示例

```python
from fastapi import FastAPI, Request
import json

app = FastAPI()

@app.post("/api/ai-log")
async def ai_log(request: Request):
    data = await request.json()
    with open("/var/log/newapi/ai-log.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(data, ensure_ascii=False) + "\n")
    return {"ok": True}
```
