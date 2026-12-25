// 蝉镜（Chanjing）AI 创作 — New API Task Plugin
//
// 上游不是蝉镜 MCP 本身，而是它前面的 Cloudflare Worker 翻译层：
// 蝉镜 MCP 必须先 POST initialize 拿 Mcp-Session-Id，而驱动钩子只能
// 发一个请求，无法自己握手。Worker 负责维持 session，本插件只做三件事：
// 构造 /call 请求、解析业务 JSON、映射任务状态。
//
// 能力：
//   视频 —— 文生视频 / 图生视频（首帧）/ 参考视频（r2v，ref_resources）
//   图片 —— 文生图（creation_type 3）
//
// 渠道：Task Plugin（类型 61），Base URL 填你的 Worker 域名，
//       渠道 Key 填 Worker 的 WORKER_TOKEN。

export const meta = {
  apiVersion: 1,
  key: "zidunet_chanjing",
  name: "蝉镜 AI 创作",
  description: {
    en: "Chanjing AI video and image creation through a Cloudflare Worker relay",
    zh: "蝉镜 AI 视频与图片创作，经 Cloudflare Worker 中转",
  },
  version: "1.2.0",
  icon: "text:CJ",
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  website: "https://www.chanjing.cc",
  // 已填实际部署的 Worker 域名
  baseUrl: "https://shipin.wushuo224.workers.dev",
  auth: "api_key",
  // 渠道里可以覆盖上游地址：换域名/换 Worker 不用重装插件
  channelConfig: {
    type: "object",
    properties: {
      base_url: {
        type: "string",
        format: "url",
        title: { en: "Worker Base URL", zh: "Worker 上游地址" },
        description: {
          en: "Leave empty to use the plugin default; set it when the Worker moves to another domain",
          zh: "留空用插件内置地址；Worker 换域名时在这里改，无需重装插件",
        },
        default: "https://shipin.wushuo224.workers.dev",
      },
    },
  },
  models: [
    // 视频
    "cj-kling-v3-0-text2video",
    "cj-kling-v3-0-turbo-text2video",
    "cj-wan3.0-video",
    "cj-minimax-h3-r2v",
    // 图片
    "cj-seedream-4.0",
    "cj-seedream5.0-pro",
    "cj-wan2.2-t2i",
  ],
  upstreams: ["vendor"],
  fetchMode: "per_task",
  protocols: ["openai_video", { name: "openai_image", models: ["cj-seedream-4.0", "cj-seedream5.0-pro", "cj-wan2.2-t2i"] }],
  usageSchema: {
    seconds: {
      type: "number",
      unit: "second",
      description: { en: "Video seconds billed by the vendor", zh: "上游计费的视频秒数" },
    },
    resolution: {
      enum: ["480", "720", "768", "1080", "1440", "2160"],
      description: {
        en: "Output clarity tier, the long-edge pixels the vendor bills on",
        zh: "输出清晰度档位，即上游计费所依据的长边像素",
      },
    },
  },
  usageExamples: [
    { label: "720p · 5s", facts: { seconds: 5, resolution: "720" } },
    { label: "1080p · 10s", facts: { seconds: 10, resolution: "1080" } },
  ],
  // 视频按「秒数 × 清晰度档位」计费，图片按张计费。
  // 每个视频模型支持的档位不同（实测：Kling 无 480，Wan 无 2160，
  // H3 r2v 的 1080/2160 上游回「配置未同步」），所以按档位集分成三组，
  // 定价页上每个模型只会出现它真正支持的档位。
  usageProfiles: [
    {
      models: ["cj-kling-v3-0-text2video", "cj-kling-v3-0-turbo-text2video"],
      schema: {
        seconds: {
          type: "number",
          unit: "second",
          description: { en: "Video seconds billed by the vendor", zh: "上游计费的视频秒数" },
        },
        resolution: {
          enum: ["720", "1080", "1440", "2160"],
          enumLabels: {
            720: { en: "720p", zh: "720p" },
            1080: { en: "1080p", zh: "1080p" },
            1440: { en: "2K", zh: "2K" },
            2160: { en: "4K", zh: "4K" },
          },
          description: { en: "Output clarity tier", zh: "输出清晰度档位" },
        },
      },
      examples: [
        { label: "720p · 5s", facts: { seconds: 5, resolution: "720" } },
        { label: "1080p · 10s", facts: { seconds: 10, resolution: "1080" } },
        { label: "4K · 5s", facts: { seconds: 5, resolution: "2160" } },
      ],
    },
    {
      models: ["cj-wan3.0-video"],
      schema: {
        seconds: {
          type: "number",
          unit: "second",
          description: { en: "Video seconds billed by the vendor", zh: "上游计费的视频秒数" },
        },
        resolution: {
          enum: ["480", "720", "1080"],
          enumLabels: {
            480: { en: "480p", zh: "480p" },
            720: { en: "720p", zh: "720p" },
            1080: { en: "1080p", zh: "1080p" },
          },
          description: { en: "Output clarity tier", zh: "输出清晰度档位" },
        },
      },
      examples: [
        { label: "480p · 5s", facts: { seconds: 5, resolution: "480" } },
        { label: "1080p · 10s", facts: { seconds: 10, resolution: "1080" } },
      ],
    },
    {
      models: ["cj-minimax-h3-r2v"],
      schema: {
        seconds: {
          type: "number",
          unit: "second",
          description: { en: "Video seconds billed by the vendor", zh: "上游计费的视频秒数" },
        },
        resolution: {
          enum: ["480", "768", "1440"],
          enumLabels: {
            480: { en: "480p", zh: "480p" },
            768: { en: "768p", zh: "768p" },
            1440: { en: "2K", zh: "2K" },
          },
          description: { en: "Output clarity tier", zh: "输出清晰度档位" },
        },
      },
      examples: [
        { label: "480p · 5s", facts: { seconds: 5, resolution: "480" } },
        { label: "2K · 5s", facts: { seconds: 5, resolution: "1440" } },
      ],
    },
    {
      models: ["cj-seedream-4.0", "cj-seedream5.0-pro", "cj-wan2.2-t2i"],
      schema: {
        count: {
          type: "number",
          unit: "count",
          unitLabel: { en: "image", zh: "张" },
          description: { en: "Images billed by the vendor", zh: "上游计费的图片张数" },
        },
      },
      examples: [
        { label: "1 image", facts: { count: 1 } },
        { label: "4 images", facts: { count: 4 } },
      ],
    },
  ],
};

// 对外模型名统一带 cj- 前缀（New API 里模型名全局唯一，撞名会让路由生成失败），
// Worker 收到的仍是蝉镜自己的模型码，发出去之前换回来。
const WIRE_MODEL = {
  "cj-kling-v3-0-text2video": "tx_kling-v3-0-text2video",
  "cj-kling-v3-0-turbo-text2video": "tx_kling-v3-0-turbo-text2video",
  "cj-wan3.0-video": "wan3.0-video",
  // 上游自己就拼成 minmax，这里照抄，别自作聪明改成 minimax
  "cj-minimax-h3-r2v": "minmax-h3-r2v",
  "cj-seedream-4.0": "doubao-seedream-4.0",
  "cj-seedream5.0-pro": "doubao-seedream5.0-pro",
  "cj-wan2.2-t2i": "wan2.2-t2i",
};

function declaredModel(name) {
  const raw = trimmed(name);
  if (WIRE_MODEL[raw]) return raw;
  for (const key of Object.keys(WIRE_MODEL)) {
    if (WIRE_MODEL[key] === raw) return key;
  }
  return raw;
}

function wireModel(name) {
  return WIRE_MODEL[trimmed(name)] || trimmed(name);
}

const DEFAULT_SECONDS = 5;
const DEFAULT_IMAGES = 1;
const MAX_IMAGES = 4;

// 每个模型的真实边界，逐条打上游实测得出（2026-12）。
// 之前用一套全局 1-60 秒和一套六值宽高比，把上游不接受的值放了过去，
// 客户拿到的是上游的错误文案，看不出是自己传错了还是插件坏了。
// aspects 里的 auto / adaptive 只有视频模型认，图片模型不接受。
const MODEL_LIMITS = {
  "cj-kling-v3-0-text2video": {
    min: 5, max: 15,
    aspects: ["auto", "16:9", "9:16", "1:1"],
  },
  "cj-kling-v3-0-turbo-text2video": {
    min: 5, max: 15,
    aspects: ["auto", "16:9", "9:16", "1:1"],
  },
  "cj-wan3.0-video": {
    min: 2, max: 30,
    aspects: ["auto", "adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
  },
  "cj-minimax-h3-r2v": {
    min: 5, max: 15,
    aspects: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
  },
  "cj-seedream-4.0": {
    aspects: ["16:9", "9:16", "1:1", "4:3", "3:4"],
  },
  "cj-seedream5.0-pro": {
    aspects: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
  },
  "cj-wan2.2-t2i": {
    aspects: ["16:9", "9:16", "1:1", "4:3", "3:4"],
  },
};

// 表里没有的模型不猜：交给上游判定，避免我们凭空收紧一个其实可用的区间。
function limitsOf(model) {
  return MODEL_LIMITS[declaredModel(model)] || null;
}

const IMAGE_MODELS = [
  "cj-seedream-4.0",
  "cj-seedream5.0-pro",
  "cj-wan2.2-t2i",
];

// 蝉镜图片清晰度只认这几个整数档（长边像素），且每个模型封顶不同
const IMAGE_CLARITY = { 1024: 1, 2048: 1, 4096: 1 };
const IMAGE_CLARITY_CAP = {
  "cj-seedream-4.0": [2048, 4096],
  "cj-seedream5.0-pro": [1024, 2048],
  "cj-wan2.2-t2i": [1024, 2048, 4096],
};
const DEFAULT_CLARITY = 2048;
// 视频只有这一档，传别的值上游回“参数无效”
// 蝉镜的视频清晰度是**数字**（长边像素），不是 "1080p" 这种字符串：
// 传字符串上游一律回「参数无效」，所以以前写死 "1080p" 的请求全是失败的。
// 每个模型支持的档位也不同，逐条打上游实测得到（2026-12）。
const VIDEO_CLARITY_TIERS = {
  "cj-wan3.0-video": [480, 720, 1080],
  "cj-kling-v3-0-text2video": [720, 1080, 1440, 2160],
  "cj-kling-v3-0-turbo-text2video": [720, 1080, 1440, 2160],
  // 768 是上游自己的拼法；1080 与 2160 目前回「分辨率配置未同步」，先不开放。
  "cj-minimax-h3-r2v": [480, 768, 1440],
};
const VIDEO_CLARITY_DEFAULT = 1080;

// 蝉镜视频模型强制要求宽高比，缺省按 16:9 送
const ASPECTS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];

function trimmed(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function submitModel(ctx) {
  return trimmed(ctx && (ctx.upstreamModel || ctx.model));
}

function isImageModel(model) {
  return IMAGE_MODELS.indexOf(declaredModel(model)) >= 0;
}

// A media list may hold plain urls or the {url} objects the vendor itself
// returns; both mean the same address.
function urlOf(value) {
  if (value && typeof value === "object") {
    return trimmed(value.url || value.image_url || value.video_url);
  }
  return trimmed(value);
}

function toList(raw) {
  if (raw === undefined || raw === null) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  return items.map(urlOf).filter(Boolean);
}

// 参考视频：蝉镜用 ref_resources: [{url}] —— 让模型模仿动作/镜头，不是改造原视频
function videosOf(req) {
  return toList(req.videos || req.reference_videos || req.ref_videos || req.ref_resources);
}

// Worker 只认 {tool, arguments}，鉴权走渠道 Key 的 Bearer
function callBody(tool, args) {
  return { tool: tool, arguments: args };
}

function callHeaders(ctx) {
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  const key = trimmed(ctx && ctx.apiKey);
  if (key) headers.Authorization = "Bearer " + key;
  return headers;
}

function endpoint(ctx) {
  const configured = trimmed(ctx && ctx.config && ctx.config.base_url);
  const root = (configured || trimmed(ctx && ctx.baseUrl)).replace(/\/+$/, "");
  return root + "/call";
}

function secondsOf(req, model) {
  const raw = req.seconds !== undefined ? req.seconds : req.duration !== undefined ? req.duration : req.video_duration;
  const limits = limitsOf(model);
  if (raw === undefined || raw === null || raw === "") {
    const fallback = limits ? limits.min : DEFAULT_SECONDS;
    return fallback;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error("seconds must be a positive number");
  // 至少 1 秒：Math.round(0.4) 会得到 0，上游按 0 秒受理而本地按 0 秒结算
  const seconds = Math.max(1, Math.round(n));
  // 不静默截断：越界直接拒绝，否则客户按更短的时长付费而上游产出更长。
  // 区间按模型取，各模型的真实范围并不相同。
  if (limits && (seconds < limits.min || seconds > limits.max)) {
    throw new Error(
      model + " supports seconds between " + limits.min + " and " + limits.max + ", got " + seconds
    );
  }
  return seconds;
}

function imagesOf(req) {
  const raw = req.n !== undefined ? req.n : req.number_of_images !== undefined ? req.number_of_images : req.count;
  if (raw === undefined || raw === null || raw === "") return DEFAULT_IMAGES;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_IMAGES) throw new Error("n must be an integer between 1 and " + MAX_IMAGES);
  return n;
}

function aspectOf(req, fallback, model) {
  const limits = limitsOf(model);
  const allowed = limits ? limits.aspects : ASPECTS;
  const explicit = trimmed(req.aspect_ratio);
  if (explicit) {
    if (allowed.indexOf(explicit) < 0) {
      throw new Error(
        model + " supports aspect_ratio " + allowed.join(" / ") + ", got " + explicit
      );
    }
    return explicit;
  }
  const size = trimmed(req.size);
  if (!size) return fallback;
  const parts = size.toLowerCase().split("x");
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (parts.length !== 2 || !(width > 0) || !(height > 0)) throw new Error("size must be WIDTHxHEIGHT, such as 1280x720");
  const ratio = width / height;
  // size 推导出的比例同样要落在该模型的支持集里，否则等于绕过上面的校验：
  // 客户写 1024x768 和写 aspect_ratio=4:3 是同一个请求，不能一个拦一个放。
  if (Math.abs(ratio - 16 / 9) < 0.02) return checkDerivedAspect("16:9", model);
  if (Math.abs(ratio - 9 / 16) < 0.02) return checkDerivedAspect("9:16", model);
  if (Math.abs(ratio - 1) < 0.02) return checkDerivedAspect("1:1", model);
  if (Math.abs(ratio - 4 / 3) < 0.02) return checkDerivedAspect("4:3", model);
  if (Math.abs(ratio - 3 / 4) < 0.02) return checkDerivedAspect("3:4", model);
  throw new Error("size " + size + " has no supported aspect ratio, pass aspect_ratio instead");
}

// size 推导出的比例同样要落在该模型的支持集里，否则等于绕过了上面的校验。
function checkDerivedAspect(value, model) {
  const limits = limitsOf(model);
  if (limits && limits.aspects.indexOf(value) < 0) {
    throw new Error(
      model + " derived aspect_ratio " + value + " from size is not supported; it accepts " +
      limits.aspects.join(" / ")
    );
  }
  return value;
}

// 视频清晰度解析：接受数字、数字字符串、"1080p"、"2k"/"4k" 这类写法与
// OpenAI 风格的 quality 名称，最后落到该模型自己的数字档位。
function videoClarityOf(req, model) {
  const tiers = VIDEO_CLARITY_TIERS[declaredModel(model)];
  const raw = req.clarity !== undefined && req.clarity !== null && req.clarity !== ""
    ? req.clarity
    : req.resolution !== undefined && req.resolution !== null && req.resolution !== ""
      ? req.resolution
      : req.quality;
  if (raw === undefined || raw === null || raw === "") {
    // 不传就用上游默认档；模型表里有该模型才显式补上，避免上游按它自己的默认走。
    return tiers ? (tiers.indexOf(VIDEO_CLARITY_DEFAULT) >= 0 ? VIDEO_CLARITY_DEFAULT : tiers[tiers.length - 1]) : undefined;
  }
  const token = String(raw).trim().toLowerCase();
  let wanted;
  if (/^\d+$/.test(token)) wanted = Number(token);
  else if (token === "480p") wanted = 480;
  else if (token === "720p") wanted = 720;
  else if (token === "768p" || token === "768") wanted = 768;
  else if (token === "1080p" || token === "hd") wanted = 1080;
  else if (token === "2k" || token === "1440p" || token === "qhd") wanted = 1440;
  else if (token === "4k" || token === "2160p" || token === "uhd") wanted = 2160;
  else {
    throw new Error("clarity must be one of 480 / 720 / 768 / 1080 / 1440 / 2160 (or 480p / 1080p / 2k / 4k)");
  }
  if (!tiers) return wanted;
  if (tiers.indexOf(wanted) < 0) {
    throw new Error(
      model + " supports clarity " + tiers.join(" / ") + ", got " + wanted
    );
  }
  return wanted;
}

// 把 OpenAI 风格的 size / quality 映射到蝉镜的 clarity 档位。
// 3840x2160 这类像素尺寸蝉镜不接受，只有 1024/2048/4096 三档；
// 按长边向上取最近的可用档，超过模型上限就取上限（并在文档里注明）。
function clarityOf(req, model) {
  const caps = IMAGE_CLARITY_CAP[declaredModel(model)] || [1024, 2048];
  const maxCap = caps[caps.length - 1];
  const explicitRaw = req.clarity !== undefined && req.clarity !== null && req.clarity !== ""
    ? req.clarity
    : req.resolution !== undefined && req.resolution !== null && req.resolution !== ""
      ? req.resolution
      : req.quality;

  let wanted = 0;
  if (explicitRaw !== undefined && explicitRaw !== null && explicitRaw !== "") {
    if (typeof explicitRaw === "number") {
      wanted = explicitRaw;
    } else {
      const token = String(explicitRaw).trim().toLowerCase();
      if (token === "standard" || token === "hd" || token === "1k" || token === "low") wanted = 1024;
      else if (token === "2k" || token === "medium") wanted = 2048;
      else if (token === "4k" || token === "high" || token === "ultra") wanted = 4096;
      else {
        const parsed = Number(token.replace(/[^0-9]/g, ""));
        if (!Number.isFinite(parsed) || parsed <= 0) throw new Error("clarity must be 1024 / 2048 / 4096 or one of 1k / 2k / 4k / standard / hd");
        wanted = parsed;
      }
    }
  } else {
    const size = trimmed(req.size);
    if (size) {
      const parts = size.toLowerCase().split("x");
      const w = Number(parts[0]);
      const h = Number(parts[1]);
      if (Number.isFinite(w) && Number.isFinite(h)) wanted = Math.max(w, h);
    }
  }
  if (!wanted) return Math.min(DEFAULT_CLARITY, maxCap);

  if (IMAGE_CLARITY[wanted]) {
    if (caps.indexOf(wanted) >= 0) return wanted;
  }
  // 不在枚举里（如 3840）或该模型不支持该档：取能覆盖它的最小档，否则取上限
  const sorted = caps.slice().sort(function (a, b) {
    return a - b;
  });
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= wanted) return sorted[i];
  }
  return maxCap;
}

function imageOf(req) {
  const raw = req.image || req.input_reference || req.ref_img_url;
  if (Array.isArray(raw)) return raw.map(urlOf).filter(Boolean);
  const single = urlOf(raw);
  return single ? single : null;
}

export function buildSubmitRequest(ctx) {
  const req = (ctx && ctx.requestBody) || {};
  const model = submitModel(ctx);
  if (!model) throw new Error("model is required");

  const prompt = trimmed(req.prompt) || trimmed(req.ref_prompt);
  if (!prompt) throw new Error("prompt is required");

  // ---------- 图片 ----------
  if (isImageModel(model)) {
    const request = {
      creation_type: 3,
      model_code: wireModel(declaredModel(model)),
      ref_prompt: prompt,
      number_of_images: imagesOf(req),
      aspect_ratio: aspectOf(req, "1:1", model),
      clarity: clarityOf(req, model),
    };
    const ref = imageOf(req);
    if (typeof ref === "string") request.ref_img_url = ref;
    return {
      url: endpoint(ctx),
      method: "POST",
      headers: callHeaders(ctx),
      body: callBody("ai_creation_submit", { request: request }),
    };
  }

  // ---------- 视频 ----------
  const request = {
    creation_type: 4,
    model_code: wireModel(declaredModel(model)),
    ref_prompt: prompt,
    video_duration: secondsOf(req, model),
    number_of_images: 1,
    aspect_ratio: aspectOf(req, "16:9", model),
  };

  // 视频清晰度：上游要数字，且每个模型支持的档位不同。
  // 在本地按该模型自己的档位表校验，客户拿到的是「这个模型支持哪些档」，
  // 而不是上游那句与字段无关的「参数无效」。
  const videoClarity = videoClarityOf(req, model);
  if (videoClarity !== undefined) request.clarity = videoClarity;
  if (trimmed(req.quality_mode)) request.quality_mode = trimmed(req.quality_mode);
  if (trimmed(req.start_frame)) request.start_frame = trimmed(req.start_frame);
  if (trimmed(req.end_frame)) request.end_frame = trimmed(req.end_frame);

  const image = imageOf(req);
  const isReferenceModel = model.indexOf("r2v") >= 0 || model.indexOf("ref") >= 0;

  if (Array.isArray(image)) {
    request.ref_img_url = image;
  } else if (image) {
    // 多数视频模型用首帧做图生视频；参考生视频模型用 ref_img_url 数组
    if (isReferenceModel) request.ref_img_url = [image];
    else request.start_frame = image;
  }

  // 参考视频：ref_resources 只认 {url}，写成 resource_url 会被判“缺少参考素材”
  const videos = videosOf(req);
  if (videos.length) {
    request.ref_resources = videos.map(function (url) {
      return { url: url };
    });
  }
  // 参考生视频没有素材，上游会回一句“缺少参考素材”，请求已经发出去了。
  // 在本地先拦下来，告诉客户该填哪个字段。
  if (isReferenceModel && !image && videos.length === 0) {
    throw new Error(model + " needs reference material: an image url (image, input_reference or ref_img_url) or a video url (videos, reference_videos, ref_videos or ref_resources)");
  }

  return {
    url: endpoint(ctx),
    method: "POST",
    headers: callHeaders(ctx),
    body: callBody("ai_creation_submit", { request: request }),
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = (resp && resp.body) || {};
  if (body.code !== undefined && body.code !== 0) {
    throw new Error(trimmed(body.msg) || "chanjing submit failed");
  }
  const data = body.data;
  // 提交接口的 data 就是任务 id 字符串
  const taskId = typeof data === "string" ? data : data && (data.unique_id || data.id);
  if (!trimmed(taskId)) throw new Error("missing task id");
  // 上游查询不一定回 model_code；把提交时的模型一起存进 taskData，
  // 产物才会被判成图片而不是视频。
  const taskData = Object.assign({}, body, { declared_model: submitModel(ctx) });
  // 结算阶段拿不到请求体，把这次提交的清晰度档位一并存下来，
  // 上游查询没回报 clarity 时用它兜底，否则高清单会按低清结算。
  const submitted = videoClarityOf((ctx && ctx.requestBody) || {}, submitModel(ctx));
  if (submitted !== undefined) taskData.submitted_clarity = submitted;
  return { taskId: String(taskId), taskData: taskData };
}

export function buildQueryRequest(ctx) {
  return {
    url: endpoint(ctx),
    method: "POST",
    headers: callHeaders(ctx),
    body: callBody("ai_creation_task", { request: { unique_id: ctx.taskId } }),
  };
}

function outputURLs(data) {
  const list = (data && data.output_url) || [];
  if (!Array.isArray(list)) return [];
  return list.map(trimmed).filter(Boolean);
}

function outputURLOf(data) {
  const urls = outputURLs(data);
  return urls.length ? urls[0] : "";
}

export function parseTaskResult(ctx, body) {
  const payload = body || {};
  if (payload.code !== undefined && payload.code !== 0) {
    return { status: "UNKNOWN", reason: trimmed(payload.msg) || "chanjing query failed" };
  }
  const data = payload.data || {};
  const desc = trimmed(data.progress_desc) || trimmed(data.status);
  const err = trimmed(data.err_msg);

  if (err) return { status: "FAILURE", reason: err };

  const urls = outputURLs(data);
  const lower = desc.toLowerCase();

  // 只有明确的完成标记才算成功。旧实现把“有 url 且不是 fail”也判成功，
  // 多图任务会拿到第一张就提前结单，客户最终只收到一部分产物。
  if (lower === "success" || lower === "succeed" || lower === "completed" || lower === "100%" || lower === "done") {
    const result = { status: "SUCCESS" };
    if (urls.length) result.url = urls[0];
    return result;
  }
  if (lower === "fail" || lower === "failed" || lower === "error") {
    return { status: "FAILURE", reason: desc || "upstream failed" };
  }
  if (lower === "ready" || lower === "pending" || lower === "queued" || lower === "waiting") {
    return { status: "QUEUED", progress: desc };
  }
  if (lower === "generating" || lower === "running" || lower === "processing" || lower === "creating") {
    return { status: "IN_PROGRESS", progress: desc };
  }
  // 上游只回产物不给状态词时按完成处理；有状态词但还在生成则继续等。
  if (!lower) {
    if (urls.length) return { status: "SUCCESS", url: urls[0] };
    return { status: "QUEUED" };
  }
  // 未知状态必须落 UNKNOWN，不能猜成 IN_PROGRESS
  return { status: "UNKNOWN", reason: "unknown progress: " + desc };
}

function artifactData(task) {
  const body = (task && task.data) || {};
  return body.data || {};
}

function taskModel(task) {
  const data = (task && task.data) || {};
  const inner = data.data || {};
  return trimmed(data.declared_model || inner.model_code || data.model_code);
}

export function listArtifacts(task) {
  if (!task || task.status !== "SUCCESS") return [];
  const urls = outputURLs(artifactData(task));
  if (!urls.length) return [];
  const model = taskModel(task);
  if (isImageModel(model)) {
    return urls.map(function (url, index) {
      return { key: "image-" + index, type: "image" };
    });
  }
  return [{ key: "video", type: "video" }];
}

export function buildContentRequest(ctx) {
  const urls = outputURLs(artifactData(ctx));
  const key = trimmed(ctx.artifactKey);
  if (!urls.length) throw new Error("artifact_not_found");
  if (key === "video") {
    return { url: urls[0], method: ctx.clientRequest.method, credentialless: true };
  }
  const match = /^image-(\d+)$/.exec(key);
  if (!match) throw new Error("artifact_not_found");
  const index = Number(match[1]);
  if (!(index >= 0 && index < urls.length)) throw new Error("artifact_not_found");
  return { url: urls[index], method: ctx.clientRequest.method, credentialless: true };
}

export function extractUsage(ctx) {
  if (ctx && ctx.usagePurpose === "billing_ratios") return null;
  const req = (ctx && ctx.requestBody) || {};
  const model = submitModel(ctx);
  if (isImageModel(model)) return { count: imagesOf(req) };
  // 视频按「秒数 × 清晰度」计价：不带 resolution 的话，720p 和 4K 会被算成同一个价。
  const usage = { seconds: secondsOf(req, model) };
  const clarity = videoClarityOf(req, model);
  if (clarity !== undefined) usage.resolution = String(clarity);
  return usage;
}

// 结算用上游自己报的数字：视频按真实时长、图片按真实出图张数。
// 宿主调用这个钩子的参数顺序不固定（轮询链路和结算链路不同），
// 所以每个入参以及它一层的 data 都当作候选。
const COMPLETION_WORDS = ["success", "succeed", "succeeded", "completed", "done"];

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function completedClarity(data) {
  for (const holder of [data, data.motion_info, data.photo_info]) {
    if (!isPlainObject(holder)) continue;
    const value = holder.clarity;
    if (value === undefined || value === null || value === "") continue;
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}

function submittedClarity(task) {
  for (const holder of [task, task && task.data]) {
    if (!isPlainObject(holder)) continue;
    const value = holder.submitted_clarity;
    if (value === undefined || value === null || value === "") continue;
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}

export function extractUsageOnComplete(task, result, body) {
  const candidates = [];
  for (const value of [task, result, body]) {
    if (!isPlainObject(value)) continue;
    candidates.push(value);
    if (isPlainObject(value.data)) candidates.push(value.data);
  }
  for (const candidate of candidates) {
    const data = isPlainObject(candidate.data) ? candidate.data : candidate;
    const urls = outputURLs(data);
    const desc = trimmed(data.progress_desc || data.status).toLowerCase();
    if (!urls.length && COMPLETION_WORDS.indexOf(desc) < 0) continue;
    if (isImageModel(taskModel(task)) && urls.length) return { count: urls.length };
    const seconds = Number(data.video_duration || data.duration || 0);
    if (Number.isFinite(seconds) && seconds > 0) {
      const usage = { seconds: Math.min(seconds, 3600) };
      // 上游会把实际清晰度写在 motion_info.clarity / clarity 里；
      // 没回报时用提交时记下的值，两边都没有就不带这个字段。
      const clarity = completedClarity(data) ?? submittedClarity(task);
      if (clarity !== undefined) usage.resolution = String(clarity);
      return usage;
    }
  }
  return null;
}

export const protocols = {
  openai_video: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
      const value = ctx.body.value;
      if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("JSON object required");
      const req = Object.assign({}, value);
      const seconds = req.seconds !== undefined ? req.seconds : req.duration;
      if (seconds !== undefined) req.seconds = seconds;
      return {
        kind: "submit",
        model: ctx.model,
        action:
          req.videos || req.reference_videos || req.ref_videos
            ? "reference_to_video"
            : req.image || req.input_reference
              ? "image_to_video"
              : "text_to_video",
        requestBody: req,
      };
    },
    render: function (_ctx, task) {
      const statusMap = {
        NOT_START: "queued",
        SUBMITTED: "queued",
        QUEUED: "queued",
        IN_PROGRESS: "in_progress",
        SUCCESS: "completed",
        FAILURE: "failed",
      };
      const data = artifactData(task);
      const output = {
        object: "video",
        status: statusMap[task.status] || "unknown",
        progress: Number(String(task.progress || "0").replace(/[^0-9.]/g, "")) || 0,
        created_at: Number(data.create_time) || 0,
      };
      if (task.status === "SUCCESS") {
        const seconds = Number(data.video_duration || data.duration || 0);
        if (seconds > 0) output.seconds = seconds;
      }
      if (task.status === "FAILURE") {
        output.error = { message: trimmed(data.err_msg) || "upstream failed", code: "" };
      }
      return output;
    },
  },
  openai_image: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
      const value = ctx.body.value;
      if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("JSON object required");
      const req = Object.assign({}, value);
      if (req.response_format !== undefined && req.response_format !== "url") {
        throw new Error("only response_format=url is supported");
      }
      if (req.n !== undefined) req.n = Number(req.n);
      return { kind: "submit", model: ctx.model, action: "image_generate", requestBody: req };
    },
    render: function (_ctx, task) {
      const urls = outputURLs(artifactData(task));
      return {
        created: Number(artifactData(task).create_time) || 0,
        data: urls.map(function (url) {
          return { url: url };
        }),
      };
    },
  },
};
