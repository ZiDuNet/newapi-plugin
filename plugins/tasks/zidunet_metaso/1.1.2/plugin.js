// 秘塔 AI 视频（Metaso）— New API Task Plugin
//
// 上游是秘塔的 MiniMax-H3 兼容层：POST /v2/video_generation 建任务，
// GET /v2/query/video_generation/{id} 轮询，产物是带时效签名的 MP4。
// 本插件只做三件事：构造 content 数组、解析任务状态、上报秒数与分辨率。
//
// 能力：
//   文生视频 / 首尾帧 / 参考图 / 参考视频 / 参考音频
//   480p 512p 720p 768P 1080p 2K 4k 按模型分流
//
// 计费：两个事实拼单价 —— u("seconds") × 分辨率档位
//
// 渠道：Task Plugin（类型 61），Base URL 留空即用 https://metaso.cn/api/minimax
//       渠道 Key 填秘塔 API Key（Authorization: Bearer）

// 每个模型的档位与素材上限都来自秘塔的模型矩阵，不能共用一张表。
const MODEL_SPECS = {
  "mt-minimax-h3": {
    resolutions: ["480p", "512p", "768P", "1080p", "2K"],
    defaultResolution: "768P",
    minDuration: 4,
    maxDuration: 30,
    // 2K 只能 4–15 秒
    resolutionCaps: { "2K": 15 },
    maxImages: 9,
    maxVideos: 3,
    maxAudios: 3,
    maxInputVideoSeconds: 15,
  },
  "mt-happywan": {
    resolutions: ["480p", "720p", "1080p"],
    defaultResolution: "1080p",
    minDuration: 2,
    maxDuration: 45,
    maxImages: 50,
    maxVideos: 10,
    maxAudios: 10,
    maxInputVideoSeconds: 45,
  },
  "mt-seedance-2.0-mini": {
    resolutions: ["480p", "720p"],
    defaultResolution: "720p",
    minDuration: 4,
    maxDuration: 15,
    maxImages: 9,
    maxVideos: 3,
    maxAudios: 3,
    maxInputVideoSeconds: 15,
  },
  "mt-seedance-2.0-fast": {
    resolutions: ["480p", "720p"],
    defaultResolution: "720p",
    minDuration: 4,
    maxDuration: 15,
    maxImages: 9,
    maxVideos: 3,
    maxAudios: 3,
    maxInputVideoSeconds: 15,
  },
  "mt-seedance-2.0": {
    resolutions: ["480p", "720p", "1080p", "4k"],
    defaultResolution: "1080p",
    minDuration: 4,
    maxDuration: 15,
    maxImages: 9,
    maxVideos: 3,
    maxAudios: 3,
    maxInputVideoSeconds: 15,
  },
  "mt-seedance-2.5": {
    resolutions: ["480p", "720p", "1080p"],
    defaultResolution: "1080p",
    minDuration: 4,
    maxDuration: 30,
    maxImages: 30,
    maxVideos: 10,
    maxAudios: 10,
    maxInputVideoSeconds: 30,
  },
};

// 对外模型名统一带 mt- 前缀（避免与其他插件的同名模型撞路由），
// 上游只认自己的写法，发出去之前换回来。
const WIRE_MODEL = {
  "mt-minimax-h3": "MiniMax-H3",
  "mt-happywan": "happywan",
  "mt-seedance-2.0-mini": "seedance-2.0-mini",
  "mt-seedance-2.0-fast": "seedance-2.0-fast",
  "mt-seedance-2.0": "seedance-2.0",
  "mt-seedance-2.5": "seedance-2.5",
};

// 请求里可能已经是上游写法（渠道做了模型映射），统一归一到对外名。
function declaredModel(name) {
  const raw = trimmed(name);
  if (MODEL_SPECS[raw]) return raw;
  for (const key of Object.keys(WIRE_MODEL)) {
    if (WIRE_MODEL[key].toLowerCase() === raw.toLowerCase()) return key;
  }
  return raw;
}

function wireModel(name) {
  return WIRE_MODEL[trimmed(name)] || trimmed(name);
}

const MODEL_NAMES = Object.keys(MODEL_SPECS);
const FALLBACK_SPEC = MODEL_SPECS["mt-minimax-h3"];
const RATIOS = ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
const DEFAULT_DURATION = 5;

const USAGE_DESCRIPTIONS = {
  seconds: { en: "Output video seconds returned by the vendor", zh: "上游返回的输出视频秒数" },
  input_images: { en: "Reference and frame images sent with the request", zh: "请求里带的参考图与首尾帧张数" },
  input_video_seconds: { en: "Reference video seconds sent with the request", zh: "请求里带的参考视频秒数" },
};

function resolutionField(resolutions) {
  const labels = {};
  for (const resolution of resolutions) labels[resolution] = { en: resolution, zh: resolution };
  return {
    enum: resolutions,
    enumLabels: labels,
    description: { en: "Output resolution tier", zh: "输出分辨率档位" },
  };
}

function usageProfile(models, resolutions, examples) {
  return {
    models: models,
    schema: {
      seconds: { type: "number", unit: "second", description: USAGE_DESCRIPTIONS.seconds },
      resolution: resolutionField(resolutions),
      input_images: {
        type: "number",
        unit: "count",
        unitLabel: { en: "image", zh: "张" },
        description: USAGE_DESCRIPTIONS.input_images,
      },
      input_video_seconds: { type: "number", unit: "second", description: USAGE_DESCRIPTIONS.input_video_seconds },
    },
    examples: examples,
  };
}

// usageProfiles 会替换默认 schema，所以每个档位都带全四个字段，
// 否则按档位另存的价格表达式会报 model_price_error。
function buildUsageProfiles() {
  return [
    usageProfile(["mt-minimax-h3"], ["480p", "512p", "768P", "1080p", "2K"], [
      { label: "H3 768P 5s", facts: { seconds: 5, resolution: "768P", input_images: 0, input_video_seconds: 0 } },
      { label: "H3 1080p 10s + \u53c2\u8003\u56fe", facts: { seconds: 10, resolution: "1080p", input_images: 2, input_video_seconds: 0 } },
      { label: "H3 2K 15s + \u53c2\u8003\u89c6\u9891", facts: { seconds: 15, resolution: "2K", input_images: 0, input_video_seconds: 5 } },
    ]),
    usageProfile(["mt-happywan"], ["480p", "720p", "1080p"], [
      { label: "happywan 1080p 5s", facts: { seconds: 5, resolution: "1080p", input_images: 0, input_video_seconds: 0 } },
      { label: "happywan 480p 45s", facts: { seconds: 45, resolution: "480p", input_images: 1, input_video_seconds: 0 } },
    ]),
    usageProfile(["mt-seedance-2.0-mini", "mt-seedance-2.0-fast"], ["480p", "720p"], [
      { label: "seedance mini 720p 5s", facts: { seconds: 5, resolution: "720p", input_images: 0, input_video_seconds: 0 } },
      { label: "seedance mini 480p 15s", facts: { seconds: 15, resolution: "480p", input_images: 0, input_video_seconds: 5 } },
    ]),
    usageProfile(["mt-seedance-2.0"], ["480p", "720p", "1080p", "4k"], [
      { label: "seedance 2.0 4k 5s", facts: { seconds: 5, resolution: "4k", input_images: 0, input_video_seconds: 0 } },
      { label: "seedance 2.0 1080p 15s", facts: { seconds: 15, resolution: "1080p", input_images: 1, input_video_seconds: 0 } },
    ]),
    usageProfile(["mt-seedance-2.5"], ["480p", "720p", "1080p"], [
      { label: "seedance 2.5 1080p 5s", facts: { seconds: 5, resolution: "1080p", input_images: 0, input_video_seconds: 0 } },
      { label: "seedance 2.5 480p 30s", facts: { seconds: 30, resolution: "480p", input_images: 3, input_video_seconds: 10 } },
    ]),
  ];
}

export const meta = {
  apiVersion: 1,
  key: "zidunet_metaso",
  name: "秘塔 AI 视频",
  description: {
    en: "Metaso MiniMax H3 / Seedance video generation, billed per second and resolution",
    zh: "秘塔 MiniMax H3 与 Seedance 视频生成，按秒数与分辨率计价",
  },
  version: "1.1.2",
  icon: "text:MT",
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  website: "https://metaso.cn/minimax-h3/api-docs",
  // 管理员留空时复制到渠道；秘塔的 v2 路由就挂在 /api/minimax 下
  baseUrl: "https://metaso.cn/api/minimax",
  auth: "api_key",
  // 也能驱动一个 MiniMax（类型 35）渠道，与秘塔官方教程的类型一致
  channelTypes: [35],
  // 渠道设置页上的开关：不改秘塔控制台，也能让整条渠道默认不跑提示词增强
  channelConfig: {
    type: "object",
    properties: {
      context_ir: {
        type: "string",
        title: { en: "Context IR prompt enhancement", zh: "Context IR 提示词增强" },
        description: {
          en: "Whether tasks of this channel run the H3 prompt enhancement, a flat 8.74 credits per request. A request that sets context_ir_enabled itself wins over this setting.",
          zh: "本渠道的任务是否跑 H3 提示词增强，按请求固定收 8.74 积分。客户端自己传 context_ir_enabled 时以客户端为准。",
        },
        enum: ["inherit", "on", "off"],
        enumTitles: [
          { en: "Follow the vendor console", zh: "跟随秘塔控制台" },
          { en: "Always on", zh: "强制开启" },
          { en: "Always off", zh: "强制关闭" },
        ],
        default: "off",
      },
    },
  },
  models: [
    "mt-minimax-h3",
    "mt-happywan",
    "mt-seedance-2.0-mini",
    "mt-seedance-2.0-fast",
    "mt-seedance-2.0",
    "mt-seedance-2.5",
  ],
  fetchMode: "per_task",
  usageSchema: {
    seconds: {
      type: "number",
      unit: "second",
      description: { en: "Output video seconds returned by the vendor", zh: "上游返回的输出视频秒数" },
    },
    // 秘塔的大小写不统一：只有 768P 和 2K 是大写，4k 是小写。
    // 枚举必须照抄上游回传值，否则表达式等值比较会落到兜底档。
    resolution: {
      enum: ["480p", "512p", "720p", "768P", "1080p", "2K", "4k"],
      enumLabels: {
        "480p": { en: "480p", zh: "480p" },
        "512p": { en: "512p", zh: "512p" },
        "720p": { en: "720p", zh: "720p" },
        "768P": { en: "768P", zh: "768P" },
        "1080p": { en: "1080p", zh: "1080p" },
        "2K": { en: "2K", zh: "2K" },
        "4k": { en: "4k", zh: "4k" },
      },
      description: { en: "Output resolution tier", zh: "输出分辨率档位" },
    },
    input_images: {
      type: "number",
      unit: "count",
      unitLabel: { en: "image", zh: "张" },
      description: { en: "Reference and frame images sent with the request", zh: "请求里带的参考图与首尾帧张数" },
    },
    input_video_seconds: {
      type: "number",
      unit: "second",
      description: { en: "Reference video seconds sent with the request", zh: "请求里带的参考视频秒数" },
    },
  },
  usageExamples: [
    { label: "H3 768P 5s", facts: { seconds: 5, resolution: "768P", input_images: 0, input_video_seconds: 0 } },
    { label: "H3 2K 10s", facts: { seconds: 10, resolution: "2K", input_images: 1, input_video_seconds: 0 } },
    { label: "H3 1080p 30s + 参考视频", facts: { seconds: 30, resolution: "1080p", input_images: 2, input_video_seconds: 15 } },
    { label: "Seedance 2.0 4k 5s", facts: { seconds: 5, resolution: "4k", input_images: 0, input_video_seconds: 0 } },
  ],
  // 每个模型只保留自己的档位，定价页就不会出现跟它无关的行
  usageProfiles: buildUsageProfiles(),
  routes: [
    // 对外路径只用 mt- 口径，不出现供应商名；旧 /metaso/* 保留为兼容别名
    { method: "POST", path: "/mt/v2/video_generation", type: "submit", decode: "createTask", render: "taskCreated", models: MODEL_NAMES },
    { method: "GET", path: "/mt/v2/query/video_generation/:task_id", type: "query", render: "taskStatus" },
    { method: "POST", path: "/metaso/v2/video_generation", type: "submit", decode: "createTask", render: "taskCreated", models: MODEL_NAMES },
    { method: "GET", path: "/metaso/v2/query/video_generation/:task_id", type: "query", render: "taskStatus" },
  ],
  protocols: ["openai_video"],
};


/* ---------- 基础工具 ---------- */

function trimmed(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function specFor(model) {
  return MODEL_SPECS[declaredModel(model)] || FALLBACK_SPEC;
}

function upstreamModel(ctx, req) {
  return trimmed((ctx && ctx.upstreamModel) || (ctx && ctx.model) || (req && req.model));
}

function apiRoot(ctx) {
  const base = trimmed(ctx && ctx.baseUrl);
  if (!base) return "https://metaso.cn/api/minimax";
  return base.replace(/\/+$/, "");
}

function authHeaders(ctx) {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: "Bearer " + trimmed(ctx && ctx.apiKey),
  };
}

/* ---------- 档位解析 ---------- */

// 上游枚举大小写混排，客户端又常把 768p 写成小写：先精确命中，
// 再忽略大小写命中，最后落模型默认档。回传给上游的永远是规范写法。
function resolutionOf(raw, spec) {
  const value = trimmed(raw);
  if (!value) return spec.defaultResolution;
  for (const candidate of spec.resolutions) {
    if (candidate === value) return candidate;
  }
  const lower = value.toLowerCase();
  for (const candidate of spec.resolutions) {
    if (candidate.toLowerCase() === lower) return candidate;
  }
  throw new Error(
    "resolution " + value + " is not supported; use one of " + spec.resolutions.join(", "),
  );
}

function durationOf(raw, spec, resolution) {
  const value = raw === undefined || raw === null || raw === "" ? DEFAULT_DURATION : Number(raw);
  if (!Number.isFinite(value) || !Number.isInteger(value)) throw new Error("duration must be an integer number of seconds");
  const cap = (spec.resolutionCaps && spec.resolutionCaps[resolution]) || spec.maxDuration;
  if (value < spec.minDuration || value > cap) {
    throw new Error(
      resolution + " accepts " + spec.minDuration + "-" + cap + " seconds on this model",
    );
  }
  return value;
}

/* ---------- content 数组 ---------- */

function mediaItem(type, url, role) {
  const item = { type: type, role: role };
  item[type] = { url: url };
  return item;
}

function mediaURL(value) {
  if (typeof value === "string") return trimmed(value);
  const object = plainObject(value);
  if (!object) return "";
  return trimmed(object.url || object.image_url || object.video_url || object.audio_url);
}

function mediaList(metadata, key) {
  const raw = metadata && metadata[key];
  if (raw === undefined || raw === null) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const urls = [];
  for (const entry of list) {
    const url = mediaURL(entry);
    if (url) urls.push(url);
  }
  return urls;
}

function frameItems(req, spec) {
  const metadata = plainObject(req.metadata) || {};
  const images = mediaList(metadata, "images").concat(mediaList(req, "images"));
  const frames = [];
  const first = mediaURL(metadata.first_frame_image) || mediaURL(req.first_frame_image);
  const last = mediaURL(metadata.last_frame_image) || mediaURL(req.last_frame_image);
  if (first) frames.push(mediaItem("image_url", first, "first_frame"));
  if (last) frames.push(mediaItem("image_url", last, "last_frame"));
  if (frames.length) return frames;
  // 一张图是首帧、两张是首尾帧，再多就整体按参考图处理：
  // 秘塔不允许首尾帧与参考素材混用。
  if (images.length > 2) {
    if (images.length > spec.maxImages) throw new Error("at most " + spec.maxImages + " reference images are allowed");
    return images.map(function (url) {
      return mediaItem("image_url", url, "reference_image");
    });
  }
  return images.map(function (url, index) {
    return mediaItem("image_url", url, index === 0 ? "first_frame" : "last_frame");
  });
}

function validateContent(items, model, spec) {
  let hasText = false;
  let hasFrame = false;
  let hasReference = false;
  let firstFrames = 0;
  let lastFrames = 0;
  let images = 0;
  let videos = 0;
  let audios = 0;
  for (const item of items) {
    if (!plainObject(item)) continue;
    const role = trimmed(item.role);
    if (item.type === "text") {
      if (trimmed(item.text)) hasText = true;
      continue;
    }
    if (item.type === "image_url") {
      images += 1;
      if (!role || role === "first_frame") {
        firstFrames += 1;
        hasFrame = true;
      } else if (role === "last_frame") {
        lastFrames += 1;
        hasFrame = true;
      } else if (role === "reference_image") {
        hasReference = true;
      }
      continue;
    }
    if (item.type === "video_url") {
      videos += 1;
      hasReference = true;
      continue;
    }
    if (item.type === "audio_url") {
      audios += 1;
      hasReference = true;
    }
  }
  if (!hasText) throw new Error(model + " requires a non-empty text item");
  if (firstFrames > 1) throw new Error(model + " accepts at most one first_frame image");
  if (lastFrames > 1) throw new Error(model + " accepts at most one last_frame image");
  if (images > spec.maxImages) throw new Error(model + " accepts at most " + spec.maxImages + " images");
  if (videos > spec.maxVideos) throw new Error(model + " accepts at most " + spec.maxVideos + " reference videos");
  if (audios > spec.maxAudios) throw new Error(model + " accepts at most " + spec.maxAudios + " reference audios");
  if (hasFrame && hasReference) throw new Error(model + " cannot mix frame images with reference media");
  return items;
}

function buildContent(req, model) {
  const spec = specFor(model);
  const metadata = plainObject(req.metadata) || {};
  const prompt = trimmed(req.prompt);

  // metadata.content 是完整的多模态直通写法
  if (metadata.content !== undefined && metadata.content !== null) {
    if (!Array.isArray(metadata.content)) throw new Error("metadata.content must be an array");
    const items = metadata.content.slice();
    const hasText = items.some(function (item) {
      return plainObject(item) && item.type === "text" && trimmed(item.text);
    });
    if (!hasText) {
      if (!prompt) throw new Error(model + " metadata.content requires a text item or a prompt");
      items.unshift({ type: "text", text: prompt });
    }
    return validateContent(items, model, spec);
  }

  const content = prompt ? [{ type: "text", text: prompt }] : [];
  for (const frame of frameItems(req, spec)) content.push(frame);

  const videos = mediaList(metadata, "reference_video");
  if (videos.length > spec.maxVideos) throw new Error(model + " accepts at most " + spec.maxVideos + " reference videos");
  for (const url of videos) content.push(mediaItem("video_url", url, "reference_video"));

  const audios = mediaList(metadata, "reference_audio");
  if (audios.length > spec.maxAudios) throw new Error(model + " accepts at most " + spec.maxAudios + " reference audios");
  for (const url of audios) content.push(mediaItem("audio_url", url, "reference_audio"));

  if (!content.length) throw new Error(model + " requires a prompt or a media input");
  return validateContent(content, model, spec);
}

function hasVisual(content) {
  return content.some(function (item) {
    return plainObject(item) && (item.type === "image_url" || item.type === "video_url");
  });
}

function textOnly(content) {
  return !content.some(function (item) {
    return plainObject(item) && (item.type === "image_url" || item.type === "video_url" || item.type === "audio_url");
  });
}

// 秘塔只接受固定枚举，且纯文生不能用 adaptive
function ratioOf(req, content) {
  const metadata = plainObject(req.metadata) || {};
  const raw = trimmed(metadata.ratio) || trimmed(req.ratio);
  if (!raw) return textOnly(content) ? "16:9" : "adaptive";
  if (RATIOS.indexOf(raw) < 0) throw new Error("ratio must be one of " + RATIOS.join(", "));
  if (raw === "adaptive" && textOnly(content)) throw new Error("adaptive ratio needs at least one media input");
  return raw;
}

function boolFlag(value) {
  return typeof value === "boolean" ? value : undefined;
}

// 请求体里的布尔优先；其次看渠道设置的三态；都没有就不传，交给控制台。
function contextIRFlag(req, metadata, config) {
  const direct = boolFlag(req.context_ir_enabled === undefined ? metadata.context_ir_enabled : req.context_ir_enabled);
  if (direct !== undefined) return direct;
  const mode = trimmed(plainObject(config) && config.context_ir);
  if (mode === "on") return true;
  if (mode === "off") return false;
  return undefined;
}

/* ---------- 提交 ---------- */

function submitPlan(req, model, config) {
  const metadata = plainObject(req.metadata) || {};
  const declared = declaredModel(model);
  const spec = specFor(declared);
  const content = buildContent(req, declared);
  const resolution = resolutionOf(req.resolution || req.size || (req.metadata && req.metadata.resolution), spec);
  const duration = durationOf(req.duration === undefined ? req.seconds : req.duration, spec, resolution);
  const body = {
    model: wireModel(declared),
    content: content,
    resolution: resolution,
    duration: duration,
    ratio: ratioOf(req, content),
  };
  // 秘塔要求这三项是严格 JSON 布尔，字符串一律不传
  const generateAudio = boolFlag(req.generate_audio);
  if (generateAudio !== undefined) body.generate_audio = generateAudio;
  const fastMode = boolFlag(req.fast_mode);
  if (fastMode !== undefined) body.fast_mode = fastMode;
  const watermark = boolFlag(req.aigc_watermark);
  if (watermark !== undefined) body.aigc_watermark = watermark;
  // Context IR 是 H3 的提示词增强，按请求固定收费（8.74 积分/次）。
  // 优先级：请求体 > 渠道设置 > 秘塔控制台。
  const contextIR = contextIRFlag(req, metadata, config);
  if (contextIR !== undefined) body.context_ir_enabled = contextIR;
  const tailFrame = boolFlag(req.generate_tail_frame);
  if (tailFrame !== undefined) body.generate_tail_frame = tailFrame;
  return { spec: spec, content: content, resolution: resolution, duration: duration, body: body };
}

export function buildSubmitRequest(ctx) {
  const req = (ctx && ctx.requestBody) || {};
  const model = upstreamModel(ctx, req);
  if (!model) throw new Error("model is required");
  // 原生路由把秘塔自己的请求体原样透传，由上游做最终校验
  const vendorBody = plainObject(req.vendorBody);
  if (vendorBody) {
    return {
      url: apiRoot(ctx) + "/v2/video_generation",
      method: "POST",
      headers: authHeaders(ctx),
      body: vendorBody,
      action: "text_to_video",
    };
  }
  const plan = submitPlan(req, model, ctx && ctx.config);
  return {
    url: apiRoot(ctx) + "/v2/video_generation",
    method: "POST",
    headers: authHeaders(ctx),
    body: plan.body,
    action: hasVisual(plan.content) ? "image_to_video" : "text_to_video",
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = (resp && resp.body) || {};
  const error = plainObject(body.error);
  if (error) throw new Error(trimmed(error.message) || "metaso submit failed");
  const taskId = trimmed(body.task_id);
  if (!taskId) throw new Error("missing task_id");

  // 查询响应里没有 resolution 字段，只能把提交时的档位存进 taskData，
  // 否则结算时分辨率事实为空，任何档位都按兜底价收。
  const req = (ctx && ctx.requestBody) || {};
  const model = upstreamModel(ctx, req);
  const spec = specFor(model);
  let resolution = spec.defaultResolution;
  let duration = DEFAULT_DURATION;
  const vendorBody = plainObject(req.vendorBody);
  if (vendorBody) {
    try {
      resolution = resolutionOf(vendorBody.resolution, spec);
    } catch (e) {
      resolution = spec.defaultResolution;
    }
    const value = safeNumber(vendorBody.duration, 0, 3600, false);
    if (value !== null && value > 0) duration = value;
  } else {
    try {
      const plan = submitPlan(req, model || "mt-minimax-h3", ctx && ctx.config);
      resolution = plan.resolution;
      duration = plan.duration;
    } catch (e) {
      // 提交已经过了校验，这里失败只能是上下文缺失，落默认档即可
    }
  }
  return {
    taskId: taskId,
    taskData: {
      task_id: taskId,
      declared_model: model,
      resolution: resolution,
      duration: duration,
    },
  };
}

/* ---------- 查询 ---------- */

export function buildQueryRequest(ctx) {
  return {
    url: apiRoot(ctx) + "/v2/query/video_generation/" + encodeURIComponent(trimmed(ctx.taskId)),
    method: "GET",
    headers: { Accept: "application/json", Authorization: "Bearer " + trimmed(ctx && ctx.apiKey) },
  };
}

function taskOf(body) {
  const payload = plainObject(body);
  if (!payload) return null;
  return plainObject(payload.task);
}

// 秘塔的状态枚举比官方 hailuo 插件多一个 processing，漏了会让任务直接判失败
const STATUS_MAP = {
  queued: "QUEUED",
  processing: "IN_PROGRESS",
  running: "IN_PROGRESS",
  succeeded: "SUCCESS",
  success: "SUCCESS",
  failed: "FAILURE",
  failure: "FAILURE",
  cancelled: "FAILURE",
  canceled: "FAILURE",
};

export function parseTaskResult(ctx, body) {
  const payload = plainObject(body);
  if (!payload) return { status: "UNKNOWN", reason: "empty metaso response" };
  const topError = plainObject(payload.error);
  if (topError) return { status: "FAILURE", reason: trimmed(topError.message) || "metaso query failed" };
  const task = taskOf(payload);
  if (!task) return { status: "UNKNOWN", reason: "missing task in metaso response" };

  const error = plainObject(task.error);
  if (error) return { status: "FAILURE", reason: trimmed(error.message) || trimmed(error.code) || "metaso task failed" };

  const status = STATUS_MAP[trimmed(task.status).toLowerCase()];
  if (!status) return { status: "UNKNOWN", reason: "unknown metaso status: " + (trimmed(task.status) || "unknown") };

  if (status === "SUCCESS") {
    const result = { status: "SUCCESS" };
    const url = trimmed(task.content && task.content.url);
    if (url) result.url = url;
    else return { status: "UNKNOWN", reason: "succeeded without content.url" };
    return result;
  }
  if (status === "FAILURE") return { status: "FAILURE", reason: trimmed(task.status) || "metaso task failed" };
  return { status: status };
}

/* ---------- 产物 ---------- */

function artifactURL(source) {
  const holder = plainObject(source);
  if (!holder) return "";
  const data = plainObject(holder.data);
  const candidates = [
    holder.url,
    holder.content && holder.content.url,
    data && data.url,
    data && data.content && data.content.url,
    data && data.task && data.task.content && data.task.content.url,
    holder.task && holder.task.content && holder.task.content.url,
  ];
  for (const candidate of candidates) {
    const url = trimmed(candidate);
    if (url) return url;
  }
  return "";
}

export function listArtifacts(task) {
  if (!task || task.status !== "SUCCESS") return [];
  return artifactURL(task) ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

export function buildContentRequest(ctx) {
  if (trimmed(ctx.artifactKey) !== "video") throw new Error("artifact_not_found");
  const url = artifactURL(ctx);
  if (!url) throw new Error("artifact_not_found");
  // 秘塔的 content.url 是带时效签名，直接透传，不下发渠道凭据
  return { url: url, method: (ctx.clientRequest && ctx.clientRequest.method) || "GET", credentialless: true };
}

/* ---------- 用量 ---------- */

function safeNumber(value, min, max, integer) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) return null;
  if (integer && !Number.isInteger(number)) return null;
  return number;
}

export function extractUsage(ctx) {
  if (ctx && ctx.usagePurpose === "billing_ratios") return null;
  const req = (ctx && ctx.requestBody) || {};
  const model = upstreamModel(ctx, req);
  if (!model) return null;
  const plan = submitPlan(req, model, ctx && ctx.config);
  // 参考视频拿不到秒数，按文档上限预扣，成功后用 usage.input_seconds 覆盖
  const hasVideo = plan.content.some(function (item) {
    return plainObject(item) && item.type === "video_url";
  });
  return {
    seconds: plan.duration,
    resolution: plan.resolution,
    input_images: plan.content.filter(function (item) {
      return plainObject(item) && item.type === "image_url";
    }).length,
    input_video_seconds: hasVideo ? plan.spec.maxInputVideoSeconds : 0,
  };
}

export function extractUsageOnComplete(task, result, body) {
  const data = plainObject(task && task.data) || {};
  const query = taskOf(body) || taskOf(result) || taskOf(data) || {};
  const usage = plainObject(query.usage) || {};

  const model =
    trimmed(data.declared_model) ||
    trimmed(query.model) ||
    trimmed((result && result.model) || (task && task.model));
  const spec = model ? specFor(model) : FALLBACK_SPEC;

  // 三个数值事实一律上报，缺就报 0。
  // 表达式里对缺失事实做乘法会直接报 nil * number，结算就废了；
  // 上游的 input_image_count 本来是「可选返回」，必须补零。
  const facts = {};
  const seconds = safeNumber(usage.output_seconds, 0, 3600, false);
  const duration = safeNumber(data.duration, 0, 3600, false);
  facts.seconds = seconds !== null && seconds > 0 ? seconds : duration !== null && duration > 0 ? duration : 0;

  const inputImages = safeNumber(usage.input_image_count, 0, 128, true);
  facts.input_images = inputImages !== null ? inputImages : 0;

  const inputSeconds = safeNumber(usage.input_seconds, 0, 3600, false);
  facts.input_video_seconds = inputSeconds !== null ? inputSeconds : 0;

  // 上游不回分辨率，档位取自提交时缓存的 taskData
  const rawResolution = trimmed(data.resolution) || trimmed(query.resolution) || trimmed(result && result.resolution);
  if (rawResolution) {
    try {
      facts.resolution = resolutionOf(rawResolution, spec);
    } catch (e) {
      // 对不上枚举就干脆不报，让表达式落兜底档
    }
  }
  return Object.keys(facts).length ? facts : null;
}

/* ---------- 原生路由 ---------- */

function nativeBody(ctx) {
  if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
  const body = plainObject(ctx.body.value);
  if (!body) throw new Error("request body must be an object");
  if (!trimmed(body.model)) throw new Error("model is required");
  if (body.callback_url !== undefined && body.callback_url !== null) {
    throw new Error("callback_url is not supported; query the task instead");
  }
  return body;
}

export const native = {
  // 秘塔自己的 v2 请求体，原样透传，由上游做最终校验
  createTask: function (ctx) {
    const body = nativeBody(ctx);
    if (!Array.isArray(body.content)) throw new Error("content must be an array");
    const model = trimmed(body.model);
    const content = validateContent(body.content, model, specFor(model));
    return {
      kind: "submit",
      model: model,
      action: hasVisual(content) ? "image_to_video" : "text_to_video",
      requestBody: { model: model, vendorBody: body },
    };
  },
  taskCreated: function (ctx, task) {
    return Object.assign({}, plainObject(task.data) || {}, { task_id: task.task_id });
  },
  taskStatus: function (ctx, task) {
    const data = plainObject(task.data) || {};
    const current = taskOf(data);
    const output = Object.assign({}, current || {}, { id: task.task_id });
    if (!current) output.status = task.status === "IN_PROGRESS" ? "processing" : "queued";
    if (task.status === "FAILURE" && output.status !== "failed" && output.status !== "cancelled") {
      output.status = "failed";
      output.error = { message: task.fail_reason || "task failed" };
    }
    return current ? Object.assign({}, data, { task: output }) : { task: output };
  },
  // 原生查询路由的失败体：与上游同形状的 {error:{code,message}}，HTTP 状态沿用宿主判定
  error: function (ctx, error) {
    const detail = plainObject(error) || {};
    const body = {
      error: {
        code: trimmed(detail.code) || "upstream_error",
        message: trimmed(detail.message) || "upstream request failed",
      },
    };
    if (trimmed(detail.requestId)) body.error.request_id = detail.requestId;
    return body;
  },
};

/* ---------- OpenAI Video 协议 ---------- */

export const protocols = {
  openai_video: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
      const value = plainObject(ctx.body.value);
      if (!value) throw new Error("JSON object required");
      const req = Object.assign({}, value);
      if (req.metadata !== undefined && !plainObject(req.metadata)) throw new Error("metadata must be an object");
      const seconds = req.seconds === undefined ? req.duration : req.seconds;
      if (seconds !== undefined) req.duration = Number(seconds);
      delete req.seconds;
      // OpenAI 的 size 在这里就是分辨率档位
      if (req.size !== undefined && req.resolution === undefined) req.resolution = req.size;
      delete req.size;
      const model = trimmed(req.model) || trimmed(ctx.upstreamModel) || trimmed(ctx.model);
      if (!model) throw new Error("model is required");
      const plan = submitPlan(req, model, ctx && ctx.config);
      return {
        kind: "submit",
        model: ctx.model,
        action: hasVisual(plan.content) ? "image_to_video" : "text_to_video",
        requestBody: req,
      };
    },
    render: function (ctx, task) {
      const statuses = {
        NOT_START: "queued",
        SUBMITTED: "queued",
        QUEUED: "queued",
        IN_PROGRESS: "in_progress",
        SUCCESS: "completed",
        FAILURE: "failed",
      };
      const output = {
        id: task.task_id,
        object: "video",
        model: (task.properties && task.properties.origin_model_name) || "",
        status: statuses[task.status] || "unknown",
        progress: Number(String(task.progress || "0").replace("%", "")) || 0,
        created_at: task.created_at,
      };
      if (task.updated_at) output.completed_at = task.updated_at;
      if (task.status === "FAILURE" && task.fail_reason) output.error = { message: task.fail_reason };
      return output;
    },
  },
};
