---
locale: zh-CN
---
# 声云语音合成 — 开发说明

插件怎么搭的、上游契约里哪些不能动、改的时候会踩什么。给用户看的说明在 [README.zh-CN.md](README.zh-CN.md)。

## 这是什么

一条中继路由的 provider 插件。客户端发 OpenAI 形状的 JSON，上游要的是 GET + query，插件负责这一层翻译和二进制音频的回传。

```
客户端 ── POST /v1/audio/speech (JSON) ──▶ 网关
        ── convertRequest ──▶ GET /ajax/proxy_tts?lanid=&content=&spkid=&speed=&volume=
        ◀─ 音频字节（audio/wav）
        ── convertResponse ──▶ 客户端 audio/wav
```

## 上游契约

基址 `https://talented.sinicloud.com`，无鉴权，**只有 GET**。

| 参数 | 说明 |
| --- | --- |
| `lanid` | 语言编号：`0` 普通话、`2` 台湾普通话、`5` 英语美式、`6` 英语英式（`1`/`3`/`7` 闽南语，`4` 台湾闽南语，不用） |
| `spkid` | 音色编号，普通话 `0`–`6`，其它语言 `0` |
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

## 维护时不能改的六个决定

1. **文本走 query，所以长度是硬约束。** 不要"顺手"支持 5000 字：URL 超过上游服务器（约 8 KB）就是 414，插件在本地按 `MAX_URL = 7000` 先拒，报错里带上实际长度。
2. **不做分段拼接。** 主机侧 `utils` 没有标准 base64 解码，也没有可靠的字节切片，拼 WAV 只能靠字符串操作，出错风险高于收益。长文本请客户端切段。
3. **只回 WAV。** 上游只给 16 kHz 单声道 PCM WAV；`response_format` 除 `wav`/`wave` 外直接拒绝，不做假转码。
4. **业务错误在 200 里也能出现。** 空文本就是 `500`，但 2xx 仍可能带 `{"state":"Error"}`；`convertResponse` 两条路都要查，别只看 status。
5. **音色在本地白名单校验。** 上游填错会静默回落成默认音色，用户会以为"选了个新音色"，所以 `VOICES` 表就是契约，未列出的直接报错。
6. **不报用量。** 上游没有 token、没有时长字段；音频字节原样回传，按 token 计费只会记 0。定价走按次或按字数。

## 模型表

| 模型 | 上游 | 说明 |
| --- | --- | --- |
| `sy-tts` | `GET /ajax/proxy_tts` | 普通话 + 英语，WAV |

## 钩子分工

| 钩子 | 作用 |
| --- | --- |
| `meta.relay[]` | `/v1/audio/speech` → `/ajax/proxy_tts`，`converter: "plugin"`，`auth: none` |
| `convertRequest` | 校验 JSON、音色、格式、语速音量、长度，拼出 GET 路径，把选择存进 `state` |
| `convertResponse` | 非 200 转 502（带状态码和 JSON 里的 `msg`）、回 `bodyBase64` + `audio/wav`、200 无音频转 502 |
| `convertStreamEvent` | 空实现。宿主对 `converter: "plugin"` 的插件要求导出它，不导出会编译失败 |

`method: "GET"` 必须显式写：带 `path` 时宿主默认按"有 body 用 POST、没有用 GET"决定，不写就靠猜，别赌。

## 发版前校验

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_sy-tts/1.0.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_sy-tts/1.0.0/plugin.js dev/fixtures/zidunet_sy-tts.golden.json
cd tools/pluginindex && go run . check ../..
```

Fixture 在 `dev/fixtures/zidunet_sy-tts.golden.json`，19 个用例：默认音色与默认语速、英文音色、`wave` 别名、trim、multipart 拒绝、空文本、超 1000 字、URL 超限、未知音色（含方言名）、mp3、语速越界、音量越界、非数字语速、WAV 回传、200 上的业务失败、非 200 带状态、非 200 带 JSON `msg`、200 无音频。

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
