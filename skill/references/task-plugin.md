# Task plugin contract (API v1, condensed)

Authoritative sources, in order: `references/v1.d.ts` (signatures), the JSON Schema at
`https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.schema.json`, the full prose at
`https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md`, and the Chinese docs at
`https://docs.newapi.pro/zh/docs/plugins/api-reference`. This file is a working summary; when a
host rejects a field, check the schema for the exact shape.

## Runtime

Single file, synchronous ECMAScript module. No `import`, `require`, global `fetch`, filesystem,
environment, `eval` or `new Function`. The only global is `utils`. Hooks must be synchronous; the
host runs them, the plugin never performs the HTTP request itself. Modules are pooled across
requests, so never keep arguments or derived objects in module-level variables — use the returned
`state`.

`apiVersion: 1` is still evolving: newer builds add optional fields (`upstreams`, `usageProfiles`,
`retainResult`, `requiredCapabilities`, SSE modes). An older host rejects unknown fields; an
`apiVersion: 1` plugin is not automatically installable everywhere.

## Three parts

| Part | Detected by | Needs |
| --- | --- | --- |
| task (driver) | exports `buildSubmitRequest` | `models`, `fetchMode`, submit/parse/query hooks |
| provider | non-empty `meta.relay` | relay routes, optional credential hooks |
| request processing | exports `ingress`/`request`/`outbound`/`egress`/`reply`/`report` | `configSchema`, `scope` |

A plugin may have several parts. A plugin without a task part must not declare task fields
(`models`, `fetchMode`, `routes`, `protocols`, `usageSchema`, `usageProfiles`, `channelTypes`,
`baseUrl`). Credential hooks (`login`, `refresh`, `revoke`, `signRequest`, `exchangeKey`,
`buildBalanceRequest`) need a task or provider part.

## Manifest fields that bite

- `key` ≤ 30 chars, lowercase, unique; must not be `api`, `v1`, `v1beta`, `mj`, `pg`, `dashboard`,
  or another plugin's own route prefix. Directory name in the marketplace repo must equal it.
- `name`/`description` are `LocalizedText`: a string, or `{en, zh, ...}`. `description` ≤ 512 runes
  per locale and should stay within 80 columns (CJK counts 2) because the market shows one line.
- `version` semver; equals the marketplace directory name. Republishing the same key+version with
  different source is rejected.
- `author.name` required, `author.url` absolute http(s) if present.
- `icon`: LobeHub icon name, or `text` / `text:<label>`. Never a URL or data URI; sidecar
  `icon.svg`/`icon.png` next to `plugin.js` is uploaded separately.
- `baseUrl`: default address for a type-61 channel. Absolute http(s), no credentials/query/hash,
  ASCII host, ≤ 191 chars. Copied onto the channel at bind time and never updated afterwards.
- `allowedHosts`: extra `host` or `host:port` entries allowed to receive channel credentials. The
  base-URL host is allowed implicitly; extra hosts are NOT.
- `models`: declared spelling. A channel alias counts as listed; case variants map to the declared
  spelling.
- `fetchMode`: `per_task` (needs `buildQueryRequest` + `parseTaskResult`) or `batch` (needs
  `buildBatchQueryRequest` + `parseBatchResult`).
- `channelTypes`: legacy numeric types this driver can also serve (e.g. `[1, 55]` for OpenAI-style).
  Never 60 or 61.
- `upstreams`: include `"new_api"` to be bindable to a type-60 New API channel; `vendor` is implied.

## Driver lifecycle

1. Host authenticates, picks a channel, calls `buildSubmitRequest(ctx)` → request descriptor.
2. Host validates the URL against the channel host/`allowedHosts`, sends it. Every 2xx goes to
   `parseSubmitResponse(ctx, {statusCode, headers, body})`; any other status fails before the hook.
3. `parseSubmitResponse` returns `{taskId, taskData?, immediate?, state?}`. `taskData` is persisted
   as `task.data` (≤ 1 MiB); `state` survives polling (≤ 1 MiB each).
4. Host polls: `buildQueryRequest(ctx)` → `parseTaskResult(ctx, body, {status, headers})`.
5. On terminal state the host reads usage facts and settles against the price saved on the model.

Return `immediate: {status: "SUCCESS"|"FAILURE", ...}` only for vendors that finish inside the
submit call (then the route may declare `retainResult: false`). Immediate SUCCESS still runs
`extractUsageOnComplete`.

## Contexts

`DriverContext` (submit): `requestBody` (the client body after protocol decode), `requestHeaders`,
`action`, `model` (billing/display identity), `upstreamModel` (after channel model mapping — use
`ctx.upstreamModel || ctx.model` for upstream calls and rate tables), `baseUrl`, `apiKey`,
`authHeader`, `credential`, `upstream: {kind}`, `config` (type-61 channel config), `files`
(`{ref, field, filename, mimeType, size}`), `publicTaskId`, `originTasks`.

`TaskQueryContext` (poll): `taskId` (upstream id), `publicTaskId`, `action`, `model`,
`upstreamModel`, `baseUrl`, `apiKey`, `authHeader`, `upstream`, `config`, `data` (last snapshot),
`state`. No `requestBody`, no headers. Build everything the poll needs from this context or from
`state`.

Hook arguments are read-only views. Assigning to them changes nothing for the host. Use
`utils.json.clone` (capability `json-clone@1`) when a mutable copy is required.

## Request descriptor

```js
{ url, method?, headers?, body?, bodyType?: "json" | "multipart", parts?: [...],
  responseType?: "json" | "sse", credentialless?: true, contentPath?, mimeType? }
```

- `body` is JSON by default; a file placeholder may sit at any depth:
  `{__fileRef: "request_file:image", encoding: "base64" | "dataUrl", mimeType?, maxBytes?}`.
- Multipart: `parts: [{name, value?} | {name, fileRef, filename?}]`. Use `files[].ref` verbatim;
  repeated fields already carry `#index` suffixes.
- Never set `model` at the descriptor top level when the channel maps the model; the host requires
  the alias echoed verbatim.
- `credentialless: true` only for public CDN URLs (GET/HEAD, no plugin headers or body).

## Status and polling rules

- Return one of `NOT_START`, `SUBMITTED`, `QUEUED`, `IN_PROGRESS`, `SUCCESS`, `FAILURE`, `UNKNOWN`.
- Never map an unrecognized vendor status to `IN_PROGRESS`. Return `UNKNOWN` plus a `reason`; the
  host counts it as a poll failure and eventually fails and refunds the task.
- Upstream HTTP is classified before the parse hook: 2xx → parse; 404/410 → FAILURE + refund;
  401/403/429/5xx/transport error → poll failure counter; other 4xx → parse still runs.
- `TASK_POLL_MAX_FAILURES` (20) then FAILURE; `TASK_TIMEOUT_MINUTES` (4320) is the outer deadline.
- A successful 2xx non-terminal parse resets the failure counter.

## Host protocols

| Claim | Host path | Required exports |
| --- | --- | --- |
| `"openai_video"` | `POST /v1/videos`, `GET /v1/videos/{id}`, `GET|HEAD /v1/videos/{id}/content` | `protocols.openai_video.decodeRequest` + `render` |
| `"openai_image"` | `POST /v1/images/generations`, `/v1/images/edits` | `decodeRequest` + `render` (returns `{data:[{url}|{b64_json}]}`) |
| `{name:"openai_responses", supports:[...]}` | `POST /v1/responses`, `GET /v1/responses/{id}` | `decodeRequest` + `renderEvents` (stream) / `renderFinal` (sync, background) |

- Modes must be declared exactly; an exported hook no mode uses fails the load.
- `decodeRequest` receives `{body: {kind: "json"|"form"|"multipart"|"none", value|fields, files},
  model, upstreamModel?, operation, stream}` and returns
  `{kind: "submit", model, action?, requestBody?}`.
- Media results in Responses come from host-injected `ctx.artifacts[key].url`, never the vendor URL.
- Video `render` must return a JSON object; the host overwrites `id`, `object`, `model`, `status`,
  `progress`, `created_at`, `completed_at` and drops legacy `task_id`.

## Native routes

```js
routes: [
  {method: "POST", path: "/vendor/v1/jobs", type: "submit", decode: "createJob", render: "jobCreated"},
  {method: "GET", path: "/vendor/v1/jobs/:task_id", type: "query", render: "jobStatus"},
]
```

- `decode`/`render` name functions in the exported `native` object. Query routes take no `decode`,
  no `models`, no `retainResult`; `taskIdParam` defaults to `task_id`.
- Every route is also served under `/{key}<path>`, unless the first segment already is the key (or
  its proper prefix) — that is how a plugin addresses a type-60 upstream gateway.
- `routes[].models` only works when the model is the top-level JSON member.
- Presenters return a JSON body, or `{__status, __headers?, __body?}` to control the HTTP status
  (`__headers` may only set `Location` and `Retry-After`). Throw `artifact_not_found` for a 404.
- Reserved namespaces `/v1/tasks`, `/assets`, console pages.

## Endpoint and channel classification (no `category` field)

Neither `index.json` nor `/api/v1/plugins` carries an image/video/music/chat category. Only `kind`
and the `task` / `provider` / `transform` booleans exist, and they describe which parts a plugin
has.

Two different things are decided by two different fields, and they do NOT share a source:

| What | Decided by | Effect |
| --- | --- | --- |
| Client can call `POST /v1/videos` | `protocols: ["openai_video"]` | claims the video endpoints; without it the plugin is reachable only at `/v1/tasks/{key}` or its native routes |
| Client can call `/v1/images/generations` / `edits` | `protocols: ["openai_image"]` | claims the image endpoints; `ctx.operation` is `generate` or `edit` |
| Client can call `POST /v1/responses` | `protocols: [{name:"openai_responses", supports:[...]}]` | modes must be declared explicitly |
| Own `/v1/chat/completions` for chat relaying | `meta.relay[].incoming_path: "/v1/chat/completions"` | provider part only; the task system never claims chat endpoints |
| **How the model is classified (video vs chat) in model/pricing views** | **channel type number**, not the plugin | see below |

### Why a video model shows up as chat

The classification is `common.GetEndpointTypesByChannelType(channelType, model)`
(`common/endpoint_type.go`). Its `switch` has a case for Sora (`55`) returning `openai-video`, and
for a handful of chat-ish types; **type 61 (Task Plugin) has no case, so it falls into `default` →
`openai`**, i.e. chat. Consequently:

- `meta.protocols: ["openai_video"]` does NOT change the class — protocols only mount routes.
- `meta.relay` does feed the class, but `SupportedEndpointTypesForModel`
  (`relaykit/dto/channel_settings.go`) only maps chat / responses / messages / images / embeddings /
  gemini incoming paths. There is **no `/v1/videos` mapping**, so relay cannot produce `openai-video`
  either.
- The only automatic producer of `openai-video` is **channel type 55**.
- Images are special-cased by model name (`common/model.go: IsImageGenerationModel` prepends
  `image-generation`); video has no name heuristic.

Ways to land in the video class:

1. Bind the plugin to a **type-55 (Sora) channel** and declare `channelTypes: [55]` so the plugin
   drives that channel type. Cleanest, and it also switches pricing conversion to the "video must be
   priced manually" path.
2. Set the model's **`endpoints` field in 模型管理 to include `openai-video`**; declared model
   endpoints are appended to the inferred list. Endpoint type strings: `openai`, `openai-response`,
   `openai-response-compact`, `openai-alpha-search`, `anthropic`, `gemini`, `jina-rerank`,
   `image-generation`, `embeddings`, `openai-video`.
3. Accept the `openai` class on a type-61 channel: function is unaffected — only the listing class,
   pricing page grouping and price conversion differ. Video pricing is manual either way.

## Usage facts

- Report quantities, never prices or quota. `usageSchema` field types: `number` with unit
  `second|count|token|credit` (only `count` may add `unitLabel`), `boolean`, or `{enum:[...],
  enumLabels}`.
- Every declared field must appear in every `usageExamples[].facts` (complete vector, no extras).
  A `token` field requires at least one example.
- Bounds enforced by the host: `second` ≤ 3600, `count` ≤ 128, token/credit saturate at 2^31-1.
- `usageProfiles` replace (never merge with) the default schema for their models; one model belongs
  to at most one profile. Runtime matches `upstreamModel` first, then `model`, then defaults.
- Removing a field from a published profile means still reporting it with `0`, `false`, or the first
  enum value, so saved expressions keep working.
- Expression example (administrator side): `tier("standard", u("seconds") * 0.02)`; keys must exist
  in the executing plugin's schema or the model returns `model_price_error`.

## Artifacts

Export `listArtifacts` and `buildContentRequest` together.

- `listArtifacts(task)` returns stable `{key, type: "video"|"audio"|"image"|"file", mimeType?}` from
  persisted data only.
- `buildContentRequest(ctx)` gets `{artifactKey, data, upstreamTaskId, clientRequest:{method,
  headers}}` and returns a descriptor; use `contentPath` when the vendor returns inline base64 in a
  JSON reply.

## Limits worth designing around

| Item | Limit |
| --- | --- |
| retained `taskData` / `state` | 1 MiB each |
| immediate `taskData` on `openai_image` or `retainResult:false` | `MAX_FILE_DOWNLOAD_MB` (64 MiB) |
| `utils.fetch` per hook call | 4 calls, 15 s each, 30 s total, 4 MiB body / 8 MiB total |
| `utils.json.clone` | 4 MiB encoded, 32 levels, 32,768 nodes |
| inlined file placeholders | per file and total `MAX_FILE_DOWNLOAD_MB` |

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
