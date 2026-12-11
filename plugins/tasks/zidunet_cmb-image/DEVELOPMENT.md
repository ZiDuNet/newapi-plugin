---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# CUMOB Image — development notes

How the plugin is built, why each decision was made, and how to ship the next version. The user-facing guide is [README.md](README.md).

## What the plugin is

A task plugin (API v1) that turns a client request into a CUMOB image task, polls the vendor's status endpoint, and reports the delivered image count as the billing fact. It serves Task Plugin channels only — it declares no `channelTypes`.

```
client ── POST /v1/images/generations ──▶ gateway ── buildSubmitRequest ──▶ CUMOB POST /v1/images/generations
                                              ◀── parseSubmitResponse ── task id (async: true)
client ◀── response ── gateway ── buildQueryRequest ──▶ CUMOB GET /v1/status/{id}
                              ◀── parseTaskResult ── status + url
client ◀── GET /v1/tasks/{id}/artifacts/image-0/content ── buildContentRequest ──▶ vendor CDN
```

## Upstream contract

| Call | Shape |
| --- | --- |
| `POST {base}/v1/images/generations` | JSON, `Authorization: Bearer`, `async: true` → `{id, object: "task", status: "queued"}` |
| `GET {base}/v1/status/{id}` | `{status, progress, data: [{url, revised_prompt}], error, failure_reason}` |
| Statuses | `queued`, `running`, `succeeded`, `failed` |

Failures arrive as `HTTP 200` with `status: "failed"` and empty `error` and `failure_reason`. A model the account cannot use answers `HTTP 500` with `{"error": "model not found"}`, where `error` is a string.

## Hook map

| Hook | What it does |
| --- | --- |
| `buildSubmitRequest` | Strips the `cmb-` prefix, validates the prompt, `n`, ratio and references, always sets `async: true`. |
| `parseSubmitResponse` | Rejects a `failed` or error-bearing body, otherwise returns the vendor id. |
| `buildQueryRequest` | `GET /v1/status/{id}`. |
| `parseTaskResult` | Maps four statuses, treats "succeeded without `data[]`" as a failure, and returns `UNKNOWN` for anything else. |
| `listArtifacts` / `buildContentRequest` | `image-N` keys, proxied credentialless from the vendor URL. |
| `extractUsage` / `extractUsageOnComplete` | `count` at submit, actual delivered count at completion. |
| `protocols.openai_image` | JSON-only `decodeRequest`; `render` returns `{created, data: [{url}]}`. |

## Decisions a maintainer must not undo

- **Always send `async: true`.** The synchronous mode of the Gemini family answers `HTTP 200` with `status: "failed"` under this contract; the asynchronous path succeeds.
- **Never trust `HTTP 200`.** Success requires `status` in `succeeded` and at least one `data[].url`. Empty `error` means nothing: the vendor leaves it blank on failure too.
- **`n` is capped at 3.** Four images take longer than eighty seconds and the vendor answers two, silently. The cap turns that into a clear error.
- **`size` only derives a ratio.** Both families ignore the pixel value; `gpt-image` returns about 1254 for a 1:1 request.
- **`stream` and `partial_images` are dropped, not rejected.** Current OpenAI image clients send them by default.
- **References must be public URLs.** Base64 answers `local media requires inbound transfer to be enabled on this channel`; the plugin rejects it before reserving quota.
- **`allowedHosts` lists the image hosts seen in production.** A new host means a new minor version, otherwise `/content` answers 403.

## Lint and fixtures

```bash
node scripts/plugin_lint.mjs plugins/tasks/zidunet_cmb-image/1.0.2/plugin.js
node scripts/fixture_test.mjs plugins/tasks/zidunet_cmb-image/1.0.2/plugin.js dev/fixtures/zidunet_cmb-image.golden.json
```

Twenty-eight cases cover the submit body, ratio and size derivation, `n` and prompt validation, the reference-URL guard, task-id handling, both failure shapes, status mapping including `UNKNOWN`, artifact keys, and usage facts.

## Release steps

1. Copy `plugin.js` into a new `plugins/tasks/zidunet_cmb-image/<version>/`, bump `meta.version`, and add `CHANGELOG.md` plus a translation.
2. Run lint and fixtures.
3. From `tools/pluginindex`, run `go run . generate ../..` and commit the regenerated `index.json` together with the new version.
