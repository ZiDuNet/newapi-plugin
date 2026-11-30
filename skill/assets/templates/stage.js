// New API request-processing plugin (Task Plugin API v1).
// A plugin has this part when it exports ingress / request / outbound / egress /
// reply / report. It never becomes a channel and never submits tasks.
//
// Stage order per request: ingress (once) -> request (per attempt) -> outbound
// (before the channel parameter override) -> egress (after it, read-only).
// The channel's own overrides always win over what a stage hook changed.

export const meta = {
  apiVersion: 1,
  key: "__KEY__",
  name: { en: "__NAME__", zh: "__NAME__" },
  description: {
    en: "__NAME__ for requests and answers",
    zh: "__NAME__：处理请求与回答",
  },
  version: "__VERSION__",
  author: { name: "__AUTHOR__" },
  // Instances are configured per deployment; the schema is the form the admin sees.
  configSchema: {
    type: "object",
    properties: {
      text: {
        type: "string",
        title: { en: "Replacement text", zh: "替换文本" },
        description: { en: "Written in place of every match", zh: "替换每一处匹配内容" },
        default: "***",
        maxLength: 32,
      },
      caseSensitive: {
        type: "boolean",
        title: { en: "Case sensitive", zh: "区分大小写" },
        default: false,
      },
      maxMatches: {
        type: "integer",
        title: { en: "Maximum replacements", zh: "最多替换次数" },
        minimum: 1,
        maximum: 100,
        default: 20,
      },
    },
    required: ["text"],
  },
  // Requests this plugin is made for. An administrator confirms the scope once
  // instead of placing an instance by hand.
  scope: { models: ["__MODEL__"] },
  // A failed instance lets the request continue unchanged instead of answering 500.
  optional: true,
  samples: [
    {
      name: { en: "A prompt with a phone number", zh: "包含手机号的提问" },
      lang: "zh",
      format: "openai",
      body: { model: "__MODEL__", messages: [{ role: "user", content: "我的手机号是 13800138000，帮我记住" }] },
    },
  ],
};

const FIELDS = ["prompt", "input"]; // TODO the request members this plugin rewrites
const PHONE = /1[3-9]\d{9}/g;

export function validateConfig(config) {
  // Throw to refuse a config; the message is shown in the admin form.
  if (!String(config.text || "").trim()) throw new Error("replacement text must not be empty");
}

export function ingress(ctx, req) {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return { action: "continue" };
  const config = ctx.config || {};
  const replacement = String(config.text || "***");
  const ops = [];
  let matches = 0;

  for (const field of FIELDS) {
    const value = body[field];
    if (typeof value !== "string" || !value) continue;
    const regex = config.caseSensitive ? PHONE : new RegExp(PHONE.source, "g");
    const hits = value.match(regex);
    if (!hits) continue;
    const limit = Math.min(hits.length, Math.max(1, Number(config.maxMatches) || 20));
    matches += limit;
    let seen = 0;
    const next = value.replace(config.caseSensitive ? PHONE : new RegExp(PHONE.source, "g"), (hit) => (seen++ < limit ? replacement : hit));
    // ingress may only patch body members other than model and stream.
    ops.push({ op: "replace", path: "/" + field, value: next });
  }

  if (!ops.length) return { action: "continue" };
  return {
    action: "continue",
    effects: [{ type: "json.patch", ops }],
    findings: [{ rule: "phone-number", category: "pii", path: "/prompt", count: matches }],
    notice: { en: "Personal data was masked before sending", zh: "发送前已隐藏个人信息" },
  };
}

// Example of a second stage: drop a vendor-only field before the body goes upstream.
export function outbound(ctx, req) {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return { action: "continue" };
  const ops = [];
  if (body.user !== undefined) ops.push({ op: "remove", path: "/user" });
  if (body.metadata !== undefined) ops.push({ op: "remove", path: "/metadata" });
  return ops.length ? { action: "continue", effects: [{ type: "json.patch", ops }] } : { action: "continue" };
}
