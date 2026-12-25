const H3_MODEL = "MiniMax-H3";
const MODEL_ALIAS_SUFFIX = "-mt";
const DEFAULT_SECONDS = 4;
const H3_OUTPUT_LIMITS = { "768P": 30, "2K": 15, "480p": 30, "1080p": 30 };
const H3 = { resolutions: Object.keys(H3_OUTPUT_LIMITS), min: 4, maxReferenceSeconds: 15, images: 9, videos: 3, audios: 3, total: 15 };
const SEEDANCE_20 = { resolutions: ["480p", "720p"], min: 4, max: 15, images: 9, videos: 3, audios: 3, total: 12 };
const MODELS = {
  [H3_MODEL]: H3,
  happywan: { resolutions: ["480p", "720p", "1080p"], min: 2, max: 45, images: 50, videos: 10, audios: 10, total: 70 },
  "seedance-2.0-mini": SEEDANCE_20,
  "seedance-2.0-fast": SEEDANCE_20,
  "seedance-2.0": { ...SEEDANCE_20, resolutions: ["480p", "720p", "1080p", "4k"] },
  "seedance-2.5": { resolutions: ["480p", "720p", "1080p"], min: 4, max: 30, images: 30, videos: 10, audios: 10, total: 50 },
};

const SIZE_SPECS = {
  "480x832": { resolution: "480p", ratio: "9:16" },
  "832x480": { resolution: "480p", ratio: "16:9" },
  "720x1280": { resolution: "720p", ratio: "9:16" },
  "1280x720": { resolution: "720p", ratio: "16:9" },
  "1024x1792": { resolution: "2K", ratio: "9:16" },
  "1792x1024": { resolution: "2K", ratio: "16:9" },
  "1080x1920": { resolution: "1080p", ratio: "9:16" },
  "1920x1080": { resolution: "1080p", ratio: "16:9" },
  "2160x3840": { resolution: "4k", ratio: "9:16" },
  "3840x2160": { resolution: "4k", ratio: "16:9" },
};

const RATIOS = ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
const FILE_FIELDS = {
  input_reference: { type: "image_url", role: "reference_image", mimeType: "image/png", maxBytes: 30 * 1024 * 1024 },
  reference_image: { type: "image_url", role: "reference_image", mimeType: "image/png", maxBytes: 30 * 1024 * 1024 },
  reference_video: { type: "video_url", role: "reference_video", mimeType: "video/mp4", maxBytes: 50 * 1024 * 1024 },
  video_reference: { type: "video_url", role: "reference_video", mimeType: "video/mp4", maxBytes: 50 * 1024 * 1024 },
  reference_audio: { type: "audio_url", role: "reference_audio", mimeType: "audio/mpeg", maxBytes: 15 * 1024 * 1024 },
  audio_reference: { type: "audio_url", role: "reference_audio", mimeType: "audio/mpeg", maxBytes: 15 * 1024 * 1024 },
};

const OUTPUT_SECONDS = {
  type: "number",
  unit: "second",
  description: { en: "Output video duration in seconds.", zh: "输出视频时长，单位为秒。" },
};
const INPUT_SECONDS = {
  type: "number",
  unit: "second",
  description: { en: "Billable reference video seconds.", zh: "参考视频计费秒数。" },
};

function modelAlias(model) {
  return model + MODEL_ALIAS_SUFFIX;
}

function modelNames(models) {
  const names = models || Object.keys(MODELS);
  return names.flatMap(function (model) {
    return [model, modelAlias(model)];
  });
}

function canonicalModelName(value) {
  const name = trimmed(value);
  if (!name) return null;
  if (name === "sora-2") return H3_MODEL;
  const lower = name.toLowerCase();
  for (const model of Object.keys(MODELS)) {
    if (lower === model.toLowerCase() || lower === modelAlias(model).toLowerCase()) return model;
  }
  return null;
}

function videoProfile(models) {
  const profileModels = modelNames(models);
  return {
    models: profileModels,
    schema: {
      seconds: OUTPUT_SECONDS,
      resolution: { enum: MODELS[models[0]].resolutions },
      video_input: {
        enum: ["none", "video"],
        description: { en: "Reference video input", zh: "是否包含参考视频" },
      },
      input_video_seconds: INPUT_SECONDS,
      input_image_count: { type: "number", unit: "count", description: { en: "Input images", zh: "输入图片总数" } },
    },
    examples: [
      { label: "720p 4s", facts: { seconds: 4, resolution: "720p", video_input: "none", input_video_seconds: 0, input_image_count: 0 } },
      { label: "720p 8s with video", facts: { seconds: 8, resolution: "720p", video_input: "video", input_video_seconds: 6, input_image_count: 1 } },
    ],
  };
}

export const meta = {
  apiVersion: 1,
  key: "zidunet_minimax-meta",
  name: "MiniMax-Meta",
  icon: "Minimax.Color",
  description: {
    en: "Metaso video generation with MiniMax H3, HappyWan and Seedance",
    zh: "通过秘塔调用 MiniMax H3、HappyWan 和 Seedance，支持图片、视频和音频参考素材",
  },
  version: "1.2.6",
  author: { name: "Metaso" },
  baseUrl: "https://metaso.cn/api",
  models: modelNames(),
  fetchMode: "per_task",
  // Keep the original H3 pricing fields and separate the other models' price tables.
  usageProfiles: [
    videoProfile(["happywan", "seedance-2.5"]),
    videoProfile(["seedance-2.0-mini", "seedance-2.0-fast"]),
    videoProfile(["seedance-2.0"]),
  ],
  usageSchema: {
    seconds: OUTPUT_SECONDS,
    resolution: {
      enum: H3.resolutions,
      description: { en: "Requested output resolution.", zh: "请求的输出分辨率。" },
    },
    image_count_after_free: {
      type: "number",
      unit: "count",
      description: { en: "Input image materials beyond the first five.", zh: "超过前五张的输入图片素材数量。" },
    },
    input_video_seconds: INPUT_SECONDS,
  },
  usageExamples: [
    { label: "768P 4s", facts: { seconds: 4, resolution: "768P", image_count_after_free: 0, input_video_seconds: 0 } },
    { label: "2K 8s with input video", facts: { seconds: 8, resolution: "2K", image_count_after_free: 2, input_video_seconds: 12 } },
    { label: "480p 30s", facts: { seconds: 30, resolution: "480p", image_count_after_free: 0, input_video_seconds: 0 } },
    { label: "1080p 30s", facts: { seconds: 30, resolution: "1080p", image_count_after_free: 0, input_video_seconds: 0 } },
  ],
  protocols: [{ name: "openai_responses", supports: ["stream", "sync", "background"] }, "openai_video"],
};

function trimmed(value) {
  return String(value == null ? "" : value).trim();
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function metadataOf(req) {
  return objectValue(req && req.metadata);
}

function nestedMetasoMetadata(req) {
  return objectValue(metadataOf(req).metaso);
}

function firstValue(req, keys) {
  const metadata = metadataOf(req);
  const metaso = nestedMetasoMetadata(req);
  for (const key of keys) {
    if (req && req[key] !== undefined && req[key] !== null && trimmed(req[key]) !== "") return req[key];
    if (metadata[key] !== undefined && metadata[key] !== null && trimmed(metadata[key]) !== "") return metadata[key];
    if (metaso[key] !== undefined && metaso[key] !== null && trimmed(metaso[key]) !== "") return metaso[key];
  }
  return undefined;
}

function mediaURL(value) {
  if (typeof value === "string") return trimmed(value);
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  if (value.file_id !== undefined && value.file_id !== null) {
    const fileId = trimmed(value.file_id);
    if (fileId.startsWith("mm_file://")) return fileId;
    if (!/^\d+$/.test(fileId)) throw new Error("input_reference.file_id must be a numeric Metaso file id");
    return "mm_file://" + fileId;
  }
  if (typeof value.url === "string") return trimmed(value.url);
  if (typeof value.image_url === "string") return trimmed(value.image_url);
  if (value.image_url && typeof value.image_url === "object") return mediaURL(value.image_url);
  return "";
}

function mediaItem(type, role, url) {
  const key = type;
  return {
    type: type,
    role: role,
    [key]: { url: url },
  };
}

function fileItem(file) {
  const spec = FILE_FIELDS[file.field];
  if (!spec) throw new Error("unsupported MiniMax-Meta file field: " + file.field);
  return mediaItem(spec.type, spec.role, {
    __fileRef: file.ref,
    encoding: "dataUrl",
    mimeType: trimmed(file.mimeType) || spec.mimeType,
    maxBytes: spec.maxBytes,
  });
}

function contentHasType(content, type) {
  return content.some(function (item) {
    return item && item.type === type;
  });
}

function buildContent(req, files, model) {
  const metadata = metadataOf(req);
  const supplied = Array.isArray(req && req.content) ? req.content : Array.isArray(metadata.metaso_content) ? metadata.metaso_content : [];
  const content = [];
  let hasText = false;

  for (const item of supplied) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("invalid content item");
    if (item.type === "text") {
      if ((hasText && model !== H3_MODEL) || !trimmed(item.text)) throw new Error("invalid or duplicate text item");
      hasText = true;
    }
    content.push(item);
  }

  const standardImage = mediaURL(req && (req.input_reference || req.image));
  if (standardImage) {
    content.push(mediaItem("image_url", "reference_image", standardImage));
  }

  for (const file of files || []) content.push(fileItem(file));

  const prompt = trimmed(req && req.prompt);
  if (!hasText) {
    if (!prompt) throw new Error("field prompt or metadata.metaso_content text is required");
    content.unshift({ type: "text", text: prompt });
  }
  return content;
}

function validateContent(model, content) {
  const limits = MODELS[model];
  let images = 0, videos = 0, audios = 0, first = 0, last = 0;
  for (const item of content) {
    if (item.type === "text") continue;
    if (item.type === "image_url") {
      images++;
      if (item.role === "first_frame" || (model === H3_MODEL && item.role == null)) first++;
      else if (item.role === "last_frame") last++;
      else if (item.role !== "reference_image") throw new Error("unsupported image role");
    } else if (item.type === "video_url" && item.role === "reference_video") videos++;
    else if (item.type === "audio_url" && item.role === "reference_audio") audios++;
    else throw new Error("unsupported content type or role");
    if (!item[item.type] || !item[item.type].url) throw new Error("missing " + item.type + ".url");
  }
  const total = images + videos + audios;
  if (images > limits.images || videos > limits.videos || audios > limits.audios || total > limits.total) {
    throw new Error(model + " reference count exceeds the model limit");
  }
  if (audios && !images && !videos && model !== "happywan" && model !== "seedance-2.5") {
    throw new Error(model + " requires an image or video with reference audio");
  }
  const frames = first + last;
  if (first > 1 || last > 1 || (frames && model !== H3_MODEL && frames !== total)) {
    throw new Error(model + " invalid first_frame or last_frame combination");
  }
  if (frames && model.startsWith("seedance-") && !first) throw new Error("Seedance requires first_frame with last_frame");
  return { images, videos, frames, total };
}

function canonicalResolution(model, requested) {
  return MODELS[model].resolutions.find(value => value.toLowerCase() === requested.toLowerCase());
}

function outputSpec(req, model, media) {
  const size = trimmed(req && req.size);
  const fromSize = RATIOS.includes(size) ? { ratio: size } : SIZE_SPECS[size];
  if (size && (!fromSize || !fromSize.ratio)) throw new Error("unsupported size: " + size);
  const h3 = model === H3_MODEL;
  const defaultResolution = h3 ? "768P" : "720p";
  const pixels = fromSize && fromSize.resolution;
  const requested = trimmed(firstValue(req, ["resolution", "metaso_resolution"])) ||
    (h3 && pixels === "720p" ? "768P" : pixels) || defaultResolution;
  const resolution = canonicalResolution(model, requested);
  if (!resolution) throw new Error(model + " unsupported resolution: " + requested);
  let ratio = trimmed(firstValue(req, ["ratio", "metaso_ratio"])) || (fromSize && fromSize.ratio) || (h3 ? "9:16" : "adaptive");
  if (!RATIOS.includes(ratio)) throw new Error("ratio is not supported");
  if (model.startsWith("seedance-") && media.frames && ratio !== "adaptive") throw new Error("Seedance frames require ratio=adaptive");
  // Legacy clients send adaptive even when there is no reference to infer a ratio from.
  if (h3 && !media.total && ratio === "adaptive") {
    ratio = fromSize && fromSize.ratio !== "adaptive" ? fromSize.ratio : "9:16";
  }
  return { resolution, ratio };
}

function maxOutputSeconds(model, resolution) {
  return model === H3_MODEL ? H3_OUTPUT_LIMITS[resolution] : MODELS[model].max;
}

function durationOf(req, model, resolution) {
  const limits = MODELS[model];
  const max = maxOutputSeconds(model, resolution);
  const raw = firstValue(req, ["seconds", "duration"]);
  const duration = raw === undefined ? DEFAULT_SECONDS : typeof raw === "string" ? Number(raw) : raw;
  if (!Number.isInteger(duration) || duration < limits.min || duration > max) {
    throw new Error(model + " " + resolution + " seconds must be an integer between " + limits.min + " and " + max);
  }
  return duration;
}

function actionForContent(content) {
  if (contentHasType(content, "video_url") || contentHasType(content, "audio_url")) return "multimodal_to_video";
  if (contentHasType(content, "image_url")) return "image_to_video";
  return "text_to_video";
}

function inputVideoSeconds(ctx, body, count) {
  if (!count) return 0;
  const limits = MODELS[body.model];
  const max = limits.maxReferenceSeconds || limits.max;
  const videos = ctx.mediaMetadata && ctx.mediaMetadata.videos;
  // An incomplete probe cannot establish billable seconds. Settle from task.usage instead.
  if (!Array.isArray(videos) || videos.length !== count) return 0;
  let total = 0;
  for (const video of videos) {
    const duration = nonNegativeNumber(video && video.durationSeconds);
    if (!duration) return 0;
    total += duration;
  }
  if (total > max) throw new Error(body.model + " reference videos exceed " + max + " seconds");
  if (body.model === H3_MODEL) return Math.ceil(total);
  if (body.model.startsWith("seedance-")) return Math.max(total, Math.ceil(body.duration * 2 / 3));
  return total;
}

function resolveModel(ctx, fallback) {
  // A channel mapping pins the upstream model, even if the body contains a different name.
  const model = trimmed(ctx.upstreamModel || ctx.model || fallback || H3_MODEL);
  // Accept canonical names, the "-mt" aliases and the legacy Sora / Minimax-H3 spellings.
  const canonical = canonicalModelName(model);
  if (!canonical) throw new Error("unsupported Metaso model: " + model);
  return canonical;
}

function submission(ctx) {
  const req = ctx.requestBody || {};
  const model = resolveModel(ctx, req.model);
  const content = buildContent(req, ctx.files || [], model);
  const media = validateContent(model, content);
  const spec = outputSpec(req, model, media);
  const body = {
    model,
    content,
    resolution: spec.resolution,
    duration: durationOf(req, model, spec.resolution),
    ratio: spec.ratio,
  };
  for (const key of ["callback_url", "aigc_watermark", "context_ir_enabled", "billing_policy", "generate_audio", "generate_tail_frame"]) {
    if (req[key] !== undefined && req[key] !== null) body[key] = req[key];
  }
  if (model !== H3_MODEL) {
    if (body.context_ir_enabled) throw new Error(model + " does not support context_ir_enabled");
    const parameters = firstValue(req, ["model_parameters"]);
    if (parameters !== undefined) {
      if (typeof parameters !== "object" || Array.isArray(parameters)) throw new Error("model_parameters must be an object");
      body.model_parameters = parameters;
    }
    if (model.startsWith("seedance-2.0") && (body.aigc_watermark || (parameters && parameters.output_format !== undefined))) {
      throw new Error("Seedance 2.0 does not support watermark or output_format");
    }
  }
  return { body, media };
}

function taskFromResponse(body) {
  if (body && body.task && typeof body.task === "object") return body.task;
  return body || {};
}

function contentURL(value) {
  const task = taskFromResponse(value);
  return trimmed(task.content && task.content.url);
}

// 官方状态机：queued / running / processing / succeeded / failed / cancelled。
// 识别不了的状态必须返回 UNKNOWN：落回 QUEUED 会让任务永远"待开始"，
// 一直占着轮询直到 TASK_TIMEOUT_MINUTES（默认 3 天）才超时退款；
// UNKNOWN 计入轮询失败，连续 20 次即失败退款。
function statusResult(task) {
  const status = trimmed(task.status).toLowerCase();
  if (status === "succeeded" || status === "success" || status === "completed") {
    return { status: "SUCCESS", progress: "100%", url: contentURL(task) };
  }
  if (status === "cancelled" || status === "canceled") {
    // 主动取消不带 error 对象，别报成"上游失败"
    return { status: "FAILURE", progress: "100%", reason: "Metaso video task was cancelled" };
  }
  if (status === "failed" || status === "failure") {
    const error = task.error || {};
    const detail = trimmed(error.message);
    const code = trimmed(error.code);
    const reason = detail || (code ? "Metaso video task failed: " + code : "") || "Metaso video task failed";
    return { status: "FAILURE", progress: "100%", reason: reason };
  }
  if (status === "running" || status === "processing") return { status: "IN_PROGRESS", progress: "50%" };
  if (status === "queued") return { status: "QUEUED", progress: "0%" };
  return { status: "UNKNOWN", reason: "unrecognized Metaso task status: " + (trimmed(task.status) || "(empty)") };
}

function responseInput(req) {
  const texts = [];
  const images = [];
  const input = req && req.input;
  if (typeof input === "string") texts.push(input);
  else if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === "string") {
        texts.push(item);
        continue;
      }
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const parts = item.content === undefined ? [item] : Array.isArray(item.content) ? item.content : [item.content];
      for (const part of parts) {
        if (typeof part === "string") {
          texts.push(part);
          continue;
        }
        if (!part || typeof part !== "object" || Array.isArray(part)) continue;
        if (["input_text", "text"].includes(part.type) && typeof part.text === "string") texts.push(part.text);
        if (["input_image", "image_url"].includes(part.type)) {
          let image = part.image_url;
          if (image && typeof image === "object") image = image.url;
          if (trimmed(image)) images.push(trimmed(image));
        }
      }
    }
  }
  return {
    prompt: texts
      .filter(function (text) {
        return trimmed(text);
      })
      .join("\n"),
    images: images,
  };
}

function responseVideoText(ctx) {
  const artifact = ctx && ctx.artifacts && ctx.artifacts.video;
  const url = trimmed(artifact && artifact.url);
  if (!url) throw new Error("video artifact is unavailable");
  const escaped = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return '<video controls src="' + escaped + '"></video>';
}

export function buildSubmitRequest(ctx) {
  const { body } = submission(ctx);
  return {
    url: ctx.baseUrl + "/minimax/v2/video_generation",
    method: "POST",
    headers: {
      Authorization: "Bearer " + ctx.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body,
    action: actionForContent(body.content),
  };
}

export function parseSubmitResponse(_ctx, resp) {
  const body = resp.body || {};
  const taskId = body.task_id || (body.task && (body.task.id || body.task.task_id));
  if (!taskId) throw new Error("Metaso response does not contain task_id");
  return { taskId: String(taskId), taskData: body };
}

export function buildQueryRequest(ctx) {
  return {
    url: ctx.baseUrl + "/minimax/v2/query/video_generation/" + encodeURIComponent(ctx.taskId),
    method: "GET",
    headers: { Authorization: "Bearer " + ctx.apiKey, Accept: "application/json" },
  };
}

export function parseTaskResult(_ctx, body) {
  const task = taskFromResponse(body);
  const result = statusResult(task);
  result.taskId = String(task.id || task.task_id || "");
  return result;
}

export function extractUsage(ctx) {
  // New API multiplies all positive numeric values in this mode.
  if (ctx.usagePurpose === "billing_ratios") return {};
  const { body, media } = submission(ctx);
  const inputSeconds = inputVideoSeconds(ctx, body, media.videos);
  return usageFacts(body.model, body.duration, body.resolution, inputSeconds, media.images, media.videos > 0);
}

function usageFacts(model, seconds, resolution, inputSeconds, images, hasVideo = inputSeconds > 0) {
  const facts = { seconds, resolution };
  if (inputSeconds !== undefined) facts.input_video_seconds = inputSeconds;
  if (model === H3_MODEL) {
    if (images !== undefined) facts.image_count_after_free = Math.max(0, images - 5);
  } else {
    if (inputSeconds !== undefined) facts.video_input = hasVideo ? "video" : "none";
    if (images !== undefined) facts.input_image_count = images;
  }
  return facts;
}

export function extractMediaSources(ctx) {
  const { body } = submission(ctx);
  const videos = [];
  for (const item of body.content) {
    if (!item || item.type !== "video_url") continue;
    const url = mediaURL(item.video_url);
    if (url) videos.push({ url: url });
  }
  for (const file of ctx.files || []) {
    const spec = FILE_FIELDS[file.field];
    if (spec && spec.type === "video_url") videos.push({ fileRef: file.ref });
  }
  return { videos: videos };
}

function nonNegativeNumber(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

export function extractUsageOnComplete(ctx, _taskResult, body) {
  const task = taskFromResponse(body);
  const model = resolveModel({ upstreamModel: ctx && ctx.upstreamModel, model: task.model }, ctx && ctx.model);
  const usage = objectValue(task.usage);
  const duration = nonNegativeNumber(usage.output_seconds) || Number(task.duration);
  const resolution = canonicalResolution(model, trimmed(task.resolution));
  if (!resolution || !Number.isInteger(duration) || duration < MODELS[model].min || duration > maxOutputSeconds(model, resolution)) return null;
  // An invalid billing snapshot is reported as all zeros. Never erase a reservation with it.
  if (nonNegativeNumber(usage.output_seconds) === 0) return { seconds: duration, resolution };
  const inputSeconds = nonNegativeNumber(usage.input_seconds !== undefined ? usage.input_seconds : usage.inputVideoSeconds);
  const images = nonNegativeNumber(usage.input_image_count);
  return usageFacts(model, duration, resolution, inputSeconds, Number.isInteger(images) ? images : undefined);
}

export function listArtifacts(task) {
  return task.status === "SUCCESS" && contentURL(task.data) ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

export function buildContentRequest(ctx) {
  const url = contentURL(ctx.data);
  if (!url) throw new Error("artifact_not_found");
  return {
    url: url,
    method: ctx.clientRequest.method,
    credentialless: true,
  };
}

function decodeOpenAiVideo(ctx) {
  if (!ctx.body || (ctx.body.kind !== "json" && ctx.body.kind !== "multipart")) throw new Error("JSON or multipart body required");
  if (ctx.body.kind === "json") {
    if (!ctx.body.value || typeof ctx.body.value !== "object" || Array.isArray(ctx.body.value)) throw new Error("JSON object required");
    const req = Object.assign({}, ctx.body.value, { model: ctx.model });
    return { kind: "submit", model: ctx.model, action: "text_to_video", requestBody: req };
  }

  const first = function (name) {
    const values = (ctx.body.fields || {})[name] || [];
    if (values.length > 1) throw new Error(name + " must be provided once");
    return values[0];
  };
  const req = {};
  for (const name of Object.keys(ctx.body.fields || {})) req[name] = first(name);
  for (const key of ["metadata", "model_parameters"]) {
    if (req[key] === undefined) continue;
    try {
      req[key] = JSON.parse(req[key]);
    } catch {
      throw new Error(key + " must be a JSON object string");
    }
    if (!req[key] || typeof req[key] !== "object" || Array.isArray(req[key])) throw new Error(key + " must be a JSON object string");
  }
  for (const key of ["aigc_watermark", "context_ir_enabled", "generate_audio", "generate_tail_frame"]) {
    if (req[key] === "true" || req[key] === "false") req[key] = req[key] === "true";
  }
  for (const file of ctx.body.files || []) {
    if (!FILE_FIELDS[file.field]) throw new Error("unexpected MiniMax-Meta file field: " + file.field);
  }
  if (req.seconds !== undefined) req.seconds = Number(req.seconds);
  const body = Object.assign({}, req, { model: ctx.model });
  return { kind: "submit", model: ctx.model, action: "text_to_video", requestBody: body };
}

function legacyVideo(task) {
  const statuses = { NOT_START: "queued", SUBMITTED: "queued", QUEUED: "queued", IN_PROGRESS: "in_progress", SUCCESS: "completed", FAILURE: "failed" };
  const output = {
    id: task.task_id,
    object: "video",
    model: (task.properties && task.properties.origin_model_name) || taskFromResponse(task.data).model || H3_MODEL,
    status: statuses[task.status] || "unknown",
    progress: Number(String(task.progress || "0").replace("%", "")),
    created_at: Number(task.created_at || 0),
  };
  if (task.updated_at) output.completed_at = Number(task.updated_at);
  if (task.status === "FAILURE") output.error = { code: "video_generation_failed", message: task.fail_reason || "Metaso video task failed" };
  return output;
}

export const protocols = {
  openai_video: {
    decodeRequest: decodeOpenAiVideo,
    render: function (_ctx, task) {
      return legacyVideo(task);
    },
  },
  openai_responses: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
      const req = ctx.body.value;
      if (!req || typeof req !== "object" || Array.isArray(req)) throw new Error("request body must be an object");
      const input = responseInput(req);
      const prompt = input.prompt || trimmed(req.prompt);
      const metadata = objectValue(req.metadata);
      if (!prompt && !input.images.length && !Array.isArray(req.content) && !Array.isArray(metadata.metaso_content)) throw new Error("input is required");
      const requestBody = Object.assign({}, req, {
        model: ctx.model,
        prompt: prompt,
        metadata: metadata,
      });
      if (input.images.length) {
        const supplied = Array.isArray(req.content) ? req.content : Array.isArray(metadata.metaso_content) ? metadata.metaso_content : [];
        requestBody.content = supplied.concat(input.images.map(function (image) {
          return mediaItem("image_url", "reference_image", image);
        }));
      }
      return { kind: "submit", model: ctx.model, action: input.images.length ? "image_to_video" : "text_to_video", requestBody: requestBody };
    },
    renderEvents: function (ctx, task, previousState) {
      const status = String(task.status || "UNKNOWN").toUpperCase();
      const value = Number(String(task.progress || "").replace("%", ""));
      const progress = Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
      const state = { status: status, progress: progress };
      if (status === "SUCCESS") {
        const text = responseVideoText(ctx);
        const events = previousState && previousState.status === status ? [] : [{ type: "output", data: text }];
        return { events: events, state: state, done: true };
      }
      if (status === "FAILURE")
        return { events: [{ type: "error", code: "task_failed", message: task.fail_reason || "Metaso video task failed" }], state: state, done: true };
      if (previousState && previousState.status === status && previousState.progress === progress) return { events: [], state: state, done: false };
      const event = { type: "progress", message: status.toLowerCase() };
      if (progress !== null) event.progress = progress;
      return { events: [event], state: state, done: false };
    },
    renderFinal: function (ctx, _task) {
      return {
        output: [
          {
            type: "message",
            status: "completed",
            role: "assistant",
            content: [{ type: "output_text", text: responseVideoText(ctx), annotations: [], logprobs: [] }],
          },
        ],
        metadata: { vendor: "zidunet_minimax-meta" },
      };
    },
  },
};
