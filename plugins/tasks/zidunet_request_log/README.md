---
translations:
  zh-CN: README.zh-CN.md
---
# Request logger

An observability plugin for the **request processing** pipeline: after each request finishes, it POSTs the text the user submitted to your own collector. It does not look at the model reply and does not modify the request.

## Setup

- Install the plugin and add an instance under **Request processing plugins**.
- `url`: full `http(s)` address of your collector, for example `http://10.0.0.5:8080/api/ai-log`. The host of this URL is automatically allowed for `utils.fetch`.
- `token` (optional): sent as `Authorization: Bearer <token>`.
- Bind the instance globally, or to chosen groups or channels.

## What is sent

One JSON POST per finished request:

| Field | Meaning |
| --- | --- |
| `requestId` | The request ID, matching `request_id` in the New API usage log |
| `sessionId` | Session ID from the request body when the client sends one (`session_id`, `sessionId`, `conversation`, `conversation_id`, `conversationId`, `chat_id`, `chatId`, `prompt_cache_key`, `user`, or the same keys under `metadata` / `meta`); otherwise `requestId` |
| `startedAt` / `durationMs` | Start time (Unix ms) and duration |
| `format` / `path` / `model` / `upstreamModel` / `group` / `channel` | Routing details |
| `user` / `token` | `{id, username}` of the caller and `{id, name}` of the API token |
| `texts` | User-submitted text: `[{path, text}]`, where `path` is the JSON Pointer in the request body |
| `media` | Metadata of inline images or audio, when present. Base64 payloads are replaced by `[media:N]` by the host and never sent |
| `form` | Present only for form requests with no `texts`: the scalar form fields |

The model reply (`response`), token usage, cost and task results are not included.

Text is collected like the built-in Request redaction plugin: chat `messages`, Responses `instructions` and `input`, Claude `system` and tool results, Gemini `contents` and `systemInstruction`, and prompts of completion, image and task requests.

## Behaviour and limits

- The plugin exports only `report`. It runs on the host's report workers after the client has the full response and billing is written; a failure or timeout never changes the request.
- The upload result is ignored: no retry, no log.
- No redaction is applied to the uploaded copy.
- Request headers, channel keys and client IP are not available.
- Uploads over 900 KB are trimmed by shortening each text (8000, 2000, 500, then 100 characters) and marked `payloadTruncated: true`.

## Collector example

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
