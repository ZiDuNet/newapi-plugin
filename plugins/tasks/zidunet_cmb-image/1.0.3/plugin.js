// CMB（api.cumob.com）图像 — New API Task Plugin
//
// 对外只暴露标准 OpenAI Images；CMB 的私有方言全部在本插件内翻译。
//
// CUMOB 的外壳是 OpenAI Images，参数层是私有方言，直接接渠道会被坑：
//   1) 失败也回 HTTP 200 + status:"failed"，New API 会当成功，给客户空图还扣费；
//   2) size 只认 1K/2K/4K 档位（gpt-image 系干脆忽略，固定出 1672×941），
//      真正的比例参数是私有的 aspect_ratio；
//   3) 参考图走 images:[公网URL]，不是 OpenAI 的 multipart 上传；
//   4) 异步任务查询在 /v1/status/{id}，不是 OpenAI 的链路。
//
// 本插件做四件事：剥 cmb- 前缀还原上游模型、把 OpenAI 的 size/aspect 归一化、
// 严格判 status 把失败变成真失败（不扣费）、按张上报用量。
//
// 渠道：Task Plugin（类型 61），Base URL 填 https://api.cumob.com，
//       渠道 Key 填 CUMOB 的 sk-...；对外模型名一律以 cmb- 开头。

export const meta = {
  apiVersion: 1,
  key: "zidunet_cmb-image",
  name: { en: "CMB Image", zh: "CMB 图像" },
  description: {
    en: "CMB image generation and reference editing as standard OpenAI Images",
    zh: "CMB 文生图与参考图编辑，对外为标准 OpenAI Images，上游失败严格判失败",
  },
  version: "1.0.3",
  icon: "text:CM",
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  website: "https://api.cumob.com",
  baseUrl: "https://api.cumob.com",
  auth: "api_key",
  // 上游图片落在这些域名；改域名时同步在这里加，否则 /content 下载会被拒
  allowedHosts: ["api.cumob.com", "img.hasaw.xyz", "img.jdus2.xyz", "file7.anthropos.top"],
  channelConfig: {
    type: "object",
    properties: {
      base_url: {
        type: "string",
        format: "url",
        title: { en: "Upstream Base URL", zh: "上游地址" },
        description: {
          en: "Leave empty to use the plugin default",
          zh: "留空用插件内置地址；CUMOB 换域名时在这里改，无需重装插件",
        },
        default: "https://api.cumob.com",
      },
    },
  },
  models: [
    "cmb-gpt-image-2",
    "cmb-gpt-image-2-lite",
    "cmb-gpt-image-2-pro",
    "cmb-gpt-image-2-vip",
    "cmb-gpt-image-2.5",
    "cmb-gpt-image-2.5-lite",
    "cmb-gpt-image-2.5-pro",
    "cmb-gpt-image-2.5-flare-vip",
    "cmb-gpt-image-2.5-sunburst-vip",
    "cmb-gpt-image-2.6",
    "cmb-gpt-image-2.6-lite",
    "cmb-gpt-image-2.6-pro",
    "cmb-gpt-image-2.6-flare-vip",
    "cmb-gpt-image-2.6-sunburst-vip",
    "cmb-gemini-3-pro-image-preview",
    "cmb-gemini-3.1-flash-image-preview",
    "cmb-gemini-2.5-flash-image-fast",
    "cmb-gemini-nano-banana-2.1",
  ],
  upstreams: ["vendor"],
  fetchMode: "per_task",
  protocols: [
    {
      name: "openai_image",
      models: [
        "cmb-gpt-image-2",
        "cmb-gpt-image-2-lite",
        "cmb-gpt-image-2-pro",
        "cmb-gpt-image-2-vip",
        "cmb-gpt-image-2.5",
        "cmb-gpt-image-2.5-lite",
        "cmb-gpt-image-2.5-pro",
        "cmb-gpt-image-2.5-flare-vip",
        "cmb-gpt-image-2.5-sunburst-vip",
        "cmb-gpt-image-2.6",
        "cmb-gpt-image-2.6-lite",
        "cmb-gpt-image-2.6-pro",
        "cmb-gpt-image-2.6-flare-vip",
        "cmb-gpt-image-2.6-sunburst-vip",
        "cmb-gemini-3-pro-image-preview",
        "cmb-gemini-3.1-flash-image-preview",
        "cmb-gemini-2.5-flash-image-fast",
        "cmb-gemini-nano-banana-2.1",
      ],
    },
  ],
  usageSchema: {
    count: {
      type: "number",
      unit: "count",
      unitLabel: { en: "image", zh: "张" },
      description: { en: "Images billed by the vendor", zh: "上游计费的图片张数" },
    },
  },
  usageExamples: [
    { label: "1 image", facts: { count: 1 } },
    { label: "2 images", facts: { count: 2 } },
  ],
};

const PREFIX = "cmb-";
const DEFAULT_IMAGES = 1;
const MAX_IMAGES = 3;
const DEFAULT_TIER = "1K";
const TIERS = ["1K", "2K", "4K"];

const ASPECTS = [
  { name: "1:1", ratio: 1 },
  { name: "16:9", ratio: 16 / 9 },
  { name: "9:16", ratio: 9 / 16 },
  { name: "4:3", ratio: 4 / 3 },
  { name: "3:4", ratio: 3 / 4 },
  { name: "3:2", ratio: 3 / 2 },
  { name: "2:3", ratio: 2 / 3 },
  { name: "21:9", ratio: 21 / 9 },
];

function trimmed(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

// 对外是 cmb-xxx，上游要 xxx；管理员把渠道模型映射成上游原名时也能直接对上
function upstreamModel(ctx) {
  const raw = trimmed(ctx && (ctx.upstreamModel || ctx.model));
  if (!raw) return "";
  return raw.slice(0, PREFIX.length) === PREFIX ? raw.slice(PREFIX.length) : raw;
}

// gemini 系是 Google 方言，只吃 1K/2K/4K 档位；gpt-image 系实测忽略 size
function isTierModel(model) {
  return model.indexOf("gemini") >= 0 || model.indexOf("nano-banana") >= 0;
}

function baseURL(ctx) {
  const configured = trimmed(ctx && ctx.config && ctx.config.base_url);
  const root = configured || trimmed(ctx && ctx.baseUrl) || "https://api.cumob.com";
  return root.replace(/\/+$/, "");
}

function headers(ctx) {
  const out = { "Content-Type": "application/json", Accept: "application/json" };
  const key = trimmed(ctx && ctx.apiKey);
  if (key) out.Authorization = "Bearer " + key;
  return out;
}

function parseSize(size) {
  const parts = trimmed(size).toLowerCase().split("x");
  if (parts.length !== 2) return null;
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (!(width > 0) || !(height > 0)) return null;
  return { width: width, height: height };
}

function aspectFromSize(size) {
  const parsed = parseSize(size);
  if (!parsed) return "";
  const ratio = parsed.width / parsed.height;
  let best = "";
  let gap = Infinity;
  for (let i = 0; i < ASPECTS.length; i++) {
    const diff = Math.abs(ASPECTS[i].ratio - ratio);
    if (diff < gap) {
      gap = diff;
      best = ASPECTS[i].name;
    }
  }
  // 超过 8% 的误差说明不是标准比例，硬塞会变形，直接拒绝
  if (gap / ratio > 0.08) throw new Error("size " + size + " has no supported aspect ratio, pass aspect_ratio instead");
  return best;
}

function aspectOf(req) {
  const explicit = trimmed(req.aspect_ratio);
  if (explicit) {
    for (let i = 0; i < ASPECTS.length; i++) {
      if (ASPECTS[i].name === explicit) return explicit;
    }
    throw new Error("aspect_ratio must be one of " + ASPECTS.map(function (item) { return item.name; }).join(" / "));
  }
  return aspectFromSize(req.size);
}

// size 里的档位：像素长边或 1K/2K/4K 字面量，向上取最近可用档
function tierOf(req) {
  const explicit = trimmed(req.resolution || req.quality).toLowerCase();
  if (explicit === "1k" || explicit === "standard" || explicit === "low") return "1K";
  if (explicit === "2k" || explicit === "medium" || explicit === "hd") return "2K";
  if (explicit === "4k" || explicit === "high" || explicit === "ultra") return "4K";
  const raw = trimmed(req.size).toUpperCase();
  if (TIERS.indexOf(raw) >= 0) return raw;
  const parsed = parseSize(req.size);
  if (!parsed) return DEFAULT_TIER;
  const longSide = Math.max(parsed.width, parsed.height);
  if (longSide <= 1280) return "1K";
  if (longSide <= 2048) return "2K";
  return "4K";
}

function imagesOf(req) {
  const raw = req.n !== undefined ? req.n : req.number_of_images !== undefined ? req.number_of_images : req.count;
  if (raw === undefined || raw === null || raw === "") return DEFAULT_IMAGES;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error("n must be a positive integer");
  if (n > MAX_IMAGES) throw new Error("n must be at most " + MAX_IMAGES + "; CUMOB returns at most three images per request");
  return n;
}

// 参考图只认公网地址：CUMOB 自己去拉，data: / 本地文件它读不到
function referenceOf(req) {
  const raw = req.images !== undefined ? req.images : req.image !== undefined ? req.image : req.input_reference;
  const list = raw === undefined || raw === null ? [] : Array.isArray(raw) ? raw : [raw];
  const urls = [];
  for (let i = 0; i < list.length; i++) {
    const url = trimmed(list[i]);
    if (!url) continue;
    if (!/^https?:\/\//i.test(url)) throw new Error("images must be public http(s) URLs; CUMOB cannot read base64 or local files");
    urls.push(url);
  }
  return urls;
}

export function buildSubmitRequest(ctx) {
  const req = (ctx && ctx.requestBody) || {};
  const model = upstreamModel(ctx);
  if (!model) throw new Error("model is required");

  const prompt = trimmed(req.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (req.mask !== undefined) throw new Error("mask is not supported");
  if (req.response_format !== undefined && req.response_format !== "url") {
    throw new Error("only response_format=url is supported");
  }

  const body = { model: model, prompt: prompt, n: imagesOf(req) };
  // 关键字不能写成裸 async 令牌，宿主编译器会拒
  body["async"] = true;

  const aspect = aspectOf(req);
  if (aspect) body.aspect_ratio = aspect;
  // gpt-image 系忽略 size，只有 gemini 系需要档位
  if (isTierModel(model)) body.size = tierOf(req);

  const references = referenceOf(req);
  if (references.length) body.images = references;

  return {
    url: baseURL(ctx) + "/v1/images/generations",
    method: "POST",
    headers: headers(ctx),
    body: body,
    action: references.length ? "image_edit" : "image_generate",
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = (resp && resp.body) || {};
  const status = trimmed(body.status).toLowerCase();
  // CUMOB 同步档失败也会回 200，提交阶段就要拦下来
  if (status === "failed" || status === "error" || trimmed(body.error)) {
    throw new Error(uploadReason(body, "submit failed"));
  }
  const taskId = trimmed(body.id);
  if (!taskId) throw new Error("missing task id");
  return { taskId: taskId, taskData: body };
}

export function buildQueryRequest(ctx) {
  return {
    url: baseURL(ctx) + "/v1/status/" + encodeURIComponent(trimmed(ctx && ctx.taskId)),
    method: "GET",
    headers: headers(ctx),
  };
}

function urlsOf(body) {
  const list = body && body.data;
  if (!Array.isArray(list)) return [];
  const urls = [];
  for (let i = 0; i < list.length; i++) {
    const url = trimmed(list[i] && list[i].url);
    if (url) urls.push(url);
  }
  return urls;
}

function uploadReason(body, fallback) {
  const candidates = [body && body.failure_reason, body && body.error, body && body.message];
  for (let i = 0; i < candidates.length; i++) {
    const value = trimmed(candidates[i]);
    if (value) return value;
  }
  const id = trimmed(body && body.id);
  return fallback + (id ? " (" + id + ")" : "");
}

export function parseTaskResult(ctx, body) {
  const payload = body || {};
  const status = trimmed(payload.status).toLowerCase();
  const urls = urlsOf(payload);

  if (status === "succeeded" || status === "success" || status === "completed") {
    if (!urls.length) return { status: "FAILURE", reason: uploadReason(payload, "upstream succeeded without image") };
    return { status: "SUCCESS", url: urls[0] };
  }
  if (status === "failed" || status === "error" || status === "cancelled" || status === "canceled") {
    return { status: "FAILURE", reason: uploadReason(payload, "image generation failed") };
  }
  if (urls.length) return { status: "SUCCESS", url: urls[0] };
  if (status === "queued" || status === "pending" || status === "created") return { status: "QUEUED" };
  if (status === "running" || status === "processing" || status === "in_progress" || status === "generating") {
    const progress = Number(payload.progress);
    const result = { status: "IN_PROGRESS" };
    if (Number.isFinite(progress) && progress >= 0) result.progress = String(progress) + "%";
    return result;
  }
  // 没见过的状态必须落 UNKNOWN，绝不能猜成进行中
  return { status: "UNKNOWN", reason: "unknown status: " + (status || "(empty)") };
}

function taskUrls(task) {
  return urlsOf((task && task.data) || {});
}

export function listArtifacts(task) {
  if (!task || task.status !== "SUCCESS") return [];
  const urls = taskUrls(task);
  return urls.map(function (url, index) {
    return { key: "image-" + index, type: "image" };
  });
}

export function buildContentRequest(ctx) {
  const urls = urlsOf(ctx && ctx.data);
  if (!urls.length) throw new Error("artifact_not_found");
  const key = trimmed(ctx && ctx.artifactKey);
  const match = /^image-(\d+)$/.exec(key);
  const index = match ? Number(match[1]) : 0;
  if (!(index >= 0 && index < urls.length)) throw new Error("artifact_not_found");
  return { url: urls[index], method: ctx.clientRequest.method, credentialless: true };
}

export function extractUsage(ctx) {
  const req = (ctx && ctx.requestBody) || {};
  return { count: imagesOf(req) };
}

// 按上游真正交付的张数结算：少给了就少扣
export function extractUsageOnComplete(task, result, data) {
  const urls = urlsOf(data);
  if (!urls.length) return null;
  return { count: urls.length };
}

export const protocols = {
  openai_image: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
      const value = ctx.body.value;
      if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("JSON object required");
      const req = Object.assign({}, value);
      if (req.response_format !== undefined && req.response_format !== "url") {
        throw new Error("only response_format=url is supported");
      }
      return {
        kind: "submit",
        model: ctx.model,
        action: referenceOf(req).length ? "image_edit" : "image_generate",
        requestBody: req,
      };
    },
    render: function (_ctx, task) {
      const data = (task && task.data) || {};
      return {
        created: Number(data.created) || 0,
        data: taskUrls(task).map(function (url) {
          return { url: url };
        }),
      };
    },
  },
};
