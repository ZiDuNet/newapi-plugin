---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# CMB Video — development notes

How the plugin is built, why each decision was made, and how to ship the next version. The user-facing guide is [README.md](README.md); this file is for whoever maintains the code.

## What the plugin is

A task plugin (API v1) that turns a client request into a CUMOB video task, reads the task back, and reports the produced seconds as the billing fact. It serves Task Plugin channels only — it declares no `channelTypes`, so a Sora (55) channel will not offer these models.

```
client ── POST /v1/videos ──▶ gateway ── buildSubmitRequest ──▶ CUMOB POST /v1/videos
                                    ◀── parseSubmitResponse ── task id
client ◀── GET /v1/videos/{id} ── gateway ── buildQueryRequest ──▶ CUMOB GET /v1/status/{id}
                                    ◀── parseTaskResult ── status + url + duration
client ◀── GET /v1/videos/{id}/content ── buildContentRequest ──▶ CDN or CUMOB
```

## Upstream contract

| Call | Shape |
| --- | --- |
| `POST {base}/v1/videos` | JSON, `Authorization: Bearer`, `async: true` → `{id, status: "queued", created}` |
| `GET {base}/v1/status/{id}` | → `{id, status, progress, results: [{url}], duration, failure_reason, error, metadata}` |
| statuses | `queued` / `running` / `succeeded` / `failed`, plus `violation` / `timeout` on the status endpoint |

The vendor bills per second of produced video, so the plugin reports exactly one usage fact, `seconds`: reserved at submit, settled on the duration CUMOB reports when the task ends.

## Files

| File | Role |
| --- | --- |
| `plugin.js` | The whole plugin. Immutable once published. |
| `CHANGELOG.md` / `CHANGELOG.zh-CN.md` | Release notes for this version, with the front matter the index reads. |
| `../README.md` / `../README.zh-CN.md` | Usage guide shared by every version. |
| `../DEVELOPMENT.md` / `../DEVELOPMENT.zh-CN.md` | This file. Maintenance notes, not read by the gateway. |

## Hook map

| Export | What it does | Notes that bite |
| --- | --- | --- |
| `meta` | Declares key, version, twelve models, `fetchMode: "per_task"`, `upstreams: ["vendor", "new_api"]`, `usageSchema.seconds`, `usageExamples` and `usageProfiles`. | `usageExamples` is plugin-wide and renders on every model's price page. Per-family rows go in `usageProfiles`, which *replace* the default for their models. |
| `buildSubmitRequest` | Resolves the declared model to CUMOB's id, validates every field, builds the wire body, returns `{url, method, headers, body, action}`. | `action` is `reference_to_video` when any reference media is present, else `text_to_video`. |
| `parseSubmitResponse` | Reads `id` (or `task_id`) and keeps the reply as `taskData`. | Throws with the vendor's `failure_reason` when no id comes back, so the client sees why. |
| `buildQueryRequest` | `GET {base}/v1/status/{id}`. | — |
| `parseTaskResult` | Maps CUMOB's words onto `QUEUED` / `IN_PROGRESS` / `SUCCESS` / `FAILURE`; copies `results[].url`, `duration`, `progress`. | `violation` and `timeout` map to `FAILURE`, not to a retryable state. |
| `extractUsage` | Reports `{seconds}` reserved at submit. | — |
| `extractUsageOnComplete` | Settles on the reported duration. | Scans every argument and each one's `data` for a terminal success marker: the gateway's call sites do not pass arguments in one consistent order. |
| `listArtifacts` / `buildContentRequest` | Expose one `video` artifact and a request that can fetch it. | The retrieve path gives the hook no artifacts in `ctx`, so the URL is always read from `task.data`. A URL on the vendor's own host is fetched with the channel credential; a CDN URL is fetched `credentialless`. |
| `native` | Vendor-shaped routes (`POST /v1/cmb/videos`, `GET /v1/cmb/videos/:task_id`) and OpenAI-style status words. | `nativeBody` whitelists fields: `async` belongs to the gateway and `webhook` contradicts polling, so both are dropped instead of refused. |
| `protocols.openai_video` | `decodeRequest` accepts JSON or multipart (`input_reference` / `image`, one file, ≤ 10 MiB) and `render` produces the OpenAI video object. | OpenAI clients send `seconds`; both spellings are accepted, `duration` wins when both are present. |

## Model table

`MODELS` maps a declared name to `{spec, upstream}`. `declaredOf()` resolves backwards so a channel that already maps onto CUMOB's raw id still gets the right spec; `providerModel()` resolves forwards so CUMOB never sees the `cmb-` prefix.

| Family | Spec | Range | Default | Ratios | References |
| --- | --- | --- | --- | --- | --- |
| Seedance 2.0 | `SEEDANCE_2_0` | 4–15 or `-1` | 5 | five | 9 images / 3 videos / 3 audio |
| Seedance 2.5 | `SEEDANCE_2_5` | 4–30 or `-1` | 10 | five | 50 references in total |
| MiniMax H3 | `MINIMAX_H3` | 4–15 | 10 | five + `21:9` | 9 / 3 / 3, plus first and last frame |
| unknown | `FALLBACK` | 4–20 | 10 | five | 9 / 3 / 3 |

A model CUMOB adds later still routes on `FALLBACK`, matched by `seedance-2.5`, `seedance-2.0` or `minimax-h3` prefix.

## Decisions worth not undoing

- **The `cmb-` prefix is mandatory.** Cross-plugin model-name collisions are a hard error in the host: the whole route generation fails to build, not just one model. The prefix is the only fix, and it is why the plugin translates names in both directions instead of asking the vendor for a different id.
- **No channel model mapping.** Mapping `seedance-2.0 → cmb-seedance-2.0` in the channel splits the model identity in two: abilities and prices hang off the left-hand name, and the host's guardrail requires that name to be in the channel's model list, which turns twelve models into twenty-four.
- **Bounds follow the model vendor, not the gateway docs.** CUMOB's pages say H3 is 10–15 seconds; a 4 second task never got a chance to be tried because the plugin refused it first, and a 5 second task was accepted and produced a 5.17 second file. Seedance 2.0 is 4–15, not the API-wide 4–20 the CUMOB table implies.
- **Nothing is clamped.** A duration outside the range is refused with the bound in the message; a value the vendor would accept is never quietly shortened.
- **`async` must never appear as a bare token.** The host scans the source (comments and strings excluded) for `async`, `await` and `import`, and rejects a plugin with `unsupported plugin syntax`. Assign it through a string key: `wire["async"] = true`.
- **No `allowedHosts`.** The field *widens* what the host will dial; requests are already checked against the channel base URL. Declaring it would only add hosts, never restrict them.
- **`resolution` is dropped for MiniMax H3.** Its output size is fixed by the model id (768p, or 2K for the `-2k` ids), so forwarding the field would promise something the vendor ignores.
- **`hd` is forwarded unfiltered.** CUMOB documents it as the 1080p switch and does not say which models honour it, so the plugin passes it through and lets the vendor answer. It is never merged into `resolution` here: the two fields stay separate because their precedence is the upstream's rule, not ours.
- **`first_frame` / `last_frame` accept one-element arrays.** CUMOB declares these as strings but its example sends an array. A single element is unwrapped; two or more are refused, because `String(["a","b"])` becomes `a,b` and the vendor rejects the whole request with an unrelated error.
- **`generate_audio` is forwarded to every model.** A vendor that does not use the field answers with its own error, which is more truthful than a plugin-side refusal that hides the real behaviour. H3 already renders an audio track.
- **A failed task reserves nothing.** `extractUsageOnComplete` returns `null` unless a terminal success marker is present.

## Testing

Fixtures live outside this repository's `plugins/` tree on purpose — the repository rules allow only `plugin.js` and its changelog inside a version directory. The fixture data sits at `dev/fixtures/cmb-video.golden.json` in the repository root.

```bash
# lint: meta shape, host-scanned keywords, forbidden APIs
node skill/scripts/plugin_lint.mjs plugins/tasks/cmb-video/1.6.0/plugin.js

# 48 cases: submit, validation failures, status mapping, usage, artifacts, protocol, native, name translation
node skill/scripts/fixture_test.mjs \
  plugins/tasks/cmb-video/1.6.0/plugin.js \
  dev/fixtures/cmb-video.golden.json
```

Both must report zero warnings and all-pass before a version directory is committed. Fixtures cover synchronous hooks only; anything that makes an HTTP call has to be verified against a live gateway, because the host owns connections and polling.

Live verification checklist for a change that touches the wire body or the status mapping:

1. Submit a 5 second `cmb-minimax-h3` task through the gateway, poll it to `completed`, download `/content`, and confirm with `ffprobe` that the duration, size and audio track are what the request asked for.
2. Confirm the settled usage equals the reported duration, not the requested one.
3. Confirm a second plugin that declares a same-named model still loads — that is the check that the prefix story holds.

## Releasing a version

1. Bump `meta.version` and add `plugins/tasks/cmb-video/<new version>/plugin.js`. Never edit a published directory.
2. Write `CHANGELOG.md` beside it, listing translations in the front matter, and add `CHANGELOG.zh-CN.md`.
3. Update `README.md` and `README.zh-CN.md` if channel setup, models, endpoints or billing changed.
4. Regenerate and verify the catalog:

```bash
cd tools/pluginindex && go run . generate ../..
cd tools/pluginindex && go run . check ../..
```

5. Commit the plugin, both changelogs, the README updates and `index.json` in one commit.
