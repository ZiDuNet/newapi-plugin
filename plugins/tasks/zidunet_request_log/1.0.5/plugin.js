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
  version: "1.0.5",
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

// 回复只上报一段拼好的纯文本：流式 delta 逐个带 path 上报，体积里九成是
// 重复的 "/events/57/data/choices/0/delta/content" 这类字符串。看板显示的是
// 完整回答，不是片段，所以这里直接拼成字符串，只保留状态位。
const MAX_REPLY_CHARS = 20000;
// 用户输入上限：看板展示用，不需要整段超长粘贴
const MAX_USER_CHARS = 8000;

function clip(text, cap) {
  if (typeof text !== "string") return "";
  if (text.length <= cap) return text;
  return text.slice(0, cap) + "…[truncated]";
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

  // 多个 choice / candidate 之间用分隔符断开，同一条回复的 delta 直接相连
  let text = "";
  let lastChoice = null;
  for (let i = 0; i < fields.length; i++) {
    const item = fields[i];
    const choice = choiceOf(item.path);
    if (lastChoice !== null && choice !== lastChoice) text += "\n---\n";
    text += item.text;
    lastChoice = choice;
  }

  let replyTruncated = response.truncated === true;
  if (text.length > MAX_REPLY_CHARS) {
    text = text.slice(0, MAX_REPLY_CHARS);
    replyTruncated = true;
  }

  return {
    status: response.status,
    stream: response.stream === true,
    truncated: replyTruncated,
    text: text,
  };
}

// 从片段路径里取 choice / candidate 编号，用于判断是否换了候选
function choiceOf(path) {
  if (typeof path !== "string") return 0;
  const m = path.match(/\/(?:choices|candidates)\/(\d+)/);
  return m ? m[1] : 0;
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

// ---------------------------------------------------------------------------
// 最新用户输入与请求轮次判定
//
// agent 一次用户提问会产生多次请求：用户发起 → 工具续跑 × N。若每条请求都
// 记录「用户最新一句话」，同一句会在看板上重复 N 次。因此上报时区分：
//   lastUserText  —— 本次请求上下文里最后一条真实用户输入（每次请求都带）
//   lastUserIndex —— 它在 messages 里的下标，配合 messageCount 判新
//   turnKind      —— "user_turn"（携带新输入）/ "tool_continuation"（工具续跑）
// 只为看板展示与判重服务，不改动转发内容。
// ---------------------------------------------------------------------------

function isToolResultPart(part) {
  return isObject(part) && part.type === "tool_result";
}

// 一条 message 是否是"真正的人在说话"。Claude 把工具结果藏在 role=user
// 的消息里，只看 role 会把它误判成用户发言。
function isRealUserMessage(message) {
  if (!isObject(message)) return false;
  if (message.role !== "user") return false;
  const content = message.content;
  if (Array.isArray(content)) {
    if (content.some(isToolResultPart)) return false;
    // 只有文本 part 才算人说话
    return content.some(function (part) {
      if (typeof part === "string") return part.trim() !== "";
      return isObject(part) && typeof part.text === "string" && part.text.trim() !== "" &&
        (part.type === undefined || TEXT_PART_TYPES.indexOf(part.type) !== -1);
    });
  }
  return typeof content === "string" && content.trim() !== "";
}

// 把一条 message 的文本取出来（复用 collectContent 的结构处理）
function messageText(message) {
  const fields = [];
  collectContent(fields, "/content", message.content);
  return fields.map(function (item) { return item.text; }).join("\n");
}

// 最后一条真实用户输入：下标 + 文本 + 是否属于本次新输入
function pickLastUserMessage(body) {
  if (!isObject(body)) return null;
  let last = null;

  if (Array.isArray(body.messages)) {
    for (let i = 0; i < body.messages.length; i++) {
      if (isRealUserMessage(body.messages[i])) {
        last = { index: i, total: body.messages.length, text: messageText(body.messages[i]) };
      }
    }
    if (last && last.text !== "") return last;
  }

  // Responses / Gemini 的单轮 input 形态
  if (typeof body.input === "string" && body.input.trim() !== "") {
    return { index: 0, total: 1, text: body.input };
  }
  if (Array.isArray(body.input)) {
    for (let i = 0; i < body.input.length; i++) {
      const item = body.input[i];
      if (isObject(item) && item.type === "function_call_output") continue;
      if (isObject(item) && item.type === "function_call") continue;
      if (typeof item === "string" && item.trim() !== "") {
        last = { index: i, total: body.input.length, text: item };
      } else if (isObject(item) && item.content !== undefined) {
        const fields = [];
        collectContent(fields, "/content", item.content);
        const text = fields.map(function (f) { return f.text; }).join("\n");
        if (text !== "") last = { index: i, total: body.input.length, text: text };
      }
    }
    if (last) return last;
  }
  if (Array.isArray(body.contents)) {
    for (let i = 0; i < body.contents.length; i++) {
      const content = body.contents[i];
      if (!isObject(content)) continue;
      // Gemini：functionResponse part 是工具结果，不是用户发言
      if (Array.isArray(content.parts) &&
          content.parts.some(function (p) { return isObject(p) && p.functionResponse !== undefined; })) {
        continue;
      }
      const fields = [];
      collectContent(fields, "/parts", content.parts);
      const text = fields.map(function (f) { return f.text; }).join("\n");
      if (text !== "") last = { index: i, total: body.contents.length, text: text };
    }
    if (last) return last;
  }

  // 单轮 prompt 类（补全、图片、视频任务）
  if (typeof body.prompt === "string" && body.prompt.trim() !== "") {
    return { index: 0, total: 1, text: body.prompt };
  }
  return null;
}

// 本次请求是新用户输入，还是 agent 在续跑工具
function detectTurnKind(body) {
  if (!isObject(body)) return "unknown";
  if (Array.isArray(body.messages) && body.messages.length > 0) {
    const lastMessage = body.messages[body.messages.length - 1];
    if (!isObject(lastMessage)) return "unknown";
    if (lastMessage.role === "user") {
      return isRealUserMessage(lastMessage) ? "user_turn" : "tool_continuation";
    }
    if (lastMessage.role === "tool" || lastMessage.role === "function") return "tool_continuation";
    if (lastMessage.role === "assistant") return "assistant_continuation";
    return "unknown";
  }
  if (Array.isArray(body.input) && body.input.length > 0) {
    const lastItem = body.input[body.input.length - 1];
    if (isObject(lastItem)) {
      if (lastItem.type === "function_call_output" || lastItem.type === "function_call") return "tool_continuation";
    }
    return "user_turn";
  }
  if (Array.isArray(body.contents) && body.contents.length > 0) {
    const lastContent = body.contents[body.contents.length - 1];
    if (isObject(lastContent) && Array.isArray(lastContent.parts) &&
        lastContent.parts.some(function (p) { return isObject(p) && p.functionResponse !== undefined; })) {
      return "tool_continuation";
    }
    return "user_turn";
  }
  if (typeof body.prompt === "string" || typeof body.input === "string") return "user_turn";
  return "unknown";
}

// 工具调用摘要：本次请求里 agent 调了什么（只给看板用，不含完整参数）
function collectToolCalls(body) {
  const calls = [];
  if (!isObject(body)) return calls;
  if (Array.isArray(body.messages)) {
    for (let i = 0; i < body.messages.length; i++) {
      const message = body.messages[i];
      if (!isObject(message)) continue;
      if (Array.isArray(message.tool_calls)) {
        for (let j = 0; j < message.tool_calls.length; j++) {
          const call = message.tool_calls[j];
          if (!isObject(call)) continue;
          const fn = isObject(call.function) ? call.function : {};
          calls.push({
            index: i,
            name: typeof fn.name === "string" ? fn.name : "",
            args: typeof fn.arguments === "string" ? truncateText(fn.arguments, 300) : "",
          });
        }
      }
      if (Array.isArray(message.content)) {
        for (let j = 0; j < message.content.length; j++) {
          const part = message.content[j];
          if (!isObject(part) || part.type !== "tool_use") continue;
          calls.push({
            index: i,
            name: typeof part.name === "string" ? part.name : "",
            args: isObject(part.input) ? truncateText(JSON.stringify(part.input), 300) : "",
          });
        }
      }
    }
  }
  return calls;
}

function truncateText(text, cap) {
  if (typeof text !== "string") return "";
  return text.length > cap ? text.slice(0, cap) + "…" : text;
}

function buildPayload(ctx, record) {
  const body = record.request ? record.request.body : null;
  const lastUser = pickLastUserMessage(body);
  const turnKind = detectTurnKind(body);
  const toolCalls = collectToolCalls(body);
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
    // 请求侧只上报最新一条用户输入：历史轮次、工具结果、system 提示词都不再
    // 上传正文。看板按请求组织，每条请求有自己的"最新用户输入"。
    lastUserText: clip(lastUser ? lastUser.text : "", MAX_USER_CHARS),
    turnKind: turnKind,
    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    response: buildResponse(ctx, record),
    media: record.request && Array.isArray(record.request.media) ? record.request.media : undefined,
    plugin: "zidunet_request_log",
    pluginVersion: meta.version,
    receivedAt: Date.now(),
  };
  // 表单请求（STT 上传等）没有用户文本时，把表单文本字段也带上。
  if (body && record.request && record.request.body && !payload.lastUserText && typeof body === "object" && !Array.isArray(body)) {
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
    const slim = { ...payload, payloadTruncated: true };
    if (payload.lastUserText) slim.lastUserText = truncateStrings(payload.lastUserText, cap);
    if (payload.response && payload.response.text) {
      slim.response = { ...payload.response, text: truncateStrings(payload.response.text, cap) };
    }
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
    lastUserText: truncateStrings(payload.lastUserText || "", 500),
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