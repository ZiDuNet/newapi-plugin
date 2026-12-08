---
locale: zh-CN
---
# 声云语音识别

短音频转文字，三个模型挂在同一个客户端路径上，按 `model` 分流：

| 模型 | 能力 | 上游 |
| --- | --- | --- |
| `sy-asr` | 普通话、闽南语（一句话识别） | `POST /ajax/wechat/dotcasr_proxy` |
| `sy-asr-zh-en-yue` | 中文、英文、粤语 | `POST /ajax/asrfile` |
| `sy-asr-multilingual` | 119 种语言 + 19 种中文方言，支持 `auto` 检测语种 | `POST /multilingual_asr/api/recognize` / `detect_language` |

需要时间轴或字幕请用 `sy-transcribe`。

## 渠道设置

- 渠道类型选 **任务插件 (61)**。本插件不声明其它渠道类型。
- API 地址填 `https://talented.sinicloud.com`。这是公开演示站，插件没有把它设为默认地址。
- 密钥随便填：上游不需要密钥。填 `test123` 便于辨认。
- 把三个模型都加到令牌可用模型里。

## 接口

`POST /v1/audio/transcriptions`，multipart 上传，JSON 返回。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `model` | 是 | 上面三个之一 |
| `file` | 是 | 音频文件，**只收 WAV** |
| `response_format` | 否 | `json`（默认，返回 `{"text":"…"}`）或 `text`（纯文本）；`verbose_json`、`srt`、`vtt` 没有时间轴，会被拒绝 |

### `sy-asr` 的 `language`

`putonghua`（默认，别名 mandarin / zh / 普通话）或 `minnanyu`（别名 minnan / 闽南语）。

### `sy-asr-zh-en-yue` 的 `language`

`zh`（默认，别名 chinese / mandarin / 中文 / 普通话）、`en`（english / 英文 / 英语）、`yue`（cantonese / 粤语 / 广东话）。

三个语种是三个独立上游模型，**不自动识别语言**：选错会得到音译文本（实测用英文模型识别中文会回拼音串）。

### `sy-asr-multilingual` 的 `language`

必填。三种写法都行：

- 语言 id：`"0"` 汉语、`"1"` 英语、`"2"` 日语、`"4"` 粤语、`"102"` 四川话…
- 常用别名：`zh` `en` `ja` `ko` `yue` `fr` `de` `ru` `ar` `es` `it` `vi` `th` `id` `ms` `hi`
- 语言名：`"Chinese 汉语"`、`"四川话"`

`language=auto` 只做语种检测：

```json
{"language": {"id": "0", "code": "zh", "name": "Chinese 汉语"}, "confidence": 1}
```

检测完再带该 id 调一次取文本。完整 119 条见接口文档里的《声云语言对照表》。

## 示例

```bash
curl https://你的网关/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F "model=sy-asr" -F "file=@clip.wav" -F "language=putonghua"
```

```json
{"text": "今天下午三点开产品评审会，请准时到二号会议室。"}
```

## 限制

- **只收 WAV。** 上游对 mp3 返回 HTTP 200 + `Server error.`，插件按文件名/MIME 提前拒绝。转换：`ffmpeg -i in.mp3 -ar 16000 -ac 1 in.wav`。
- **不支持音频 URL。** 插件只能转发客户端已上传的文件，不能代下载。
- **一句话识别，不做长音频。** 上游这条链路适合几十秒内的短音频；长音频与视频用 `sy-transcribe`。
- **不做说话人分离。**
- 上游业务失败常以 HTTP 200 + `{"state":"Error","msg":…}` 返回，插件统一翻成 502 并带上游原文。

## 计费

**按次。** 三个模型各自配「模型价格」，不要配倍率。上游按调用收费，音频长度不影响成本。

## 自测

```bash
# 一句话
curl -sS -X POST https://talented.sinicloud.com/ajax/wechat/dotcasr_proxy \
  -F "wav_file=@clip.wav;type=audio/wav" -F "asr_type=putonghua"
# 中英粤
curl -sS -X POST https://talented.sinicloud.com/ajax/asrfile \
  -F "wav_file=@clip.wav;type=audio/wav" -F "file_type=upload_file" -F "type=asr"
# 多语种
curl -sS -X POST https://talented.sinicloud.com/multilingual_asr/api/recognize \
  -F "audio_file=@clip.wav;type=audio/wav" -F "language_id=0"
```
