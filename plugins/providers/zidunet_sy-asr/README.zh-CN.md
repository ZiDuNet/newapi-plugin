---
locale: zh-CN
---
# 声云语音转文字

把 WAV 录音转成文字，上游是声云（天聪）演示服务。只有一个模型 `sy-asr`，普通话。

## 渠道设置

- 渠道类型选 **任务插件 (61)**。本插件不声明其它渠道类型。
- API 地址填 `https://talented.sinicloud.com`。因为这是公开演示站，插件没有把它设为默认地址。
- 密钥随便填：上游不需要密钥。填 `test123` 便于辨认。
- 把 `sy-asr` 加到令牌可用模型里。

## 模型与接口

| 接口 | 作用 | 模型 |
| --- | --- | --- |
| `POST /v1/audio/transcriptions` | 以 `multipart/form-data` 上传音频，返回文本。 | `sy-asr` |

`sy-asr` 只做普通话，而且不返回时间戳，所以 `response_format=verbose_json`、`srt`、`vtt` 会被拒绝，只能用 `json` 或 `text`。

## 请求字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `file` | 是 | **只接受 WAV。** 上游遇到 mp3 会回 `Server error.`，插件在发出请求前就拒掉。 |
| `model` | 是 | `sy-asr` |
| `response_format` | 否 | `json`（默认，`{"text": "..."}`）或 `text`（纯文本） |
| `language` | 否 | 忽略，模型只做普通话 |
| `prompt`、`temperature` | 否 | 忽略 |

```bash
curl https://你的网关/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@会议.wav \
  -F model=sy-asr \
  -F response_format=json
```

```json
{ "text": "今天下午三点开会。" }
```

## 限制

- 只吃 WAV。mp3、m4a、mp4 里的音轨要先转：`ffmpeg -i in.mp3 -ar 16000 -ac 1 out.wav`。
- 没有标点控制，也没有时间戳，整段就是一句话。
- 静音不会返回空结果，而是编一句话出来，别把空文本当成"没人说话"。
- 这是公开演示站，身份写死 `test123`，没有配额承诺；在意可用性就再挂一个渠道。

## 计费

上游不返回用量，一次调用按 0 token 计。请在该模型上用**按次定价**，不要配按 token 的倍率表达式。
