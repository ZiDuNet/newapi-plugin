// New API provider plugin (Task Plugin API v1): speech synthesis on the
// TalentedSoft Shengyun demo service. One relay route serves
// POST /v1/audio/speech by turning the JSON body into the vendor's GET query.

export const meta = {
  apiVersion: 1,
  key: "zidunet_sy-tts",
  name: { en: "Shengyun Text to Speech", zh: "声云语音合成" },
  description: {
    en: "Mandarin and English speech synthesis via the Shengyun demo service, as WAV.",
    zh: "接入声云普通话与英语语音合成，返回 WAV 音频。",
  },
  version: "1.0.0",
  // Declared even though the provider part does not require it: the host's
  // plugin options serialise an empty models list as null, and the console
  // reads .length on it.
  models: ["sy-tts"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "Any value: the upstream asks for no key",
    zh: "任意值：上游不需要密钥",
  },
  relay: [
    {
      incoming_path: "/v1/audio/speech",
      upstream_path: "/ajax/proxy_tts",
      converter: "plugin",
      models: ["sy-tts"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
  ],
};

// voice -> [lanid, spkid]. The vendor names languages and voices by number;
// these are the non-dialect pairs the demo centre offers.
const VOICES = {
  xiaoying: ["0", "0"],
  xiaotian: ["0", "1"],
  xiaoguo: ["0", "2"],
  xiaozhi: ["0", "3"],
  xiaoman: ["0", "4"],
  xiaoya: ["0", "5"],
  xiaotong: ["0", "6"],
  "zh-tw": ["2", "0"],
  "en-us": ["5", "0"],
  "en-gb": ["6", "0"],
};
const DEFAULT_VOICE = "xiaoying";

// The text travels in the query string, so these are byte limits, not taste:
// the vendor answers 414 once the URL outgrows its server, and it refuses
// more than 1000 characters of text per call.
const MAX_TEXT = 1000;
const MAX_URL = 7000;
const FORMATS = { wav: true, wave: true };
const SPEED = { min: 0.2, max: 5, fallback: 1 };
const VOLUME = { min: 0, max: 1.5, fallback: 1 };

function number(value, limit, label) {
  if (value === undefined || value === null || value === "") return limit.fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!isFinite(parsed) || parsed < limit.min || parsed > limit.max) {
    throw new Error(label + " must be between " + limit.min + " and " + limit.max);
  }
  return parsed;
}

function text(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error('sy-tts needs a non-empty "input" string');
  }
  const body = value.trim();
  if (Array.from(body).length > MAX_TEXT) {
    throw new Error(
      "sy-tts synthesises at most " + MAX_TEXT + " characters per call; split longer text and send it in several requests",
    );
  }
  return body;
}

export function convertRequest(ctx, req) {
  if (req.form) throw new Error("sy-tts serves JSON /v1/audio/speech requests only");
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const input = text(body.input);

  const name = body.voice === undefined || body.voice === null || body.voice === "" ? DEFAULT_VOICE : String(body.voice).trim().toLowerCase();
  const pair = VOICES[name];
  if (!pair) {
    throw new Error('sy-tts has no voice "' + name + '"; use one of ' + Object.keys(VOICES).join(", "));
  }

  const format = String(body.response_format || "wav").trim().toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("sy-tts returns WAV only, so response_format must be wav; convert the audio yourself for " + format);
  }

  const speed = number(body.speed, SPEED, "speed");
  const volume = number(body.volume, VOLUME, "volume");

  const query = [
    "lanid=" + encodeURIComponent(pair[0]),
    "content=" + encodeURIComponent(input),
    "spkid=" + encodeURIComponent(pair[1]),
    "speed=" + encodeURIComponent(String(speed)),
    "volume=" + encodeURIComponent(String(volume)),
  ].join("&");
  const path = "/ajax/proxy_tts?" + query;
  if (path.length > MAX_URL) {
    throw new Error(
      "the encoded text makes the request URL " + path.length + " characters, past the " + MAX_URL + " the vendor accepts; send shorter text (about 700 Chinese characters)",
    );
  }

  return {
    path: path,
    method: "GET",
    state: { voice: name, format: "wav", speed: speed, volume: volume },
  };
}

function fail(status, message, code) {
  return { error: { status: status, message: message, code: code } };
}

export function convertResponse(ctx, resp) {
  if (resp.status !== 200) {
    // The vendor answers its business failures with 200, so a non-200 here is
    // the web server itself: an over-long URL, a missing parameter page or 5xx.
    const body = typeof resp.body === "string" ? resp.body.trim() : "";
    let detail = "";
    if (body && body.charAt(0) === "{") {
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed.msg === "string") detail = ": " + parsed.msg;
        else if (parsed && typeof parsed.message === "string") detail = ": " + parsed.message;
      } catch (err) {
        detail = "";
      }
    }
    return fail(502, "the Shengyun service failed with status " + resp.status + detail, "sy_tts_failed");
  }

  if (typeof resp.bodyBase64 === "string" && resp.bodyBase64.length > 0) {
    return { bodyBase64: resp.bodyBase64, contentType: "audio/wav" };
  }

  const body = typeof resp.body === "string" ? resp.body.trim() : "";
  if (body.charAt(0) === "{") {
    try {
      const parsed = JSON.parse(body);
      if (parsed && parsed.state === "Error") {
        return fail(502, String(parsed.msg || "the Shengyun service returned no audio"), "sy_tts_failed");
      }
    } catch (err) {
      // fall through to the generic message
    }
  }
  return fail(502, "the Shengyun service answered 200 without audio; check the text and the voice", "sy_tts_bad_response");
}

export function convertStreamEvent() {}
