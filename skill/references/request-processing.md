# Request-processing plugin (API v1, condensed)

A plugin has this part when it exports any of `ingress`, `request`, `outbound`, `egress`, `reply`,
`report`. It never becomes a channel type and never submits tasks, so it must not declare task
fields. Administrators add instances in the request-plugin settings: each instance carries a name,
`config`, optional `models`, `groups`, `global`, and the optional `plugin_scope` confirmation.
A channel binds instances by id in `request_plugins`.

## Stages

| Stage | Runs | Body seen | Allowed effects |
| --- | --- | --- | --- |
| `ingress` | once per request, before parsing and price estimate | client JSON body, or the text fields of a form body (`req.form: true`) | `json.patch` (must keep `model`/`stream`), `media.text` |
| `request` | once per channel attempt, after model mapping | client request | `reasoning.set` |
| `outbound` | once per attempt, before the channel parameter override | the body built for upstream | `json.patch` (billing members read-only), `header.patch`, `media.reencode`, `media.text` |
| `egress` | once per attempt, after the channel parameter override | the final upstream body | none (read-only) |

`ingress` changes are written back into the request, so parsing, the price estimate and retries all
see them. The channel's parameter override and header override run last and win over any stage.

`TransformContext`: `stage`, `format` (`RelayFormat`, e.g. `openai`, `claude`, `gemini`, `task`),
`path`, `model`, `upstreamModel?`, `group?`, `channel?`, `attempt`, `user?`, `token?`,
`instance: {id, name}`, `config`.

`TransformRequest`: `body` (JSON), `headers?` (outbound/egress), `media?`
(`{index, path, mimeType, bytes, width?, height?, …}`), `summary?` (request stage), `form?`.

## Results

```js
{action: "continue", effects?, findings?: [{rule, category?, path?, count}], notice?}
{action: "reject", code, message?, ruleId?, findings?, notice?}
```

- `code` matches `^[a-z0-9_.-]{1,64}$`; findings record rule and count, never the matched text; at
  most 64 findings, at most 32 effects, 512 patch ops, 64 headers per patch.
- `reject` answers 400 `request_rejected` and never retries another channel.
- `notice` is shown in the user's log verbatim; keep it a plain explanation.

Effects: `{type:"json.patch", ops}` (RFC 6902 add/replace/test/remove/move/copy),
`{type:"header.patch", set?, remove?}` (auth/protected headers refused),
`{type:"reasoning.set", effort, override?}` (effort: none/minimal/low/medium/high/xhigh/max),
`{type:"media.reencode", media, format:"auto"|"jpeg"|"png"|"webp", quality?, maxSide?}`,
`{type:"media.text", media, text}` (rewrites text files: text/PDF/DOCX, ≤ 1 MiB).

## Failures

A throw, timeout, memory limit, invalid result, disallowed effect or guarded-member change is a
failure of that instance. `meta.optional: true` skips the failed instance and keeps the request as
it was; otherwise the client gets 500 `request_plugin_failed` and the request is not forwarded.
Unreadable bodies (non-JSON at `outbound`, host-built multipart, pass-through channels) simply skip
the stage.

## Reply check

`reply(ctx, {stream, outputs})` runs on the assistant's answer before the client sees it. Each
output is `{index, text, offset, final}`; `text` is the unreleased part. Results:

- `{action:"continue", mask:[{index,start,end,category?}], hold?}` — spans (UTF-16 units of `text`)
  become `***`; `hold` (0–8192) delays that many trailing units to the next call.
- `{action:"pass"}` — release the rest of this answer without further calls.
- `{action:"stop", code, message?}` — 400 `response_rejected`, or an error event on a stream.

Call frequency on a stream: first text, every +32 UTF-16 units, output end, and before text-free
events. Only text is readable; tool calls, images, audio and reasoning pass through untouched.

## Report

`report(ctx, record)` runs once per finished request (or terminal task) off the request path, with
`request`, `response`, `usage`, `cost`, `error`, `requestPlugins` and, for tasks, `task.result`
(URLs and text paths only). Return value ignored; throwing only logs a warning. Queue limits: 256
records / 64 MiB, beyond that records are dropped.

## Config schema

`meta.configSchema` is a JSON-schema subset rendered as the instance form: `title` required, ≤ 4
levels of nesting, `enum`/`enumTitles`, `minimum`/`maximum`, `unit` (`byte|pixel|character|second`),
`pattern` (RE2), `format` (`textarea|regex|url|password|keywords|json`), `visibleWhen` on sibling
properties. `format: "url"` values must be absolute http(s) and grant `utils.fetch` access to that
host. `validateConfig(config)` runs when the instance is saved; throw a short message to refuse.

`meta.scope: {models?, channelTypes?}` names the requests the plugin is made for (at most 100
models / 64 channel types); the administrator confirms it once and new matching traffic joins
automatically. `meta.samples` (≤ 8, ≤ 3 per language) offers one-click试跑 bodies in
`openai|openai_responses|claude|gemini` format; `"[sample-image]"` as a whole content element stands
for an image the settings supply.

## Stage-only utilities

`utils.attachments()` lists the request's files; `utils.media(ref)` and `utils.mediaText(ref)` read
inline media and text/PDF/DOCX content; `utils.keywords(field, text)` matches a `keywords` config
property. `utils.fetch` may POST to `allowedHosts` and configured `url` hosts in `ingress`,
`egress`, `reply` and `report`.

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
