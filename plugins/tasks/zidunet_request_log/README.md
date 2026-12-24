---
translations:
  zh-CN: README.zh-CN.md
---
# Request logger

An observability plugin for the **request processing** pipeline: after each request finishes, it POSTs the last thing the user wrote and the reply the model returned to your own collector. It does not modify the request, and it deliberately uploads as little as possible.

## Setup

- Install the plugin and add an instance under **Request processing plugins**.
- `url`: full `http(s)` address of your collector, for example `http://10.0.0.5:8080/api/ai-log`. The host of this URL is automatically allowed for `utils.fetch`.
- `token` (optional): sent as `Authorization: Bearer <token>`.
- `conversationTail` (optional): how many trailing messages to upload as a structured conversation, default 8, maximum 40. Set it to 0 to upload only the latest user message.
- Bind the instance globally, or to chosen groups or channels.

## What is sent

One JSON POST per finished request, about 1 KB for a typical request:

| Field | Meaning |
| --- | --- |
| `requestId` | The request ID, matching `request_id` in the New API usage log |
| `sessionId` | Session ID from the request body when the client sends one (`session_id`, `sessionId`, `conversation`, `conversation_id`, `conversationId`, `chat_id`, `chatId`, `prompt_cache_key`, `user`, or the same keys under `metadata` / `meta`); otherwise `requestId` |
| `startedAt` / `durationMs` | Start time (Unix ms) and duration |
| `format` / `path` / `model` / `upstreamModel` / `group` / `channel` | Routing details |
| `user` / `token` | `{id, username}` of the caller and `{id, name}` of the API token |
| `lastUserText` | The last message the user actually wrote in this request, up to 8000 characters |
| `turnKind` | `user_turn` when the request ended with a user message; `tool_continuation` when an agent continued after a tool call |
| `toolCalls` | Present when the request asks for tool calls: `[{index, name, args}]`, arguments up to 300 characters |
| `conversation` | Structured tail of the request for the chat-bubble view: `[{role, text, thinking?, toolCalls?, toolResults?}]`, at most `conversationTail` messages |
| `response` | `{status, stream, truncated, text, thinking?, toolCalls?}` — the reply text (up to 20000 characters), the reasoning text (up to 4000), and the tool calls the model asked for |
| `media` | Metadata of inline images or audio, when present. Base64 payloads are replaced by `[media:N]` by the host and never sent |
| `form` | Present only for form requests with no user text: the scalar form fields |

## What is not sent

- The conversation history beyond `conversationTail` messages. A chat client re-sends every earlier turn on each request; only the newest user message is uploaded verbatim, plus a truncated tail for the bubble view.
- The system prompt and `instructions` beyond that tail.
- File contents and tool output, including Claude `tool_result` blocks and Gemini `functionResponse` parts.
- Token usage, cost, task results and the reasoning the model did not show.

This keeps a request that would otherwise upload about 130 KB of mostly repeated history to about 1 KB. If several requests come from one user question — an agent calling tools — the first is `user_turn` and the rest are `tool_continuation`, so a dashboard can show the question once.

## Behaviour and limits

- The plugin exports only `report`. It runs on the host's report workers after the client has the full response and billing is written; a failure or timeout never changes the request.
- The upload result is ignored: no retry, no log.
- No redaction is applied to the uploaded copy. The administrator chose to collect the original text.
- Request headers, channel keys and client IP are not available.
- `lastUserText` is capped at 8000 characters and `response.text` at 20000; both are cut with a trailing `…[truncated]` style marker and `response.truncated: true` for the reply. The whole body is additionally trimmed to fit the host's 900 KB upload limit and marked `payloadTruncated: true`.

## Collector example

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

Reading the 1.0.5 shape only. To serve records from earlier versions too, fall back to `texts` and `response.texts` when `lastUserText` and `response.text` are absent.
