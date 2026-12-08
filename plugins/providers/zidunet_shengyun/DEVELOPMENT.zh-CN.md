---
locale: zh-CN
---
# 开发说明

八条不可放宽的决策，每条都来自实测或宿主源码，而不是偏好。

1. **按模型分端点，不按 URL。** New API 只注册 `/v1/audio/speech`、`/v1/audio/translations`、`/v1/audio/transcriptions`（`router/relay-router.go`），`meta.relay[].incoming_path` 只能接管已存在的路径；自造 `/shengyun/*` 会 404。因此四条路由共用转写路径，各自绑定精确模型名与独立 fallback。
2. **克隆挂在 `/v1/audio/translations`。** 这是唯一同时接受文本与文件的原生音频路径（`prompt` + `file`），映射到上游的 `text` + `wav_file`。
3. **插件不代下载、不转码。** `ConvertedForm.files[]` 只能转发客户端已上传的文件，宿主既不会替服务端拉 URL，也不会把 mp3 转 wav。所以 WAV 在上游请求前校验，URL 输入直接拒绝并提示用 ffmpeg。
4. **识别只收 WAV。** 用 mp3 打 `/ajax/asrfile` 会返回 HTTP 200 + `Server error.`，等于白计一次费。
5. **不做 URL 转写。** `input_type=url` 与 `video_url` 都返回 `请先下载视频`；实时 URL 转写是 socket.io SSE，中继接不了。
6. **语种 id 必须按表校验。** 传错 id 不报错，只会返回另一种语言的译文；id 与别名取自上游前端自己的表。
7. **克隆只计一次费。** 上传 → 合成两步在同一个钩子周期内用 `next` 串完，客户端只被扣一次。
8. **不做翻译端点。** 上游翻译只有 `wss://tc.talentedsoft.com:58120/<namespace>` 的 socket 事件，需要前置桥接服务。
