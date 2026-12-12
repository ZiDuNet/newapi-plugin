// New API provider plugin (Task Plugin API v1): a self-hosted FunASR gateway
// behind the OpenAI transcription path.
//
//   funasr        POST /v1/audio/transcriptions  one pass, fastest
//   funasr-2pass  POST /v1/audio/transcriptions  streaming pass with sentence polish
//
// The gateway is the small HTTP service that translates OpenAI multipart into
// the upstream's WebSocket protocol, splits long audio at silence points and
// joins the transcripts. This plugin only speaks its HTTP face, so it needs no
// vendor-specific knowledge beyond the form fields.

const MODELS = {
  funasr: "offline",
  "funasr-2pass": "2pass",
};

const FORMATS = { json: true, text: true, srt: true, vtt: true, verbose_json: true };

export const meta = {
  apiVersion: 1,
  key: "zidunet_funasr",
  name: "FunASR 语音识别网关",
  baseUrl: "http://funasr-gateway:8099",
  description: {
    en: "Speech to text through a FunASR gateway: one pass or polished 2pass.",
    zh: "接入 FunASR 语音转写：一遍出结果或 2pass 精修，支持长音频与字幕。",
  },
  version: "1.0.1",
  models: ["funasr", "funasr-2pass"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "The gateway's AUTH_TOKEN; any value when the gateway sets none",
    zh: "网关的 AUTH_TOKEN；网关没设 token 时随便填",
  },
  relay: [
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/v1/audio/transcriptions",
      converter: "plugin",
      models: ["funasr", "funasr-2pass"],
      pass_through_body_enabled: false,
    },
  ],
};

function fail(status, message, code) {
  return { error: { status: status, message: message, code: code } };
}

function bodyText(resp) {
  return typeof resp.body === "string" ? resp.body.trim() : "";
}

function jsonOf(resp) {
  const body = bodyText(resp);
  if (body.charAt(0) !== "{") return null;
  try {
    return JSON.parse(body);
  } catch (err) {
    return null;
  }
}

function filePart(req, field) {
  const files = (req.form && req.form.files) || [];
  return files.find((entry) => entry.field === field) || null;
}

// convertRequest
export function convertRequest(ctx, req) {
  const mode = MODELS[ctx.model];
  if (!mode) throw new Error("this channel serves " + Object.keys(MODELS).join(" and ") + " only");
  if (!req.form) {
    throw new Error('send the audio as multipart form data with a part named "file"');
  }
  const file = filePart(req, "file");
  if (!file) throw new Error('the request carries no audio part named "file"');

  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").trim().toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("response_format takes json, text, srt, vtt or verbose_json, not " + format);
  }

  const form = { fields: { mode: mode, response_format: format }, files: [{ field: "file", from: "file" }] };
  const language = String(fields.language || "").trim();
  if (language && language.toLowerCase() !== "auto") form.fields.language = language;
  const hotwords = String(fields.prompt || "").trim();
  if (hotwords) form.fields.prompt = hotwords;

  return { form: form, state: { mode: "transcribe", format: format, model: ctx.model } };
}

// convertResponse
export function convertResponse(ctx, resp) {
  const state = (ctx.state && ctx.state.mode === "transcribe") ? ctx.state : { format: "json" };
  if (resp.status !== 200) {
    const detail = jsonOf(resp);
    const inner = detail && detail.error && typeof detail.error.message === "string" ? detail.error.message : "";
    const suffix = inner ? ": " + inner : (bodyText(resp) ? ": " + bodyText(resp).slice(0, 300) : "");
    return fail(502, "the ASR gateway failed with status " + resp.status + suffix, "funasr_failed");
  }

  if (state.format === "json" || state.format === "verbose_json") {
    const body = jsonOf(resp);
    if (!body) {
      return fail(502, "the ASR gateway answered 200 without JSON; check the gateway log", "funasr_bad_response");
    }
    return { body: body };
  }

  const text = bodyText(resp);
  if (!text) return fail(502, "the ASR gateway answered 200 with an empty body", "funasr_bad_response");
  return { body: text, contentType: state.format === "vtt" ? "text/vtt; charset=utf-8" : "text/plain; charset=utf-8" };
}

// Transcripts arrive as one JSON body; the host never reads a stream here.
export function convertStreamEvent() {}
