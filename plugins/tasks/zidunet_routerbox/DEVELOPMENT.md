---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

Maintenance notes for `zidunet_routerbox`. Behaviour, constraints and rejected alternatives live here;
what a user configures or calls belongs in the READMEs.

## Upstream contract

RouterBox is another New API gateway, but the vendor-side contract below is what the plugin speaks.
Verified against `https://api.routerbox.cc/docs/video` (2026-12).

```
POST /v1/videos                Authorization: Bearer <key>
  {model, prompt, seconds, ratio, resolution, images[] | videos[] | audios[] | files[] | references[]}
  → 200 {id, object:"video", model, status:"queued", progress:0, created_at}

GET  /v1/videos/{id}           → {id, status, progress, created_at, completed_at?, seconds?, resolution?, error?}
GET  /v1/videos/{id}/content   → video binary (may answer 206 for range requests)
HEAD /v1/videos/{id}/content   → headers only
```

Status is exactly five values: `queued`, `in_progress`, `completed`, `failed`, `unknown`. `completed`
and `failed` are terminal. The response never carries a direct media URL — the file always comes from
`/content`.

## Hook map

| Hook | Role |
| --- | --- |
| `buildSubmitRequest` | validates against `MODEL_LIMITS`, then builds the `/v1/videos` body |
| `parseSubmitResponse` | reads `id`, stores the submitted model and resolution for later settlement |
| `buildQueryRequest` | `GET /v1/videos/{id}` |
| `parseTaskResult` | maps the five upstream states onto the host's set |
| `extractUsage` | reservation: per-second models report seconds, per-job models report `jobs: 1` |
| `extractUsageOnComplete` | settlement from the duration and resolution the upstream reports |
| `listArtifacts` / `buildContentRequest` | one `video` artifact, downloaded from `/content` |
| `protocols.openai_video` | decode `{prompt, size, seconds}` into the vendor body; render the OpenAI Video shape |

## Decisions a maintainer must not undo

- **Billing is split by the shape RouterBox prices, not by convenience.** Per-second models report
  `seconds`; per-job models report `jobs: 1`. One shared schema would force per-job models through a
  duration multiplier they do not have, and a 4-second and a 30-second job would be charged differently
  when the vendor charges the same.
- **`seconds` and `reference_seconds` are exclusive.** RouterBox charges 720p and 1080p more when a
  reference video is attached, and the difference is a per-second rate, not a surcharge. Reporting both
  fields on the same request would bill the seconds twice. A request with a reference video therefore
  reports `seconds: 0` and `reference_seconds: N`; the reverse for a plain text run. This is why the two
  rates can live on one resolution row.
- **Unknown state stays `UNKNOWN`.** The vendor documents `unknown` as "not yet determinable" and asks
  integrators not to treat it as failure, because a resubmit doubles the charge. On this host `UNKNOWN`
  counts toward the poll-failure limit, so a task stuck in it eventually fails and refunds instead of
  hanging until `TASK_TIMEOUT_MINUTES`. That is the host contract and it is safer than mapping `unknown`
  to `IN_PROGRESS`, which would hold resources for days. Do not "fix" this by mapping to a progress state.
- **`@图片N` / `@视频N` / `@音频N` is validated locally for `-d` models.** Those models reject media
  without a reference marker, and the upstream error does not name the missing marker. Refusing locally
  with an explicit message costs one regex and saves every caller a confusing 400.
- **Media arrays and `references` are not interchangeable.** `-ci-j` / `-jw` take `files[]`, the `-d`
  family and `seedance2.0-fast-720p-933tr` take a unified `references[]` with a different key per family
  (`source` vs `url`), everything else takes `images` / `videos` / `audios`. Mixing them is a 400.
- **A model missing from `MODEL_LIMITS` is forwarded unchecked on purpose.** Inventing a range for an
  unmeasured model refuses calls that may well work. Add a row only after checking the vendor's table.
- **The artifact lives at the task artifact route, not at `/v1/videos/{id}/content`.** The vendor's
  guide documents the OpenAI-Video download path, but a finished file is served from
  `/v1/tasks/{id}/artifacts/{artifact}/content`, which is also the shape this gateway exposes. Verified
  against a live RouterBox artifact link: the documented path does not return the file, the artifact
  path does. The route authenticates with either the channel key or a signed `access` parameter
  (`TokenOrTaskArtifactAccessAuth`), so the plugin sends the key and never derives a signature.
- **Artifact hooks receive `upstreamTaskId`, not `taskId`.** `DriverContext` has no `taskId`. Reading it
  yields undefined, the hook throws, and the host falls back to its own download address, which its loop
  guard then rejects as `502 artifact_request_rejected`. This shipped broken once; the fixture passed
  because it was written against an assumed context rather than v1.d.ts. Always check the declared shape.
- **Settlement cannot read `requestBody`.** `TaskQueryContext` has `data` and `state` but no request
  body. Anything about the request that changes the price — here, whether a reference video was
  attached — has to be recorded in `taskData` at submit time and read back at settlement.
- **`enable_audio` has three behaviours, not one.** Three models always generate audio and reject
  `false`; two HappyWan per-job models reject the field entirely; the rest accept it. A single
  pass-through would surface vendor 400s that read like plugin faults.

## Local checks

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_routerbox/1.0.0/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

Behaviour worth re-checking after any change:

1. Per-second boundary pairs — `seedance2.6-flash-d` at 3/4/30/31 seconds, `seedance2.0-fast-d` at
   4/5 seconds, `pixverse-v7` at 60/61 seconds.
2. Resolution rejection — `seedance2.6-flash-d` at `1080p` (allowed) and `4k` (refused).
3. Aspect ratios — `magi-2` at `21:9` (refused), `pixverse-v7` at `adaptive` (refused),
   `happywan-seconds` at `adaptive` (allowed).
4. Media caps — `seedance2.0-fast-ci-j` with a video reference (refused), with 10 images (refused).
5. Reference marker — `seedance2.6-flash-d` with an image but no `@图片1` (refused locally), then with
   the marker (accepted).
6. Billing facts — a plain run reports `seconds: N, reference_seconds: 0`; a run with a video reference
   reports the reverse; a per-job model reports `jobs: 1`.
7. Status mapping — all five vendor values plus an unrecognised one, expecting `UNKNOWN` for the last.
8. Live check with a real key: one 5-second `seedance2.6-flash-d` job, poll to `completed`, download,
   and confirm the settled usage in the task log matches the resolution that was submitted.

## Release

Version directories are immutable: any change needs a new `plugins/tasks/zidunet_routerbox/<version>/`
with `plugin.js` plus its `CHANGELOG.md` (and optional `CHANGELOG.<locale>.md`). Update the READMEs in
the same commit when the channel setup, model table, endpoints or billing change.
