# Provider plugin: relay routes (API v1, condensed)

Use this part when the vendor speaks a chat/messages/generate API rather than an async task API, and
the gateway should expose it under a channel of its own. The plugin declares `meta.relay` (non-empty)
and must not declare task fields. Channel credentials and `relay[].auth` decide how the key travels.

## Relay route

```js
{incoming_path: "/v1/chat/completions", upstream_path: "/v1/chat/completions",
 converter: "openai_chat_completions_to_anthropic_messages",
 models: ["vendor-model"], auth: {type: "header", name: "Authorization", value: "Bearer {api_key}"},
 pass_through_body_enabled: false}
```

- `incoming_path`: client path starting with `/`, no query; `{model}` may stand for exactly one path
  segment, once. A `:generateContent` path also serves `:streamGenerateContent`.
- `upstream_path`: one leading `/` joined to the channel Base URL, or an absolute http(s) URL;
  `{model}` is replaced with the upstream model; may start with `{config.<name>}` referring to a
  `format: "url"` field of `meta.channelConfig`.
- `models`: exact names, or `"re:"` + RE2 expression; an empty list is the fallback route for the
  path (one per path, last).
- `auth.type`: `none` | `header` | `query`; `{api_key}` in `value` stands for the channel key.
  Without `auth`, the key is sent as `Authorization: Bearer`.
- `pass_through_body_enabled: true` only with converter `none` or `jina_rerank_to_sglang`.
- `/v1/models` and `/v1/dashboard/billing/credit_grants` take at most one route each, without
  `models`, `{model}` or pass-through.

Converters (spell exactly): `openai_chat_completions_to_anthropic_messages`,
`openai_chat_completions_to_openai_responses`, `openai_chat_completions_to_gemini_generate_content`,
`openai_responses_to_openai_chat_completions`, `openai_responses_to_gemini_generate_content`,
`openai_responses_to_claude_messages`, `anthropic_messages_to_openai_chat_completions`,
`claude_messages_to_openai_responses`, `gemini_generate_content_to_openai_chat_completions`,
`gemini_generate_content_to_openai_responses`, `jina_rerank_to_sglang`. Use `"plugin"` to run the
plugin's own `convertRequest`/`convertResponse`, or `"<converter>+plugin"` to post-process that
converter's output.

## Optional hooks

| Hook | Purpose |
| --- | --- |
| `prepareRequest(ctx, req)` | add `header.patch` / `json.patch`, or redirect with `{path}` / `{url}` |
| `convertRequest(ctx, req)` | build the upstream request yourself (`body`, `form`, `file`, `websocket`) |
| `convertResponse(ctx, res)` | rewrite the vendor reply (`body`, `bodyBase64`, `next`, `error`, `tools`) |
| `convertStreamEvent(ctx, ev)` | map SSE / AWS event-stream / WebSocket frames (`events`, `chunks`, `send`, `close`, `state`) |
| `credentialRejected(ctx, res)` | return true to mark the key failed (401 needs no hook) |
| `checkKey(ctx, key)` | validate a key when the channel is saved; no `utils.fetch` |
| `exchangeKey(ctx)` | swap a static key line for a short-lived token (≤ 30 s cache) |
| `buildBalanceRequest` + `parseBalance` | quota display: `{amount, currency}` or windows, or `next`/`error` |
| `scheduled(ctx)` | background key maintenance; one shared slot per key, 60 s cap |

Rules that matter: `prepareRequest` and `outbound` must not change billing members (`model`,
`stream`, `n`, `max_tokens`, message content) or protected headers; `convertResponse` sees every
status and returns `body` for 2xx, `error` for a failure, `next` for one more request (≤ 32,
`delayMs` ≤ 10 000). `ctx.state` carries per-request state between convert hooks.

## Credential hooks

`login` drives a browserless OAuth flow by returning steps: `redirect`, `paste`, `device`, `pending`,
`fields`, or `done` with `{credential, headers?, query?, expiresAt?, accountId?, label?}`. `refresh`
returns a new credential or `{relogin: true}`; `revoke` invalidates one. The host keeps credentials
and never exposes them to JavaScript except as `ctx.credential` / `ctx.apiKey`.

`signRequest(ctx, {method, url, headers, bodySha256})` runs on every upstream request after header
overrides — the place for AWS SigV4 / TC3 / Volc V4 signing via `utils.hmacSHA256` /
`utils.sha256` / `utils.volcSignV4`. Never log the canonical string or the key.

## 来源

- 契约全文：https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md
- 类型签名：https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.d.ts
- JSON Schema：https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.schema.json
- 中文参考：https://docs.newapi.pro/zh/docs/plugins/api-reference
- 调用与协议：https://docs.newapi.pro/zh/docs/plugins/usage
- 计费与用量：https://docs.newapi.pro/zh/docs/plugins/billing
- 开发与调试：https://docs.newapi.pro/zh/docs/plugins/development
- 常见问题：https://docs.newapi.pro/zh/docs/plugins/faq
- 市场与版本：https://www.newapi.ai/zh/plugins
