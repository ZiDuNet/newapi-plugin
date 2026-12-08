// New API provider plugin (Task Plugin API v1): speech synthesis and voice
// cloning on the TalentedSoft Shengyun demo service.
//
// Two client endpoints, both under the native audio paths the host registers:
//   POST /v1/audio/speech        JSON body, fixed voice, GET upstream
//   POST /v1/audio/translations  multipart upload, reference voice, two hops
//                                (upload the reference, then clone-synthesise)
//
// Voice cloning is a two-call vendor flow: /ajax/voice_clone/upload takes the
// reference WAV and answers a server-side path, /ajax/voice_clone takes that
// path plus the text and answers WAV. The second call is issued as a `next`
// request from convertResponse, so one client request stays one billing unit.

export const meta = {
  apiVersion: 1,
  key: "zidunet_sy-tts",
  name: { en: "Shengyun Text to Speech", zh: "声云语音合成" },
  description: {
    en: "17 built-in voices, language shortcuts and voice cloning, as WAV.",
    zh: "接入声云 17 个内置音色、语言快捷选择与声音克隆，返回 WAV 音频。",
  },
  version: "1.2.0",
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
    {
      incoming_path: "/v1/audio/translations",
      upstream_path: "/ajax/voice_clone/upload",
      converter: "plugin",
      models: ["sy-tts"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
  ],
};

// The vendor names language and speaker by number and publishes no list; this
// table is the demo centre's own R0 array (assets/index-*.js), plus the alias
// names this plugin has always accepted. `voice` takes an alias or the raw
// "lanid-spkid" pair, so a voice added upstream works without a new release.
const VOICES = {
  xiaoying: { lan: "0", spk: "0" },
  xiaotian: { lan: "0", spk: "1" },
  xiaoguo: { lan: "0", spk: "2" },
  xiaozhi: { lan: "0", spk: "3" },
  xiaoman: { lan: "0", spk: "4" },
  xiaoya: { lan: "0", spk: "5" },
  xiaotong: { lan: "0", spk: "6" },
  "nan-xm-f": { lan: "3", spk: "10" },
  "nan-xm-m": { lan: "3", spk: "11" },
  "nan-xm-k": { lan: "3", spk: "12" },
  "nan-jj-f": { lan: "1", spk: "0" },
  "nan-jj-m": { lan: "1", spk: "1" },
  "nan-zz": { lan: "7", spk: "70" },
  "nan-tw": { lan: "4", spk: "0" },
  "zh-tw": { lan: "2", spk: "0" },
  "en-us": { lan: "5", spk: "0" },
  "en-gb": { lan: "6", spk: "0" },
};
const DEFAULT_VOICE = "xiaoying";

// `language` picks the default voice of a language group when `voice` is absent,
// so a caller can ask for "English" without knowing a voice name.
const LANGUAGE_DEFAULT = {
  zh: "xiaoying",
  mandarin: "xiaoying",
  "普通话": "xiaoying",
  "中文": "xiaoying",
  "zh-tw": "zh-tw",
  "台湾普通话": "zh-tw",
  nan: "nan-xm-f",
  minnan: "nan-xm-f",
  "闽南语": "nan-xm-f",
  "nan-xm": "nan-xm-f",
  "nan-jj": "nan-jj-f",
  "nan-zz": "nan-zz",
  "nan-tw": "nan-tw",
  en: "en-us",
  english: "en-us",
  "英语": "en-us",
  "en-us": "en-us",
  "en-gb": "en-gb",
};

// The text travels in the query string, so these are byte limits, not taste:
// the vendor answers 414 once the URL outgrows its server, and it refuses
// more than 1000 characters of text per call.
const MAX_TEXT = 1000;
const MAX_URL = 7000;
const FORMATS = { wav: true, wave: true };
const SPEED = { min: 0.2, max: 5, fallback: 1 };
const VOLUME = { min: 0, max: 1.5, fallback: 1 };

const WAV_NAME = /\.wav$/i;
const WAV_MIME = /^audio\/(x-)?wav[\s;]*$/i;

function number(value, limit, label) {
  if (value === undefined || value === null || value === "") return limit.fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!isFinite(parsed) || parsed < limit.min || parsed > limit.max) {
    throw new Error(label + " must be between " + limit.min + " and " + limit.max);
  }
  return parsed;
}

function text(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error('sy-tts needs a non-empty "' + field + '" string');
  }
  const body = value.trim();
  if (Array.from(body).length > MAX_TEXT) {
    throw new Error(
      "sy-tts synthesises at most " + MAX_TEXT + " characters per call; split longer text and send it in several requests",
    );
  }
  return body;
}

// An unknown language is an error, not a silent Mandarin fallback: the caller
// asked for a language this vendor does not have.
function languageVoice(value) {
  if (value === undefined || value === null || String(value).trim() === "") return DEFAULT_VOICE;
  const name = String(value).trim().toLowerCase();
  const voice = LANGUAGE_DEFAULT[name];
  if (!voice) {
    throw new Error(
      'sy-tts has no language "' + name + '"; use zh, zh-tw, nan, nan-xm, nan-jj, nan-zz, nan-tw, en, en-us or en-gb (or pass a voice)',
    );
  }
  return voice;
}

// Accepts an alias ("en-us") or the vendor's own pair ("5-0"), and refuses
// anything else: the vendor answers a wrong spkid with the default voice and
// no error, so a silent substitution would read as a broken plugin.
function voiceOf(value) {
  const name = value === undefined || value === null || value === "" ? DEFAULT_VOICE : String(value).trim().toLowerCase();
  const alias = VOICES[name];
  if (alias) return { name: name, lan: alias.lan, spk: alias.spk };

  const pair = /^(\d{1,2})-(\d{1,3})$/.exec(name);
  if (pair) {
    const known = Object.keys(VOICES).some((key) => VOICES[key].lan === pair[1] && VOICES[key].spk === pair[2]);
    if (known) return { name: name, lan: pair[1], spk: pair[2] };
  }
  throw new Error(
    'sy-tts has no voice "' + name + '"; use one of ' + Object.keys(VOICES).join(", ") + ' or a lanid-spkid pair such as "5-0"',
  );
}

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

function audioOf(resp) {
  if (typeof resp.bodyBase64 === "string" && resp.bodyBase64.length > 0) {
    return { bodyBase64: resp.bodyBase64, contentType: "audio/wav" };
  }
  return null;
}

export function convertRequest(ctx, req) {
  if (req.form) return cloneRequest(ctx, req);

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const input = text(body.input, "input");
  const requested = body.voice === undefined || body.voice === null || body.voice === ""
    ? languageVoice(body.language)
    : body.voice;
  const voice = voiceOf(requested);

  const format = String(body.response_format || "wav").trim().toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("sy-tts returns WAV only, so response_format must be wav; convert the audio yourself for " + format);
  }

  const speed = number(body.speed, SPEED, "speed");
  const volume = number(body.volume, VOLUME, "volume");

  const query = [
    "lanid=" + encodeURIComponent(voice.lan),
    "content=" + encodeURIComponent(input),
    "spkid=" + encodeURIComponent(voice.spk),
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
    state: { voice: voice.name, format: "wav", speed: speed, volume: volume },
  };
}

// The clone endpoint takes the reference WAV as the request's `file` part and
// the text to synthesise in `prompt`, which is the field OpenAI's translation
// shape uses for text input. The plugin never sees the file bytes, so the
// reference is validated by name and MIME only.
function cloneRequest(ctx, req) {
  const files = (req.form && req.form.files) || [];
  const file = files.find((entry) => entry.field === "file") || null;
  if (!file) throw new Error('the clone endpoint needs the reference recording as a multipart part named "file"');
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!WAV_NAME.test(name) && !WAV_MIME.test(mime)) {
    throw new Error("the Shengyun clone service takes WAV reference audio only; convert the recording to WAV first");
  }

  const fields = req.form.fields || {};
  const prompt = text(fields.prompt, "prompt");
  return {
    form: {
      fields: { file_type: "upload_file" },
      files: [{ field: "wav_file", from: "file" }],
    },
    state: { mode: "clone", text: prompt, stage: "upload" },
  };
}

export function convertResponse(ctx, resp) {
  const state = (ctx && ctx.state) || {};

  if (state.mode === "clone") {
    const audio = audioOf(resp);
    if (audio) return audio;

    if (resp.status !== 200) {
      return fail(502, "the Shengyun clone service failed with status " + resp.status, "sy_tts_clone_failed");
    }

    const parsed = jsonOf(resp);
    if (!parsed) {
      // A 200 that is neither JSON nor audio: the vendor's upload handler
      // answered HTML, which happens when its own storage is unhappy.
      return fail(502, "the Shengyun clone service answered 200 without JSON or audio", "sy_tts_clone_bad_response");
    }
    if (state.stage === "upload") {
      if (Number(parsed.code) !== 0 || typeof parsed.path !== "string" || parsed.path === "") {
        return fail(502, "the reference recording was rejected: " + String(parsed.msg || "no path returned"), "sy_tts_clone_rejected");
      }
      return {
        state: { mode: "clone", text: state.text, stage: "synthesise", refPath: parsed.path },
        next: {
          path: "/ajax/voice_clone",
          method: "POST",
          form: { fields: { text: state.text, wav_file: parsed.path } },
          delayMs: 0,
        },
      };
    }
    if (Number(parsed.code) !== 0) {
      return fail(502, "the clone synthesis failed: " + String(parsed.msg || "no audio returned"), "sy_tts_clone_failed");
    }
    return fail(502, "the clone synthesis answered without audio", "sy_tts_clone_bad_response");
  }

  if (resp.status !== 200) {
    // The vendor answers its business failures with 200, so a non-200 here is
    // the web server itself: an over-long URL, a missing parameter page or 5xx.
    const parsed = jsonOf(resp);
    let detail = "";
    if (parsed && typeof parsed.msg === "string") detail = ": " + parsed.msg;
    else if (parsed && typeof parsed.message === "string") detail = ": " + parsed.message;
    return fail(502, "the Shengyun service failed with status " + resp.status + detail, "sy_tts_failed");
  }

  const audio = audioOf(resp);
  if (audio) return audio;

  const parsed = jsonOf(resp);
  if (parsed && parsed.state === "Error") {
    return fail(502, String(parsed.msg || "the Shengyun service returned no audio"), "sy_tts_failed");
  }
  return fail(502, "the Shengyun service answered 200 without audio; check the text and the voice", "sy_tts_bad_response");
}

export function convertStreamEvent() {}
