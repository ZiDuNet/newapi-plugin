---
locale: zh-CN
---
# 声云长音频转写 — 开发说明

插件怎么把异步任务包成同步调用、上游哪些行为是反直觉的、改的时候会踩什么。给用户看的说明在 [README.zh-CN.md](README.zh-CN.md)。

## 这是什么

一条中继路由的 provider 插件，靠 `convertResponse` 的续请求能力把一个"提交 + 轮询"的上游变成一次同步调用。

```
客户端 ── POST /v1/audio/transcriptions (multipart) ──▶ 网关
        ── convertRequest ──▶ POST /ajax/video_transcription  (input_type=file, file)
        ◀─ {"state":"Success","result":{"task_id":"202612/01/05/xxx.txt", ...}}
        ── convertResponse → {next} ──▶ POST /ajax/check_transcription_result (task_id=…, delayMs 6000)
        ◀─ {"result":{"status":"Processing", …}}  → 继续 next
        ◀─ {"result":{"status":"completed","transcription":{…}}}
        ── convertResponse ──▶ 客户端 json / text / verbose_json / srt / vtt
```

## 上游契约

基址 `https://talented.sinicloud.com`，无鉴权，两段接口。

### 提交 `POST /ajax/video_transcription`

`multipart/form-data`，`input_type=file` + `file`。回应：

```json
{"state":"Success","result":{"success":true,"task_id":"202612/01/05/testtc_0247.46132.txt",
 "result_path":"202612/01/05/testtc_0247.46132.txt","message":"转录任务已提交，正在处理中..."}}
```

`task_id` 是**服务器上的相对路径**（形如 `YYYYMM/DD/HH/testtc_HHMM.NNNNN.txt`），不是 UUID。

### 轮询 `POST /ajax/check_transcription_result`

`task_id` 用 multipart 或 urlencoded 都行（GET query 会 405）。回应：

```json
{"state":"Success","result":{"status":"completed","task_id":"…","transcription":{
  "s":0,"e":4219,
  "segments":[{"s":0,"e":2100,"text":"今天下午三点开会,"},{"s":2100,"e":4219,"text":"请大家提前准备材料。"}],
  "text":"今天下午三点开会,请大家提前准备材料。"}}}
```

`status` 实测只有 `completed`（秒级就完成）；处理中的形态来自演示站文档，代码按大小写不敏感处理，认 `processing`/`pending`/任何非完成、非失败的值。

2026-12-01 实测：

| 素材 | 结果 |
| --- | --- |
| 4.2 秒 TTS WAV | 提交 `200`，轮询立即 `completed`，`e=4219`（毫秒），单段文本正确 |
| 5 秒 mp4（有画面、无台词） | 提交 `200`，轮询 `completed`，`text` 为空、`segments[0].text` 为空 |
| `task_id` 用 GET 查 | `405` |
| 提交缺文件 | `400` + HTML 错误页 |

## 维护时不能改的六个决定

1. **提交与轮询只能靠 `state.polls` 区分。** 两者的 JSON 都是 `{"state":"Success","result":{…}}`，轮询的第一次回应也可能没有 `transcription` 字段，用"有没有 transcription"判断会把"处理中"误当成提交成功、把 `polls` 清零，永远等不到结果。
2. **时间单位是毫秒。** `s`/`e` 都是毫秒；`verbose_json` 与字幕都除 1000 变成秒，别再把 `e=4219` 当成 4.2 秒的另一种写法。
3. **续请求有硬上限。** 宿主最多允许 32 次 `next`，单次 `delayMs` 最多 10000。这里第一次 1.5 秒、之后 6 秒 × 28 次 ≈ 3 分钟，留 4 次余量；超时返回 504 并带上游 task id，不要改成无限轮询。
4. **字幕宁可少也不要空。** 上游会给 `text: ""` 的段（无台词视频整段为空），生成 srt/vtt 时丢弃空段；如果所有段都空而整段 `text` 非空，用整段生成一条字幕。
5. **提交侧的字段名不能想当然。** 是 `input_type=file`，文件字段就叫 `file`；换名字上游直接 400 一整页 HTML。
6. **不报用量。** 上游没有 token、没有时长计费字段；`verbose_json` 里的 `duration` 只是给人看的，不要把 `usage` 编出来。

## 与 `zidunet_sy-asr` 的关系

两个插件都声明 `/v1/audio/transcriptions`，但挂在不同的渠道上（type-61 渠道绑定一个插件 key），模型名也不同：`sy-asr` / `sy-transcribe`。同时注册不产生路由冲突（`DefaultRegistry.RoutingErrors()` 为空）。客户端的 `model` 决定走哪个渠道，所以两个插件要分别配价格。

## 钩子分工

| 钩子 | 作用 |
| --- | --- |
| `meta.relay[]` | `/v1/audio/transcriptions` → `/ajax/video_transcription`，`converter: "plugin"`，`auth: none` |
| `convertRequest` | 校验 multipart、文件、`response_format`，重排表单，`state = {format, polls: 0}` |
| `convertResponse` | `polls === 0` 时取 task id 并发起第一次轮询；之后按 `status` 继续 `next` 或渲染；失败/超时/无 JSON 各有错误码 |
| `convertStreamEvent` | 空实现，`converter: "plugin"` 必须导出 |

## 发版前校验

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-transcribe/1.0.1/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-transcribe/1.0.1/plugin.js dev/fixtures/zidunet_sy-transcribe.golden.json
cd tools/pluginindex && go run . check ../..
```

Fixture 21 个用例：提交体默认 json、`verbose_json` + wav、只有 MIME 没扩展名、JSON body 拒绝、缺文件、`report.pdf` 拒绝、`diarized_json` 拒绝、提交后发起轮询、处理中继续轮询、五种输出格式、全空段回落到整段、业务失败、`failed` 状态、非 200、轮询次数耗尽、完成但无 transcription、200 非 JSON。

真调用：

```bash
curl https://你的网关/v1/audio/transcriptions -H "Authorization: Bearer $TOKEN" \
  -F file=@任何.mp4 -F model=sy-transcribe -F response_format=srt
```

## 发版步骤

1. `<version>/` 里改任何文件都开新版本目录，已发布的不可改。
2. 新版本同时补 `CHANGELOG.md` 与 `CHANGELOG.zh-CN.md`。
3. `tools/pluginindex` 重新生成 `index.json`，和插件一起提交。
