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

`GET /api/h3/prices`-style catalogues are not a source of submittable model names. The Chanjing price
catalogue lists billing codes (`Kling3.0`, `wan3`, `minimax-h3`) and every one of them answers "该模型已下架"
when submitted; the names that work are the ones in `WIRE_MODEL` (`tx_kling-v3-0-text2video`,
`wan3.0-video`, `minmax-h3-r2v`). Note the vendor's own misspelling `minmax` — copy it as is.

`clarity` on image models is an integer, never a string: `"2K"` is answered with "参数无效" while `2048`
works. Each model has its own accepted set (`cj-seedream-4.0` 2048/4096, `cj-seedream5.0-pro` 1024/2048),
so the plugin clamps to the model's ceiling rather than forwarding an unsupported tier.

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
- **Duration and aspect ratio are per-model, measured against the live API.** `MODEL_LIMITS` is the single
  source of truth: Kling 5–15 seconds and `auto`/16:9/9:16/1:1; Wan 3.0 2–30 seconds and
  `auto`/`adaptive`/16:9/9:16/1:1/4:3/3:4; MiniMax H3 r2v 5–15 seconds and all six ratios; Seedream 4.0
  without `auto` or 21:9; Seedream 5.0 pro with all six. One shared list was the earlier bug: it accepted
  `21:9` for three models that reject it and refused `auto` for two models that accept it, so the client
  met an upstream error or a needless local refusal depending on the model. A model missing from the table
  is forwarded unchecked on purpose — inventing a range for an unmeasured model would refuse calls that
  may well work.
- **A ratio derived from `size` goes through the same check as an explicit `aspect_ratio`.** `1024x768` and
  `aspect_ratio: "4:3"` are the same request; validating only the explicit field lets the derived path
  through.
- **A missing duration defaults to the model's own minimum, not a fixed 5.** Kling's floor is 5 and Wan's
  is 2, so one constant is below one floor and above the other. Both reservation (`extractUsage`) and
  submission call the same checker, so the pre-charge and the submission can never disagree.
- **Only measured models ship, and measure the code the plugin actually sends.** The three models removed
  in 1.1.2 answered that the bean price for the selected parameters was not configured. `cj-wan2.2-t2i`
  was removed alongside them by mistake: the "withdrawn" answer came from `wan2.2-t2i-flash`, while the
  plugin forwards `wan2.2-t2i`, which still creates tasks. `WIRE_MODEL` is the thing to submit when
  judging a model — testing a name that is not the mapped one proves nothing about the plugin. A model
  belongs in `meta.models` only after a live submission of its mapped code returns a task id.
- **Settlement reads the vendor's numbers.** The reported `video_duration` and the delivered URL count
  replace the reserved values when the task finishes.

## Testing

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_chanjing/1.1.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

Version directories hold only `plugin.js` and its changelogs; fixture data for this repository lives in
`dev/fixtures/`, outside `plugins/`.

Live verification that touches the wire body, in the order that isolates a failure fastest:

1. `get_user_info` first — it separates a bad App Id/Secret from a bad Worker before any model is blamed.
2. One 5 second job on `wan3.0-video`, confirm the artifact downloads.
3. One 5 second job on each Kling model, confirm both create a task; the two differ only upstream.
4. One image job on each of `cj-seedream-4.0`, `cj-seedream5.0-pro` and `cj-wan2.2-t2i`, confirm each
   returns a downloadable URL.
5. One `cj-minimax-h3-r2v` job with an image URL and one without, confirm the second is refused locally
   for missing reference material.
6. Boundary pairs from `MODEL_LIMITS`: Kling at 4 and 5 seconds, Wan at 30 and 31, Kling at `4:3` and
   `auto`, Seedream 4.0 at `21:9` and 16:9. The first of each pair must be refused locally.
7. One job with `clarity: "1080p"` and one with `clarity: "720p"`, confirm the second is refused locally.

## Release

Version directories are immutable: any change needs a new `plugins/zidunet_chanjing/<version>/` with
`plugin.js` plus its `CHANGELOG.md` (and optional `CHANGELOG.<locale>.md`). Update the READMEs in the same
commit when the channel setup, model table, endpoints or billing change.
