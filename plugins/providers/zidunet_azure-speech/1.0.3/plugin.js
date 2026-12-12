// New API provider plugin (Task Plugin API v1): Azure AI Speech behind one
// channel, one model per direction of the audio pipeline.
//
//   azure-tts  POST /v1/audio/speech         SSML synthesis, mp3 / wav / opus / pcm
//   azure-stt  POST /v1/audio/transcriptions fast transcription, json / verbose_json / srt / vtt
//
// The two models live on different Azure hosts (tts.speech… and the region's
// api… endpoint), so both addresses are channel settings: the relay route's
// upstream_path starts with {config.tts_url} / {config.stt_url}. An absolute
// upstream_path keeps a query string, which is where the STT endpoint carries
// its api-version.

export const meta = {
  apiVersion: 1,
  key: "zidunet_azure-speech",
  name: "Azure Speech",
  baseUrl: "https://eastus.api.cognitive.microsoft.com",
  description: {
    en: "Synthesis and fast transcription on Azure AI Speech, OpenAI audio paths.",
    zh: "一个渠道接入 Azure 语音合成与快速转写，对外是 OpenAI 音频协议。",
  },
  version: "1.0.3",
  models: ["azure-tts", "azure-stt"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  website: "https://learn.microsoft.com/azure/ai-services/speech-service/",
  allowedHosts: ["eastus.tts.speech.microsoft.com", "eastus.api.cognitive.microsoft.com"],
  keyHint: {
    en: "Azure Speech subscription key (the resource's key, not a 10-minute token)",
    zh: "Azure 语音资源的订阅密钥（填资源密钥，不是 10 分钟 token）",
  },
  channelConfig: {
    type: "object",
    properties: {
      tts_url: {
        type: "string",
        format: "url",
        title: { en: "Synthesis URL", zh: "合成地址" },
        description: {
          en: "Azure Speech host for synthesis; the region is in the host name",
          zh: "合成的 Azure 主机；换区域改主机名里的 region",
        },
        default: "https://eastus.tts.speech.microsoft.com",
      },
      stt_url: {
        type: "string",
        format: "url",
        title: { en: "Transcription URL", zh: "转写地址" },
        description: {
          en: "Azure Speech host for fast transcription; the region is in the host name",
          zh: "快速转写的 Azure 主机；换区域改主机名里的 region",
        },
        default: "https://eastus.api.cognitive.microsoft.com",
      },
      default_voice: {
        type: "string",
        title: { en: "Default voice", zh: "默认音色" },
        description: {
          en: "Voice used when the request names an OpenAI voice or none at all",
          zh: "请求用 alloy、nova 这类 OpenAI 音色名，或没给音色时使用的发音人",
        },
        default: "zh-CN-XiaoxiaoNeural",
      },
      default_locale: {
        type: "string",
        title: { en: "Default locale", zh: "默认语种" },
        description: {
          en: "Locale for requests that ask for no language and for SSML xml:lang",
          zh: "请求没给语种时用的 locale，同时作为 SSML 的 xml:lang",
        },
        default: "zh-CN",
      },
    },
  },
  relay: [
    {
      incoming_path: "/v1/audio/speech",
      upstream_path: "{config.tts_url}/cognitiveservices/v1",
      converter: "plugin",
      models: ["azure-tts"],
      auth: { type: "header", name: "Ocp-Apim-Subscription-Key", value: "{api_key}" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path:
        "{config.stt_url}/speechtotext/transcriptions:transcribe?api-version=2024-11-15",
      converter: "plugin",
      models: ["azure-stt"],
      auth: { type: "header", name: "Ocp-Apim-Subscription-Key", value: "{api_key}" },
      pass_through_body_enabled: false,
    },
  ],
};

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

// Measured against eastus on 2026-12-12: 1 500 / 3 000 / 6 000 / 20 000 /
// 22 000 Chinese characters all answered 200 (66 KB of SSML included), so the
// endpoint enforces neither a 64 KB body nor the documented 10-minute output.
// What does bite is latency and size: 20 000 characters took 40 s and 37 MB.
const MAX_TEXT = 10000;
const MAX_AUDIO_BYTES = 500 * 1024 * 1024;
const SPEED = { min: 0.25, max: 4, fallback: 1 };

// response_format → Azure output format and the content type it arrives with.
const FORMATS = {
  mp3: { output: "audio-24khz-96kbitrate-mono-mp3", contentType: "audio/mpeg" },
  wav: { output: "riff-24khz-16bit-mono-pcm", contentType: "audio/wav" },
  opus: { output: "ogg-24khz-16bit-mono-opus", contentType: "audio/ogg" },
  pcm: { output: "raw-24khz-16bit-mono-pcm", contentType: "audio/pcm" },
};

// OpenAI voice names this family of plugins has always accepted, mapped to a
// Chinese neural voice so an existing OpenAI client keeps working unchanged.
const OPENAI_VOICES = {
  alloy: "zh-CN-XiaoxiaoNeural",
  echo: "zh-CN-YunxiNeural",
  fable: "zh-CN-XiaoyiNeural",
  onyx: "zh-CN-YunjianNeural",
  nova: "zh-CN-XiaoxiaoNeural",
  shimmer: "zh-CN-XiaohanNeural",
  ash: "zh-CN-YunyangNeural",
  coral: "zh-CN-XiaoxuanNeural",
  sage: "zh-CN-XiaomoNeural",
  verse: "zh-CN-YunfengNeural",
  ballad: "zh-CN-XiaoruiNeural",
  marin: "zh-CN-XiaoshuangNeural",
  cedar: "zh-CN-YunhaoNeural",
};

// ISO-639-1 and a few short forms → Azure locale. Unknown values are passed
// through when they already look like a locale (zh-CN, en-US).
const LOCALES = {
  zh: "zh-CN", "zh-cn": "zh-CN", chinese: "zh-CN", mandarin: "zh-CN", "中文": "zh-CN", "普通话": "zh-CN",
  "zh-tw": "zh-TW", "zh-hk": "zh-HK", "zh-hans": "zh-CN", "zh-hant": "zh-TW",
  yue: "zh-HK", cantonese: "zh-HK", "粤语": "zh-HK",
  en: "en-US", english: "en-US", "英语": "en-US", "en-us": "en-US", "en-gb": "en-GB",
  ja: "ja-JP", japanese: "ja-JP", "日语": "ja-JP",
  ko: "ko-KR", korean: "ko-KR", "韩语": "ko-KR",
  es: "es-ES", fr: "fr-FR", de: "de-DE", ru: "ru-RU", it: "it-IT", pt: "pt-BR",
  ar: "ar-SA", hi: "hi-IN", th: "th-TH", vi: "vi-VN", id: "id-ID", tr: "tr-TR",
  nl: "nl-NL", pl: "pl-PL", sv: "sv-SE", da: "da-DK", fi: "fi-FI", no: "nb-NO",
};
const LOCALE_SHAPE = /^[a-z]{2,3}(-[A-Za-z]{4})?-[A-Z]{2}$/;

// HD voices carry a suffix before Neural ("zh-CN-Xiaoxiao:DragonHDFlashLatestNeural"),
// so the check allows ":", "." and "-" inside the name.
const VOICE_SHAPE = /^[a-z]{2,3}-[A-Z]{2,4}-[A-Za-z0-9:._-]*Neural$/;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function fail(status, message, code) {
  return { error: { status: status, message: message, code: code } };
}

function field(fields, name) {
  const value = fields ? fields[name] : undefined;
  if (Array.isArray(value)) return value.length > 0 ? String(value[0]) : "";
  return value === undefined || value === null ? "" : String(value);
}

function filePart(req, name) {
  const files = (req.form && req.form.files) || [];
  return files.find((entry) => entry.field === name) || null;
}

function number(value, limit, label) {
  if (value === undefined || value === null || value === "") return limit.fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!isFinite(parsed) || parsed < limit.min || parsed > limit.max) {
    throw new Error(label + " must be between " + limit.min + " and " + limit.max);
  }
  return parsed;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function localeOf(value, fallback) {
  const raw = String(value === undefined || value === null ? "" : value).trim();
  if (raw === "") return fallback;
  const mapped = LOCALES[raw.toLowerCase()];
  if (mapped) return mapped;
  if (LOCALE_SHAPE.test(raw)) return raw;
  throw new Error(
    'azure-stt has no locale "' + raw + '"; pass zh-CN, en-US, ja-JP … or auto to let Azure detect it',
  );
}

function voiceOf(value, config) {
  const setting = String((config && config.default_voice) || "").trim();
  const fallback = VOICE_SHAPE.test(setting) ? setting : "zh-CN-XiaoxiaoNeural";
  const raw = String(value === undefined || value === null ? "" : value).trim();
  if (raw === "") return fallback;
  const alias = OPENAI_VOICES[raw.toLowerCase()];
  if (alias) return alias;
  if (VOICE_SHAPE.test(raw)) return raw;
  throw new Error(
    'azure-tts has no voice "' + raw + '"; pass an Azure voice name such as zh-CN-XiaoxiaoNeural, ' +
      "or an OpenAI name (alloy, echo, nova …) to use the channel's default voice",
  );
}

function jsonOf(text) {
  const body = typeof text === "string" ? text.trim() : "";
  if (body.charAt(0) !== "{") return null;
  try {
    return JSON.parse(body);
  } catch (err) {
    return null;
  }
}

function seconds(ms) {
  const value = Number(ms);
  return isFinite(value) ? Math.round(value / 100) / 10 : 0;
}

function clock(ms, separator) {
  const total = Math.max(0, Math.round(Number(ms) || 0));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const secs = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (input, width) => String(input).padStart(width, "0");
  return pad(hours, 2) + ":" + pad(minutes, 2) + ":" + pad(secs, 2) + separator + pad(millis, 3);
}

// ---------------------------------------------------------------------------
// convertRequest
// ---------------------------------------------------------------------------

export function convertRequest(ctx, req) {
  const model = String(req.model || "");
  if (model === "azure-tts") return ttsRequest(ctx, req);
  if (model === "azure-stt") return sttRequest(ctx, req);
  throw new Error(
    'Azure Speech serves "azure-tts" (speech) and "azure-stt" (transcriptions), not "' + model + '"',
  );
}

function ttsRequest(ctx, req) {
  if (req.form) {
    throw new Error("azure-tts takes a JSON body: input, voice, response_format, speed, style");
  }
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const input = typeof body.input === "string" ? body.input.trim() : "";
  if (input === "") throw new Error('the request needs a non-empty "input" string');
  if (Array.from(input).length > MAX_TEXT) {
    throw new Error(
      "azure-tts reads at most " + MAX_TEXT + " characters per call; split longer text and send it in several requests",
    );
  }

  const config = (ctx && ctx.config) || {};
  const voice = voiceOf(body.voice, config);
  // Azure refuses SSML whose xml:lang disagrees with the voice's own locale, so
  // an English or Japanese voice takes its locale from its name unless the
  // request names a language itself.
  const voiceLocale = voice.split("-").slice(0, 2).join("-");
  const locale = localeOf(body.language, voiceLocale || String(config.default_locale || "zh-CN"));

  // A Chinese text read by, say, en-US-AriaNeural comes back HTTP 200 with zero
  // bytes, which the caller would pay for and hear nothing. Refuse up front.
  const voiceSpeaksChinese = voiceLocale.toLowerCase().indexOf("zh") === 0;
  if (!voiceSpeaksChinese && /[\u3400-\u9fff]/.test(input)) {
    throw new Error(
      'azure-tts: the voice "' + voice + '" speaks ' + voiceLocale + " but the text contains Chinese; " +
        "use a zh-* voice, or translate the text first",
    );
  }

  const formatName = String(body.response_format || "mp3").trim().toLowerCase();
  const format = FORMATS[formatName];
  if (!format) {
    throw new Error(
      'azure-tts returns mp3, wav, opus or pcm; "' + formatName + '" needs a conversion after the call',
    );
  }

  const speed = number(body.speed, SPEED, "speed");
  const style = typeof body.style === "string" ? body.style.trim() : "";
  const pitch = typeof body.pitch === "string" ? body.pitch.trim() : "";
  const rate = speed === 1 ? "" : (speed > 1 ? "+" : "") + Math.round((speed - 1) * 100) + "%";

  const prosodyOpen =
    rate === "" && pitch === ""
      ? ""
      : '<prosody' + (rate === "" ? "" : ' rate="' + rate + '"') + (pitch === "" ? "" : ' pitch="' + escapeXml(pitch) + '"') + ">";
  const prosodyClose = prosodyOpen === "" ? "" : "</prosody>";
  const inner = escapeXml(input);

  const ssml =
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="' +
    locale +
    '"><voice name="' +
    voice +
    '">' +
    (style === ""
      ? prosodyOpen + inner + prosodyClose
      : '<mstts:express-as style="' + escapeXml(style) + '">' + prosodyOpen + inner + prosodyClose + "</mstts:express-as>") +
    "</voice></speak>";

  return {
    method: "POST",
    body: ssml,
    contentType: "application/ssml+xml",
    headers: { "X-Microsoft-OutputFormat": format.output },
    state: { mode: "tts", voice: voice, locale: locale, format: formatName, characters: Array.from(input).length },
  };
}

function sttRequest(ctx, req) {
  if (!req.form) {
    throw new Error('azure-stt takes a multipart request with the recording in "file"');
  }
  const file = filePart(req, "file");
  if (!file) throw new Error('the transcription endpoint needs the recording as a multipart part named "file"');
  if (typeof file.size === "number" && file.size > MAX_AUDIO_BYTES) {
    throw new Error(
      "Azure fast transcription reads files under 500 MB; this one is " + Math.round(file.size / 1048576) + " MB",
    );
  }

  const fields = req.form.fields || {};
  const raw = field(fields, "language");
  const config = (ctx && ctx.config) || {};
  const auto = raw === "" || raw.toLowerCase() === "auto";

  const definition = { profanityFilterMode: "None" };
  if (!auto) definition.locales = [localeOf(raw, String(config.default_locale || "zh-CN"))];
  if (field(fields, "diarization") === "true" || field(fields, "speaker_labels") === "true") {
    definition.diarization = { enabled: true, maxSpeakers: 8 };
  }
  // api-version 2024-11-15 rejects phraseList (400 Invalid JSON format) and
  // takes the same phrases under "biasing".
  const prompt = field(fields, "prompt");
  if (prompt !== "") definition.biasing = { phrases: [prompt] };

  const format = String(field(fields, "response_format") || "json").trim().toLowerCase();
  if (format !== "json" && format !== "text" && format !== "verbose_json" && format !== "srt" && format !== "vtt") {
    throw new Error(
      'azure-stt answers json, text, verbose_json, srt or vtt, not "' + format + '"',
    );
  }

  return {
    form: {
      fields: { definition: JSON.stringify(definition) },
      files: [{ field: "audio", from: "file", contentType: file.contentType || undefined }],
    },
    state: { mode: "stt", format: format, language: auto ? "auto" : definition.locales[0] },
  };
}

// ---------------------------------------------------------------------------
// convertResponse
// ---------------------------------------------------------------------------

export function convertResponse(ctx, resp) {
  if (resp.status < 200 || resp.status >= 300) return vendorError(resp);
  const state = (ctx && ctx.state) || {};
  if (state.mode === "stt") return sttResponse(state, resp);
  return ttsResponse(state, resp);
}

function vendorError(resp) {
  const parsed = jsonOf(resp.body);
  const detail =
    (parsed && parsed.error && (parsed.error.message || parsed.error.code)) ||
    (parsed && (parsed.message || parsed.code)) ||
    "";
  const message = String(detail || "").trim();
  if (resp.status === 401 || resp.status === 403) {
    return fail(resp.status, "Azure rejected the subscription key: " + (message || "check the key and its region"), "azure_unauthorized");
  }
  if (resp.status === 429) {
    return fail(429, "Azure Speech is rate limiting this resource: " + (message || "retry later"), "azure_rate_limited");
  }
  return fail(502, "Azure Speech answered " + resp.status + (message === "" ? "" : ": " + message), "azure_upstream_error");
}

// Azure labels its own output oddly (riff → audio/x-wav, raw → audio/basic), so
// the content type comes from response_format, not from the upstream header.
function ttsResponse(state, resp) {
  if (typeof resp.bodyBase64 !== "string" || resp.bodyBase64.length === 0) {
    return fail(502, "Azure Speech returned an empty audio body (a voice that does not match the text language does this)", "azure_empty_audio");
  }
  const chosen = FORMATS[String(state.format || "mp3")] || FORMATS.mp3;
  return { bodyBase64: resp.bodyBase64, contentType: chosen.contentType };
}

function phrasesOf(parsed) {
  const phrases = (parsed && parsed.phrases) || [];
  return phrases
    .map((entry) => ({
      start: Number(entry.offsetMilliseconds) || 0,
      duration: Number(entry.durationMilliseconds) || 0,
      text: String(entry.text || "").trim(),
      speaker: entry.speaker === undefined || entry.speaker === null ? null : Number(entry.speaker),
    }))
    .filter((entry) => entry.text !== "");
}

function sttResponse(state, resp) {
  const parsed = jsonOf(resp.body);
  if (!parsed) {
    return fail(502, "Azure fast transcription answered something that is not JSON", "azure_bad_body");
  }
  const phrases = phrasesOf(parsed);
  const combined = Array.isArray(parsed.combinedPhrases) ? parsed.combinedPhrases : [];
  const text = (combined.length > 0 ? combined.map((entry) => String(entry.text || "")).join(" ") : phrases.map((entry) => entry.text).join(" "))
    .replace(/\s+/g, " ")
    .trim();
  const duration = seconds(parsed.durationMilliseconds);
  const detected = parsed.locale || (Array.isArray(parsed.phrases) && parsed.phrases[0] && parsed.phrases[0].locale) || "";
  const language = String(detected || state.language || "");

  if (state.format === "text") {
    return { body: text, contentType: "text/plain; charset=utf-8" };
  }
  if (state.format === "srt" || state.format === "vtt") {
    const lines = phrases.map((entry, index) => {
      const body = state.format === "srt"
        ? clock(entry.start, ",") + " --> " + clock(entry.start + entry.duration, ",")
        : clock(entry.start, ".") + " --> " + clock(entry.start + entry.duration, ".");
      return (state.format === "srt" ? String(index + 1) + "\n" : "") + body + "\n" + entry.text;
    });
    const head = state.format === "vtt" ? "WEBVTT\n\n" : "";
    return { body: head + lines.join("\n\n") + (lines.length > 0 ? "\n" : ""), contentType: "text/plain; charset=utf-8" };
  }
  if (state.format === "verbose_json") {
    return {
      body: {
        task: "transcribe",
        language: language,
        duration: duration,
        text: text,
        segments: phrases.map((entry, index) =>
          Object.assign(
            { id: index, start: seconds(entry.start), end: seconds(entry.start + entry.duration), text: entry.text },
            entry.speaker === null ? {} : { speaker: entry.speaker },
          ),
        ),
      },
      contentType: "application/json",
    };
  }
  return { body: { text: text }, contentType: "application/json" };
}

export function convertStreamEvent() {}
