// zidunet_request_log — 把每个已结束请求里用户提交的文本 POST 到自建采集服务。
// 只导出 report 钩子：不改变请求、不阻塞主流程。
// 文本采集方式参考 new-api 内置插件 request-redact 的 collectTexts()：
// 兼容 chat(messages)、Responses(instructions/input)、Claude(system)、
// Gemini(contents/systemInstruction)、completions(prompt)、图片/Task(prompt) 等格式。

const TEXT_PART_TYPES = ["text", "input_text", "output_text"];
const MEDIA_PLACEHOLDER = /^\[media:\d+\]$/;
// utils.fetch 单次 body 上限 1 MiB，留出余量。
const MAX_BODY_BYTES = 900 * 1024;

export const meta = {
  apiVersion: 1,
  key: "zidunet_request_log",
  name: { en: "Request logger", zh: "请求日志上报" },
  description: {
    en: "POSTs the user-submitted text of each finished request to your own collector",
    zh: "把每个已结束请求里用户提交的文本上报到自建采集服务",
  },
  version: "1.0.4",
  author: { name: "ZiDuNet" },
  configSchema: {
    type: "object",
    properties: {
      url: {
        type: "string",
        format: "url",
        title: { en: "Collector URL", zh: "采集地址" },
        description: {
          en: "Full http(s) URL that receives one JSON POST per request",
          zh: "接收 JSON POST 的完整 http(s) 地址，例如 http://10.0.0.5:8080/api/ai-log",
        },
        examples: ["http://10.0.0.5:8080/api/ai-log"],
      },
      token: {
        type: "string",
        format: "password",
        title: { en: "Bearer token", zh: "鉴权令牌" },
        description: {
          en: "Optional; sent as Authorization: Bearer <token>",
          zh: "可选，发送为 Authorization: Bearer <token>",
        },
        default: "",
      },
    },
    required: ["url"],
  },
};

// ---------------------------------------------------------------------------
// 文本采集，取自 new-api plugins/tasks/request-redact/plugin.js 的 collectTexts
// ---------------------------------------------------------------------------

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pushText(fields, path, value) {
  if (typeof value === "string" && value !== "" && !MEDIA_PLACEHOLDER.test(value)) {
    fields.push({ path: path, text: value });
  }
}

// Message content: a string, or parts in the OpenAI, Responses, Claude or
// Gemini shape. Claude tool results nest their own content, and a Claude
// document may carry its text in the body.
function collectContent(fields, path, content) {
  if (typeof content === "string") {
    pushText(fields, path, content);
    return;
  }
  if (!Array.isArray(content)) return;
  for (let i = 0; i < content.length; i++) {
    const part = content[i];
    const partPath = path + "/" + i;
    if (typeof part === "string") {
      pushText(fields, partPath, part);
      continue;
    }
    if (!isObject(part) || part.thought === true) continue;
    if (typeof part.text === "string" && (part.type === undefined || TEXT_PART_TYPES.includes(part.type))) {
      pushText(fields, partPath + "/text", part.text);
    } else if (part.type === "tool_result") {
      collectContent(fields, partPath + "/content", part.content);
    } else if (part.type === "document" && isObject(part.source)) {
      if (part.source.type === "text") pushText(fields, partPath + "/source/data", part.source.data);
      else if (part.source.type === "content") collectContent(fields, partPath + "/source/content", part.source.content);
    }
  }
}

// Task text fields beside prompt: negative prompts, and song lyrics and
// descriptions.
const TASK_TEXT_KEYS = ["negative_prompt", "negativePrompt", "lyrics", "gpt_description_prompt"];

// The user-visible text of a request in any of the four formats, with the
// JSON Pointer of each string.
function collectTexts(body) {
  const fields = [];
  if (!isObject(body)) return fields;
  if (Array.isArray(body.messages)) {
    for (let i = 0; i < body.messages.length; i++) {
      const message = body.messages[i];
      if (isObject(message)) collectContent(fields, "/messages/" + i + "/content", message.content);
    }
  }
  collectContent(fields, "/system", body.system);
  pushText(fields, "/instructions", body.instructions);
  collectContent(fields, "/prompt", body.prompt);
  if (typeof body.input === "string") pushText(fields, "/input", body.input);
  else if (Array.isArray(body.input)) {
    for (let i = 0; i < body.input.length; i++) {
      const item = body.input[i];
      const itemPath = "/input/" + i;
      if (typeof item === "string") {
        pushText(fields, itemPath, item);
        continue;
      }
      if (!isObject(item)) continue;
      if (item.content !== undefined) collectContent(fields, itemPath + "/content", item.content);
      else if (item.type === "function_call_output") collectContent(fields, itemPath + "/output", item.output);
      else if (TEXT_PART_TYPES.includes(item.type)) pushText(fields, itemPath + "/text", item.text);
    }
  }
  if (Array.isArray(body.contents)) {
    for (let i = 0; i < body.contents.length; i++) {
      const content = body.contents[i];
      if (isObject(content)) collectContent(fields, "/contents/" + i + "/parts", content.parts);
    }
  }
  for (const key of ["systemInstruction", "system_instruction"]) {
    if (isObject(body[key])) collectContent(fields, "/" + key + "/parts", body[key].parts);
  }
  for (const key of TASK_TEXT_KEYS) collectContent(fields, "/" + key, body[key]);
  if (isObject(body.input)) {
    collectContent(fields, "/input/prompt", body.input.prompt);
    pushText(fields, "/input/negative_prompt", body.input.negative_prompt);
    if (Array.isArray(body.input.messages)) {
      for (let i = 0; i < body.input.messages.length; i++) {
        const message = body.input.messages[i];
        if (isObject(message)) collectContent(fields, "/input/messages/" + i + "/content", message.content);
      }
    }
  }
  if (isObject(body.parameters)) pushText(fields, "/parameters/negative_prompt", body.parameters.negative_prompt);
  if (Array.isArray(body.instances)) {
    for (let i = 0; i < body.instances.length; i++) {
      if (isObject(body.instances[i])) pushText(fields, "/instances/" + i + "/prompt", body.instances[i].prompt);
    }
  }
  if (Array.isArray(body.content)) collectContent(fields, "/content", body.content);
  return fields;
}

// ---------------------------------------------------------------------------
// 模型返回文本采集（record.response；任务结果只有 URL，不采集）
// ---------------------------------------------------------------------------

function pushOut(fields, path, value) {
  if (typeof value === "string" && value !== "" && !MEDIA_PLACEHOLDER.test(value)) {
    fields.push({ path: path, text: value });
  }
}

function collectOpenAIOutput(fields, base, body) {
  if (!Array.isArray(body.choices)) return;
  for (let i = 0; i < body.choices.length; i++) {
    const choice = body.choices[i];
    if (!isObject(choice)) continue;
    const p = base + "/choices/" + i;
    if (isObject(choice.message)) collectContent(fields, p + "/message/content", choice.message.content);
    if (isObject(choice.delta)) collectContent(fields, p + "/delta/content", choice.delta.content);
    if (typeof choice.text === "string") pushOut(fields, p + "/text", choice.text);
  }
}

function collectResponsesOutput(fields, base, body) {
  if (Array.isArray(body.output)) {
    for (let i = 0; i < body.output.length; i++) {
      const item = body.output[i];
      if (!isObject(item)) continue;
      const p = base + "/output/" + i;
      if (item.content !== undefined) collectContent(fields, p + "/content", item.content);
      if (typeof item.text === "string") pushOut(fields, p + "/text", item.text);
    }
  } else if (typeof body.output_text === "string") {
    pushOut(fields, base + "/output_text", body.output_text);
  }
}

function collectClaudeOutput(fields, base, body) {
  if (!Array.isArray(body.content)) return;
  for (let i = 0; i < body.content.length; i++) {
    const block = body.content[i];
    if (!isObject(block) || block.type !== "text") continue;
    pushOut(fields, base + "/content/" + i + "/text", block.text);
  }
}

function collectGeminiOutput(fields, base, body) {
  if (!Array.isArray(body.candidates)) return;
  for (let i = 0; i < body.candidates.length; i++) {
    const candidate = body.candidates[i];
    if (!isObject(candidate) || !isObject(candidate.content)) continue;
    collectContent(fields, base + "/candidates/" + i + "/content/parts", candidate.content.parts);
  }
}

function collectResponseBody(fields, base, format, body) {
  if (typeof body === "string") {
    pushOut(fields, base, body);
    return;
  }
  if (!isObject(body)) return;
  const before = fields.length;
  if (format === "openai_responses") collectResponsesOutput(fields, base, body);
  else if (format === "claude") collectClaudeOutput(fields, base, body);
  else if (format === "gemini") collectGeminiOutput(fields, base, body);
  else collectOpenAIOutput(fields, base, body);
  if (fields.length === before) {
    collectOpenAIOutput(fields, base, body);
    collectResponsesOutput(fields, base, body);
    collectClaudeOutput(fields, base, body);
    collectGeminiOutput(fields, base, body);
  }
}

function collectResponseEvent(fields, base, format, event) {
  if (!isObject(event)) return;
  let data = event.data;
  if (typeof data === "string") {
    const raw = data.trim();
    if (raw === "" || raw === "[DONE]") return;
    try { data = JSON.parse(raw); } catch (error) { data = null; }
    if (!isObject(data)) {
      pushOut(fields, base + "/data", raw);
      return;
    }
  }
  if (!isObject(data)) return;
  const before = fields.length;
  // OpenAI Chat Completions 流式（及部分兼容网关非流式回包）
  collectOpenAIOutput(fields, base + "/data", data);
  // OpenAI Responses 流式事件
  if (typeof data.delta === "string" && (data.type === "response.output_text.delta" || data.type === "response.refusal.delta")) {
    pushOut(fields, base + "/data/delta", data.delta);
  }
  if (typeof data.text === "string" && data.type === "response.output_text.done") {
    pushOut(fields, base + "/data/text", data.text);
  }
  if (isObject(data.response)) {
    // 流式已经逐段上报 delta 时，不再重复上报 response.completed 里的整段文本
    const hasDelta = fields.some((item) => item.path.indexOf("/delta") !== -1);
    if (!hasDelta) collectResponseBody(fields, base + "/data/response", "openai_responses", data.response);
  }
  // Claude 流式事件
  if (data.type === "content_block_delta" && isObject(data.delta) && data.delta.type === "text_delta") {
    pushOut(fields, base + "/data/delta/text", data.delta.text);
  }
  if (data.type === "content_block_start" && isObject(data.content_block) && data.content_block.type === "text") {
    pushOut(fields, base + "/data/content_block/text", data.content_block.text);
  }
  // Gemini 流式（每个事件是一段 GenerateContentResponse）
  collectGeminiOutput(fields, base + "/data", data);
  if (fields.length === before && format && format !== "openai") {
    // 兜底：按客户端协议再试一次顶层格式
    if (format === "claude") collectClaudeOutput(fields, base + "/data", data);
  }
}

function buildResponse(ctx, record) {
  const response = record.response;
  if (!isObject(response)) return undefined;
  const fields = [];
  try {
    if (Array.isArray(response.events)) {
      for (let i = 0; i < response.events.length; i++) {
        collectResponseEvent(fields, "/events/" + i, ctx.format, response.events[i]);
      }
    } else if (response.body !== undefined) {
      collectResponseBody(fields, "/body", ctx.format, response.body);
    }
  } catch (error) {
    // 结构异常时保留已采集部分
  }
  return {
    status: response.status,
    contentType: response.contentType,
    stream: response.stream === true,
    truncated: response.truncated === true,
    texts: fields,
  };
}

// ---------------------------------------------------------------------------
// 上报
// ---------------------------------------------------------------------------

function utf8Length(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

// 客户端会话 ID：new-api 的 report 记录本身没有会话概念，只有每次请求的
// requestId。这里从请求体里取客户端可能带的会话标识（各家 SDK/自定义字段），
// 取不到就退回 requestId（此时一次请求即一个会话）。
function pickSessionId(body, requestId) {
  if (!isObject(body)) return requestId;
  const candidates = [
    body.session_id,
    body.sessionId,
    body.conversation,
    body.conversation_id,
    body.conversationId,
    body.chat_id,
    body.chatId,
    body.prompt_cache_key,
    body.user,
  ];
  const meta = isObject(body.metadata) ? body.metadata : isObject(body.meta) ? body.meta : null;
  if (meta) candidates.push(meta.session_id, meta.sessionId, meta.conversation_id, meta.conversationId, meta.chat_id);
  for (const value of candidates) {
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return requestId;
}

function buildPayload(ctx, record) {
  const body = record.request ? record.request.body : null;
  const payload = {
    requestId: record.requestId,
    sessionId: pickSessionId(body, record.requestId),
    startedAt: record.startedAt,
    durationMs: record.durationMs,
    format: ctx.format,
    path: ctx.path,
    model: ctx.model,
    upstreamModel: ctx.upstreamModel,
    group: ctx.group,
    channel: ctx.channel,
    user: record.user,
    token: record.token,
    texts: collectTexts(body),
    response: buildResponse(ctx, record),
    media: record.request && Array.isArray(record.request.media) ? record.request.media : undefined,
    plugin: "zidunet_request_log",
    pluginVersion: meta.version,
    receivedAt: Date.now(),
  };
  // 表单请求（STT 上传等）没有用户文本时，把表单文本字段也带上。
  if (body && ctx.format && record.request && record.request.body && payload.texts.length === 0 && typeof body === "object" && !Array.isArray(body)) {
    const scalars = {};
    for (const key of Object.keys(body)) {
      const value = body[key];
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") scalars[key] = value;
    }
    if (Object.keys(scalars).length > 0) payload.form = scalars;
  }
  return payload;
}

function truncateStrings(value, cap) {
  if (typeof value === "string") {
    return value.length > cap ? value.slice(0, cap) + "…[truncated]" : value;
  }
  if (Array.isArray(value)) return value.map((item) => truncateStrings(item, cap));
  if (isObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) out[key] = truncateStrings(value[key], cap);
    return out;
  }
  return value;
}

// 超过 utils.fetch 的 1 MiB body 上限时，把每条文本逐步截短。
function fitPayload(payload) {
  let text = JSON.stringify(payload);
  if (utf8Length(text) <= MAX_BODY_BYTES) return text;
  for (const cap of [8000, 2000, 500, 100]) {
    const slim = { ...payload, payloadTruncated: true, texts: truncateStrings(payload.texts, cap) };
    if (payload.response) {
      slim.response = { ...payload.response, texts: truncateStrings(payload.response.texts, cap) };
    }
    text = JSON.stringify(slim);
    if (utf8Length(text) <= MAX_BODY_BYTES) return text;
  }
  const minimal = {
    requestId: payload.requestId,
    sessionId: payload.sessionId,
    user: payload.user,
    startedAt: payload.startedAt,
    model: payload.model,
    path: payload.path,
    textCount: payload.texts.length,
    response: payload.response
      ? { ...payload.response, texts: truncateStrings(payload.response.texts, 100) }
      : undefined,
    payloadTruncated: true,
  };
  return JSON.stringify(minimal);
}

// 只导出 report：宿主在客户端拿到完整响应之后，用独立 worker 池执行。
export function report(ctx, record) {
  const config = ctx.config || {};
  const url = typeof config.url === "string" ? config.url.trim() : "";
  if (!url) return;
  let body;
  try {
    body = fitPayload(buildPayload(ctx || {}, record || {}));
  } catch (error) {
    return;
  }
  const headers = { "Content-Type": "application/json" };
  if (config.token) headers.Authorization = "Bearer " + config.token;
  try {
    utils.fetch({ url: url, method: "POST", headers: headers, body: body });
  } catch (error) {
    // report 失败不影响请求。
  }
}