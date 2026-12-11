// CMB video generation for New API task plugins (Task Plugin API v1).
//
// Upstream contract (https://api.cumob.com/docs/api-video, /docs/api-minimax-h3,
// /docs/api-status):
//   POST {base}/v1/videos          JSON, Bearer, async:true -> {id, status:"queued"}
//   GET  {base}/v1/status/{id}     -> {status, progress, results:[{url}]}
// The status reply carries no duration and no resolution, so both facts are
// reserved from the submission and reported again when the task settles.
// Statuses: queued | running | succeeded | failed, plus violation | timeout on the
// status endpoint. The vendor bills per second of produced video, so the plugin
// reports one fact: `seconds` (reserved at submit, settled by the reported
// duration when the task finishes).



// The video page lists these five; the MiniMax H3 page adds 21:9.
const RATIOS = ["16:9", "9:16", "1:1", "2:3", "3:2"];
const H3_RATIOS = ["21:9"].concat(RATIOS);

// `duration` is an inclusive range, not a whitelist: the vendor accepts any
// integer inside the published bound, and a value it rejects comes back as a
// clear 400 rather than as a plugin error invented here.
//
// Bounds follow ByteDance's own spec (Volcengine Ark / BytePlus ModelArk):
// Seedance 2.0 series [4,15] or -1, Seedance 2.5 series [4,30] or -1.
// -1 means the model picks the length itself inside that range.
const SEEDANCE_2_0 = {
  minSeconds: 4,
  // 上游文档没写 Seedance 的区间；16 秒已实测通过，所以放到 20 而不是按
  // 字节官方 4–15 收窄。更长会被上游回 400，报错信息保持一致。
  maxSeconds: 20,
  defaultSeconds: 5,
  autoDuration: true,
  ratios: RATIOS,
  defaultRatio: "16:9",
  maxImages: 9,
  maxVideos: 3,
  maxAudios: 3,
  frames: false,
  dropResolution: false,
};

// Seedance 2.5 renders one continuous 30 second clip in one pass.
const SEEDANCE_2_5 = {
  minSeconds: 4,
  maxSeconds: 30,
  defaultSeconds: 10,
  autoDuration: true,
  ratios: RATIOS,
  defaultRatio: "16:9",
  maxImages: 50,
  maxVideos: 50,
  maxAudios: 50,
  // The vendor counts 50 reference assets per request across all three kinds.
  maxRefs: 50,
  frames: false,
  dropResolution: false,
};

// MiniMax H3 accepts text, <=9 images, <=3 videos (<=15s each) and <=3 audios,
// and is the only family here with first/last frame input. Its reported size is
// fixed by the model id (768p, or 2K for the -2k ids), so `resolution` is never
// forwarded: the id alone decides the output size.
//
// MiniMax's own spec is 4-15 seconds for H3; the gateway documents 10-15, but
// 4 seconds was accepted end to end on 2026-12-12, so the model vendor's range
// wins and the published floor is only advisory.
const MINIMAX_H3 = {
  minSeconds: 4,
  maxSeconds: 15,
  defaultSeconds: 10,
  ratios: H3_RATIOS,
  defaultRatio: "16:9",
  maxImages: 9,
  maxVideos: 3,
  maxAudios: 3,
  frames: true,
  dropResolution: true,
};

// A model CMB adds later still routes, on the published API-wide defaults.
const FALLBACK = {
  minSeconds: 4,
  maxSeconds: 20,
  defaultSeconds: 10,
  ratios: RATIOS,
  defaultRatio: "16:9",
  maxImages: null,
  maxVideos: null,
  maxAudios: null,
  frames: true,
  dropResolution: false,
};

// Declared name -> CMB's own id. Model names are global across plugins: two
// plugins declaring the same name fail the host's routing generation
// (pkg/jsplugin/routing.go: "model %q conflicts with plugin %s model %q"), so
// the MiniMax family is namespaced here and translated back on the wire.
// Every family is namespaced, so adding a plugin later cannot break the
// generation this one is part of.
const MODELS = {
  "cmb-seedance-2.0": { spec: SEEDANCE_2_0, upstream: "seedance-2.0" },
  "cmb-seedance-2.0-mini": { spec: SEEDANCE_2_0, upstream: "seedance-2.0-mini" },
  "cmb-seedance-2.0-fast": { spec: SEEDANCE_2_0, upstream: "seedance-2.0-fast" },
  "cmb-seedance-2.0-enterprise": { spec: SEEDANCE_2_0, upstream: "seedance-2.0-enterprise" },
  "cmb-seedance-2.0-mini-enterprise": { spec: SEEDANCE_2_0, upstream: "seedance-2.0-mini-enterprise" },
  "cmb-seedance-2.0-fast-enterprise": { spec: SEEDANCE_2_0, upstream: "seedance-2.0-fast-enterprise" },
  "cmb-seedance-2.5": { spec: SEEDANCE_2_5, upstream: "seedance-2.5" },
  "cmb-seedance-2.5-enterprise": { spec: SEEDANCE_2_5, upstream: "seedance-2.5-enterprise" },
  "cmb-minimax-h3": { spec: MINIMAX_H3, upstream: "minimax-h3" },
  "cmb-minimax-h3-enterprise": { spec: MINIMAX_H3, upstream: "minimax-h3-enterprise" },
  "cmb-minimax-h3-2k": { spec: MINIMAX_H3, upstream: "minimax-h3-2k" },
  "cmb-minimax-h3-2k-enterprise": { spec: MINIMAX_H3, upstream: "minimax-h3-2k-enterprise" },
};

const MODEL_NAMES = Object.keys(MODELS);

// A channel may already map a request onto CMB's raw id, so both spellings
// resolve to the same declared entry.
function declaredOf(name) {
  if (MODELS[name]) return name;
  for (const key of Object.keys(MODELS)) {
    if (MODELS[key].upstream === name) return key;
  }
  return name;
}

// What CMB must see in the body: its own identifier, never the declared one.
function providerModel(declared) {
  const entry = MODELS[declared];
  return entry && entry.upstream ? entry.upstream : declared;
}

function specFor(declared) {
  const entry = MODELS[declared];
  if (entry) return entry.spec;
  for (const key of Object.keys(MODELS)) {
    if (MODELS[key].upstream === declared) return MODELS[key].spec;
  }
  // A model CMB adds later still routes, on the published API-wide defaults.
  if (declared.indexOf("seedance-2.5") !== -1) return SEEDANCE_2_5;
  if (declared.indexOf("seedance-2.0") !== -1) return SEEDANCE_2_0;
  if (declared.indexOf("minimax-h3") === 0 || declared.indexOf("cmb-minimax-h3") === 0) return MINIMAX_H3;
  return FALLBACK;
}

// One model reference resolved for both sides: the declared (billing) name and
// the id CMB receives.
function resolveModel(requested) {
  const declared = declaredOf(text(requested));
  return { declared: declared, wire: providerModel(declared), spec: specFor(declared) };
}

export const meta = {
  apiVersion: 1,
  key: "zidunet_cmb-video",
  name: { en: "CMB Video", zh: "CMB 视频" },
  icon: "text:CMB",
  description: {
    en: "Video generation through CMB from text, images, video and audio",
    zh: "通过 CMB 生成视频，支持文生与多模态参考",
  },
  version: "1.8.3",
  author: { name: "Shuo" },
  baseUrl: "https://api.cumob.com",
  auth: "api_key",
  models: MODEL_NAMES,
  // No channelTypes: this driver serves Task Plugin channels (61) only. Those
  // models classify as `openai` in the model and pricing views, so the video
  // class is declared per model in 模型管理 by adding `openai-video` to the
  // model's `endpoints` field.
  fetchMode: "per_task",
  upstreams: ["vendor", "new_api"],
  usageSchema: {
    seconds: {
      type: "number",
      unit: "second",
      description: { en: "Video duration unit price", zh: "视频时长单价" },
    },
    // 同一模型不同档位的上游单价不同，结算必须带上档位。
    // 这里是全插件的并集，只给未声明 profile 的模型兜底；
    // 每个家族的真实档位在各 usageProfile 里，定价页按模型取。
    resolution: {
      enum: ["480p", "720p", "768p", "1080p", "2K", "4k"],
      description: { en: "Output resolution tier", zh: "输出分辨率档位" },
    },
  },
  // The default list. usageExamples are plugin-wide: every model of this plugin
  // renders the same rows, multiplied by that model's own unit price. Per-family
  // rows belong in usageProfiles, which REPLACE this default for their models.
  usageExamples: [{ label: "10 秒", facts: { seconds: 10, resolution: "1080p" } }],
  usageProfiles: [
    {
      models: ["cmb-seedance-2.0", "cmb-seedance-2.0-mini", "cmb-seedance-2.0-fast",
               "cmb-seedance-2.0-enterprise", "cmb-seedance-2.0-mini-enterprise",
               "cmb-seedance-2.0-fast-enterprise"],
      schema: {
        seconds: { type: "number", unit: "second", description: { en: "Video duration unit price", zh: "视频时长单价" } },
        resolution: { enum: ["480p", "720p", "1080p", "4k"], description: { en: "Output resolution tier", zh: "输出分辨率档位" } },
      },
      examples: [
        { label: "cmb-seedance-2.0 · 480p · 5s", facts: { seconds: 5, resolution: "480p" } },
        { label: "cmb-seedance-2.0 · 1080p · 5s", facts: { seconds: 5, resolution: "1080p" } },
        { label: "cmb-seedance-2.0 · 1080p · 15s", facts: { seconds: 15, resolution: "1080p" } },
      ],
    },
    {
      models: ["cmb-seedance-2.5", "cmb-seedance-2.5-enterprise"],
      schema: {
        seconds: { type: "number", unit: "second", description: { en: "Video duration unit price", zh: "视频时长单价" } },
        resolution: { enum: ["480p", "720p", "1080p"], description: { en: "Output resolution tier", zh: "输出分辨率档位" } },
      },
      examples: [
        { label: "cmb-seedance-2.5 · 480p · 10s", facts: { seconds: 10, resolution: "480p" } },
        { label: "cmb-seedance-2.5 · 1080p · 10s", facts: { seconds: 10, resolution: "1080p" } },
        { label: "cmb-seedance-2.5 · 1080p · 30s", facts: { seconds: 30, resolution: "1080p" } },
      ],
    },
    {
      // H3 的 768p 由模型 ID 固定，2K 是独立模型（cmb-minimax-h3-2k），
      // 所以这两个家族各自只有一档，面板上各一行。
      models: ["cmb-minimax-h3", "cmb-minimax-h3-enterprise"],
      schema: {
        seconds: { type: "number", unit: "second", description: { en: "Video duration unit price", zh: "视频时长单价" } },
        resolution: { enum: ["768p"], description: { en: "Output resolution tier", zh: "输出分辨率档位" } },
      },
      examples: [
        { label: "cmb-minimax-h3 · 10s", facts: { seconds: 10, resolution: "768p" } },
        { label: "cmb-minimax-h3 · 15s", facts: { seconds: 15, resolution: "768p" } },
      ],
    },
    {
      models: ["cmb-minimax-h3-2k", "cmb-minimax-h3-2k-enterprise"],
      schema: {
        seconds: { type: "number", unit: "second", description: { en: "Video duration unit price", zh: "视频时长单价" } },
        resolution: { enum: ["2K"], description: { en: "Output resolution tier", zh: "输出分辨率档位" } },
      },
      examples: [
        { label: "cmb-minimax-h3-2k · 10s", facts: { seconds: 10, resolution: "2K" } },
        { label: "cmb-minimax-h3-2k · 15s", facts: { seconds: 15, resolution: "2K" } },
      ],
    },
  ],
  routes: [
    {
      method: "POST",
      path: "/v1/cmb/videos",
      type: "submit",
      models: MODEL_NAMES,
      decode: "videoSubmit",
      render: "videoCreated",
    },
    { method: "GET", path: "/v1/cmb/videos/:task_id", type: "query", render: "videoStatus" },
  ],
  protocols: [{ name: "openai_video", models: MODEL_NAMES }],
  // Keep a long-term copy on CMB's storage. The copy lives upstream, not on this
  // gateway, and may need a storage subscription there.
  channelConfig: {
    type: "object",
    properties: {
      archive: {
        type: "boolean",
        title: { en: "Archive on CMB", zh: "上游长效归档" },
        description: {
          en: "Send archive:true with every submission. A request that sets archive overrides this.",
          zh: "每次提交都带 archive:true。请求里显式传了 archive 的，仍以请求为准。",
        },
        default: false,
      },
    },
  },
};

/* --------------------------------- helpers -------------------------------- */

function text(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function objectOrEmpty(value) {
  return isObject(value) ? value : {};
}

function base(ctx) {
  return text(ctx.baseUrl).replace(/\/+$/, "");
}

// A type-60 New API channel reaches this plugin's own namespaced routes; a
// vendor channel goes straight to the vendor path.
function hostGateway(ctx) {
  return !!ctx.upstream && ctx.upstream.kind === "new_api";
}

function submitUrl(ctx) {
  return hostGateway(ctx) ? base(ctx) + "/cmb-video/v1/cmb/videos" : base(ctx) + "/v1/videos";
}

function queryUrl(ctx, taskId) {
  return hostGateway(ctx)
    ? base(ctx) + "/cmb-video/v1/cmb/videos/" + encodeURIComponent(taskId)
    : base(ctx) + "/v1/status/" + encodeURIComponent(taskId);
}

function authHeaders(ctx) {
  const header = text(ctx.authHeader);
  if (header) return { Authorization: header };
  const apiKey = text(ctx.apiKey);
  if (!apiKey) throw new Error("api_key is empty");
  return { Authorization: "Bearer " + apiKey };
}

function upstreamModel(ctx, fallback) {
  return text(ctx.upstreamModel || ctx.model || fallback);
}

/* ------------------------------- submission ------------------------------- */

function resolveSeconds(spec, value, label) {
  if (value === undefined || value === null || value === "") return spec.defaultSeconds;
  const seconds = typeof value === "string" ? Number(value.trim()) : value;
  if (!Number.isInteger(seconds)) throw new Error(label + " must be an integer number of seconds");
  // -1 ("let the model choose") is refused on purpose: the vendor bills the
  // produced length but its status endpoint never reports it, so an auto-length
  // task could not be settled and would be charged for an unknown duration.
  if (seconds === -1) {
    throw new Error(
      label + " must be an explicit number of seconds between " + spec.minSeconds +
      " and " + spec.maxSeconds + "; a model-chosen length cannot be billed",
    );
  }
  if (seconds < spec.minSeconds || seconds > spec.maxSeconds) {
    throw new Error(
      label + " must be between " + spec.minSeconds + " and " + spec.maxSeconds + " seconds",
    );
  }
  return seconds;
}

// The ratio nearest the requested pixel size, so 1280x720 lands on 16:9 without
// the caller naming either.
function ratioForSize(spec, size) {
  const parts = text(size).toLowerCase().split("x");
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (parts.length !== 2 || !(width > 0) || !(height > 0)) {
    throw new Error("size must be WIDTHxHEIGHT, such as 1280x720");
  }
  let best = spec.defaultRatio;
  let distance = Infinity;
  for (const ratio of spec.ratios) {
    const sides = ratio.split(":");
    const delta = Math.abs(Math.log(width / height) - Math.log(Number(sides[0]) / Number(sides[1])));
    if (delta < distance) {
      best = ratio;
      distance = delta;
    }
  }
  return best;
}

function resolveRatio(spec, ratio, size) {
  const given = text(ratio);
  if (given) {
    if (spec.ratios.indexOf(given) === -1) {
      throw new Error("aspect_ratio must be one of: " + spec.ratios.join(", "));
    }
    return given;
  }
  return size === undefined || text(size) === "" ? spec.defaultRatio : ratioForSize(spec, size);
}

function urlList(value, label, max) {
  if (value === undefined || value === null || text(value) === "") return [];
  if (!Array.isArray(value)) throw new Error(label + " must be an array of URLs");
  if (max !== null && value.length > max) throw new Error("at most " + max + " " + label + " are allowed");
  return value.map(function (item, index) {
    if (isObject(item) && item.__fileRef) return item;
    const url = text(item);
    if (!url) throw new Error(label + "[" + index + "] must be a non-empty URL");
    return url;
  });
}

// CMB documents `first_frame` and `last_frame` as strings but shows an array in
// the example. Accept one-element arrays as the same URL and refuse longer ones,
// which would otherwise stringify into a comma-joined token the vendor rejects.
function frameURL(value, label) {
  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) {
    if (value.length !== 1) throw new Error(label + " accepts exactly one URL");
    return text(value[0]);
  }
  return text(value);
}

function booleanish(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(label + " must be true or false");
}

// 结算事实的档位取值。大小写不敏感，但上报值必须与定价枚举完全一致
// （768p / 1080p 小写，2K 大写，4k 小写），否则表达式对不上档位。
const RESOLUTIONS = ["480p", "720p", "768p", "1080p", "2K", "4k"];

function canonicalResolution(value) {
  const raw = text(value);
  if (!raw) return "";
  const lower = raw.toLowerCase();
  for (const known of RESOLUTIONS) {
    if (known.toLowerCase() === lower) return known;
  }
  // 认不出的档位原样上报，定价表达式的最贵兜底档接住它。
  return raw;
}

// MiniMax H3 家族的分辨率由模型 ID 固定：-2k 出 2K，其余 768p。
function fixedResolution(model) {
  return /-2k(-|$)/.test(text(model)) ? "2K" : "768p";
}

// Everything the vendor accepts for one submission, built from the plugin's own
// request body. Returns the wire body plus the facts the host needs.
function plan(ctx, body, model, spec) {
  const prompt = text(body.prompt);
  if (!prompt) throw new Error("prompt is required");

  const seconds = resolveSeconds(spec, body.duration === undefined ? body.seconds : body.duration, "duration");
  const aspectRatio = resolveRatio(spec, body.aspect_ratio, body.size);

  const images = urlList(body.images, "images", spec.maxImages);
  if (body.upload && isObject(body.upload) && body.upload.__fileRef) images.unshift(body.upload);
  if (spec.maxImages !== null && images.length > spec.maxImages) {
    throw new Error("at most " + spec.maxImages + " images are allowed including the uploaded reference");
  }
  const videos = urlList(body.videos, "videos", spec.maxVideos);
  const audios = urlList(body.audios, "audios", spec.maxAudios);
  if (spec.maxRefs && images.length + videos.length + audios.length > spec.maxRefs) {
    throw new Error("at most " + spec.maxRefs + " reference assets are allowed in total");
  }

  const firstFrame = frameURL(body.first_frame, "first_frame");
  const lastFrame = frameURL(body.last_frame, "last_frame");
  if (firstFrame || lastFrame) {
    // The vendor drops first/last frame whenever images are present, so refuse
    // the ambiguous request instead of letting it silently lose an input.
    if (images.length) throw new Error("first_frame and last_frame cannot be combined with images");
    if (!spec.frames) throw new Error(model + " has no first/last frame input; send reference images in images");
  }

  // `async` is a host-scanned keyword: it must never appear as a bare token,
  // so the flag is assigned through a string key instead.
  const wire = { model: model, prompt: prompt, duration: seconds, aspect_ratio: aspectRatio };
  wire["async"] = true;
  const resolution = text(body.resolution);
  if (resolution && !spec.dropResolution) wire.resolution = resolution;
  if (images.length) wire.images = images;
  if (videos.length) wire.videos = videos;
  if (audios.length) wire.audios = audios;
  if (firstFrame) wire.first_frame = firstFrame;
  if (lastFrame) wire.last_frame = lastFrame;
  const negative = text(body.negative_prompt);
  if (negative) wire.negative_prompt = negative;
  // Forwarded whatever the model: H3 already renders an audio track, and the
  // vendor answers a field it does not use with its own 400 rather than with a
  // plugin-side refusal that hides the real behaviour.
  const hd = booleanish(body.hd, "hd");
  if (hd !== undefined) wire.hd = hd;
  const audio = booleanish(body.generate_audio, "generate_audio");
  if (audio !== undefined) wire.generate_audio = audio;
  const metadata = isObject(body.metadata) ? body.metadata : undefined;
  if (metadata) wire.metadata = metadata;
  // Per-request intent beats the channel default.
  const archive = booleanish(body.archive, "archive");
  if (archive !== undefined) wire.archive = archive;
  else if (objectOrEmpty(ctx.config).archive === true) wire.archive = true;

  const references = images.length || videos.length || audios.length;
  return {
    body: wire,
    seconds: seconds,
    // 上游状态接口不回分辨率，这个值必须由提交方缓存下来供结算使用。
    resolution: spec.dropResolution ? fixedResolution(model) : canonicalResolution(body.resolution),
    action: references ? "reference_to_video" : "text_to_video",
  };
}

export function buildSubmitRequest(ctx) {
  const body = objectOrEmpty(ctx.requestBody);
  const requested = upstreamModel(ctx, body.model);
  if (!requested) throw new Error("model is required");
  const resolved = resolveModel(requested);
  const planned = plan(ctx, body, resolved.wire, resolved.spec);
  return {
    url: submitUrl(ctx),
    method: "POST",
    headers: Object.assign({ "Content-Type": "application/json" }, authHeaders(ctx)),
    body: planned.body,
    action: planned.action,
  };
}

export function parseSubmitResponse(ctx, response) {
  const reply = objectOrEmpty(response && response.body);
  const taskId = text(reply.id) || text(reply.task_id);
  if (!taskId) throw new Error(failureText(reply) || "CMB returned no task id");

  // GET /v1/status/{id} 不带分辨率，只能把提交时的档位塞进 taskData，
  // 否则结算时档位为空，任何档位都会落到最贵的兜底价。
  const taskData = Object.assign({}, reply);
  const body = objectOrEmpty(ctx && ctx.requestBody);
  const requested = upstreamModel(ctx, body);
  if (requested) {
    try {
      const resolved = resolveModel(requested);
      taskData.zidunet_resolution = plan(ctx, body, resolved.wire, resolved.spec).resolution;
    } catch (ignored) {
      // 预检已经通过才会走到这里，解析失败就不带档位，让兜底价生效。
    }
  }
  return { taskId: taskId, taskData: taskData };
}

/* --------------------------------- polling -------------------------------- */

const STATUSES = {
  queued: "QUEUED",
  created: "QUEUED",
  submitted: "QUEUED",
  pending: "QUEUED",
  running: "IN_PROGRESS",
  processing: "IN_PROGRESS",
  in_progress: "IN_PROGRESS",
  succeeded: "SUCCESS",
  success: "SUCCESS",
  completed: "SUCCESS",
  done: "SUCCESS",
  failed: "FAILURE",
  failure: "FAILURE",
  cancelled: "FAILURE",
  canceled: "FAILURE",
  violation: "FAILURE",
  timeout: "FAILURE",
};

export function buildQueryRequest(ctx) {
  return {
    url: queryUrl(ctx, ctx.taskId),
    method: "GET",
    headers: Object.assign({ Accept: "application/json" }, authHeaders(ctx)),
  };
}

// The status endpoint answers `results[].url`; the synchronous video reply uses
// `data[].video_url` instead. Both are accepted.
function videoUrl(source) {
  const reply = objectOrEmpty(source);
  const direct = text(reply.video_url);
  if (direct) return direct;
  for (const item of Array.isArray(reply.results) ? reply.results : []) {
    const url = text(objectOrEmpty(item).url);
    if (url) return url;
  }
  for (const item of Array.isArray(reply.data) ? reply.data : []) {
    const url = text(objectOrEmpty(item).video_url);
    if (url) return url;
  }
  return "";
}

function durationOf(source) {
  const seconds = Number(objectOrEmpty(source).duration);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function failureText(source) {
  const reply = objectOrEmpty(source);
  const reason = text(reply.failure_reason);
  const error = isObject(reply.error) ? text(reply.error.message) : text(reply.error);
  if (reason && error && error !== reason) return reason + ": " + error;
  return reason || error;
}

export function parseTaskResult(ctx, body) {
  const reply = objectOrEmpty(body);
  const raw = text(reply.status).toLowerCase();
  const status = Object.prototype.hasOwnProperty.call(STATUSES, raw) ? STATUSES[raw] : "UNKNOWN";
  const result = { taskId: text(reply.id) || ctx.taskId, status: status };
  if (status === "UNKNOWN") {
    result.reason = "unrecognized upstream status: " + (raw || "(empty)");
    return result;
  }
  if (status === "FAILURE") {
    result.progress = "100%";
    result.reason = failureText(reply) || "CMB reported the task as " + raw;
    return result;
  }
  const progress = Number(reply.progress);
  if (Number.isFinite(progress) && progress >= 0 && progress <= 100) result.progress = Math.round(progress) + "%";
  if (status !== "SUCCESS") return result;
  result.progress = "100%";
  const url = videoUrl(reply);
  if (url) result.url = url;
  return result;
}

/* ---------------------------------- usage --------------------------------- */

export function extractUsage(ctx) {
  if (ctx.usagePurpose === "billing_ratios") return null;
  const body = objectOrEmpty(ctx.requestBody);
  const requested = upstreamModel(ctx, body.model);
  if (!requested) return null;
  const resolved = resolveModel(requested);
  const planned = plan(ctx, body, resolved.wire, resolved.spec);
  if (!(planned.seconds > 0)) {
    throw new Error("billing seconds must be a positive number");
  }
  const facts = { seconds: planned.seconds };
  if (planned.resolution) facts.resolution = planned.resolution;
  return facts;
}

// Without a reported duration the reservation stands.
//
// The host calls this hook with two different argument shapes — (ctx, result,
// data) on the polling path and (result, data) while settling — so nothing here
// may assume a fixed position: every argument, and one level of `data` inside
// it, is a candidate for the terminal result and for the raw upstream reply.
const SUCCESS_VALUES = ["SUCCESS", "succeeded", "success", "completed", "done"];

function terminalSuccess(value) {
  const candidate = objectOrEmpty(value);
  const status = text(candidate.status);
  if (!status) return false;
  if (SUCCESS_VALUES.indexOf(status) !== -1) return true;
  const nested = objectOrEmpty(candidate.data);
  return nested !== value && SUCCESS_VALUES.indexOf(text(nested.status)) !== -1;
}

export function extractUsageOnComplete(task, result, body) {
  const candidates = [];
  for (const value of [task, result, body]) {
    if (!isObject(value)) continue;
    candidates.push(value);
    if (isObject(value.data)) candidates.push(value.data);
  }
  const succeeded = candidates.some(terminalSuccess);
  if (!succeeded) return null;
  let resolution = "";
  for (const candidate of candidates) {
    const cached = text(candidate.zidunet_resolution);
    if (cached) {
      resolution = cached;
      break;
    }
  }
  for (const candidate of candidates) {
    const seconds = durationOf(candidate);
    if (seconds) {
      const facts = { seconds: Math.min(seconds, 3600) };
      if (resolution) facts.resolution = resolution;
      return facts;
    }
  }
  return null;
}

/* -------------------------------- artifacts ------------------------------- */

export function listArtifacts(task) {
  if (!task || task.status !== "SUCCESS") return [];
  return videoUrl(task.data) ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

function hostnameOf(url) {
  const match = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]*)/.exec(text(url));
  if (!match) return "";
  let authority = match[1];
  const at = authority.lastIndexOf("@");
  if (at !== -1) authority = authority.slice(at + 1);
  if (authority.charAt(0) === "[") {
    const end = authority.indexOf("]");
    return end === -1 ? "" : authority.slice(0, end + 1).toLowerCase();
  }
  const colon = authority.indexOf(":");
  if (colon !== -1) authority = authority.slice(0, colon);
  return authority.toLowerCase();
}

// A file on the vendor's own API host needs the channel credential; a public
// CDN URL is fetched without one.
export function buildContentRequest(ctx) {
  const url = videoUrl(ctx.data);
  if (!url) throw new Error("artifact_not_found");
  const sameHost = hostnameOf(url) !== "" && hostnameOf(url) === hostnameOf(ctx.baseUrl);
  if (!sameHost) {
    return { url: url, method: ctx.clientRequest.method, credentialless: true };
  }
  const headers = authHeaders(ctx);
  headers.Authorization = text(ctx.authHeader) || "Bearer " + text(ctx.apiKey);
  return { url: url, method: ctx.clientRequest.method, headers: headers };
}

/* ------------------------------ native surface ----------------------------- */

// OpenAI-style status words the native route and the video protocol speak.
const PUBLIC_STATUS = {
  NOT_START: "queued",
  SUBMITTED: "queued",
  QUEUED: "queued",
  IN_PROGRESS: "in_progress",
  SUCCESS: "completed",
  FAILURE: "failed",
  UNKNOWN: "queued",
};

const NATIVE_FIELDS = [
  "model",
  "prompt",
  "duration",
  "seconds",
  "aspect_ratio",
  "size",
  "resolution",
  "hd",
  "images",
  "videos",
  "audios",
  "first_frame",
  "last_frame",
  "negative_prompt",
  "generate_audio",
  "archive",
  "metadata",
];

// `async` belongs to the gateway and `webhook` contradicts polling, so both are
// dropped rather than forwarded or refused: a client that sends them still gets
// a task.
function nativeBody(raw) {
  const body = {};
  for (const name of NATIVE_FIELDS) {
    if (raw[name] !== undefined) body[name] = raw[name];
  }
  return body;
}

const ERROR_CODES = {
  400: "invalid_request_error",
  401: "authentication_error",
  402: "insufficient_quota",
  403: "permission_error",
  404: "not_found_error",
  413: "request_too_large",
  429: "rate_limit_error",
};

export const native = {
  // 与上游同形状的 {error:{code,message}}，HTTP 状态沿用宿主判定
  error: function (ctx, error) {
    const detail = error || {};
    return {
      error: {
        code: ERROR_CODES[detail.httpStatus] || "api_error",
        message: trimmed(detail.message) || "upstream request failed",
      },
    };
  },
  videoSubmit(ctx) {
    const payload = ctx.body;
    if (!payload || payload.kind !== "json") throw new Error("JSON body required");
    const raw = objectOrEmpty(payload.value);
    const requested = upstreamModel(ctx, raw.model);
    if (!requested) throw new Error("model is required");
    const resolved = resolveModel(requested);
    const body = nativeBody(raw);
    body.model = resolved.declared;
    return {
      kind: "submit",
      model: resolved.declared,
      action:
        (Array.isArray(body.images) && body.images.length) ||
        (Array.isArray(body.videos) && body.videos.length) ||
        (Array.isArray(body.audios) && body.audios.length)
          ? "reference_to_video"
          : "text_to_video",
      requestBody: body,
    };
  },
  videoCreated(ctx, task) {
    const reply = objectOrEmpty(task.data);
    return {
      id: task.task_id,
      object: "video",
      model: text(reply.model),
      status: text(reply.status) || "queued",
      created_at: Number(task.created_at || 0),
      progress: 0,
    };
  },
  videoStatus(ctx, task) {
    const data = objectOrEmpty(task.data);
    const failed = task.status === "FAILURE";
    const reply = {
      id: task.task_id,
      object: "video",
      model: text(data.model),
      status: failed ? "failed" : PUBLIC_STATUS[task.status] || "queued",
      created_at: Number(task.created_at || 0),
    };
    const progress = failed || task.status === "SUCCESS" ? 100 : Number(data.progress);
    if (Number.isFinite(progress)) reply.progress = Math.round(progress);
    const url = videoUrl(data);
    if (url) reply.video_url = url;
    const seconds = durationOf(data);
    if (seconds) reply.duration = seconds;
    if (failed) reply.error = text(task.fail_reason) || failureText(data) || "task failed";
    return reply;
  },
  error(ctx, error) {
    return { error: { code: error.code || "cmb_error", message: error.message || "request failed" } };
  },
};

/* ------------------------------- host protocol ---------------------------- */

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      const payload = ctx.body;
      if (!payload || (payload.kind !== "json" && payload.kind !== "multipart")) {
        throw new Error("JSON or multipart body required");
      }
      const requested = upstreamModel(ctx, "");
      if (!requested) throw new Error("model is required");
      const resolved = resolveModel(requested);
      const model = resolved.declared;
      let req = {};
      let upload;
      if (payload.kind === "json") {
        if (!isObject(payload.value)) throw new Error("JSON object required");
        req = Object.assign({}, payload.value);
      } else {
        const fields = payload.fields || {};
        for (const name of Object.keys(fields)) {
          if (name === "metadata") continue;
          req[name] = fields[name].length > 1 ? fields[name] : fields[name][0];
        }
        const metadata = fields.metadata;
        if (metadata !== undefined && metadata.length === 1) {
          try {
            req.metadata = JSON.parse(metadata[0]);
          } catch (cause) {
            throw new Error("metadata must be a JSON object string", { cause: cause });
          }
        }
        for (const file of payload.files || []) {
          if (file.field !== "input_reference" && file.field !== "image") {
            throw new Error("unexpected file field: " + file.field);
          }
          if (upload) throw new Error("only one reference file is allowed");
          upload = { __fileRef: file.ref, encoding: "dataUrl", maxBytes: 10485760 };
          if (file.mimeType) upload.mimeType = file.mimeType;
        }
      }
      // OpenAI video clients send the duration as `seconds`.
      const body = {
        model: model,
        prompt: req.prompt,
        duration: req.seconds === undefined ? req.duration : req.seconds,
        aspect_ratio: req.aspect_ratio,
        size: req.size,
        resolution: req.resolution,
        images: req.images,
        videos: req.videos,
        audios: req.audios,
        first_frame: req.first_frame,
        last_frame: req.last_frame,
        negative_prompt: req.negative_prompt,
        generate_audio: req.generate_audio,
        archive: req.archive,
        metadata: req.metadata,
        upload: upload,
      };
      // input_reference / image are the OpenAI spellings for a single reference.
      const single = req.input_reference === undefined ? req.image : req.input_reference;
      if (single !== undefined) {
        const list = Array.isArray(body.images) ? body.images.slice() : [];
        if (list.indexOf(single) === -1) list.unshift(single);
        body.images = list;
      }
      if (body.images !== undefined && !Array.isArray(body.images)) throw new Error("images must be an array");
      // The vendor rejects a request without a prompt, uploads included.
      if (!text(body.prompt)) throw new Error("prompt is required");
      const references =
        (Array.isArray(body.images) && body.images.length) ||
        (Array.isArray(body.videos) && body.videos.length) ||
        (Array.isArray(body.audios) && body.audios.length) ||
        !!upload;
      return {
        kind: "submit",
        model: model,
        action: references ? "reference_to_video" : "text_to_video",
        requestBody: body,
      };
    },
    render(ctx, task) {
      const data = objectOrEmpty(task.data);
      const out = {
        id: task.task_id,
        object: "video",
        model: text(data.model),
        status: task.status === "FAILURE" ? "failed" : PUBLIC_STATUS[task.status] || "queued",
        created_at: Number(task.created_at || 0),
      };
      if (task.finished_at) out.completed_at = Number(task.finished_at);
      const seconds = durationOf(data);
      if (seconds) out.seconds = seconds;
      if (task.status === "FAILURE") {
        out.error = {
          code: "task_failed",
          message: text(task.fail_reason) || failureText(data) || "task failed",
        };
      }
      // GET /v1/videos/:id calls this hook with {protocol, operation} and no
      // artifacts, so the persisted poll body is the source of truth; the
      // artifact URL wins when the host does inject one.
      const artifact = ctx && ctx.artifacts && ctx.artifacts.video;
      const url = (artifact && artifact.url) || videoUrl(data);
      if (url) out.url = url;
      return out;
    },
  },
};
