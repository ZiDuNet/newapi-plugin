---
translations:
  en: README.md
---
# Azure 语音

一个渠道接入 Azure AI Speech：**合成**走 `POST /v1/audio/speech`，**识别**走 `POST /v1/audio/transcriptions`，对外是 OpenAI 音频协议，两个模型共用一份订阅密钥。

## 渠道配置

- 渠道类型：**任务插件（61）**。
- Base URL 随便填，两个真实地址都在渠道设置里（`合成地址`、`转写地址`），换区域改那里。
- 密钥：资源的**订阅密钥**（不是 10 分钟的 token），上游用 `Ocp-Apim-Subscription-Key` 传。
- 模型：把 `azure-tts`、`azure-stt` 加到渠道、令牌和分组里。

默认值（按 `eastus` 实测）：

| 设置 | 默认 |
| --- | --- |
| 合成地址 | `https://eastus.tts.speech.microsoft.com/cognitiveservices/v1` |
| 转写地址 | `https://eastus.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2024-11-15` |
| 默认音色 | `zh-CN-XiaoxiaoNeural` |
| 默认语种 | `zh-CN` |

合成和识别在两个不同的主机上（`eastus.tts…` 和区域的 `eastus.api…`），所以插件把它们放进渠道设置，而不是靠一个 Base URL。换区域除了改这两条地址，`eastus` 之外的主机不会自动进 `allowedHosts`；中继本身不受限。

## `azure-tts` — `POST /v1/audio/speech`

```json
{ "model": "azure-tts", "input": "今天下午三点开会。", "voice": "zh-CN-XiaoxiaoNeural", "response_format": "mp3", "speed": 1 }
```

| 参数 | 说明 |
| --- | --- |
| `input` | 1–10 000 字符 |
| `voice` | Azure 音色全名，或 OpenAI 音色名（见下） |
| `language` | SSML 的 `xml:lang`，如 `zh-CN`、`en-US` |
| `response_format` | `mp3`（默认）、`wav`、`opus`、`pcm` |
| `speed` | 0.25–4，写成 SSML 的 `prosody rate` |
| `style` | 可选 SSML 风格，如 `cheerful`、`newscast`（不是每个音色都有） |
| `pitch` | 可选 `prosody pitch`，如 `+2st` |

输出：`mp3` 24 kHz 96 kbps、`wav` 24 kHz 16 bit 单声道 PCM、`opus` Ogg Opus、`pcm` 裸 24 kHz 16 bit 单声道。

OpenAI 那 13 个音色名会映射到中文神经音色，老客户端不用改：`alloy`/`nova` → `zh-CN-XiaoxiaoNeural`，`echo` → `zh-CN-YunxiNeural`，`onyx` → `zh-CN-YunjianNeural`，`fable` → `zh-CN-XiaoyiNeural`，`shimmer` → `zh-CN-XiaohanNeural`，其余落到相邻的 `zh-CN` 音色。拼错的音色名直接报错，不会静默换音色。

### 长度、耗时与体积（实测）

| 字符数 | 耗时 | 音频 |
| --- | --- | --- |
| 1 500 | 4.8 秒 | 2.8 MB |
| 3 000 | 5.8 秒 | 5.7 MB |
| 6 000 | 12.5 秒 | 11 MB |
| 20 000 | 40 秒 | 37 MB |

`eastus` 连 22 000 汉字（66 KB SSML）都返回 200，文档写的 64 KB 与 10 分钟上限在这个端点并未生效。插件仍然卡在 10 000 字符：再往上耗时和响应体积比字数更难受。长文本请分多次请求；插件拼不了音频，宿主没有给 base64 解码。

## `azure-stt` — `POST /v1/audio/transcriptions`

multipart：`file` + 表单字段。

| 字段 | 说明 |
| --- | --- |
| `file` | 录音，小于 5 小时、500 MB；mp3、wav、flac、ogg/opus、m4a、wma、aac、amr、webm |
| `language` | locale（`zh-CN`、`en-US`、`ja-JP`）或短名（`zh`、`en`、`yue`）；`auto` 或不传交给 Azure 探测 |
| `response_format` | `json`（默认）、`text`、`verbose_json`、`srt`、`vtt` |
| `prompt` | 自由文本，作为 `biasing.phrases` 送上游，专有名词有用 |
| `diarization` | `true` 打开 `diarization.enabled`，最多 8 个说话人，`verbose_json` 的分段会带 `speaker` |

走的是**快速转写**接口：同步、比实时快、自带标点和字级偏移。实测 3.5 分钟 mp3 3.8 秒返回，也是最便宜的一条路：每音频小时 $0.36。

`verbose_json` 回 `{task, language, duration, text, segments[]}`；`phraseList` 在 `api-version=2024-11-15` 会被拒（400 Invalid JSON format），同样的词得放在 `biasing` 里，插件已经这么做；`srt`/`vtt` 由短语偏移生成，精确到毫秒。没有流式，也没有 `translate`：Azure 翻译是另一个端点，而宿主的 `/v1/realtime` 本来就透传不了二进制帧。

## 价格（Azure S0，美元）

| 能力 | 官方单价 |
| --- | --- |
| 神经 TTS（实时与批量） | $15 / 百万字符 |
| 神经 HD TTS | $30 / 百万字符 |
| 快速转写 | $0.36 / 音频小时 |
| 实时转写 | $1 / 音频小时 |

每月免费额度：50 万字符 TTS、5 小时实时转写。

### 在 New API 里怎么定价

- `azure-tts`：给**输入**按 token 定价（1 字符 = 1 输入 token，宿主会估算），音频输出单价填 0。按次定价不可取：20 字和 10 000 字的成本差三个数量级。
- `azure-stt`：响应里没有 token，只能**按次**定价。按 $0.36/小时折算，一次 3 分钟的录音成本约 $0.018，按你常见的片段长度设单价即可。

## 常见故障

| 现象 | 原因 |
| --- | --- |
| `azure_unauthorized` | 密钥错，或密钥所属区域与地址主机不一致 |
| `azure_rate_limited` | S0 每秒 30 次事务，F0 每分钟 20 次 |
| `azure_upstream_error` 且提示 `definition` | 转写表单被拒，检查 `language` |
| 500 `convert_request_failed` | 插件拒绝了请求，消息里写明字段 |
| 返回空音频 | 该音色没有这个 `style`，或 `style` 对该音色不存在 |

## 自测

```bash
# 直接打上游，不经网关
curl -sS -X POST "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1" \
  -H "Ocp-Apim-Subscription-Key: $KEY" -H 'Content-Type: application/ssml+xml' \
  -H 'X-Microsoft-OutputFormat: audio-24khz-96kbitrate-mono-mp3' \
  --data-binary '<speak version="1.0" xml:lang="zh-CN"><voice name="zh-CN-XiaoxiaoNeural">测试</voice></speak>' -o out.mp3
curl -sS -X POST "https://eastus.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2024-11-15" \
  -H "Ocp-Apim-Subscription-Key: $KEY" -F 'audio=@out.mp3;type=audio/mpeg' -F 'definition={"locales":["zh-CN"]}'
```

## 发音人与语种名单

`docs/voices/azure-speech-voices.md` 是全部 1041 个发音人、154 个语种（中文 99 个，带性别、类型、风格）；同名 `.json` 是同一份数据。用文件里的 `voices/list` curl 随时重拉。
