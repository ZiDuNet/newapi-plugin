// New API provider plugin (Task Plugin API v1): the whole Shengyun demo
// service behind one channel, one model per capability.
//
//   sy-tts               POST /v1/audio/speech        fixed voice synthesis
//   sy-tts-clone         POST /v1/audio/translations  reference-audio cloning
//   sy-asr               POST /v1/audio/transcriptions  Mandarin / Southern Min
//   sy-asr-zh-en-yue     POST /v1/audio/transcriptions  Mandarin / English / Cantonese
//   sy-asr-multilingual  POST /v1/audio/transcriptions  119 languages, auto detect
//   sy-transcribe        POST /v1/audio/transcriptions  audio and video with timings
//
// The host registers only the OpenAI audio paths, so the API surface is carved
// by model, not by URL: several routes share /v1/audio/transcriptions and each
// route claims its own exact model name.

export const meta = {
  apiVersion: 1,
  key: "zidunet_shengyun",
  name: "声云语音平台",
  baseUrl: "https://talented.sinicloud.com",
  description: {
    en: "Synthesis, cloning, denoise, recognition, transcription, summary.",
    zh: "一个渠道接入合成、克隆、降噪、119 语种识别、音视频转写（同步或两段式）与摘要。",
  },
  version: "1.6.1",
  models: [
    "sy-tts",
    "sy-tts-clone",
    "sy-asr",
    "sy-asr-zh-en-yue",
    "sy-asr-multilingual",
    "sy-transcribe",
    "sy-summary",
    "sy-denoise",
    "sy-transcribe-submit",
    "sy-transcribe-result",
  ],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "Any value: the upstream asks for no key",
    zh: "任意值：上游不需要密钥",
  },
  channelConfig: {
    type: "object",
    properties: {
      default_voice: {
        type: "string",
        title: { en: "Default voice", zh: "默认音色" },
        description: {
          en: "Voice used when the request names an OpenAI voice (alloy, nova …) or no voice at all",
          zh: "请求用 alloy、nova 这类 OpenAI 音色名，或干脆没给音色时使用的音色",
        },
        default: "xiaoying",
      },
      accept_any_format: {
        type: "boolean",
        title: { en: "Answer WAV whatever response_format says", zh: "不论 response_format 都回 WAV" },
        description: {
          en: "On: a client asking for mp3 receives WAV with the right content type instead of an error; off: the request is refused with a hint",
          zh: "开：客户端要 mp3 也照样返回 WAV（content type 正确），不报错；关：直接拒绝并提示",
        },
        default: false,
      },
    },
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
      models: ["sy-tts-clone"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/translations",
      upstream_path: "/ajax/denoise",
      converter: "plugin",
      models: ["sy-denoise"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/ajax/wechat/dotcasr_proxy",
      converter: "plugin",
      models: ["sy-asr"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/ajax/asrfile",
      converter: "plugin",
      models: ["sy-asr-zh-en-yue"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/multilingual_asr/api/recognize",
      converter: "plugin",
      models: ["sy-asr-multilingual"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/audio/transcriptions",
      upstream_path: "/ajax/video_transcription",
      converter: "plugin",
      models: ["sy-transcribe", "sy-transcribe-submit"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/chat/completions",
      upstream_path: "/ajax/generate_video_summary",
      converter: "plugin",
      models: ["sy-summary"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
    {
      incoming_path: "/v1/chat/completions",
      upstream_path: "/ajax/check_transcription_result",
      converter: "plugin",
      models: ["sy-transcribe-result"],
      auth: { type: "none" },
      pass_through_body_enabled: false,
    },
  ],
};

// ---------------------------------------------------------------------------
// Synthesis tables
// ---------------------------------------------------------------------------

// The vendor names language and speaker by number and publishes no list; this
// table is the demo centre's own R0 array, plus the alias names this family of
// plugins has always accepted.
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

// `language` picks the default voice of a group when `voice` is absent.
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

const MAX_TEXT = 1000;
// 上游是 nginx 默认 8k 头限制：8187 字符的 URL 通过，9087 起 414
const MAX_URL = 8192;
const TTS_FORMATS = { wav: true, wave: true };
const SPEED = { min: 0.2, max: 5, fallback: 1 };
const VOLUME = { min: 0, max: 1.5, fallback: 1 };

// ---------------------------------------------------------------------------
// Recognition tables
// ---------------------------------------------------------------------------

// The demo centre's own front-end table (assets/index-*.js, the sn array):
// 100 standard languages plus 19 Chinese dialects. The id is what
// /multilingual_asr/api/recognize takes.
const LANGUAGES = {
  "0": "Chinese 汉语",
  "1": "English 英语",
  "2": "Japanese 日语",
  "3": "Korean 韩语",
  "4": "Cantonese 粤语",
  "5": "Russian 俄语",
  "6": "Arabic 阿拉伯语",
  "7": "Spanish 西班牙语",
  "8": "Italian 意大利语",
  "9": "Vietnamese 越南语",
  "10": "French 法语",
  "11": "German 德语",
  "12": "Portuguese 葡萄牙语",
  "13": "Turkish 土耳其语",
  "14": "Polish 波兰语",
  "15": "Catalan 加泰罗尼亚语",
  "16": "Dutch 荷兰语",
  "17": "Swedish 瑞典语",
  "18": "Indonesian 印尼语",
  "19": "Hindi 印地语",
  "20": "Finnish 芬兰语",
  "21": "Hebrew 希伯来语",
  "22": "Ukrainian 乌克兰语",
  "23": "Greek 希腊语",
  "24": "Malay 马来语",
  "25": "Czech 捷克语",
  "26": "Romanian 罗马尼亚语",
  "27": "Danish 丹麦语",
  "28": "Hungarian 匈牙利语",
  "29": "Tamil 泰米尔语",
  "30": "Norwegian 挪威语",
  "31": "Thai 泰语",
  "32": "Urdu 乌尔都语",
  "33": "Croatian 克罗地亚语",
  "34": "Bulgarian 保加利亚语",
  "35": "Lithuanian 立陶宛语",
  "36": "Latin 拉丁语",
  "37": "Maori 毛利语",
  "38": "Malayalam 马拉雅拉姆语",
  "39": "Welsh 威尔士语",
  "40": "Slovak 斯洛伐克语",
  "41": "Telugu 泰卢固语",
  "42": "Persian 波斯语",
  "43": "Latvian 拉脱维亚语",
  "44": "Bengali 孟加拉语",
  "45": "Serbian 塞尔维亚语",
  "46": "Azerbaijani 阿塞拜疆语",
  "47": "Slovenian 斯洛文尼亚语",
  "48": "Kannada 卡纳达语",
  "49": "Estonian 爱沙尼亚语",
  "50": "Macedonian 马其顿语",
  "51": "Breton 布列塔尼语",
  "52": "Basque 巴斯克语",
  "53": "Icelandic 冰岛语",
  "54": "Armenian 亚美尼亚语",
  "55": "Nepali 尼泊尔语",
  "56": "Mongolian 蒙古语",
  "57": "Bosnian 波斯尼亚语",
  "58": "Kazakh 哈萨克语",
  "59": "Albanian 阿尔巴尼亚语",
  "60": "Swahili 斯瓦希里语",
  "61": "Galician 加利西亚语",
  "62": "Marathi 马拉地语",
  "63": "Punjabi 旁遮普语",
  "64": "Sinhala 僧伽罗语",
  "65": "Khmer 高棉语",
  "66": "Shona 绍纳语",
  "67": "Yoruba 约鲁巴语",
  "68": "Somali 索马里语",
  "69": "Afrikaans 南非荷兰语",
  "70": "Occitan 奥克语",
  "71": "Georgian 格鲁吉亚语",
  "72": "Belarusian 白俄罗斯语",
  "73": "Tajik 塔吉克语",
  "74": "Sindhi 信德语",
  "75": "Gujarati 古吉拉特语",
  "76": "Amharic 阿姆哈拉语",
  "77": "Yiddish 意第绪语",
  "78": "Lao 老挝语",
  "79": "Uzbek 乌兹别克语",
  "80": "Faroese 法罗语",
  "81": "Haitian Creole 海地克里奥尔语",
  "82": "Pashto 普什图语",
  "83": "Turkmen 土库曼语",
  "84": "Nynorsk 新挪威语",
  "85": "Maltese 马耳他语",
  "86": "Sanskrit 梵语",
  "87": "Luxembourgish 卢森堡语",
  "88": "Myanmar 缅甸语",
  "89": "Tibetan 藏语",
  "90": "Tagalog 他加禄语",
  "91": "Malagasy 马达加斯加语",
  "92": "Assamese 阿萨姆语",
  "93": "Tatar 鞑靼语",
  "94": "Hawaiian 夏威夷语",
  "95": "Lingala 林加拉语",
  "96": "Hausa 豪萨语",
  "97": "Bashkir 巴什基尔语",
  "98": "Javanese 爪哇语",
  "99": "Sundanese 巽他语",
  "102": "四川话",
  "103": "湖北话",
  "104": "山西话",
  "106": "陕西话",
  "108": "天津话",
  "109": "甘肃话",
  "111": "云南话",
  "114": "宁夏话",
  "115": "湖南话",
  "116": "山东话",
  "119": "上海话",
  "121": "安徽话",
  "122": "河北话",
  "123": "广东话",
  "124": "辽宁话",
  "125": "福建话",
  "126": "温州话",
  "127": "吴语",
  "128": "客家话",
};

const LANGUAGE_ALIASES = {
  zh: "0", "zh-cn": "0", chinese: "0", mandarin: "0", "中文": "0", "汉语": "0", "普通话": "0",
  en: "1", english: "1", "英文": "1", "英语": "1",
  ja: "2", japanese: "2", "日文": "2", "日语": "2",
  ko: "3", korean: "3", "韩文": "3", "韩语": "3",
  yue: "4", cantonese: "4", "粤语": "4", "广东话": "4",
  ru: "5", ar: "6", es: "7", it: "8", vi: "9", fr: "10", de: "11", pt: "12", th: "31", id: "18", ms: "24", hi: "19",
};

const ONESHOT = {
  putonghua: "putonghua", mandarin: "putonghua", zh: "putonghua", "普通话": "putonghua", "中文": "putonghua",
  minnanyu: "minnanyu", minnan: "minnanyu", "闽南语": "minnanyu", "闽南": "minnanyu", nan: "minnanyu",
};

const ZH_EN_YUE = {
  zh: "asr", "zh-cn": "asr", mandarin: "asr", chinese: "asr", "中文": "asr", "普通话": "asr",
  en: "mn-asr", english: "mn-asr", "英文": "mn-asr", "英语": "mn-asr",
  yue: "sex-asr", cantonese: "sex-asr", "粤语": "sex-asr", "广东话": "sex-asr",
};

const ASR_FORMATS = { json: true, text: true };
const RECOGNIZE_PATH = "/multilingual_asr/api/recognize";
const DETECT_PATH = "/multilingual_asr/api/detect_language";

// ---------------------------------------------------------------------------
// Transcription constants
// ---------------------------------------------------------------------------

const TRANSCRIBE_FORMATS = { json: true, text: true, verbose_json: true, srt: true, vtt: true };
const SUBMIT_PATH = "/ajax/video_transcription";
const POLL_PATH = "/ajax/check_transcription_result";
// Most jobs finish under a second, so the first poll goes out early; a stuck
// job fails after 28 polls (the host allows 32 `next` requests).
const FIRST_POLL_DELAY_MS = 1500;
const POLL_DELAY_MS = 6000;
const MAX_POLLS = 28;

// The vendor transcodes by container, not by MIME, but it silently produces an
// empty transcript for anything it cannot decode.
const MEDIA_NAME = /\.(wav|mp3|m4a|aac|flac|ogg|opus|webm|mp4|mov|mkv|avi|m4v|3gp|amr)$/i;
const MEDIA_MIME = /^(audio|video)\/[\w.+-]+$/i;
// The recognition endpoints decode WAV only: mp3 comes back as "Server error."
// with HTTP 200, so refuse it before spending a call.
const WAV_NAME = /\.wav$/i;
const WAV_MIME = /^audio\/(x-)?wav[\s;]*$/i;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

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

function filePart(req, field) {
  const files = (req.form && req.form.files) || [];
  return files.find((entry) => entry.field === field) || null;
}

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
    throw new Error('the request needs a non-empty "' + field + '" string');
  }
  const body = value.trim();
  if (Array.from(body).length > MAX_TEXT) {
    throw new Error(
      "synthesis reads at most " + MAX_TEXT + " characters per call; split longer text and send it in several requests",
    );
  }
  return body;
}

// An alias ("en-us"), or the vendor's own pair ("5-0"); anything else fails:
// the vendor answers a wrong spkid with the default voice and no error.
// OpenAI 客户端的音色名，在这里没有对应，落到渠道设置的默认音色
const OPENAI_VOICES = {
  alloy: true, echo: true, fable: true, onyx: true, nova: true, shimmer: true,
  ash: true, ballad: true, coral: true, sage: true, verse: true, marin: true, cedar: true,
};

function defaultVoice(config) {
  const chosen = String((config && config.default_voice) || "").trim() || DEFAULT_VOICE;
  return VOICES[chosen.toLowerCase()] ? chosen.toLowerCase() : DEFAULT_VOICE;
}

function voiceOf(value, config) {
  let name = value === undefined || value === null || value === "" ? defaultVoice(config) : String(value).trim().toLowerCase();
  if (!VOICES[name] && OPENAI_VOICES[name]) name = defaultVoice(config);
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

// id, alias or name ("Chinese 汉语", "四川话"); unknown values are refused so a
// typo never turns into an English transcription of Chinese audio.
function languageId(value) {
  const raw = String(value).trim();
  if (raw === "") {
    throw new Error("sy-asr-multilingual needs a language id from the table, or auto to detect it");
  }
  if (LANGUAGES[raw]) return raw;
  const alias = LANGUAGE_ALIASES[raw.toLowerCase()];
  if (alias) return alias;
  const exact = Object.keys(LANGUAGES).find((id) => LANGUAGES[id] === raw);
  if (exact) return exact;
  const loose = Object.keys(LANGUAGES).find((id) => LANGUAGES[id].toLowerCase().indexOf(raw.toLowerCase()) === 0);
  if (loose) return loose;
  throw new Error('sy-asr-multilingual has no language "' + raw + '"; pass its id from the table, e.g. "0" for Chinese, or auto');
}

// ---------------------------------------------------------------------------
// convertRequest
// ---------------------------------------------------------------------------

export function convertRequest(ctx, req) {
  const model = String(req.model || "");
  if (model === "sy-tts") return ttsRequest(ctx, req);
  if (model === "sy-tts-clone") return cloneRequest(ctx, req);
  if (model === "sy-asr" || model === "sy-asr-zh-en-yue" || model === "sy-asr-multilingual") return asrRequest(ctx, req, model);
  if (model === "sy-transcribe") return transcribeRequest(ctx, req);
  if (model === "sy-summary") return summaryRequest(ctx, req);
  if (model === "sy-denoise") return denoiseRequest(ctx, req);
  if (model === "sy-transcribe-submit") return transcribeSubmitRequest(ctx, req);
  if (model === "sy-transcribe-result") return transcribeResultRequest(ctx, req);
  throw new Error('Shengyun Voice Platform serves "sy-tts", "sy-tts-clone", "sy-asr", "sy-asr-zh-en-yue", "sy-asr-multilingual" and "sy-transcribe", not "' + model + '"');
}

function ttsRequest(ctx, req) {
  if (req.form) throw new Error('sy-tts takes a JSON body; send reference-audio cloning to "sy-tts-clone" instead');
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const input = text(body.input, "input");
  const config = (ctx && ctx.config) || {};
  const requested = body.voice === undefined || body.voice === null || body.voice === ""
    ? languageVoice(body.language)
    : body.voice;
  const voice = voiceOf(requested, config);

  const format = String(body.response_format || "wav").trim().toLowerCase();
  if (!TTS_FORMATS[format] && config.accept_any_format !== true) {
    throw new Error(
      "sy-tts returns WAV only, so response_format must be wav; " +
        "convert the audio yourself for " + format + " (ffmpeg -i in.wav out." + format + "), " +
        "or turn on \"Answer WAV whatever response_format says\" in the channel settings",
    );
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
      "the encoded text makes the request URL " + path.length + " characters, past the " + MAX_URL +
        " the vendor accepts (nginx's 8k header limit; 8187 passed, 9087 answered 414); send shorter text, about 900 Chinese characters",
    );
  }

  return {
    path: path,
    method: "GET",
    state: { mode: "tts", voice: voice.name, format: "wav", speed: speed, volume: volume },
  };
}

// The clone endpoint takes the reference WAV as the request's `file` part and
// the text to synthesise in `prompt`, the field OpenAI's translation shape uses
// for text input. The plugin never sees the file bytes.
function cloneRequest(ctx, req) {
  if (!req.form) throw new Error('sy-tts-clone takes a multipart request with the reference recording in "file"');
  const file = filePart(req, "file");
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

function asrRequest(ctx, req, model) {
  if (!req.form) throw new Error("Shengyun recognition serves multipart requests only");
  const file = filePart(req, "file");
  if (!file) throw new Error('the request carries no audio part named "file"');
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!WAV_NAME.test(name) && !WAV_MIME.test(mime)) {
    throw new Error("these Shengyun endpoints decode WAV only; convert the audio to WAV before uploading");
  }

  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").trim().toLowerCase();
  if (!ASR_FORMATS[format]) {
    throw new Error("these recognition models answer json or text only; request timings or subtitles from sy-transcribe instead");
  }

  if (model === "sy-asr") {
    const raw = String(fields.language || "putonghua").trim().toLowerCase();
    const asrType = ONESHOT[raw];
    if (!asrType) throw new Error('sy-asr takes language "putonghua" or "minnanyu", not "' + raw + '"');
    return {
      form: { fields: { asr_type: asrType }, files: [{ field: "wav_file", from: "file" }] },
      state: { mode: "asr-oneshot", language: asrType, format: format },
    };
  }

  if (model === "sy-asr-zh-en-yue") {
    const raw = String(fields.language || "zh").trim().toLowerCase();
    const type = ZH_EN_YUE[raw];
    if (!type) throw new Error('sy-asr-zh-en-yue takes language "zh", "en" or "yue", not "' + raw + '"');
    return {
      form: { fields: { file_type: "upload_file", type: type }, files: [{ field: "wav_file", from: "file" }] },
      state: { mode: "asr-zhey", language: type, format: format },
    };
  }

  const raw = String(fields.language || "").trim();
  if (raw.toLowerCase() === "auto") {
    // auto 先探测语种，再用探测到的 id 识别一次，客户端拿到的是转写而不是语种
    return {
      path: DETECT_PATH,
      form: { files: [{ field: "audio_file", from: "file" }] },
      state: { mode: "asr-detect", format: format, chain: true },
    };
  }
  const id = languageId(raw);
  return {
    path: RECOGNIZE_PATH,
    form: { fields: { language_id: id }, files: [{ field: "audio_file", from: "file" }] },
    state: { mode: "asr-recognize", language: id, format: format },
  };
}

function transcribeRequest(ctx, req) {
  if (!req.form) throw new Error("sy-transcribe serves multipart requests only");
  const file = filePart(req, "file");
  if (!file) throw new Error("the request carries no media part named file");

  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!MEDIA_NAME.test(name) && !MEDIA_MIME.test(mime)) {
    throw new Error("sy-transcribe reads audio and video files (wav, mp3, m4a, mp4, mov, webm …)");
  }

  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").trim().toLowerCase();
  if (!TRANSCRIBE_FORMATS[format]) {
    throw new Error("sy-transcribe answers json, text, verbose_json, srt or vtt; not " + format);
  }

  return {
    form: { fields: { input_type: "file" }, files: [{ field: "file", from: "file" }] },
    state: { mode: "transcribe", format: format, polls: 0 },
  };
}

// Denoise takes any audio the vendor decodes (wav, mp3, flac, m4a …), stores
// the result server-side and hands back a path, so one more GET fetches the WAV.
const DENOISE_NAME = /\.(wav|mp3|flac|m4a|aac|ogg|opus|amr)$/i;

function denoiseRequest(ctx, req) {
  if (!req.form) throw new Error("sy-denoise takes a multipart request with the audio in a part named \"file\"");
  const file = filePart(req, "file");
  if (!file) throw new Error('sy-denoise needs the audio as a multipart part named "file"');
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!DENOISE_NAME.test(name) && !/^audio\//i.test(mime)) {
    throw new Error("sy-denoise reads audio files (wav, mp3, flac, m4a, aac, ogg, opus, amr)");
  }
  return {
    path: "/ajax/denoise",
    method: "POST",
    form: { fields: { file_type: "upload_file" }, files: [{ field: "wav_file", from: "file" }] },
    state: { mode: "denoise", stage: "upload" },
  };
}

// Video summary reads a transcript and answers in one piece. The vendor takes
// minutes for long transcripts, so the client timeout must allow it.
const MAX_SUMMARY_CHARS = 20000;

function summaryRequest(ctx, req) {
  if (req.form) throw new Error("sy-summary takes a JSON OpenAI chat body, not a multipart request");
  if (req.stream) throw new Error("sy-summary answers in one piece; send stream: false and read the whole reply");
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('sy-summary takes OpenAI chat messages; put the transcript in a user message');
  }

  const parts = [];
  messages.forEach((message) => {
    if (!message || typeof message !== "object") throw new Error("each message must be an object");
    if (message.role !== "user") return;
    const content = message.content;
    if (typeof content === "string") {
      if (content.trim() !== "") parts.push(content.trim());
      return;
    }
    if (Array.isArray(content)) {
      content.forEach((part) => {
        if (part && part.type === "text" && typeof part.text === "string" && part.text.trim() !== "") parts.push(part.text.trim());
      });
      return;
    }
    throw new Error('a user message needs a string "content" or text parts');
  });

  const transcript = parts.join("\n");
  if (transcript === "") throw new Error('sy-summary needs the transcript in a user message; no user text was found');
  if (Array.from(transcript).length > MAX_SUMMARY_CHARS) {
    throw new Error("sy-summary reads at most " + MAX_SUMMARY_CHARS + " characters of transcript per call; split it");
  }

  return {
    path: "/ajax/generate_video_summary",
    method: "POST",
    body: { transcription_text: transcript },
    contentType: "application/json",
    state: { mode: "summary", chars: Array.from(transcript).length },
  };
}

// The two-phase pair: submit returns a task id at once, the client polls
// sy-transcribe-result with that id. Same vendor endpoints as sy-transcribe,
// but the client owns the wait, so no request has to hold a socket for minutes.
function transcribeSubmitRequest(ctx, req) {
  if (!req.form) throw new Error("sy-transcribe-submit serves multipart requests only");
  const file = filePart(req, "file");
  if (!file) throw new Error("the request carries no media part named file");
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!MEDIA_NAME.test(name) && !MEDIA_MIME.test(mime)) {
    throw new Error("sy-transcribe reads audio and video files (wav, mp3, m4a, mp4, mov, webm …)");
  }
  return {
    form: { fields: { input_type: "file" }, files: [{ field: "file", from: "file" }] },
    state: { mode: "transcribe-submit" },
  };
}

function transcribeResultRequest(ctx, req) {
  if (req.form) throw new Error("sy-transcribe-result takes a JSON body with task_id");
  const body = req.body && typeof req.body === "object" ? req.body : {};
  let taskId = typeof body.task_id === "string" ? body.task_id.trim() : "";
  if (taskId === "") {
    const msgs = Array.isArray(body.messages) ? body.messages : [];
    for (const m of msgs) {
      if (m && m.role === "user" && typeof m.content === "string" && m.content.trim() !== "") {
        taskId = m.content.trim();
        break;
      }
    }
  }
  if (taskId === "") throw new Error('sy-transcribe-result needs the "task_id" string returned by sy-transcribe-submit');
  // The chat body rejects a string response_format, so the format travels as
  // a plain field or as a system message: "srt" or "format=srt".
  const pickFormat = (value) => {
    if (typeof value !== "string") return "";
    let text = value.trim().toLowerCase();
    if (text.indexOf("format=") === 0) text = text.slice(7).trim();
    if (text.indexOf("format:") === 0) text = text.slice(7).trim();
    return TRANSCRIBE_FORMATS[text] ? text : "";
  };
  let format = pickFormat(body.format) || pickFormat(body.response_format);
  const messages = Array.isArray(body.messages) ? body.messages : [];
  for (const message of messages) {
    if (!message || message.role !== "system" || typeof message.content !== "string") continue;
    if (message.content.trim() === "") continue;
    const chosen = pickFormat(message.content);
    if (chosen === "") throw new Error("sy-transcribe-result answers json, text, verbose_json, srt or vtt; not " + message.content.trim().slice(0, 40));
    if (format === "") format = chosen;
  }
  if (format === "") format = "json";
  return {
    path: POLL_PATH,
    method: "POST",
    body: "task_id=" + encodeURIComponent(taskId),
    contentType: "application/x-www-form-urlencoded",
    state: { mode: "transcribe-result", format: format, taskId: taskId },
  };
}

// ---------------------------------------------------------------------------
// convertResponse
// ---------------------------------------------------------------------------

export function convertResponse(ctx, resp) {
  const state = (ctx && ctx.state) || {};
  if (state.mode === "clone") return cloneResponse(state, resp);
  if (state.mode === "transcribe") return transcribeResponse(state, resp);
  if (state.mode === "summary") return summaryResponse(state, resp);
  if (state.mode === "denoise") return denoiseResponse(state, resp);
  if (state.mode === "transcribe-submit") return transcribeSubmitResponse(resp);
  if (state.mode === "transcribe-result") return transcribeResultResponse(state, resp);
  if (state.mode === "asr-oneshot" || state.mode === "asr-zhey" || state.mode === "asr-recognize" || state.mode === "asr-detect") {
    return asrResponse(state, resp);
  }
  return ttsResponse(resp);
}

function ttsResponse(resp) {
  if (resp.status !== 200) {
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

function cloneResponse(state, resp) {
  const audio = audioOf(resp);
  if (audio) return audio;

  if (resp.status !== 200) {
    return fail(502, "the Shengyun clone service failed with status " + resp.status, "sy_tts_clone_failed");
  }

  const parsed = jsonOf(resp);
  if (!parsed) {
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

function asrResponse(state, resp) {
  if (resp.status !== 200) {
    const detail = jsonOf(resp);
    const suffix = detail && typeof detail.msg === "string" ? ": " + detail.msg : "";
    return fail(502, "the Shengyun service failed with status " + resp.status + suffix, "sy_asr_failed");
  }

  const body = jsonOf(resp);
  if (!body) {
    return fail(502, "the Shengyun service answered 200 without JSON; check the audio file and its fields", "sy_asr_bad_response");
  }

  if (state.mode === "asr-detect") {
    const info = body.detected_language_info || null;
    if (!body.success || !info) {
      return fail(502, String(body.msg || "the language detection returned no result"), "sy_asr_detect_failed");
    }
    const detected = { id: String(info.id), code: String(info.code || ""), name: String(info.name || "") };
    if (!state.chain) {
      return { body: { language: detected, confidence: Number(body.confidence_score) || 0 } };
    }
    // 探测只为了拿到 language_id；紧接着把同一份音频送去识别
    return {
      next: {
        path: RECOGNIZE_PATH,
        method: "POST",
        form: { fields: { language_id: detected.id }, files: [{ field: "audio_file", from: "file" }] },
      },
      state: { mode: "asr-recognize", format: state.format, language: detected.id, detected: detected },
    };
  }

  if (state.mode === "asr-recognize") {
    if (!body.success) {
      return fail(502, String(body.msg || "the Shengyun service rejected the clip"), "sy_asr_failed");
    }
    const transcript = typeof body.result === "string" ? body.result : "";
    if (state.format === "text") return { body: transcript, contentType: "text/plain; charset=utf-8" };
    const result = { text: transcript, language_id: String(body.language_id || state.language || "") };
    if (state.detected) result.language = state.detected;
    return { body: result };
  }

  // One-shot and zh/en/yue both answer {state:"Success", msg:"..."}.
  if (body.state !== "Success") {
    const message = typeof body.msg === "string" && body.msg.trim() !== "" ? body.msg : "the Shengyun service rejected the clip";
    return fail(502, message.slice(0, 500), "sy_asr_failed");
  }
  const transcript = typeof body.msg === "string" ? body.msg : "";
  if (state.format === "text") return { body: transcript, contentType: "text/plain; charset=utf-8" };
  return { body: { text: transcript } };
}

function poll(taskId, state, delayMs) {
  return {
    next: {
      path: POLL_PATH,
      method: "POST",
      body: "task_id=" + encodeURIComponent(taskId),
      contentType: "application/x-www-form-urlencoded",
      delayMs: delayMs,
    },
    state: state,
  };
}

// Millisecond timings to the shape each output format expects.
function seconds(ms) {
  const value = Number(ms);
  return isFinite(value) && value > 0 ? value / 1000 : 0;
}

function clock(ms, separator) {
  const total = Math.max(0, Math.round(Number(ms) || 0));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const secs = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (value, width) => String(value).padStart(width, "0");
  return pad(hours, 2) + ":" + pad(minutes, 2) + ":" + pad(secs, 2) + separator + pad(millis, 3);
}

function cues(transcription) {
  const segments = Array.isArray(transcription.segments) ? transcription.segments : [];
  const spoken = segments.filter((segment) => typeof segment.text === "string" && segment.text.trim() !== "");
  if (spoken.length > 0) return spoken;
  const whole = String(transcription.text || "").trim();
  if (whole === "") return [];
  return [{ s: transcription.s, e: transcription.e, text: whole }];
}

function subtitles(transcription, format) {
  const lines = format === "vtt" ? ["WEBVTT", ""] : [];
  const separator = format === "vtt" ? "." : ",";
  cues(transcription).forEach((cue, index) => {
    if (format === "srt") lines.push(String(index + 1));
    lines.push(clock(cue.s, separator) + " --> " + clock(cue.e, separator));
    lines.push(String(cue.text).trim());
    lines.push("");
  });
  return lines.join("\n");
}

function renderTranscript(state, transcription) {
  const format = state.format || "json";
  if (format === "text") {
    return { contentType: "text/plain", body: String(transcription.text || "") };
  }
  if (format === "srt" || format === "vtt") {
    return {
      contentType: format === "vtt" ? "text/vtt" : "application/x-subrip",
      body: subtitles(transcription, format),
    };
  }
  const segments = cues(transcription).map((cue, index) => ({
    id: index,
    start: seconds(cue.s),
    end: seconds(cue.e),
    text: String(cue.text).trim(),
  }));
  if (format === "verbose_json") {
    return {
      body: {
        task: "transcribe",
        language: "zh",
        duration: seconds(transcription.e),
        text: String(transcription.text || ""),
        segments: segments,
      },
    };
  }
  return { body: { text: String(transcription.text || "") } };
}

function transcribeResponse(state, resp) {
  if (resp.status !== 200) {
    return fail(502, "the Shengyun service failed with status " + resp.status, "sy_transcribe_failed");
  }
  const payload = jsonOf(resp);
  if (!payload) {
    return fail(
      502,
      "the Shengyun service answered 200 without JSON; check the media file and its fields",
      "sy_transcribe_bad_response",
    );
  }
  if (payload.state !== "Success" || !payload.result) {
    return fail(502, String(payload.msg || "the Shengyun service rejected the job"), "sy_transcribe_failed");
  }

  const result = payload.result;
  const polls = Number(state.polls) || 0;

  // polls is 0 only for the answer to the submit request: the vendor accepted
  // the job and handed back its id. Poll answers carry a status instead, even
  // the first one, so the two cannot be told apart by the body alone.
  if (polls === 0) {
    if (result.success === false) {
      return fail(502, String(result.message || "the Shengyun service refused the job"), "sy_transcribe_failed");
    }
    if (typeof result.task_id !== "string" || result.task_id === "") {
      return fail(502, "the Shengyun service accepted the job without a task id", "sy_transcribe_bad_response");
    }
    return poll(result.task_id, { mode: "transcribe", format: state.format, polls: 1 }, FIRST_POLL_DELAY_MS);
  }

  const status = String(result.status || "").toLowerCase();
  if (status === "completed") {
    if (!result.transcription) {
      return fail(502, "the Shengyun service reported completion without a transcript", "sy_transcribe_bad_response");
    }
    return renderTranscript(state, result.transcription);
  }
  if (status.indexOf("fail") >= 0 || status.indexOf("error") >= 0) {
    return fail(502, "the Shengyun transcription job failed: " + status, "sy_transcribe_failed");
  }

  if (polls >= MAX_POLLS) {
    return fail(
      504,
      "the Shengyun job " + String(result.task_id || "") + " is still running after " + MAX_POLLS + " polls; see the plug-in notes on long jobs",
      "sy_transcribe_timeout",
    );
  }
  if (typeof result.task_id !== "string" || result.task_id === "") {
    return fail(502, "the Shengyun service answered without a task id", "sy_transcribe_bad_response");
  }
  return poll(result.task_id, { mode: "transcribe", format: state.format, polls: polls + 1 }, POLL_DELAY_MS);
}

function summaryResponse(state, resp) {
  if (resp.status !== 200) {
    const parsed = jsonOf(resp);
    const detail = parsed && typeof parsed.msg === "string" ? ": " + parsed.msg : "";
    return fail(502, "the Shengyun service failed with status " + resp.status + detail, "sy_summary_failed");
  }
  const body = jsonOf(resp);
  if (!body) {
    return fail(502, "the Shengyun service answered 200 without JSON", "sy_summary_bad_response");
  }
  if (body.state !== "Success" || typeof body.summary !== "string" || body.summary.trim() === "") {
    return fail(502, String(body.msg || "the Shengyun service returned no summary"), "sy_summary_failed");
  }

  const summary = body.summary.trim();
  const promptTokens = Math.ceil((Number(state.chars) || 0) / 2);
  const completionTokens = Math.ceil(Array.from(summary).length / 2);
  return {
    body: {
      id: "chatcmpl-sy-summary",
      object: "chat.completion",
      model: "sy-summary",
      choices: [{ index: 0, message: { role: "assistant", content: summary }, finish_reason: "stop" }],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
    },
  };
}

function denoiseResponse(state, resp) {
  const audio = audioOf(resp);
  if (audio) return audio;

  if (resp.status !== 200) {
    return fail(502, "the Shengyun denoise service failed with status " + resp.status, "sy_denoise_failed");
  }
  const body = jsonOf(resp);
  if (!body) {
    return fail(502, "the Shengyun denoise service answered 200 without JSON or audio", "sy_denoise_bad_response");
  }
  if (body.state !== "Success" || typeof body.msg !== "string" || body.msg.trim() === "") {
    return fail(502, String(body.msg || "the Shengyun denoise service returned no file"), "sy_denoise_failed");
  }
  if (state.stage === "fetch") {
    return fail(502, "the denoised file could not be fetched", "sy_denoise_failed");
  }
  return {
    next: { path: "/ajax/denoise/wav?wavfile=" + encodeURI(body.msg.trim()), method: "GET", delayMs: 1500 },
    state: { mode: "denoise", stage: "fetch" },
  };
}

function transcribeSubmitResponse(resp) {
  if (resp.status !== 200) {
    return fail(502, "the Shengyun service failed with status " + resp.status, "sy_transcribe_failed");
  }
  const body = jsonOf(resp);
  if (!body || body.state !== "Success" || !body.result) {
    return fail(502, String((body && body.msg) || "the Shengyun service rejected the job"), "sy_transcribe_failed");
  }
  const result = body.result;
  if (result.success === false) {
    return fail(502, String(result.message || "the Shengyun service refused the job"), "sy_transcribe_failed");
  }
  if (typeof result.task_id !== "string" || result.task_id === "") {
    return fail(502, "the Shengyun service accepted the job without a task id", "sy_transcribe_bad_response");
  }
  return {
    body: {
      task_id: result.task_id,
      status: "processing",
      message: typeof result.message === "string" ? result.message : "",
      result_path: typeof result.result_path === "string" ? result.result_path : "",
      poll: { model: "sy-transcribe-result", task_id: result.task_id },
    },
  };
}

function transcribeResultResponse(state, resp) {
  if (resp.status !== 200) {
    return fail(502, "the Shengyun service failed with status " + resp.status, "sy_transcribe_failed");
  }
  const payload = jsonOf(resp);
  if (!payload || payload.state !== "Success" || !payload.result) {
    return fail(502, String((payload && payload.msg) || "the Shengyun service returned no result"), "sy_transcribe_failed");
  }
  const result = payload.result;
  const status = String(result.status || "").toLowerCase();
  if (status === "completed") {
    if (!result.transcription) {
      return fail(502, "the Shengyun service reported completion without a transcript", "sy_transcribe_bad_response");
    }
    const rendered = renderTranscript(state, result.transcription);
    const body = rendered.contentType && rendered.contentType.indexOf("json") < 0
      ? { task_id: state.taskId, status: "completed", text: String(result.transcription.text || ""), format: state.format, content: rendered.body }
      : rendered.body;
    if (rendered.contentType && rendered.contentType.indexOf("json") < 0) {
      return { body: body };
    }
    return { body: Object.assign({ task_id: state.taskId, status: "completed" }, rendered.body) };
  }
  if (status.indexOf("fail") >= 0 || status.indexOf("error") >= 0) {
    return fail(502, "the Shengyun transcription job failed: " + status, "sy_transcribe_failed");
  }
  return {
    body: {
      task_id: typeof result.task_id === "string" && result.task_id !== "" ? result.task_id : state.taskId,
      status: status === "" ? "processing" : status,
    },
  };
}

export function convertStreamEvent() {}
