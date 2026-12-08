// New API provider plugin (Task Plugin API v1): speech recognition on the
// TalentedSoft Shengyun demo service, three models on one client endpoint.
//
//   sy-asr                Mandarin and Southern Min short clips  -> /ajax/wechat/dotcasr_proxy
//   sy-asr-zh-en-yue      Mandarin, English, Cantonese           -> /ajax/asrfile
//   sy-asr-multilingual   119 languages and 19 Chinese dialects  -> /multilingual_asr/api/recognize
//                          (language=auto) language only         -> /multilingual_asr/api/detect_language
//
// All three take the audio as the multipart part `file` and answer JSON.

export const meta = {
  apiVersion: 1,
  key: "zidunet_sy-asr",
  name: { en: "Shengyun Speech to Text", zh: "声云语音识别" },
  description: {
    en: "Short speech to text: Mandarin, Southern Min, English, Cantonese, 119 languages.",
    zh: "接入声云短音频识别：普通话、闽南语、中英粤，以及 119 种语言。",
  },
  version: "1.0.3",
  models: ["sy-asr", "sy-asr-zh-en-yue", "sy-asr-multilingual"],
  author: { name: "ZiDuNet", url: "https://github.com/ZiDuNet" },
  keyHint: {
    en: "Any value: the upstream asks for no key",
    zh: "任意值：上游不需要密钥",
  },
  relay: [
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
  ],
};

// The demo centre publishes no language list: these ids are its own front-end
// table (assets/index-*.js, the sn array), 100 standard languages plus 19
// Chinese dialects. The id is what /multilingual_asr/api/recognize takes.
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

// One-shot recognition (sy-asr): the vendor keys the model by asr_type.
const ONESHOT = {
  putonghua: "putonghua", mandarin: "putonghua", zh: "putonghua", "普通话": "putonghua", "中文": "putonghua",
  minnanyu: "minnanyu", minnan: "minnanyu", "闽南语": "minnanyu", "闽南": "minnanyu", nan: "minnanyu",
};

// Mandarin / English / Cantonese (sy-asr-zh-en-yue): the vendor keys the model by type.
const ZH_EN_YUE = {
  zh: "asr", "zh-cn": "asr", mandarin: "asr", chinese: "asr", "中文": "asr", "普通话": "asr",
  en: "mn-asr", english: "mn-asr", "英文": "mn-asr", "英语": "mn-asr",
  yue: "sex-asr", cantonese: "sex-asr", "粤语": "sex-asr", "广东话": "sex-asr",
};

const RECOGNIZE_PATH = "/multilingual_asr/api/recognize";
const DETECT_PATH = "/multilingual_asr/api/detect_language";

// The vendor decodes WAV for these three endpoints; anything else comes back as
// "Server error." with HTTP 200, so refuse it before spending a call.
const WAV_NAME = /\.wav$/i;
const WAV_MIME = /^audio\/(x-)?wav[\s;]*$/i;
const FORMATS = { json: true, text: true };

function filePart(req) {
  const files = (req.form && req.form.files) || [];
  return files.find((entry) => entry.field === "file") || null;
}

function fail(status, message, code) {
  return { error: { status: status, message: message, code: code } };
}

function json(resp) {
  const body = typeof resp.body === "string" ? resp.body.trim() : "";
  if (body.charAt(0) !== "{") return null;
  try {
    return JSON.parse(body);
  } catch (err) {
    return null;
  }
}

// id, alias or name ("Chinese 汉语", "四川话"); unknown values are refused so a
// typo never turns into an English transcription of Chinese audio.
function languageId(value) {
  const raw = String(value).trim();
  if (raw === "") throw new Error("sy-asr-multilingual needs a language id; use one of the ids in the plug-in README, or auto to detect it");
  if (LANGUAGES[raw]) return raw;
  const alias = LANGUAGE_ALIASES[raw.toLowerCase()];
  if (alias) return alias;
  const exact = Object.keys(LANGUAGES).find((id) => LANGUAGES[id] === raw);
  if (exact) return exact;
  const loose = Object.keys(LANGUAGES).find((id) => LANGUAGES[id].toLowerCase().indexOf(raw.toLowerCase()) === 0);
  if (loose) return loose;
  throw new Error('sy-asr-multilingual has no language "' + raw + '"; pass its id from the table, e.g. "0" for Chinese, or auto');
}

export function convertRequest(ctx, req) {
  if (!req.form) throw new Error("Shengyun recognition serves multipart /v1/audio/transcriptions requests only");
  const file = filePart(req);
  if (!file) throw new Error('the request carries no audio part named "file"');
  const name = String(file.filename || "");
  const mime = String(file.contentType || "");
  if (!WAV_NAME.test(name) && !WAV_MIME.test(mime)) {
    throw new Error("these Shengyun endpoints decode WAV only; convert the audio to WAV before uploading");
  }

  const fields = req.form.fields || {};
  const format = String(fields.response_format || "json").trim().toLowerCase();
  if (!FORMATS[format]) {
    throw new Error("sy-asr answers json or text only; request timings or subtitles from sy-transcribe instead");
  }

  const model = String(req.model || "");
  if (model === "sy-asr") {
    const raw = String(fields.language || "putonghua").trim().toLowerCase();
    const asrType = ONESHOT[raw];
    if (!asrType) {
      throw new Error('sy-asr takes language "putonghua" or "minnanyu", not "' + raw + '"');
    }
    return {
      form: { fields: { asr_type: asrType }, files: [{ field: "wav_file", from: "file" }] },
      state: { mode: "oneshot", language: asrType, format: format },
    };
  }

  if (model === "sy-asr-zh-en-yue") {
    const raw = String(fields.language || "zh").trim().toLowerCase();
    const type = ZH_EN_YUE[raw];
    if (!type) {
      throw new Error('sy-asr-zh-en-yue takes language "zh", "en" or "yue", not "' + raw + '"');
    }
    return {
      form: { fields: { file_type: "upload_file", type: type }, files: [{ field: "wav_file", from: "file" }] },
      state: { mode: "zhey", language: type, format: format },
    };
  }

  const raw = String(fields.language || "").trim();
  if (raw.toLowerCase() === "auto") {
    return {
      path: DETECT_PATH,
      form: { files: [{ field: "audio_file", from: "file" }] },
      state: { mode: "multilingual-detect", format: format },
    };
  }
  const id = languageId(raw);
  return {
    path: RECOGNIZE_PATH,
    form: { fields: { language_id: id }, files: [{ field: "audio_file", from: "file" }] },
    state: { mode: "multilingual-recognize", language: id, format: format },
  };
}

export function convertResponse(ctx, resp) {
  const state = (ctx && ctx.state) || {};
  if (resp.status !== 200) {
    const detail = json(resp);
    const suffix = detail && typeof detail.msg === "string" ? ": " + detail.msg : "";
    return fail(502, "the Shengyun service failed with status " + resp.status + suffix, "sy_asr_failed");
  }

  const body = json(resp);
  if (!body) {
    return fail(502, "the Shengyun service answered 200 without JSON; check the audio file and its fields", "sy_asr_bad_response");
  }

  if (state.mode === "multilingual-detect") {
    const info = body.detected_language_info || null;
    if (!body.success || !info) {
      return fail(502, String(body.msg || "the language detection returned no result"), "sy_asr_detect_failed");
    }
    return {
      body: {
        language: { id: String(info.id), code: String(info.code || ""), name: String(info.name || "") },
        confidence: Number(body.confidence_score) || 0,
      },
    };
  }

  if (state.mode === "multilingual-recognize") {
    if (!body.success) {
      return fail(502, String(body.msg || "the Shengyun service rejected the clip"), "sy_asr_failed");
    }
    const text = typeof body.result === "string" ? body.result : "";
    if (state.format === "text") return { body: text, contentType: "text/plain; charset=utf-8" };
    return { body: { text: text, language_id: String(body.language_id || state.language || "") } };
  }

  // One-shot and zh/en/yue both answer {state:"Success", msg:"..."}.
  if (body.state !== "Success") {
    const message = typeof body.msg === "string" && body.msg.trim() !== "" ? body.msg : "the Shengyun service rejected the clip";
    return fail(502, message.slice(0, 500), "sy_asr_failed");
  }
  const text = typeof body.msg === "string" ? body.msg : "";
  if (state.format === "text") return { body: text, contentType: "text/plain; charset=utf-8" };
  return { body: { text: text } };
}

export function convertStreamEvent() {}
