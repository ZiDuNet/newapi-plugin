---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

- **Two entry shapes, one driver.** `protocols: [{name: "openai_video", models: MODEL_NAMES}]` serves `POST /v1/videos`, `GET /v1/videos/{id}` and `GET|HEAD /v1/videos/{id}/content`. `routes` adds the native pair `POST /v1/cmb/videos` and `GET /v1/cmb/videos/:task_id`. Both feed the same `buildSubmitRequest` / `parseSubmitResponse` / `buildQueryRequest` / `parseTaskResult` chain. Do not duplicate the CMB call logic per route.
- **The native routes render their own errors.** 1.8.3 added an error presenter so a failure answers `{error:{code,message}}` with the code derived from the status (400/401/402/403/404/413/429, otherwise `api_error`) — the same pattern the built-in plugins use. Without it a native caller gets an unlabelled failure and cannot tell a bad request from an upstream fault.
- **Billing is a complete vector, per family.** `usageSchema` is only the union used for models without a profile; the real tiers live in `usageProfiles`, which *replace* the default for their models. Seedance 2.0 has four tiers (480p/720p/1080p/4k), Seedance 2.5 and MiniMax H3 have three, and the H3 2K models have one. Every declared field must appear in each `usageExamples[].facts` of the same profile, or the loader rejects the plugin.
- **`resolution` is a reporting fact, not a request field.** The client sends `size` (pixels or a tier string); the plugin derives the tier for billing and does not forward the enum verbatim in every case. Removing `resolution` from the schema breaks saved price expressions with `model_price_error`.
- **`archive` is a channel default, not a plugin default.** `channelConfig.properties.archive` copies `archive: true` onto each submission only when the channel sets it, and a request that names `archive` wins. It exists because CMB's long-term copy is billed on their side; making it always-on would charge every operator for storage they did not ask for.
- **Unknown task state must not be treated as progress.** A CMB status the plugin does not recognize is reported as a poll failure so the gateway's retry counter eventually fails and refunds the task. Do not map it to `IN_PROGRESS` or `QUEUED`.
- **Content download is credentialless.** `buildContentRequest` returns the CMB URL with `credentialless: true`, so no channel key is sent to the storage host. Keep it that way; the storage host is not the API host.

## Local checks

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_cmb-video/1.8.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

Behaviour worth re-checking after any change: a submission with `size` as pixels resolves to the right tier; a submission with `size` as a tier string resolves to the same tier; a task that CMB reports as failed surfaces `reason` from the upstream error; a task in an unrecognized state produces a poll failure rather than progress; `archive` appears only when the channel enables it.
