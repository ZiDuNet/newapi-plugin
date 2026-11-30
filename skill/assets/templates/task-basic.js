// Minimal New API task plugin (Task Plugin API v1): async submit -> poll -> result.
// Replace the vendor paths, request fields and status map with the vendor's real ones.
// Rule of thumb: this file only builds requests, parses responses and reports usage
// facts. Auth, persistence, retries, polling cadence and billing belong to the host.

export const meta = {
  apiVersion: 1,
  key: "__KEY__",
  name: { en: "__NAME__", zh: "__NAME__" },
  description: {
    en: "__NAME__ generation through the vendor API",
    zh: "通过厂商接口进行__NAME__生成",
  },
  version: "__VERSION__",
  author: { name: "__AUTHOR__" },
  models: ["__MODEL__"],
  fetchMode: "per_task",
  baseUrl: "__BASE_URL__",
  auth: "api_key",
  // Facts only. The administrator sets the price; never compute money here.
  usageSchema: {
    requests: {
      type: "number",
      unit: "count",
      unitLabel: { en: "request", zh: "次" },
      description: { en: "Generation unit price", zh: "生成单价" },
    },
  },
  usageExamples: [{ label: "one request", facts: { requests: 1 } }],
};

const API = "/v1/jobs"; // TODO vendor path

function text(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

export function buildSubmitRequest(ctx) {
  const req = ctx.requestBody || {};
  const prompt = text(req.prompt);
  if (!prompt) throw new Error("prompt is required");

  const headers = { Authorization: ctx.authHeader, "Content-Type": "application/json" };
  const body = { model: ctx.upstreamModel || ctx.model, prompt };

  // Uploaded files arrive as opaque refs; never read bytes here.
  if ((ctx.files || []).length) {
    return {
      url: ctx.baseUrl.replace(/\/+$/, "") + API,
      method: "POST",
      headers: { Authorization: ctx.authHeader },
      bodyType: "multipart",
      parts: [
        { name: "model", value: body.model },
        { name: "prompt", value: prompt },
        ...ctx.files.map((file) => ({ name: file.field, fileRef: file.ref, filename: file.filename })),
      ],
    };
  }

  return { url: ctx.baseUrl.replace(/\/+$/, "") + API, method: "POST", headers, body };
}

export function parseSubmitResponse(ctx, response) {
  const body = response.body || {};
  const taskId = text(body.id || body.task_id);
  if (!taskId) throw new Error("the upstream response carries no task id");
  return { taskId, taskData: body };
}

export function buildQueryRequest(ctx) {
  return {
    url: ctx.baseUrl.replace(/\/+$/, "") + API + "/" + encodeURIComponent(ctx.taskId),
    method: "GET",
    headers: { Authorization: ctx.authHeader },
  };
}

const STATUSES = {
  queued: "QUEUED",
  pending: "QUEUED",
  running: "IN_PROGRESS",
  processing: "IN_PROGRESS",
  succeeded: "SUCCESS",
  failed: "FAILURE",
  canceled: "FAILURE",
};

export function parseTaskResult(ctx, body) {
  const raw = text((body || {}).status);
  const status = Object.hasOwn(STATUSES, raw) ? STATUSES[raw] : "UNKNOWN";
  const result = { status };
  // Never default an unknown status to IN_PROGRESS: it would keep a broken task alive.
  if (status === "UNKNOWN") result.reason = "unrecognized upstream status: " + raw;
  if (status === "FAILURE") result.reason = text(((body || {}).error || {}).message) || "task failed";
  const progress = Number((body || {}).progress);
  if (Number.isFinite(progress) && progress > 0 && progress < 100) result.progress = progress + "%";
  return result;
}

export function extractUsage(ctx) {
  return { requests: 1 };
}
