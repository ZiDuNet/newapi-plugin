---
locale: zh-CN
---
# 声云语音平台

一个渠道接入整套声云（天聪）演示服务：语音合成、声音克隆、119 语种与方言识别、带时间轴的音视频转写。**一个能力一个模型**，URL 仍是 OpenAI 原生路径（`/v1/audio/speech`、`/v1/audio/translations`、`/v1/audio/transcriptions`），由模型名决定落到哪个上游端点。

## 渠道设置

- 渠道类型选 **任务插件 (61)**，本插件不声明其它渠道类型。
- API 地址填 `https://talented.sinicloud.com`（公共演示站，不设为默认）。
- 密钥随便填：上游不需要密钥，`test123` 即可。
- 把要卖的模型都加进渠道和令牌：`sy-tts`、`sy-tts-clone`、`sy-asr`、`sy-asr-zh-en-yue`、`sy-asr-multilingual`、`sy-transcribe`、`sy-transcribe-submit`、`sy-transcribe-result`、`sy-summary`、`sy-denoise`。

## 模型与端点

| 模型 | 端点 | 用途 |
| --- | --- | --- |
| `sy-tts` | `POST /v1/audio/speech` | 固定音色合成，17 个音色 |
| `sy-tts-clone` | `POST /v1/audio/translations` | 用参考录音克隆音色 |
| `sy-asr` | `POST /v1/audio/transcriptions` | 一句话识别：普通话 / 闽南语 |
| `sy-asr-zh-en-yue` | `POST /v1/audio/transcriptions` | 中 / 英 / 粤识别 |
| `sy-asr-multilingual` | `POST /v1/audio/transcriptions` | 119 语种，或 `auto` 检测 |
| `sy-transcribe` | `POST /v1/audio/transcriptions` | 音视频转写，带时间轴与字幕 |
| `sy-transcribe-submit` | `POST /v1/audio/transcriptions` | 两段式第一步：提交，拿任务号 |
| `sy-transcribe-result` | `POST /v1/chat/completions` | 两段式第二步：用任务号查结果 |
| `sy-summary` | `POST /v1/chat/completions` | 转写文本 → 摘要，OpenAI chat 形状 |
| `sy-denoise` | `POST /v1/audio/translations` | 降噪，音频进、WAV 出 |

四条路由共用 `/v1/audio/transcriptions`，每条绑定一个精确模型名，请求只会落到模型对应的上游端点。

### `sy-tts` —— JSON 请求体

```json
{ "model": "sy-tts", "input": "今天下午三点开会。", "voice": "xiaoying", "response_format": "wav", "speed": 1, "volume": 1 }
```

- `input` 1–1000 字，超长会明确报 URL 超限。
- `voice` 可用别名，也可直接写 `lanid-spkid`：

| 分组 | 音色 |
| --- | --- |
| 普通话 | `xiaoying`、`xiaotian`、`xiaoguo`、`xiaozhi`、`xiaoman`、`xiaoya`、`xiaotong` |
| 闽南·厦门 | `nan-xm-f`、`nan-xm-m`、`nan-xm-k` |
| 闽南·晋江 | `nan-jj-f`、`nan-jj-m` |
| 闽南·漳州 | `nan-zz` |
| 闽南·台湾 | `nan-tw` |
| 台湾普通话 | `zh-tw` |
| 英语 | `en-us`、`en-gb` |

- 不传 `voice` 时用 `language` 取该分组默认音色：`zh`、`zh-tw`、`nan`、`nan-xm`、`nan-jj`、`nan-zz`、`nan-tw`、`en`、`en-us`、`en-gb`。未知值直接报错——上游遇到错音色会静默回落普通话。
- `response_format` 只支持 `wav`；`speed` 0.2–5，`volume` 0–1.5。输出固定 16 kHz 单声道 16 bit WAV。

### `sy-tts-clone` —— multipart

| 部件 | 内容 |
| --- | --- |
| `file` | 参考录音，**必须 WAV**（建议 3–15 秒） |
| `prompt` | 要用克隆音色朗读的文本，1–1000 字 |

插件先上传参考录音再合成，一次客户端请求 = 一次上游调用链 = 一次计费。mp3 请先转：`ffmpeg -i ref.mp3 -ar 16000 -ac 1 ref.wav`——上游只收 WAV，宿主不会代为转码。

### `sy-asr` —— multipart，仅 WAV

| 部件 / 字段 | 内容 |
| --- | --- |
| `file` | WAV 音频 |
| `language` | `putonghua`（默认）或 `minnanyu` |
| `response_format` | `json`（默认）或 `text` |

定位短音频（一句话）；长录音走 `sy-transcribe`。

### `sy-asr-zh-en-yue` —— multipart，仅 WAV

| 部件 / 字段 | 内容 |
| --- | --- |
| `file` | WAV 音频 |
| `language` | `zh`（默认）、`en`、`yue` |
| `response_format` | `json` 或 `text` |

### `sy-asr-multilingual` —— multipart，仅 WAV

| 部件 / 字段 | 内容 |
| --- | --- |
| `file` | WAV 音频 |
| `language` | 119 条表里的 id、别名（如 `en`）或 `auto` |
| `response_format` | `json` 或 `text` |

传 `auto` 时先做语种检测，返回 `{language:{id,code,name},confidence}` 而不是文本，需要再发一次请求带上返回的 id。语种选错不会报错，只会给出另一种语言的"看起来正确"的文本，所以 id 一律按表校验。

长文本塞不进一次调用：上游把文本放在 GET URL 里，中文约 650 字（编码后 6000 字符）就顶到预算，硬上限 1000 字。按上游前端自己的办法切：逐字累加到编码长度接近预算，优先在 `。！？.!?；;` 或换行后断开；逐段合成后拼接 PCM（各段都是 16 kHz 单声道 16 bit）。接口文档目录里的 `shengyun-tts-long-text.py` 就是这套逻辑，3 并发 + wave 合并。

### `sy-transcribe` —— multipart，音频或视频

| 部件 / 字段 | 内容 |
| --- | --- |
| `file` | wav、mp3、m4a、aac、flac、ogg、opus、webm、mp4、mov、mkv、avi、m4v、3gp、amr |
| `response_format` | `json`（默认）、`text`、`verbose_json`、`srt`、`vtt` |

两段式备选：`sy-transcribe-submit` 收同样的 multipart，约 1 秒返回 `{task_id, status, poll}`；再用 `{"task_id": "..."}` POST 到 `/v1/chat/completions` 的 `sy-transcribe-result` 取结果。等待由客户端控制，长录音不会再被网关超时截断。

上游只收文件；传 URL 会被拒（`请先下载视频`），实时 URL 转写走 socket，所以先下载媒体。长任务最多轮询 28 次（约 3 分钟），超时返回任务号。

## 计费

建议六个模型全部用 `model_price`（按次），每次请求永远是一条上游调用链，与时长、字数无关。价格表见接口文档。

## 需要知道的限制

- 识别与克隆**只收 WAV**，mp3 在发出上游请求前就被拒。
- 克隆挂在 `/v1/audio/translations`，因为它是唯一"文本 + 文件"都收的原生音频路径。
- 语音翻译（源语种 → 目标语种）上游没有 HTTP 端点，只有 socket.io，需要桥接服务，不在本插件范围内。
- 降噪、声纹、鉴伪、视频摘要上游存在但暂未开放。
