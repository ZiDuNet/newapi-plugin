// RouterBox（算力魔方）视频任务插件。
//
// 上游契约（2026-12 对 https://api.routerbox.cc/docs/video 核对）:
//   POST /v1/videos                 提交，返回 {id, object:"video", model, status:"queued"}
//   GET  /v1/videos/{id}            查询，status 为 queued / in_progress / completed / failed / unknown
//   GET  /v1/videos/{id}/content    下载成品二进制
//   HEAD /v1/videos/{id}/content    只看响应头
//
// 计费分两类，各自一套用量档案：
//   按秒（by_seconds）：seconds 是乘数，720p/1080p 再区分有无参考视频，
//                       所以上报普通秒数与带参考视频的秒数两个互斥字段。
//   按条（by_job）：    一条一口价，用量固定为 1 次，单价按分辨率档位。

const MODEL_LIMITS = {
  // ---- 按条计费 ----
  "seedance2.6-flash-d-fixed": {
    billing: "job", min: 4, max: 30, defaultSeconds: 4,
    resolutions: ["480p", "720p"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 15000,
  },
  "happywan-40s": {
    billing: "job", min: 4, max: 40, defaultSeconds: 5,
    resolutions: ["480p"], defaultResolution: "480p",
    ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "16:9",
    images: 50, videos: 10, audios: 10, total: 70, promptMax: 0,
    frames: true, noEnableAudio: true,
  },
  "happywan-20s": {
    billing: "job", min: 4, max: 20, defaultSeconds: 5,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "16:9",
    images: 50, videos: 10, audios: 10, total: 70, promptMax: 0,
    frames: true, noEnableAudio: true,
  },
  "seedance2.5-full-ci-j": {
    billing: "job", min: 5, max: 30, defaultSeconds: 30,
    resolutions: ["720p", "1080p", "2k", "4k"], defaultResolution: "720p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 30, videos: 10, audios: 10, total: 30, promptMax: 45000,
  },
  "seedance2.5-flash-ci-j": {
    billing: "job", min: 5, max: 30, defaultSeconds: 30,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 45000,
    audioNeedsVisual: true,
  },
  "seedance2.5-flash-jw": {
    billing: "job", min: 4, max: 30, defaultSeconds: 5,
    resolutions: ["1080p"], defaultResolution: "1080p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 45000,
    audioNeedsVisual: true,
  },
  "seedance2.0-fast-ci-j": {
    billing: "job", min: 4, max: 15, defaultSeconds: 15,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 9, videos: 0, audios: 0, total: 9, promptMax: 45000,
  },
  "seedance2.0-fast-720p-933tr": {
    billing: "job", min: 4, max: 15, defaultSeconds: 4,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 9, videos: 3, audios: 3, total: 12, promptMax: 65536,
    referencesArray: "url",
  },
  "seedance2.0-fast-cn": {
    billing: "job", min: 5, max: 15, defaultSeconds: 5,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 9, videos: 0, audios: 0, total: 9, promptMax: 45000,
  },
  "seedance2.0-fast-cn1": {
    billing: "job", min: 5, max: 15, defaultSeconds: 5,
    resolutions: ["720p"], defaultResolution: "720p",
    ratios: ["auto", "16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "auto",
    images: 9, videos: 0, audios: 0, total: 9, promptMax: 45000,
  },

  // ---- 按秒计费 ----
  "seedance2.6-flash-d": {
    billing: "second", min: 4, max: 30, defaultSeconds: 4,
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 45000,
    referencesArray: "source", mentions: true,
  },
  "magi-2": {
    billing: "second", min: 4, max: 30, defaultSeconds: 30,
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratios: ["16:9", "9:16", "1:1"], defaultRatio: "16:9",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 45000,
  },
  "happywan-seconds": {
    billing: "second", min: 4, max: 45, defaultSeconds: 5,
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9", "adaptive"], defaultRatio: "16:9",
    images: 50, videos: 10, audios: 10, total: 70, promptMax: 0,
    frames: true, audioFixed: true, audioNeedsVisual: true,
  },
  "seedance2.5-d": {
    billing: "second", min: 4, max: 30, defaultSeconds: 4,
    resolutions: ["480p", "720p", "1080p", "4k"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"], defaultRatio: "16:9",
    images: 30, videos: 10, audios: 10, total: 50, promptMax: 45000,
    referencesArray: "source", mentions: true, taskMode: true,
  },
  "seedance2.5-flash-d": {
    billing: "second", min: 4, max: 30, defaultSeconds: 4,
    resolutions: ["720p", "480p"], defaultResolution: "720p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 10, videos: 5, audios: 5, total: 20, promptMax: 45000,
    referencesArray: "source", mentions: true,
  },
  "seedance2.0-d": {
    billing: "second", min: 4, max: 15, defaultSeconds: 4,
    resolutions: ["480p", "720p", "1080p", "4k"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9", "Auto"], defaultRatio: "16:9",
    images: 9, videos: 3, audios: 3, total: 12, promptMax: 45000,
    referencesArray: "source", mentions: true, frames: true,
  },
  "seedance2.0-fast-d": {
    billing: "second", min: 5, max: 15, defaultSeconds: 5,
    resolutions: ["480p", "720p"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 9, videos: 3, audios: 3, total: 12, promptMax: 45000,
    referencesArray: "source", mentions: true,
  },
  "seedance2.0-mini-d": {
    billing: "second", min: 5, max: 15, defaultSeconds: 5,
    resolutions: ["480p", "720p"], defaultResolution: "480p",
    ratios: ["16:9", "4:3", "1:1", "3:4", "9:16"], defaultRatio: "16:9",
    images: 9, videos: 3, audios: 3, total: 12, promptMax: 45000,
    referencesArray: "source", mentions: true,
  },
  // 上游名为 seedance-2.5，但与 zidunet_minimax-meta 的 seedance-2.5 撞名：
  // 同名模型只能归属一个用量 schema，撞上就用不了本插件的 reference_seconds，
  // 带参考视频的请求会被按 0 秒结算。对外因此改名为 -rb 后缀。
  "seedance-2.5-rb": {
    billing: "second", min: 4, max: 30, defaultSeconds: 5,
    resolutions: ["480p", "720p", "1080p"], defaultResolution: "720p",
    ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9", "adaptive"], defaultRatio: "16:9",
    images: 30, videos: 10, audios: 10, total: 50, promptMax: 45000,
    frames: true, audioFixed: true, audioNeedsVisual: true,
  },
  "pixverse-v7": {
    billing: "second", min: 4, max: 60, defaultSeconds: 5,
    resolutions: ["480p", "720p", "1080p", "2k"], defaultResolution: "720p",
    ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"], defaultRatio: "16:9",
    images: 30, videos: 5, audios: 5, total: 40, promptMax: 45000,
    firstFrameOnly: true, audioFixed: true, audioNeedsVisual: true,
  },
};

// 从事实表派生出模型清单，避免两处维护不一致。
const MODEL_IDS = Object.keys(MODEL_LIMITS);
const MODELS_BY_SECONDS = MODEL_IDS.filter(function (id) {
  return MODEL_LIMITS[id].billing === "second";
});
const MODELS_BY_JOB = MODEL_IDS.filter(function (id) {
  return MODEL_LIMITS[id].billing === "job";
});

// 只接受 true 的模型（传 false 上游回 400）
const AUDIO_FIXED_MODELS = ["happywan-seconds", "seedance-2.5", "pixverse-v7"];
// 完全不接受 enable_audio 的模型
const AUDIO_UNSUPPORTED_MODELS = ["happywan-40s", "happywan-20s"];

const WIRE_SECONDS = ["seconds", "duration", "duration_seconds", "durationSeconds", "video_duration"];
const WIRE_RATIO = ["ratio", "aspect_ratio"];

export const meta = {
  apiVersion: 1,
  key: "zidunet_routerbox",
  name: { en: "RouterBox Video", zh: "算力魔方视频" },
  description: {
    en: "RouterBox video: Seedance 2.0/2.5/2.6, HappyWan, MAGI-2, PixVerse V7",
    zh: "算力魔方视频生成：Seedance 2.0/2.5/2.6、HappyWan、MAGI-2 与 PixVerse V7",
  },
  version: "1.0.4",
  icon: "text:RB",
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  website: "https://api.routerbox.cc",
  baseUrl: "https://api.routerbox.cc",
  auth: "api_key",
  // RouterBox 是另一台 New API 网关，绑定类型 60 渠道时也需要这条声明。
  upstreams: ["vendor", "new_api"],
  fetchMode: "per_task",
  protocols: [{ name: "openai_video", models: MODEL_IDS }],
  models: MODEL_IDS,

  usageSchema: {
    seconds: {
      type: "number",
      unit: "second",
      description: { en: "Output seconds without reference video", zh: "不含参考视频的输出秒数" },
    },
    reference_seconds: {
      type: "number",
      unit: "second",
      description: {
        en: "Output seconds when a reference video is attached (720p/1080p cost more)",
        zh: "带参考视频时的输出秒数（720p/1080p 单价更高）",
      },
    },
    jobs: {
      type: "number",
      unit: "count",
      description: { en: "Billable jobs, fixed at 1", zh: "计费条数，固定为 1" },
    },
    resolution: {
      enum: ["480p", "720p", "1080p", "2k", "4k"],
      description: { en: "Output resolution tier", zh: "输出分辨率档位" },
    },
  },

  usageExamples: [
    { label: "720p 5s", facts: { seconds: 5, reference_seconds: 0, jobs: 0, resolution: "720p" } },
    { label: "1080p 10s + reference", facts: { seconds: 0, reference_seconds: 10, jobs: 0, resolution: "1080p" } },
  ],

  usageProfiles: [
    {
      models: MODELS_BY_SECONDS,
      schema: {
        seconds: {
          type: "number",
          unit: "second",
          description: { en: "Output seconds without reference video", zh: "不含参考视频的输出秒数" },
        },
        reference_seconds: {
          type: "number",
          unit: "second",
          description: {
            en: "Output seconds when a reference video is attached (720p/1080p cost more)",
            zh: "带参考视频时的输出秒数（720p/1080p 单价更高）",
          },
        },
        resolution: {
          enum: ["480p", "720p", "1080p", "2k", "4k"],
          description: { en: "Output resolution tier", zh: "输出分辨率档位" },
        },
      },
      examples: [
        { label: "720p 5s", facts: { seconds: 5, reference_seconds: 0, resolution: "720p" } },
        { label: "720p 5s + reference", facts: { seconds: 0, reference_seconds: 5, resolution: "720p" } },
        { label: "1080p 10s", facts: { seconds: 10, reference_seconds: 0, resolution: "1080p" } },
      ],
    },
    {
      models: MODELS_BY_JOB,
      schema: {
        jobs: {
          type: "number",
          unit: "count",
          description: { en: "Billable jobs, fixed at 1", zh: "计费条数，固定为 1" },
        },
        resolution: {
          enum: ["480p", "720p", "1080p", "2k", "4k"],
          description: { en: "Output resolution tier", zh: "输出分辨率档位" },
        },
      },
      examples: [
        { label: "480p 一条", facts: { jobs: 1, resolution: "480p" } },
        { label: "720p 一条", facts: { jobs: 1, resolution: "720p" } },
      ],
    },
  ],
};

/* ---------------------------------- helpers --------------------------------- */

function trimmed(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function declaredModel(ctx) {
  // 渠道里的模型映射把上游身份放在 upstreamModel；没有映射时两者相同。
  return trimmed(ctx && (ctx.upstreamModel || ctx.model));
}

function limitsOf(model) {
  return MODEL_LIMITS[model] || null;
}

function firstPresent(source, keys) {
  if (!isObject(source)) return undefined;
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && trimmed(source[key]) !== "") return source[key];
  }
  return undefined;
}

function urlOf(value) {
  if (typeof value === "string") return trimmed(value);
  if (!isObject(value)) return "";
  if (typeof value.url === "string") return trimmed(value.url);
  if (typeof value.source === "string") return trimmed(value.source);
  if (typeof value.image_url === "string") return trimmed(value.image_url);
  if (isObject(value.image_url)) return urlOf(value.image_url);
  return "";
}

function mediaList(value) {
  const list = Array.isArray(value) ? value : value === undefined || value === null || value === "" ? [] : [value];
  return list.map(urlOf).filter(Boolean);
}

/* ------------------------------- 请求体构造 -------------------------------- */

function secondsOf(req, limits, model) {
  const raw = firstPresent(req, WIRE_SECONDS);
  if (raw === undefined) return limits ? limits.defaultSeconds : undefined;
  const value = typeof raw === "string" ? Number(raw) : raw;
  if (!Number.isInteger(value)) throw new Error("seconds must be an integer");
  // 区间按模型取；不静默截断，否则客户按更短的时长付费而上游产出更长。
  if (limits && (value < limits.min || value > limits.max)) {
    throw new Error(model + " supports seconds between " + limits.min + " and " + limits.max + ", got " + value);
  }
  return value;
}

function resolutionOf(req, limits, model) {
  const raw = trimmed(req.resolution);
  if (!raw) return limits ? limits.defaultResolution : undefined;
  if (!limits) return raw;
  const hit = limits.resolutions.find(function (item) {
    return item.toLowerCase() === raw.toLowerCase();
  });
  if (!hit) {
    throw new Error(model + " supports resolution " + limits.resolutions.join(" / ") + ", got " + raw);
  }
  return hit;
}

function ratioOf(req, limits, model) {
  const raw = trimmed(firstPresent(req, WIRE_RATIO));
  if (!raw) return limits ? limits.defaultRatio : undefined;
  if (!limits) return raw;
  const hit = limits.ratios.find(function (item) {
    return item.toLowerCase() === raw.toLowerCase();
  });
  if (!hit) {
    throw new Error(model + " supports ratio " + limits.ratios.join(" / ") + ", got " + raw);
  }
  return hit;
}

// 上游文档 3.2 把 size 定义为「可选兼容写法，推导受支持画幅比与清晰度」。
// 我们在这里推导而不是原样透传：只有本地推导才能顺手走一遍该模型的档位校验，
// 否则 3840x2160 会被送到只支持 480p/720p 的模型上。
function sizeToTier(size) {
  const token = trimmed(size).toLowerCase();
  if (/^\d+p$/.test(token) || token === "2k" || token === "4k") return { resolution: token };
  const parts = token.split("x");
  if (parts.length !== 2) return null;
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (!(width > 0) || !(height > 0)) return null;
  const ratio = width / height;
  let found = null;
  if (Math.abs(ratio - 16 / 9) < 0.02) found = "16:9";
  else if (Math.abs(ratio - 9 / 16) < 0.02) found = "9:16";
  else if (Math.abs(ratio - 1) < 0.02) found = "1:1";
  else if (Math.abs(ratio - 4 / 3) < 0.02) found = "4:3";
  else if (Math.abs(ratio - 3 / 4) < 0.02) found = "3:4";
  else if (Math.abs(ratio - 21 / 9) < 0.05) found = "21:9";
  if (!found) return null;
  // 按长边推导清晰度档位。
  const longEdge = Math.max(width, height);
  let resolution;
  if (longEdge <= 900) resolution = "480p";
  else if (longEdge <= 1400) resolution = "720p";
  else if (longEdge <= 2100) resolution = "1080p";
  else if (longEdge <= 2800) resolution = "2k";
  else resolution = "4k";
  return { ratio: found, resolution: resolution };
}

function countCheck(label, list, cap, model) {
  if (cap === 0 && list.length) throw new Error(model + " does not accept " + label);
  if (cap > 0 && list.length > cap) {
    throw new Error(model + " accepts at most " + cap + " " + label + ", got " + list.length);
  }
  return list;
}

function buildBody(ctx) {
  const req = isObject(ctx && ctx.requestBody) ? ctx.requestBody : {};
  const model = declaredModel(ctx);
  const limits = limitsOf(model);

  const prompt = trimmed(req.prompt !== undefined ? req.prompt : req.ref_prompt);
  if (!prompt) throw new Error("prompt is required");
  if (limits && limits.promptMax && prompt.length > limits.promptMax) {
    throw new Error(model + " prompt must not exceed " + limits.promptMax + " characters");
  }

  const body = { model: model, prompt: prompt };

  const seconds = secondsOf(req, limits, model);
  if (seconds !== undefined) body.seconds = seconds;

  // size 是兼容写法：没显式给 ratio / resolution 时由它推导，显式值优先。
  const hasRatio = trimmed(firstPresent(req, WIRE_RATIO)) !== "";
  const hasResolution = trimmed(req.resolution) !== "";
  const sizeTier = trimmed(req.size) ? sizeToTier(req.size) : null;
  if (trimmed(req.size) && !sizeTier) {
    throw new Error("size must be WIDTHxHEIGHT (such as 1280x720) or one of 480p / 720p / 1080p / 2k / 4k");
  }

  const requestedResolution = hasResolution ? req.resolution : sizeTier ? sizeTier.resolution : undefined;
  const resolution = requestedResolution === undefined
    ? (limits ? limits.defaultResolution : undefined)
    : resolutionOf({ resolution: requestedResolution }, limits, model);
  if (resolution) body.resolution = resolution;

  const requestedRatio = hasRatio ? firstPresent(req, WIRE_RATIO) : sizeTier ? sizeTier.ratio : undefined;
  const ratio = requestedRatio === undefined
    ? (limits ? limits.defaultRatio : undefined)
    : ratioOf({ ratio: requestedRatio }, limits, model);
  if (ratio) body.ratio = ratio;

  // 素材：-d 系列与 933tr 用 references 数组，其它用 images/videos/audios。
  const images = mediaList(firstPresent(req, ["images", "reference_images", "reference_image_urls", "image_refs", "image"]));
  const videos = mediaList(firstPresent(req, ["videos", "reference_videos", "reference_video_urls", "video_refs"]));
  const audios = mediaList(firstPresent(req, ["audios", "reference_audios", "reference_audio_urls", "audio_refs"]));
  const files = mediaList(req.files);

  if (files.length && (images.length || videos.length || audios.length)) {
    throw new Error("files cannot be combined with images / videos / audios");
  }

  if (limits) {
    countCheck("images", images, limits.images, model);
    countCheck("videos", videos, limits.videos, model);
    countCheck("audios", audios, limits.audios, model);
    const total = images.length + videos.length + audios.length + files.length;
    if (limits.total && total > limits.total) {
      throw new Error(model + " accepts at most " + limits.total + " media items, got " + total);
    }
    // 音频必须配图或视频，否则上游会以「字段不支持」的形式拒掉，看不出真正原因。
    if (limits.audioNeedsVisual && audios.length && !images.length && !videos.length) {
      throw new Error(model + " requires an image or video alongside reference audio");
    }
  }

  if (files.length) {
    body.files = files;
  } else if (Array.isArray(req.references) && req.references.length) {
    // 调用方自己拼好了 references 时原样透传：-d 系列用 source，933tr 用 url，
    // 上游按模型解释，我们不替它改写键名。
    if (!limits || !limits.referencesArray) {
      throw new Error(model + " does not accept references; use images / videos / audios");
    }
    body.references = req.references;
    // 透传路径同样要满足 @图片N 标记要求，否则上游仍旧 400。
    if (limits.mentions && !/@(?:图片|视频|音频)\s*\d/.test(prompt)) {
      throw new Error(model + " requires @图片1 / @视频1 / @音频1 references in prompt when media is attached");
    }
  } else if (limits && limits.referencesArray) {
    const refs = [];
    const key = limits.referencesArray;
    images.forEach(function (url) { refs.push({ type: "image", [key]: url }); });
    videos.forEach(function (url) { refs.push({ type: "video", [key]: url }); });
    audios.forEach(function (url) { refs.push({ type: "audio", [key]: url }); });
    if (refs.length) body.references = refs;
    // -d 系列带参考素材时，prompt 里必须写出 @图片N / @视频N / @音频N 引用，
    // 否则上游回 400 且只说「缺少引用标记」。
    if (refs.length && limits.mentions) {
      if (!/@(?:图片|视频|音频)\s*\d/.test(prompt)) {
        throw new Error(model + " requires @图片1 / @视频1 / @音频1 references in prompt when media is attached");
      }
    }
  } else {
    if (images.length) body.images = images;
    if (videos.length) body.videos = videos;
    if (audios.length) body.audios = audios;
  }

  // 首尾帧：happywan 前缀走 input_reference / last_frame，pixverse-v7 只认首帧。
  const firstFrame = trimmed(req.input_reference);
  const lastFrame = trimmed(req.last_frame);
  if (firstFrame) {
    if (limits && limits.frames) {
      body.input_reference = firstFrame;
      if (lastFrame && !limits.firstFrameOnly) body.last_frame = lastFrame;
    }
  } else if (lastFrame) {
    throw new Error("last_frame requires input_reference");
  }

  // 音频开关：三个模型固定开启，传 false 会被上游拒。
  const enableAudio = req.enable_audio !== undefined ? req.enable_audio : req.generate_audio;
  if (enableAudio !== undefined && enableAudio !== null) {
    if (AUDIO_UNSUPPORTED_MODELS.indexOf(model) >= 0) {
      throw new Error(model + " does not accept enable_audio");
    }
    if (enableAudio !== true && String(enableAudio) !== "true") {
      if (AUDIO_FIXED_MODELS.indexOf(model) >= 0) {
        throw new Error(model + " always generates audio; enable_audio must be true or omitted");
      }
    } else {
      body.enable_audio = true;
    }
  }

  // 文档 3.2 给了 faceProcessing 这个别名。
  const faceProcessing = trimmed(req.face_processing) || trimmed(req.faceProcessing);
  if (faceProcessing && model.indexOf("happywan") === 0) {
    body.face_processing = faceProcessing;
  }
  if (req.face_privacy !== undefined && req.face_privacy !== null && /-(ci-j|jw)$/.test(model)) {
    body.face_privacy = req.face_privacy;
  }
  // 文档 3.2 给了 omni_reference_task_type 这个别名。
  const taskMode = trimmed(req.task_mode) || trimmed(req.omni_reference_task_type);
  if (taskMode) {
    if (limits && limits.taskMode) body.task_mode = taskMode;
    else throw new Error(model + " does not accept task_mode");
  }
  if (isObject(req.metadata)) body.metadata = req.metadata;

  return body;
}

export function buildSubmitRequest(ctx) {
  return {
    url: trimmed(ctx && ctx.baseUrl).replace(/\/+$/, "") + "/v1/videos",
    method: "POST",
    headers: {
      Authorization: "Bearer " + trimmed(ctx && ctx.apiKey),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: buildBody(ctx),
    action: "generate",
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = isObject(resp && resp.body) ? resp.body : {};
  const id = trimmed(body.id);
  if (!id) throw new Error("RouterBox response does not contain id");
  return {
    taskId: id,
    // 记下提交时的模型与参数：查询响应可能不带 resolution，结算要靠这里。
    taskData: {
      model: declaredModel(ctx),
      resolution: trimmed(body.resolution) || trimmed(resolveSubmittedResolution(ctx)),
      seconds: body.seconds !== undefined ? body.seconds : undefined,
      // 结算阶段拿不到 requestBody（TaskQueryContext 里没有这个字段），
      // 而「有没有参考视频」决定 720p/1080p 走哪一档单价，必须在这里记下来。
      hasReferenceVideo: hasReferenceVideo(ctx),
    },
  };
}

function resolveSubmittedResolution(ctx) {
  const req = isObject(ctx && ctx.requestBody) ? ctx.requestBody : {};
  const limits = limitsOf(declaredModel(ctx));
  return trimmed(req.resolution) || (limits ? limits.defaultResolution : "");
}

function hasReferenceVideo(ctx) {
  const req = isObject(ctx && ctx.requestBody) ? ctx.requestBody : {};
  return mediaCounts(req).videos > 0;
}

export function buildQueryRequest(ctx) {
  const base = trimmed(ctx && ctx.baseUrl).replace(/\/+$/, "");
  return {
    url: base + "/v1/videos/" + encodeURIComponent(trimmed(ctx && ctx.taskId)),
    method: "GET",
    headers: {
      Authorization: "Bearer " + trimmed(ctx && ctx.apiKey),
      Accept: "application/json",
    },
  };
}

// 官方状态：queued / in_progress / completed / failed / unknown。
// completed 与 failed 是终态；unknown 表示「暂不可判定」，但它不在终态集合里，
// 所以按宿主规则归到 UNKNOWN，计入轮询失败计数——连续失败到上限会退款，
// 而不是把一个读不懂的任务挂到超时。
export function parseTaskResult(ctx, body) {
  const task = isObject(body) ? body : {};
  const status = trimmed(task.status).toLowerCase();
  const result = { taskId: trimmed(task.id) || trimmed(ctx && ctx.taskId) };

  if (status === "completed" || status === "succeeded" || status === "success") {
    result.status = "SUCCESS";
    result.progress = "100%";
    return result;
  }
  if (status === "failed" || status === "failure") {
    const error = isObject(task.error) ? task.error : {};
    const code = trimmed(error.code);
    const message = trimmed(error.message);
    result.status = "FAILURE";
    result.progress = "100%";
    result.reason = message || (code ? "RouterBox task failed: " + code : "") || "RouterBox task failed";
    return result;
  }
  if (status === "in_progress" || status === "processing" || status === "running") {
    result.status = "IN_PROGRESS";
    result.progress = progressOf(task);
    return result;
  }
  if (status === "queued") {
    result.status = "QUEUED";
    result.progress = "0%";
    return result;
  }
  result.status = "UNKNOWN";
  result.reason = "unrecognized RouterBox task status: " + (trimmed(task.status) || "(empty)");
  return result;
}

function progressOf(task) {
  const value = Number(task.progress);
  if (Number.isFinite(value) && value >= 0 && value <= 100) return value + "%";
  return undefined;
}

/* ----------------------------------- 计费 ---------------------------------- */

function mediaCounts(req) {
  const images = mediaList(firstPresent(req, ["images", "reference_images", "reference_image_urls", "image_refs", "image"]));
  const videos = mediaList(firstPresent(req, ["videos", "reference_videos", "reference_video_urls", "video_refs"]));
  return { images: images.length, videos: videos.length };
}

export function extractUsage(ctx) {
  // billing_ratios 模式下宿主只取比例，不按秒结算。
  if (ctx && ctx.usagePurpose === "billing_ratios") return null;
  const req = isObject(ctx && ctx.requestBody) ? ctx.requestBody : {};
  const model = declaredModel(ctx);
  const limits = limitsOf(model);
  const resolution = resolutionOf(req, limits, model) || "720p";

  if (limits && limits.billing === "job") {
    return { jobs: 1, resolution: resolution };
  }
  const seconds = secondsOf(req, limits, model) || 0;
  const hasVideo = hasReferenceVideo(ctx);
  // 720p / 1080p 在有参考视频时单价更高，两个字段互斥：
  // 有参考视频就把秒数记到 reference_seconds，让定价页按高单价档结算。
  if (hasVideo) return { seconds: 0, reference_seconds: seconds, resolution: resolution };
  return { seconds: seconds, reference_seconds: 0, resolution: resolution };
}

export function extractUsageOnComplete(ctx, taskResult, body) {
  const task = isObject(body) ? body : {};
  const data = isObject(ctx && ctx.data) ? ctx.data : {};
  const model = trimmed(data.model) || declaredModel(ctx);
  const limits = limitsOf(model);

  // 结算取上游回报的分辨率；缺失时回落到提交时记下的值。
  const rawResolution = trimmed(task.resolution) || trimmed(data.resolution) || "";
  let resolution = rawResolution;
  if (limits && rawResolution) {
    const hit = limits.resolutions.find(function (item) {
      return item.toLowerCase() === rawResolution.toLowerCase();
    });
    resolution = hit || rawResolution;
  }
  if (!resolution) return null;

  if (limits && limits.billing === "job") {
    return { jobs: 1, resolution: resolution };
  }

  const rawSeconds = Number(task.seconds !== undefined ? task.seconds : data.seconds);
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return null;
  const seconds = Math.min(Math.round(rawSeconds), 3600);

  // 只认提交时记下的值：TaskQueryContext 没有 requestBody，现场重算会永远是 false，
  // 结果就是带参考视频的任务按普通档结算，少收的那部分没人补。
  const hasVideo = data.hasReferenceVideo === true;
  if (hasVideo) return { seconds: 0, reference_seconds: seconds, resolution: resolution };
  return { seconds: seconds, reference_seconds: 0, resolution: resolution };
}

/* --------------------------------- 产物下载 -------------------------------- */

export function listArtifacts(task) {
  if (!task || task.status !== "SUCCESS") return [];
  return [{ key: "video", type: "video", mimeType: "video/mp4" }];
}

export function buildContentRequest(ctx) {
  const base = trimmed(ctx && ctx.baseUrl).replace(/\/+$/, "");
  // DriverContext 上没有 taskId：产物钩子拿到的是 upstreamTaskId（上游任务号）。
  const taskId = trimmed(ctx && (ctx.upstreamTaskId || ctx.taskId));
  const artifact = trimmed(ctx && ctx.artifactKey) || "video";
  if (!taskId) throw new Error("artifact_not_found");
  // 实际产物地址是 New API 的通用任务产物接口，不是文档写的 /v1/videos/{id}/content。
  // 实测 RouterBox 给出的成品直链形如
  //   /v1/tasks/{id}/artifacts/video/content?access=<签名>
  // 该路由用 TokenOrTaskArtifactAccessAuth，Authorization 与 access 两种鉴权都认，
  // 所以这里按任务产物路径构造并带渠道 Key，不必自己去签 access。
  const method = (ctx && ctx.clientRequest && ctx.clientRequest.method) || "GET";
  return {
    url: base + "/v1/tasks/" + encodeURIComponent(taskId) +
         "/artifacts/" + encodeURIComponent(artifact) + "/content",
    method: method === "HEAD" ? "HEAD" : "GET",
    headers: {
      Authorization: "Bearer " + trimmed(ctx && ctx.apiKey),
      Accept: "*/*",
    },
  };
}

/* ------------------------------ OpenAI Video 协议 ----------------------------- */

// OpenAI Video 的请求体是 {model, prompt, seconds, size}，size 可能是 "1280x720"
// 或档位字符串。这里翻译成 RouterBox 的 ratio + resolution 两个字段。
function ratioFromSize(size) {
  const parts = trimmed(size).toLowerCase().split("x");
  if (parts.length !== 2) return null;
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (!(width > 0) || !(height > 0)) return null;
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.02) return "16:9";
  if (Math.abs(ratio - 9 / 16) < 0.02) return "9:16";
  if (Math.abs(ratio - 1) < 0.02) return "1:1";
  if (Math.abs(ratio - 4 / 3) < 0.02) return "4:3";
  if (Math.abs(ratio - 3 / 4) < 0.02) return "3:4";
  if (Math.abs(ratio - 21 / 9) < 0.05) return "21:9";
  return null;
}

function decodeOpenAiVideo(ctx) {
  if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body is required");
  const value = ctx.body.value;
  if (!isObject(value)) throw new Error("request body must be an object");

  const requestBody = Object.assign({}, value, { model: ctx.model });
  const size = trimmed(value.size);
  if (size) {
    // 先试档位写法（720p / 1080p / 2k / 4k），不是档位就按像素推导画幅比。
    if (/^\d+p$|^2k$|^4k$/i.test(size)) {
      if (!trimmed(requestBody.resolution)) requestBody.resolution = size;
    } else {
      const ratio = ratioFromSize(size);
      if (ratio && !trimmed(requestBody.ratio) && !trimmed(requestBody.aspect_ratio)) {
        requestBody.ratio = ratio;
      }
    }
  }
  return { kind: "submit", model: ctx.model, action: "generate", requestBody: requestBody };
}

function renderVideo(ctx, task) {
  const output = {
    id: task.task_id,
    object: "video",
    model: task.properties && task.properties.model ? task.properties.model : undefined,
    status: VIDEO_STATUS[task.status] || "failed",
    progress: Number(String(task.progress || "0").replace("%", "")) || 0,
    created_at: Number(task.created_at || 0),
  };
  if (!output.model) delete output.model;
  if (task.updated_at) output.completed_at = Number(task.updated_at);
  if (task.status === "FAILURE") {
    output.error = { code: "video_generation_failed", message: task.fail_reason || "RouterBox video task failed" };
  }
  const artifact = ctx && ctx.artifacts && ctx.artifacts.video;
  if (artifact && artifact.url) output.url = artifact.url;
  return output;
}

// 网关状态 → OpenAI Video 的五值。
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
  openai_video: { decodeRequest: decodeOpenAiVideo, render: renderVideo },
};
