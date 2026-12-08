---
locale: zh-CN
---
# 声云语音合成 — 开发说明

插件怎么搭的、上游契约里哪些不能动、改的时候会踩什么。给用户看的说明在 [README.zh-CN.md](README.zh-CN.md)。

## 这是什么

两条中继路由的 provider 插件：固定音色合成，和用参考录音做声音克隆。

```
固定音色
客户端 ── POST /v1/audio/speech (JSON) ──▶ 网关
        ── convertRequest ──▶ GET /ajax/proxy_tts?lanid=&content=&spkid=&speed=&volume=
        ◀─ 音频字节（audio/wav）
        ── convertResponse ──▶ 客户端 audio/wav

声音克隆
客户端 ── POST /v1/audio/translations (multipart: file + prompt) ──▶ 网关
        ── convertRequest ──▶ POST /ajax/voice_clone/upload (wav_file + file_type)
        ◀─ {"code":0,"path":"/work/voxcpm/uploads/vc_wavs/xxx.wav"}
        ── convertResponse 返回 next ──▶ POST /ajax/voice_clone (text + wav_file=path)
        ◀─ 音频字节（audio/wav）
        ── convertResponse ──▶ 客户端 audio/wav
```

## 上游契约

基址 `https://talented.sinicloud.com`，无鉴权，**只有 GET**。

| 参数 | 说明 |
| --- | --- |
| `lanid` | 语言编号：`0` 普通话、`1` 闽南语晋江、`2` 台湾普通话、`3` 闽南语厦门、`4` 台湾闽南语、`5` 英语美式、`6` 英语英式、`7` 闽南语漳州 |
| `spkid` | 音色编号：普通话 `0`–`6`，厦门闽南 `10`–`12`，晋江 `0`/`1`，其余语言 `0`，漳州 `70` |
| `content` | 文本，1–1000 字 |
| `speed` | 0.2–5，演示站默认 0.8 |
| `volume` | 0–1.5，默认 1 |

这些取值不是猜的，2026-12-01 从演示站前端 `assets/index-Bdu1efbP.js` 反解并逐条实测：

| 实测 | 结果 |
| --- | --- |
| `lanid=0&spkid=0..3&speed=1&volume=1` | `200 audio/wav`，`RIFF … 16 bit, mono 16000 Hz` |
| `lanid=5`（en-US）/`lanid=6`（en-GB） | `200 audio/wav`，长度随语种变化 |
| `spkid=99` | `200 audio/wav`——上游不校验音色，静默回落 |
| `speed=5` | `200`，音频明显变短 |
| `content=`（空） | `500 {"state":"Error","msg":"TTS服务请求失败: 没有正常返回音频流"}` |
| 文本 1400 字（URL ≈12.6 KB） | `414`，服务器先拒了 URL |
| 文本 900 字（URL ≈8.2 KB） | `200`，能过 |
| `/ajax/multi_tts` | `500` + HTML，接口是坏的，不要用 |

## 声音克隆契约

两步，都是 POST multipart，同一基址，无鉴权。

| 步骤 | 端点 | 字段 | 返回 |
| --- | --- | --- | --- |
| 1 | `/ajax/voice_clone/upload` | `wav_file`（参考音频文件）、`file_type=upload_file` | `{"code":0,"msg":"上传成功","path":"/work/voxcpm/uploads/vc_wavs/record_xxx.wav"}` |
| 2 | `/ajax/voice_clone` | `text`（1–1000 字）、`wav_file`（**第 1 步返回的路径字符串**，不是文件） | `audio/wav` 二进制 |

2026-12-09 实测（参考音频用普通话 `spkid=0` 合成的一段约 6 秒 WAV）：

| 实测 | 结果 |
| --- | --- |
| 上传 `wav_file=@ref.wav` | `200 {"code":0,"path":"/work/voxcpm/uploads/vc_wavs/record_….wav"}` |
| 合成 `text=…&wav_file=<path>` | `200 audio/wav`，143 KB，`16 bit, mono 16000 Hz` |
| 上传不存在的 path 再合成 | `500` + **HTML 页面**（不是 JSON） |
| 缺 `text` | `400 {"code":1,"msg":"缺少文本或音频"}` |

关键设计：**用 `next` 把两步串在一次客户端请求里。** `convertResponse` 第一次拿到上传 JSON，返回 `{state, next: {path: "/ajax/voice_clone", method: "POST", form: {fields: {text, wav_file}}}}`，宿主继续发第二个请求；第二次拿到 WAV 直接回。这样一次请求对应一次上游计费，也避免把参考路径暴露给客户端。

不能省掉第 1 步：`/ajax/voice_clone` 的 `wav_file` 只认服务端路径，传文件本体或外链都不行。

## 维护时不能改的六个决定

1. **文本走 query，所以长度是硬约束。** 不要"顺手"支持 5000 字：URL 超过上游服务器（约 8 KB）就是 414，插件在本地按 `MAX_URL = 7000` 先拒，报错里带上实际长度。
2. **不做分段拼接。** 主机侧 `utils` 没有标准 base64 解码，也没有可靠的字节切片，拼 WAV 只能靠字符串操作，出错风险高于收益。长文本请客户端切段。
3. **只回 WAV。** 上游只给 16 kHz 单声道 PCM WAV；`response_format` 除 `wav`/`wave` 外直接拒绝，不做假转码。
4. **业务错误在 200 里也能出现。** 空文本就是 `500`，但 2xx 仍可能带 `{"state":"Error"}`；`convertResponse` 两条路都要查，别只看 status。
5. **音色在本地白名单校验。** 上游填错会静默回落成默认音色，用户会以为"选了个新音色"，所以 `VOICES` 表就是契约，未列出的直接报错；`lanid-spkid` 直传模式也只放行表内已有的组合。
6. **不报用量。** 上游没有 token、没有时长字段；音频字节原样回传，按 token 计费只会记 0。定价按次。
7. **克隆不拆成两个客户端接口。** 拆开会出现"上传一次、合成 N 次"的路径，上游按次、我们按次，拆了就要为上传单独定价；`next` 链一次请求只算一次，账对得上。
8. **参考音频只收 WAV，且只按文件名/MIME 判断。** `ConvertRequestForm.files[]` 不带文件字节（`pluginkit/v1.d.ts`："its files without their content"），插件无法读文件头或转码，只能在名字和 MIME 上拦。

## 模型表

| 模型 | 上游 | 说明 |
| --- | --- | --- |
| `sy-tts` | `GET /ajax/proxy_tts` | 固定音色，17 个音色，WAV |
| `sy-tts` | `POST /ajax/voice_clone/upload` → `/ajax/voice_clone` | 声音克隆，参考录音 WAV，WAV |

## 钩子分工

| 钩子 | 作用 |
| --- | --- |
| `meta.relay[]` | ① `/v1/audio/speech` → `/ajax/proxy_tts`；② `/v1/audio/translations` → `/ajax/voice_clone/upload`。都是 `converter: "plugin"`、`auth: none` |
| `convertRequest` | 分支：有 `form` 走克隆（校验 file/prompt，重排成 `wav_file` 上传表单）；无 `form` 走固定音色（校验 JSON、音色、格式、语速音量、长度，拼 GET 路径）。选择存进 `state` |
| `convertResponse` | 克隆分支：WAV 直接回；上传 JSON 的 `code=0` 回 `next` 续合成，失败转 502。固定音色分支：非 200 转 502（带状态码和 JSON 的 `msg`）、回 `bodyBase64` + `audio/wav`、200 无音频转 502 |
| `convertStreamEvent` | 空实现。宿主对 `converter: "plugin"` 的插件要求导出它，不导出会编译失败 |

`method: "GET"` 必须显式写：带 `path` 时宿主默认按"有 body 用 POST、没有用 GET"决定，不写就靠猜，别赌。

## 发版前校验

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-tts/1.1.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-tts/1.1.0/plugin.js dev/fixtures/zidunet_sy-tts.golden.json
cd tools/pluginindex && go run . check ../..
```

Fixture 在 `dev/fixtures/zidunet_sy-tts.golden.json`，28 个用例。固定音色 17 条：默认音色与语速、英文音色、`wave` 别名、trim、空文本、超 1000 字、URL 超限、未知音色、`lanid-spkid` 直传、表外组合拒绝、mp3、语速/音量越界、非数字语速、WAV 回传、200 业务失败、非 200 带状态/`msg`、200 无音频。克隆 11 条：厦门女声、上传表单重排、缺 file、mp3 参考、缺 prompt、上传成功转 `next`、克隆 WAV 回传、参考被拒、HTML 502、合成失败。

真调用：

```bash
curl https://你的网关/v1/audio/speech -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"sy-tts","input":"测试一句话。"}' -o /tmp/t.wav
ffprobe -v error -show_entries stream=codec_name,sample_rate,channels -of default=nw=1 /tmp/t.wav
```

## 发版步骤

1. `<version>/` 里改任何文件都开新版本目录，已发布的不可改。
2. 新版本同时补 `CHANGELOG.md` 与 `CHANGELOG.zh-CN.md`。
3. `tools/pluginindex` 重新生成 `index.json`，和插件一起提交。
