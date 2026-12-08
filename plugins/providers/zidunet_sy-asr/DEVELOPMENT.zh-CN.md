---
locale: zh-CN
---
# 声云语音转文字 — 开发说明

插件怎么搭的、上游契约里哪些是不能动的、下一个版本怎么发。给用户看的说明在 [README.zh-CN.md](README.zh-CN.md)，这份是给维护代码的人。

## 这是什么

一个只有一条中继路由的 provider 插件（API v1）。客户端发的是 OpenAI 形状的 multipart 请求，插件把表单换成厂商字段，再把厂商的 `{state, msg}` 翻回 `{"text": ...}`。

```
客户端 ── POST /v1/audio/transcriptions (multipart) ──▶ 网关
        ── convertRequest ──▶ 厂商 POST /ajax/asrfile  （字段 file_type、type；文件 wav_file）
        ◀─ {"state":"Success","msg":"..."}
        ── convertResponse ──▶ 客户端 {"text": "..."}
```

## 上游契约

基址 `https://talented.sinicloud.com`，无鉴权，`multipart/form-data`。

| 字段 | 值 |
| --- | --- |
| `wav_file` | 客户端上传的音频 |
| `file_type` | 固定 `upload_file`（`record_file` 是浏览器录音那条分支） |
| `type` | 普通话用 `asr` |

2026-12-01 对线上服务实测过，这些结论不用再重新猜：

| 发什么 | 回什么 |
| --- | --- |
| 2 秒静音 WAV | `HTTP 200 {"state":"Success","msg":"没有没有没有没有异有。"}` |
| 5 秒 WAV | `HTTP 200 {"state":"Success","msg":"the 啦啦…"}` |
| mp3 | `HTTP 200 {"state":"Error","msg":"Server error."}` |
| m4a | `HTTP 200 {"state":"Success", ...}`（解码器怪癖，不算承诺） |
| `type=bogus` | `HTTP 200 {"state":"Error","msg":"Server error."}` |
| 不带文件 | `HTTP 400`，一整页 HTML 错误页 |

## 维护时不能改的六个决定

1. **业务错误是 HTTP 200 + `state: "Error"`。** `convertResponse` 必须查 `state`，只看 `resp.status` 会把 `Server error.` 当成功返回。
2. **非 JSON 响应是常态。** 少一个表单字段就会拿到 HTML 400 页，解析必须兜住，并转成带可执行提示的 502。
3. **WAV 在发请求前就挡。** 厂商碰巧能吞 m4a、明确拒绝 mp3，两者都不是契约。`convertRequest` 只要文件名不以 `.wav` 结尾、MIME 也不是 `audio/wav` 就抛错，把无声的 `Server error.` 变成能照着改的报错。
4. **这里只有 `json` 和 `text` 两种响应格式。** `/ajax/asrfile` 只回一句文本、没有时间戳，所以 `verbose_json`、`srt`、`vtt` 直接拒绝，而不是用假零填时间轴。要时间戳用另一个插件 `sy-transcribe`。
5. **不报用量。** 厂商没有 token 也没有时长字段，STT 处理器会退化成按请求文本估（音频就是 0）。定价走 `model_price` 按次收，不要为了"让 token 计费跑起来"去注入编造的 `usage`。
6. **`language` 故意忽略。** `/ajax/asr` 与 `/ajax/asrfile` 对 `mn-asr` 的注解互相矛盾（闽南语 vs 英文），方言也不在范围内；只留一个 `type` 映射，模型表才诚实。

## 模型表

| 模型 | 上游 `type` | 说明 |
| --- | --- | --- |
| `sy-asr` | `asr` | 普通话，无时间戳 |

## 钩子分工

| 钩子 | 作用 |
| --- | --- |
| `meta.relay[]` | `/v1/audio/transcriptions` → `/ajax/asrfile`，`converter: "plugin"`，`auth: none` |
| `convertRequest` | 校验 multipart 请求、重排表单、把 `response_format` 存进 `state` |
| `convertResponse` | 查 `state`、失败转 502、返回 `{text}` 或纯文本 |

`prepareRequest`、签名、凭证与余额钩子都不用：上游没有密钥，也没有余额接口。

## 发版前校验

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-asr/1.0.1/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-asr/1.0.1/plugin.js dev/fixtures/zidunet_sy-asr.golden.json
cd tools/pluginindex && go run . check ../..
```

Fixture 在 `dev/fixtures/zidunet_sy-asr.golden.json`，13 个用例：表单重排、两种 MIME 形态、mp3 拒绝、不支持的格式、缺文件、JSON body、json/text/空文本、HTTP 200 上的业务失败、HTML 400、缺 message。

装好后跑一次真调用：

```bash
ffmpeg -i any.mp3 -ar 16000 -ac 1 /tmp/t.wav
curl https://你的网关/v1/audio/transcriptions -H "Authorization: Bearer $TOKEN" \
  -F file=@/tmp/t.wav -F model=sy-asr
```

## 发版步骤

1. 动了表单字段、错误映射或模型表，必须开新版本目录——已发布的版本不可改。
2. 新 `plugin.js` 旁边同时补 `CHANGELOG.md` 与 `CHANGELOG.zh-CN.md`。
3. 用 `tools/pluginindex` 重新生成 `index.json`，和插件一起提交。
