---
locale: zh-CN
---
# 声云语音合成

把文字读成语音，上游是声云（天聪）演示服务。一个模型 `sy-tts`，两种用法：固定音色合成，和用一段参考录音做声音克隆。都返回 16 kHz 单声道 WAV。

## 渠道设置

- 渠道类型选 **任务插件 (61)**。本插件不声明其它渠道类型。
- API 地址填 `https://talented.sinicloud.com`。
- 密钥随便填：上游不需要密钥。填 `test123` 便于辨认。
- 把 `sy-tts` 加到令牌可用模型里。

## 模型与接口

| 接口 | 作用 | 模型 |
| --- | --- | --- |
| `POST /v1/audio/speech` | 固定音色合成。JSON 请求，返回 `audio/wav`。 | `sy-tts` |
| `POST /v1/audio/translations` | 声音克隆合成。multipart 上传参考录音，返回 `audio/wav`。 | `sy-tts` |

第二条路由借用了 OpenAI 的 translations 路径，因为它是宿主已注册的、能收 multipart 的音频端点。语义上它不是翻译，是克隆合成。

## 固定音色合成

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `input` | 是 | 要读的文字，1–1000 字；中文实际约 700 字就到头，见"限制"。 |
| `model` | 是 | `sy-tts` |
| `voice` | 否 | 音色，默认 `xiaoying`，取值见下表，也可写上游的 `lanid-spkid`（如 `5-0`）。 |
| `language` | 否 | 语言快捷选择：只给语言时取该语言默认音色；`voice` 存在则忽略。取值 `zh` `zh-tw` `nan` `nan-xm` `nan-jj` `nan-zz` `nan-tw` `en` `en-us` `en-gb`。 |
| `response_format` | 否 | 只支持 `wav`（`wave` 同义），其余格式会被拒绝。 |
| `speed` | 否 | 0.2–5，默认 1。 |
| `volume` | 否 | 0–1.5，默认 1。OpenAI 标准里没有这个字段，是给声云留的。 |

```bash
curl https://你的网关/v1/audio/speech \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"sy-tts","input":"各位同事，评审在十分钟后开始。","voice":"xiaoying","response_format":"wav"}' \
  -o out.wav
```

### 音色

上游不公布音色表，编号来自演示站自己的前端包，共 8 组 17 个。

| `voice` | 语言 | `lanid`/`spkid` |
| --- | --- | --- |
| `xiaoying` | 普通话 · 小樱（温柔知性） | 0 / 0 |
| `xiaotian` | 普通话 · 小天（清亮文雅） | 0 / 1 |
| `xiaoguo` | 普通话 · 小果（天真可爱） | 0 / 2 |
| `xiaozhi` | 普通话 · 小智（严肃正式） | 0 / 3 |
| `xiaoman` | 普通话 · 小漫（活泼俏皮） | 0 / 4 |
| `xiaoya` | 普通话 · 小雅（端庄优雅） | 0 / 5 |
| `xiaotong` | 普通话 · 小童（阳光开朗） | 0 / 6 |
| `nan-xm-f` | 闽南语（厦门）· 女声 | 3 / 10 |
| `nan-xm-m` | 闽南语（厦门）· 男声 | 3 / 11 |
| `nan-xm-k` | 闽南语（厦门）· 童声 | 3 / 12 |
| `nan-jj-f` | 闽南语（晋江）· 女声 | 1 / 0 |
| `nan-jj-m` | 闽南语（晋江）· 男声 | 1 / 1 |
| `nan-zz` | 闽南语（漳州）· 默认 | 7 / 70 |
| `nan-tw` | 台湾闽南语 | 4 / 0 |
| `zh-tw` | 台湾普通话 | 2 / 0 |
| `en-us` | 英语（美式） | 5 / 0 |
| `en-gb` | 英语（英式） | 6 / 0 |

上游新增音色时不必等发版：`voice` 接受任意 `lanid-spkid` 组合，只要该组合在表内存在才放行，防止误填。

## 声音克隆

一次请求完成两步：上传参考录音拿到路径，再用该路径合成。两步由插件内部串起来，客户端只发一次请求，也只算一次调用。

```bash
curl https://你的网关/v1/audio/translations \
  -H "Authorization: Bearer $TOKEN" \
  -F "model=sy-tts" \
  -F "file=@ref.wav" \
  -F "prompt=这是用克隆音色合成的测试文本。" \
  -o clone.wav
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `model` | 是 | `sy-tts` |
| `file` | 是 | 参考录音，**只收 WAV**；3–15 秒、单人、无背景音乐效果最好。 |
| `prompt` | 是 | 要读的文字，1–1000 字。字段名沿用 translations 的 `prompt`。 |

返回同样是 `audio/wav`。参考录音会被上游保存一段时间，插件不返回、也不缓存它的路径，客户端每次克隆都要重新上传。

## 限制

- **只回 WAV。** 上游只会吐 16 kHz 单声道 PCM WAV，mp3、opus、aac 都不做转换；要别的格式自己 `ffmpeg -i out.wav -b:a 64k out.mp3`。
- **一次 1000 字，实际约 700 个中文字。** 文字是拼在 URL 里的，编码后太长会被上游服务器直接 414，插件在本地就拦住并告诉你大概能发多少。长文请客户端自己切段再合成。
- **克隆也要转 WAV。** 上传前自己转：`ffmpeg -i ref.mp3 -ar 16000 -ac 1 ref.wav`。
- **不做翻译。** 用 `en-us` 读中文只会读出中文发音的英文腔，插件不拦，因为上游也不拦。
- 上游不校验 `spkid` 是否合法，填错会静默回落成默认音色；本插件在本地校验，所以填错会报错。
- 静音、超长标点这类输入上游照收，返回的音频可能很短甚至接近空。
- 这是公开演示站，身份写死 `test123`，没有配额承诺；在意可用性就再挂一个渠道。

## 计费

**按次。** 配 `模型价格`（按次）即可，例如每次 ¥0.05 就填 `0.05`，不要配倍率。

原因是成本与调用次数一一对应：上游按次计，字数 1 字和 1000 字同价；换算成 token 反而失真（`/v1/audio/speech` 的音频 token 由宿主按时长折算，克隆那条路由拿不到时长字段）。不要在同一个模型上混用倍率与按次价格，宿主只认一个。

## 自测

```bash
# 固定音色
curl -sS "$BASE/ajax/proxy_tts?lanid=0&spkid=0&speed=1&volume=1&content=$(python3 -c 'import urllib.parse;print(urllib.parse.quote("测试"))')" -o t.wav
# 克隆两步
curl -sS -X POST "$BASE/ajax/voice_clone/upload" -F "wav_file=@t.wav;type=audio/wav" -F "file_type=upload_file"
curl -sS -X POST "$BASE/ajax/voice_clone" -F "text=克隆测试" -F "wav_file=<上一步的 path>" -o c.wav
```
