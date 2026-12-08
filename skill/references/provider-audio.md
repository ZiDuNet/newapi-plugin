# 中继插件接音频：ASR / TTS / 流式的边界（实战）

适用：上游给的是"语音转文字""文字转语音"这类音频接口，但客户端希望用 OpenAI 的音频协议调用。
结论先用一句话说完：**非流式全都能接，实时流式（PCM/WS）不能透传，晚点在"为什么"里给源码位置。**

## 一、客户端入口在哪

| 客户端路径 | 宿主格式 | 说明 |
| --- | --- | --- |
| `POST /v1/audio/transcriptions` | `openai_audio` | 语音转文字，multipart 上传 |
| `POST /v1/audio/translations` | `openai_audio` | 同上，语义是"翻译成英文" |
| `POST /v1/audio/speech` | `openai_audio` | 文字转语音，JSON 请求、二进制响应 |
| `GET /v1/realtime` | `openai_realtime` | **唯一的客户端 WebSocket 入口** |

三条 HTTP 路由都注册在 `router/relay-router.go:139-147`，provider 插件可以按普通 relay 路由接管；
`/v1/realtime` 在 `router/relay-router.go:85`。

## 二、上传型（transcription）

客户端发 multipart，插件用 `convertRequest` 重排表单即可：

```js
return {form: {
  fields: {file_type: "upload_file", type: "asr"},
  files: [{field: "wav_file", from: "file"}],
}};
```

三条硬事实：

1. **插件拿不到文件字节。** `ConvertRequestForm.files[]` 只有 `field` / `filename` / `contentType` / `size`（`pluginkit/v1.d.ts`：「its files without their content」）。所以"插件自己转码""自己切片""自己算音频时长"都做不到，只能在 `convertRequest` 里按文件名或 MIME 做**拒绝**。
2. **不要假设错误是 4xx。** 常见形态是 HTTP 200 + 业务字段（`{"state":"Error","msg":"..."}`），甚至缺参数时回一整页 HTML 400。`convertResponse` 必须三件事都兜：查业务状态、兜 JSON 解析失败、兜非 JSON 响应。
3. **没有 usage 就没有计费。** STT 处理器先读响应体里的 `usage`，没有就回落到 `info.GetEstimatePromptTokens()`（`relay/channel/openai/audio.go:118-148`），对音频请求基本是 0。这类模型只能按次定价（`model_price`）。不要为了"让 token 计费跑起来"去注入编造的 `usage`。

## 三、合成型（speech）

客户端发 JSON，上游常常是 GET + query，插件这样转：

```js
export function convertRequest(ctx, request) {
  const text = String(request.body.input || "");
  return {method: "GET", path: `/vendor/tts?text=${encodeURIComponent(text)}&voice=${voiceOf(request.body.voice)}`};
}
export function convertResponse(ctx, resp) {
  if (resp.status >= 400) return {error: {status: 502, message: "tts failed"}};
  return {bodyBase64: resp.bodyBase64, contentType: "audio/wav"};
}
```

- `path` 允许带 query（「one leading /, an optional query」），但要自己 `encodeURIComponent`。
- 返回二进制用 `{bodyBase64, contentType}`；`contentType` 必须写上游真实格式，别照抄客户端的 `response_format`。
- **TTS 的计费是自动的**：处理器会解析返回音频的时长，`ceil(seconds)/60*1000` 记为 completion audio token（`relay/channel/openai/audio.go:60-109`）。WAV 有文件头，能解析；PCM 按 24k/16bit/单声道算。
- 上游返回 WAV 而客户端默认要 mp3 时，插件不能转码，只能在 README 里写死"请用 `response_format=wav`"。

## 四、异步上游 + 同步客户端

上游是"提交任务 → 轮询结果"时，用 `convertResponse` 的续请求把轮询藏在一次请求里：

```js
export function convertResponse(ctx, resp) {
  const body = JSON.parse(resp.body);
  if (!ctx.state) {
    return {state: {taskId: body.result.task_id, polls: 0},
            next: {path: "/vendor/check", method: "POST", form: {fields: {task_id: body.result.task_id}}, delayMs: 5000}};
  }
  const polls = ctx.state.polls + 1;
  if (body.state === "Processing") {
    if (polls >= 28) return {error: {status: 504, message: "转写超时"}};
    return {state: {taskId: ctx.state.taskId, polls},
            next: {path: "/vendor/check", method: "POST", form: {fields: {task_id: ctx.state.taskId}}, delayMs: 6000}};
  }
  return {body: {text: body.result.transcription.text}};
}
```

预算：`next` 最多 32 次、`delayMs` 最多 10 000 ms，所以理论上限约 5 分钟。取 6 s × 28 ≈ 3 分钟比较安全。
状态放 `ctx.state`，**不要用模块级变量**（运行时会复用实例，串请求）。

## 五、实时流式为什么不能"透传"

链路是通的：`GET /v1/realtime` → `controller.Relay(RelayFormatOpenAIRealtime)` → `relay/websocket.go:WssHelper` → `adaptor.DoRequest` 拿回 `*websocket.Conn` → `OpenaiRealtimeHandler` 双向泵。渠道是 provider 插件时 `relay/relay_adaptor.go:127` 返回 `providerplugin.Adaptor`，它内嵌 `advancedcustom.Adaptor`，后者在 `RelayModeRealtime` 下走 `channel.DoWssRequest`（`relay/channel/advancedcustom/adaptor.go:312`）把 channel baseUrl + 路由 `upstream_path` 拼成 `wss://` 拨上游。

三个致命断点：

| 断点 | 事实 | 后果 |
| --- | --- | --- |
| 只搬文本帧 | `relay/channel/openai/relay_realtime.go` 的 `writeClient` / `writeTarget` 都调 `helper.WssString`，而它是 `ws.WriteMessage(1, …)`（`relay/helper/common.go:305`，1 = TextMessage） | 上游要二进制帧（PCM）时无解；客户端发二进制帧会被当 JSON 去 `Unmarshal` 成 `dto.RealtimeEvent`，直接报错 |
| 插件没有介入点 | `relay/channel/providerplugin/adaptor.go:195`：`bodyless := … \|\| info.RelayMode == relaycommon.RelayModeRealtime`，命中就 `return a.send(...)`，**`convertRequest` 不执行** | base64 音频事件拆不成 PCM，上游返回的 JSON 也翻不成 `…transcription.delta` |
| 计费归零 | `CountTokenRealtime` 只认 `dto.RealtimeEvent`（`relay_realtime.go:121`） | 非 OpenAI 事件协议的上游，整场 0 token |

所以判断标准只有一条：**上游是不是也讲"文本帧 JSON 事件"**。

- 是 → 可以透传：声明 `incoming_path: "/v1/realtime"`，`converter: "plugin"` 或 `"none"`，让客户端照上游的事件协议说话（网关原样转发文本帧）。
- 不是（PCM、私有二进制、socket.io）→ 透传不了。三条出路：网关前挂薄转换服务、客户端直连上游、等宿主给 provider 插件开放 Realtime 帧钩子（现在没有，`requestplugin.NewRealtime` 是管理员侧请求插件的，不是插件 JS 的 API）。

配套限制：`meta.relay[]` 只有 `upstream_path` 能改路径，**不能换 host**。HTTP 上游和 WS 上游不在同一域名时，只能给实时单开一条渠道，baseUrl 填 WS 那个主机（含端口）。

## 六、上线前自测清单

```bash
# 造素材
ffmpeg -i any.mp3 -ar 16000 -ac 1 /tmp/t.wav
# 直接打上游，确认形状（不需要网关）
curl -sS -X POST "$BASE/vendor/asr" -F "file=@/tmp/t.wav" -F "type=asr" -w '\n[%{http_code}]\n'
```

逐项确认：错误是 4xx 还是 200+业务字段；非 JSON 响应长什么样；支持哪些容器格式（别信文档，mp3/wav/m4a 各试一次）；静音会不会返回幻觉文本（有 VAD 才能把空结果当"没说话"）；有没有 usage/时长字段。


## Self-check: what the host actually returns for the plugin

`meta.relay` alone leaves `meta.models` empty, and `GET /api/task_plugin_options` then answers
`"models": null` (`controller/task_plugin.go:998`). The console's channel pages read
`plugin.models.length` without a guard (`web/src/features/channels/components/channel-plugin-extensions.tsx:34`,
`dialogs/configure-models-dialog.tsx:50`, `drawers/channel-mutate-drawer.tsx:928`), so the page dies with
a TypeError the moment the plugin is listed. Always declare `models` in `meta` too.

To see the real payload without a browser, compile the plugin with the host's own loader and run the
handler in a throwaway Go test:

```go
plugin, err := jsplugin.DefaultRegistry.RegisterFactory(string(src), jsplugin.Options{})
c, _ := gin.CreateTestContext(httptest.NewRecorder())
c.Request = httptest.NewRequest("GET", "/api/task_plugin_options", nil)
controller.GetTaskPluginOptions(c)
```


## Synthesis (TTS): the vendor wants GET, the client sends POST

`POST /v1/audio/speech` carries JSON; a vendor that only has a GET query endpoint is still reachable:
`convertRequest` may return `{path, method: "GET"}`, where `path` is the route's `upstream_path`
plus an optional query. State `method` explicitly — with a body absent the host would default to GET,
but the default flips silently once a body exists.

Shengyun (`/ajax/proxy_tts`) is the worked example. Parameters: `lanid` (language id), `spkid`
(voice id), `content`, `speed` 0.2–5, `volume` 0–1.5.

- **Voice and language ids are not in any document.** They sit in the demo centre's own bundle
  (`talented.sinicloud.com/assets/index-*.js`, the `R0` array): Mandarin `lanid=0` with `spkid` 0–6,
  Taiwan Mandarin `2`, English US `5`, English UK `6`, and the Southern Min ids that are out of scope.
  Re-extract the same way if the vendor adds voices.
- **The text travels in the query string, so the URL is the length limit,** not the documented
  character cap. 900 Chinese characters (≈8.2 KB encoded) pass, 1400 (≈12.6 KB) is a bare `414`.
  Refuse locally around 7000 characters of URL and tell the user the number you computed.
- **Chunked synthesis is not worth it here.** Concatenating WAV needs byte slicing and `utils` only
  exposes `base64`/`base64URL`/`base64URLDecode` (no standard base64 decode), so the pieces would have
  to be stitched as strings. Cap the length and say so in the README instead.
- **A wrong `spkid` is accepted.** The vendor falls back to the default voice without a word, which
  reads as "the new voice sounds identical"; validate voices against your own table.
- Audio comes back as `bodyBase64`; return it with `contentType: "audio/wav"`.
- `POST /ajax/multi_tts` exists in the demo but answers `500` with an HTML page. Broken, do not use.

## Async upstream, sync client: two lessons from live traffic

- **Short first delay.** A poll loop that waits 6 s before its first request makes every call take at
  least 6 s: a 4 s clip answered in 6.7 s through the gateway. Most vendor jobs finish in under a
  second, so send the first poll after ~1.5 s and keep the longer cadence for later ones; the same
  call then returns in about 2 s.
- **`convertRequest` throws are HTTP 500.** The host reports a rejected conversion as
  `500 convert_request_failed` with the message and the plugin's `file:line`; it never becomes a 4xx.
  That is fine for a client error, but do not rely on the status to distinguish "bad request" from
  "plugin bug" — the message is the only signal.
