// New API provider plugin (Task Plugin API v1): speech to text on the
// TalentedSoft Shengyun demo service. One relay route serves
// POST /v1/audio/transcriptions by rebuilding the client's multipart form
// into the vendor's own field names.

export const meta = {
  apiVersion: 1,
  key: "zidunet_sy-asr",
  name: { en: "Shengyun Speech to Text", zh: "声云语音转文字" },
  description: {
    en: "Mandarin speech to text through the Shengyun demo service. WAV uploads only.",
    zh: "接入声云普通话语音转文字，只接受 WAV 上传。",
  },
  version: "1.0.2",
  // The provider part needs no meta.models, but the host's plugin options then
  // serialise models as null and the console's channel pages read .length on
  // it, so declare the relay models here as well.
  models: ["sy-asr"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "Any value: the upstream asks for no key",
    zh: "任意值：上游不需要密钥",
  },
  relay: [
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/ajax/asrfile",
      converter: "plugin",
      models: ["sy-asr"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
  ],
};

// The two response shapes this route can satisfy. Anything else (verbose_json,
// srt, vtt) needs timings the vendor does not return here.
const FORMATS = { json: true, text: true };

// The vendor decodes WAV; mp3 comes back as "Server error." with HTTP 200.
const WAV_NAME = /\.wav$/i;
const WAV_MIME = /^audio\/(x-)?wav[\s;]*$/i;

function formFile(req) {
  const files = (req.form && req.form.files) || [];
  return files.find((file) => file.field === "file") || null;
}

export function convertRequest(ctx, req) {
  if (!req.form) throw new Error("sy-asr serves multipart /v1/audio/transcriptions requests only");
  const file = formFile(req);
  if (!file) throw new Error("the request carries no audio file part named file");
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!WAV_NAME.test(name) && !WAV_MIME.test(mime)) {
    throw new Error("the Shengyun service decodes WAV only; convert the audio to WAV before uploading");
  }
  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("sy-asr answers json or text only; it has no timings for " + format);
  }
  return {
    form: {
      fields: { file_type: "upload_file", type: "asr" },
      files: [{ field: "wav_file", from: "file" }],
    },
    state: { format },
  };
}

export function convertResponse(ctx, resp) {
  const format = (ctx.state && ctx.state.format) || "json";
  let body = null;
  try {
    body = JSON.parse(resp.body);
  } catch (error) {
    // A missing form field makes the service answer with an HTML 400 page.
    return {
      error: {
        status: 502,
        message: "the Shengyun service answered " + resp.status + " without JSON; check the audio file and its fields",
        code: "sy_asr_bad_response",
      },
    };
  }
  // Business failures travel as HTTP 200 with state "Error".
  if (resp.status >= 400 || !body || body.state !== "Success") {
    const message = (body && (body.msg || body.message)) || "the Shengyun service failed with status " + resp.status;
    return { error: { status: 502, message: String(message), code: "sy_asr_failed" } };
  }
  const text = typeof body.msg === "string" ? body.msg : "";
  if (format === "text") return { body: text, contentType: "text/plain; charset=utf-8" };
  return { body: { text } };
}

// The vendor answers a transcription in one JSON body, so this route never
// streams. The compiler requires the hook because the route uses converter
// "plugin"; a client that asks for a stream gets no events.
export function convertStreamEvent() {
  return {};
}
