# Development

Maintenance notes for `zidunet_chanjing`. Behaviour and rejected alternatives live here;
what a user configures or calls belongs in the READMEs.

## Upstream contract

The plugin never talks to Chanjing directly. A Cloudflare Worker in `worker/index.js` holds the
MCP session and exposes two tools over one endpoint:

```
POST {worker}/call   Authorization: Bearer {WORKER_TOKEN}
{"tool": "ai_creation_submit", "arguments": {"request": {...}}}
{"tool": "ai_creation_task",   "arguments": {"request": {"unique_id": "..."}}}
```

Replies use one envelope: `{"code": 0, "msg": "success", "data": ...}`. On submit `data` is the task id
(a bare string, or an object carrying `unique_id` / `id`). On query `data` carries `progress_desc`,
`err_msg`, `output_url[]`, `video_duration` and `model_code`.

`creation_type` selects the capability: `3` image, `4` video. Everything else is the same request shape.

## Hooks

| Hook | Role |
|---|---|
| `buildSubmitRequest` | builds the `/call` envelope for either `creation_type` |
| `parseSubmitResponse` | reads `id`, and stores `declared_model` in `taskData` |
| `buildQueryRequest` | `ai_creation_task` with the stored `unique_id` |
| `parseTaskResult` | maps `progress_desc` to the host status set |
| `listArtifacts` / `buildContentRequest` | one `video`, or one `image-N` per delivered URL |
| `extractUsage` | reservation: `seconds` for video, `count` for image |
| `extractUsageOnComplete` | settlement from the vendor's reported duration and image count |

`protocols` re-exports `openai_video` and `openai_image` so the same models answer both OpenAI-style paths.

## Decisions a maintainer must not undo

- **One plugin, not two.** Images and video share the same Worker, the same tool and the same token.
  Shipping them separately would mean two channels, two sessions and two release trains for one upstream
  contract. The built-in `doubao` plugin takes the same shape: one plugin, video plus image, two protocols.
- **Duration is never clamped.** A value above the ceiling is refused with the bound in the message.
  Silently shortening makes the client pay for a shorter video than it asked for.
- **A duration below one second becomes one second.** `Math.round(0.4)` is `0`, which the vendor accepts
  as a zero-second job and the reservation prices at zero.
- **`declared_model` is stored on submit.** The query reply does not always carry `model_code`; without the
  stored name a four-image task is listed as a single `video` artifact.
- **Only an explicit completion word, or a reply with results and no status word, ends a task.**
  Treating "results present, status not fail" as success settles multi-image tasks on the first file.
- **Video `clarity` is validated locally against `1080p`.** The vendor answers every other value with a
  generic "invalid parameter", which tells the client nothing about the field.
- **Settlement reads the vendor's numbers.** The reported `video_duration` and the delivered URL count
  replace the reserved values when the task finishes.

## Testing

```bash
node ../../skill/scripts/plugin_lint.mjs plugins/zidunet_chanjing/1.0.5/plugin.js
node ../../skill/scripts/fixture_test.mjs plugins/zidunet_chanjing/1.0.5/plugin.js \
  plugins/zidunet_chanjing/tests/golden.json
```

Fixtures live in `tests/golden.json`. Live verification that touches the wire body:

1. One 5 second text-to-video job on `wan3.0-video`, confirm the artifact downloads.
2. One image job on `wan2.2-t2i` with `n: 2`, confirm two `image-N` artifacts.
3. One job with `clarity: "1080p"` and one with `clarity: "720p"`, confirm the second is refused locally.

## Release

Version directories are immutable: any change needs a new `plugins/zidunet_chanjing/<version>/` with
`plugin.js` plus its `CHANGELOG.md` (and optional `CHANGELOG.<locale>.md`). Update the READMEs in the same
commit when the channel setup, model table, endpoints or billing change.
