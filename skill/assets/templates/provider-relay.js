// New API provider plugin (Task Plugin API v1): relay routes for a vendor that
// speaks an OpenAI-compatible (or converter-backed) API on a channel type of its own.
// A provider plugin declares meta.relay and must NOT declare task fields
// (models, fetchMode, routes, protocols, usageSchema, channelTypes, baseUrl).

export const meta = {
  apiVersion: 1,
  key: "__KEY__",
  name: { en: "__NAME__", zh: "__NAME__" },
  description: {
    en: "__NAME__ through relay routes with a vendor API version header",
    zh: "通过中继路由接入__NAME__，附带厂商 API 版本头",
  },
  version: "__VERSION__",
  author: { name: "__AUTHOR__" },
  // Form shown when an administrator configures a channel of this plugin.
  channelConfig: {
    type: "object",
    properties: {
      apiVersion: {
        type: "string",
        title: { en: "Vendor API version", zh: "厂商 API 版本" },
        default: "2026-01-01",
        pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$",
      },
    },
  },
  keyHint: { en: "Vendor API key", zh: "厂商 API 密钥" },
  relay: [
    {
      incoming_path: "/v1/chat/completions",
      upstream_path: "/v1/chat/completions",
      // A converter turns the client protocol into the vendor's; "none" means the
      // vendor already speaks the incoming protocol.
      converter: "none",
      auth: { type: "header", name: "Authorization", value: "Bearer {api_key}" },
      pass_through_body_enabled: false,
    },
    {
      // Another vendor endpoint: rewrite the Responses API onto the Chat Completions one.
      incoming_path: "/v1/responses",
      upstream_path: "/v1/chat/completions",
      converter: "openai_responses_to_openai_chat_completions",
      auth: { type: "header", name: "Authorization", value: "Bearer {api_key}" },
    },
  ],
};

// Optional: attach headers or a query the vendor requires on every request.
// Billing members of the body cannot be changed here.
export function prepareRequest(ctx, request) {
  const apiVersion = (ctx.config || {}).apiVersion;
  if (!apiVersion) return null;
  return { effects: [{ type: "header.patch", set: { "X-Api-Version": String(apiVersion) } }] };
}

// Optional: reject an unusable key when the channel is saved. No utils.fetch here.
export function checkKey(ctx, key) {
  if (!/^sk-[A-Za-z0-9]{16,}$/.test(String(key || ""))) return { error: { en: "The key must start with sk-", zh: "密钥需以 sk- 开头" } };
}

// Optional: turn a 2xx/error response into the client's protocol. Return undefined
// to let the host pass the vendor response through.
export function credentialRejected(ctx, response) {
  return response.status === 401 || /invalid.?key/i.test(response.body || "");
}
