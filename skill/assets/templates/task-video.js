// Full-featured New API task plugin (Task Plugin API v1): video generation with
// vendor-native routes, the OpenAI Video protocol, artifacts (proxied download)
// and per-model usage. Delete the parts the target vendor does not need.
//
// Host owns: auth, channel selection, HTTP, persistence, polling, retries, billing.
// Plugin owns: request building, response parsing, status/usage/artifact projection.

export const meta = {
  apiVersion: 1,
  key: "__KEY__",
  name: { en: "__NAME__", zh: "__NAME__" },
  description: {
    // <= 80 columns per locale: the market list shows one line.
    en: "__NAME__ video generation from text or a reference image",
    zh: "__NAME__ 视频生成（文生视频、图生视频）",
  },
  version: "__VERSION__",
  author: { name: "__AUTHOR__" },
  models: ["__MODEL__"],
  fetchMode: "per_task",
  baseUrl: "__BASE_URL__",
  auth: "api_key",
  // Only declare an extra host when the vendor serves files from another domain.
  // allowedHosts: ["cdn.vendor.example"],
  // new_api lets the same plugin run against another New API gateway (type-60 channel).
  upstreams: ["vendor", "new_api"],
  routes: [
    { method: "POST", path: "/__KEY__/v1/jobs", type: "submit", decode: "createJob", render: "jobCreated" },
    { method: "GET", path: "/__KEY__/v1/jobs/:task_id", type: "query", render: "jobStatus" },
  ],
  protocols: ["openai_video"],
  usageSchema: {
    seconds: {
      type: "number",
      unit: "second",
      description: { en: "Video generation unit price", zh: "视频生成单价" },
    },
    size: {
      enum: ["1280x720", "720x1280"],
      enumLabels: { "1280x720": { en: "1280x720" }, "720x1280": { en: "720x1280" } },
      description: { en: "Output video dimensions", zh: "输出视频尺寸" },
    },
  },
  usageExamples: [{ label: "720p · 5s", facts: { seconds: 5, size: "1280x720" } }],
  usageProfiles: [
    {
      // A profile REPLACES the default schema for its models; it never merges.
      models: ["__MODEL__"],
      schema: {
        seconds: { type: "number", unit: "second", description: { en: "Video generation unit price", zh: "视频生成单价" } },
        size: {
          enum: ["1280x720", "720x1280"],
          enumLabels: { "1280x720": { en: "1280x720" }, "720x1280": { en: "720x1280" } },
          description: { en: "Output video dimensions", zh: "输出视频尺寸" },
        },
      },
      examples: [{ label: "720p · 5s", facts: { seconds: 5, size: "1280x720" } }],
    },
  ],
};

const API = "/v1/jobs";
const SIZES = ["1280x720", "720x1280"];
const MAX_SECONDS = 3600;

function text(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function base(ctx) {
  return ctx.baseUrl.replace(/\/+$/, "");
}

// A type-60 New API channel reaches this plugin's own routes, which are namespaced
// under /{key}; a vendor channel uses the vendor path. Missing ctx.upstream = vendor.
function prefix(ctx) {
  return ctx.upstream && ctx.upstream.kind === "new_api" ? "/__KEY__" : "";
}

function secondsOf(body) {
  const raw = body.seconds !== undefined ? body.seconds : body.duration;
  const seconds = Number(raw);
  if (raw === undefined || raw === null || raw === "") return 5;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SECONDS) throw new Error("seconds must be between 1 and " + MAX_SECONDS);
  return seconds;
}

/* ------------------------------- submission ------------------------------- */

export function buildSubmitRequest(ctx) {
  const req = ctx.requestBody || {};
  const prompt = text(req.prompt);
  if (!prompt) throw new Error("prompt is required");
  const model = ctx.upstreamModel || ctx.model;
  const seconds = secondsOf(req);
  const size = req.size === undefined ? "1280x720" : req.size;
  if (!SIZES.includes(size)) throw new Error("size must be one of " + SIZES.join(", "));

  if ((ctx.files || []).length) {
    const parts = [
      { name: "model", value: model },
      { name: "prompt", value: prompt },
      { name: "seconds", value: String(seconds) },
      { name: "size", value: size },
    ];
    for (const file of ctx.files) parts.push({ name: file.field, fileRef: file.ref, filename: file.filename });
    return {
      url: base(ctx) + prefix(ctx) + API,
      method: "POST",
      headers: { Authorization: ctx.authHeader },
      bodyType: "multipart",
      parts,
    };
  }

  return {
    url: base(ctx) + prefix(ctx) + API,
    method: "POST",
    headers: { Authorization: ctx.authHeader, "Content-Type": "application/json" },
    body: { model, prompt, seconds, size },
  };
}

export function parseSubmitResponse(ctx, response) {
  const body = response.body || {};
  const taskId = text(body.id || body.task_id || (body.data || {}).id);
  if (!taskId) throw new Error("the upstream response carries no task id");
  return { taskId, taskData: body };
}

/* --------------------------------- polling -------------------------------- */

export function buildQueryRequest(ctx) {
  return {
    url: base(ctx) + prefix(ctx) + API + "/" + encodeURIComponent(ctx.taskId),
    method: "GET",
    headers: { Authorization: ctx.authHeader },
  };
}

const STATUSES = {
  queued: "QUEUED",
  pending: "QUEUED",
  submitted: "SUBMITTED",
  running: "IN_PROGRESS",
  processing: "IN_PROGRESS",
  succeeded: "SUCCESS",
  completed: "SUCCESS",
  failed: "FAILURE",
  canceled: "FAILURE",
};

export function parseTaskResult(ctx, body) {
  const raw = text((body || {}).status);
  const status = Object.hasOwn(STATUSES, raw) ? STATUSES[raw] : "UNKNOWN";
  const result = { status };
  if (status === "UNKNOWN") result.reason = "unrecognized upstream status: " + raw;
  if (status === "FAILURE") result.reason = text(((body || {}).error || {}).message) || "task failed";
  const progress = Number((body || {}).progress);
  if (Number.isFinite(progress) && progress > 0 && progress < 100) result.progress = progress + "%";
  return result;
}

/* ---------------------------------- usage --------------------------------- */

export function extractUsage(ctx) {
  const req = ctx.requestBody || {};
  return { seconds: secondsOf(req), size: req.size === undefined ? "1280x720" : req.size };
}

export function extractUsageOnComplete(task, result, data) {
  // Settle on what the vendor reports, when it reports it.
  const facts = {};
  const seconds = Number(((data || {}).seconds ?? (data || {}).duration) || 0);
  if (Number.isFinite(seconds) && seconds > 0 && seconds <= MAX_SECONDS) facts.seconds = seconds;
  const size = text((data || {}).size);
  if (SIZES.includes(size)) facts.size = size;
  return facts;
}

/* -------------------------------- artifacts ------------------------------- */

export function listArtifacts(task) {
  return task.status === "SUCCESS" ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

export function buildContentRequest(ctx) {
  if (ctx.artifactKey !== "video") throw new Error("artifact_not_found");
  const data = ctx.data || {};
  const direct = text(data.content_url || data.video_url);
  if (direct) return { url: direct, method: ctx.clientRequest.method, credentialless: true };
  return {
    url: base(ctx) + prefix(ctx) + API + "/" + encodeURIComponent(ctx.upstreamTaskId) + "/content",
    method: ctx.clientRequest.method,
    headers: { Authorization: ctx.authHeader },
  };
}

/* ------------------------------ native surface ----------------------------- */

export const native = {
  createJob(ctx) {
    const body = ctx.body;
    if (!body || body.kind !== "json") throw new Error("JSON body required");
    const req = body.value || {};
    if (!text(req.prompt)) throw new Error("prompt is required");
    return { kind: "submit", model: text(req.model), action: req.image_url ? "image_to_video" : "text_to_video", requestBody: req };
  },
  jobCreated(ctx, task) {
    return { id: task.task_id, status: "queued", created_at: Number(task.created_at || 0) };
  },
  jobStatus(ctx, task) {
    if (!task) throw new Error("artifact_not_found");
    const data = task.data && typeof task.data === "object" ? task.data : {};
    return { id: task.task_id, status: String(task.status || "UNKNOWN").toLowerCase(), progress: task.progress, video: (ctx.artifacts || {}).video ? ctx.artifacts.video.url : undefined, data };
  },
  // Optional: the vendor's own error envelope. Keep messages free of secrets.
  error(ctx, error) {
    return { error: { code: error.code, message: error.message } };
  },
};

/* ------------------------------- host protocol ---------------------------- */

const VIDEO_STATUS = {
  NOT_START: "queued",
  SUBMITTED: "queued",
  QUEUED: "queued",
  IN_PROGRESS: "in_progress",
  SUCCESS: "completed",
  FAILURE: "failed",
  UNKNOWN: "unknown",
};

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      const body = ctx.body;
      if (!body || (body.kind !== "json" && body.kind !== "multipart")) throw new Error("JSON or multipart body required");
      let req;
      if (body.kind === "json") {
        if (!body.value || typeof body.value !== "object" || Array.isArray(body.value)) throw new Error("request body must be an object");
        req = { ...body.value };
      } else {
        req = {};
        for (const [name, values] of Object.entries(body.fields || {})) {
          if (values.length > 1) throw new Error(name + " must be provided once");
          req[name] = values[0];
        }
      }
      if (!text(req.prompt)) throw new Error("prompt is required");
      if (req.seconds !== undefined) req.seconds = Number(req.seconds);
      return {
        kind: "submit",
        model: ctx.model,
        action: req.image || req.input_reference ? "image_to_video" : "text_to_video",
        requestBody: { ...req, model: ctx.model },
      };
    },
    render(ctx, task) {
      // Returning task.data exposes the persisted upstream snapshot; the host still
      // overwrites id/model/status/progress/timestamps and adds its own fields.
      const data = task.data && typeof task.data === "object" && !Array.isArray(task.data) ? { ...task.data } : {};
      const out = {
        id: task.task_id,
        object: "video",
        model: data.model || "",
        status: VIDEO_STATUS[String(task.status || "UNKNOWN")] || "unknown",
        progress: Number(String(task.progress || "0").replace("%", "")) || 0,
        created_at: Number(task.created_at || 0),
      };
      if (task.finished_at) out.completed_at = Number(task.finished_at);
      if (task.status === "FAILURE") out.error = { code: "video_generation_failed", message: task.fail_reason || "The video generation task failed." };
      const artifact = (ctx && ctx.artifacts && ctx.artifacts.video) || null;
      if (artifact) out.url = artifact.url;
      return out;
    },
  },
};
