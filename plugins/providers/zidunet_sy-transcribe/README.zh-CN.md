---
locale: zh-CN
---
# 声云长音频转写

把长音频或视频整段转成文字，并给出毫秒级时间轴。上游是声云（天聪）演示服务，先提交任务、再轮询结果，插件在网关里把它包成一次同步调用。只有一个模型 `sy-transcribe`。

和 [`zidunet_sy-asr`](../zidunet_sy-asr) 走同一个入口 `/v1/audio/transcriptions`，靠模型名分流：`sy-asr` 是短音频同步识别、无时间轴；`sy-transcribe` 是长音频/视频、有分段。

## 渠道设置

- 渠道类型选 **任务插件 (61)**。
- API 地址填 `https://talented.sinicloud.com`。公开演示站，插件没有把它设为默认地址。
- 密钥随便填，上游不需要。
- 把 `sy-transcribe` 加到令牌可用模型里。

## 模型与接口

| 接口 | 作用 | 模型 |
| --- | --- | --- |
| `POST /v1/audio/transcriptions` | `multipart/form-data` 上传音频或视频，返回文本（可带时间轴或字幕）。 | `sy-transcribe` |

## 请求字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `file` | 是 | 音频或视频：`wav`、`mp3`、`m4a`、`aac`、`flac`、`ogg`、`opus`、`webm`、`mp4`、`mov`、`mkv`、`avi`、`m4v`、`3gp`、`amr`。 |
| `model` | 是 | `sy-transcribe` |
| `response_format` | 否 | `json`（默认）、`text`、`verbose_json`、`srt`、`vtt` |
| `language` | 否 | 忽略，模型只做普通话 |
| `prompt`、`temperature` | 否 | 忽略 |

```bash
curl https://你的网关/v1/audio/transcriptions \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@会议.mp4 \
  -F model=sy-transcribe \
  -F response_format=verbose_json
```

```json
{
  "task": "transcribe",
  "language": "zh",
  "duration": 4.219,
  "text": "今天下午三点开会,请大家提前准备材料。",
  "segments": [
    { "id": 0, "start": 0, "end": 2.1, "text": "今天下午三点开会," },
    { "id": 1, "start": 2.1, "end": 4.219, "text": "请大家提前准备材料。" }
  ]
}
```

`srt` / `vtt` 直接返回字幕文本，时间单位是秒（上游给毫秒，插件换算）。没有台词的片段会被略过；如果上游只给一句整段文本、分段全空，就按整段生成一条字幕。

## 限制

- **一次调用最多等约 3 分钟。** 上游是异步任务，插件替你在网关里轮询：第一次 1.5 秒、之后每 6 秒一次，最多 28 次（宿主的续请求上限是 32 次）。超时会返回 504，并带上上游的 task id，长素材请改用更小的切片。
- **只做普通话，不做方言。** 上游有多语种、方言分支，本插件不接。
- **字幕断句来自上游的分段**，不是按标点重新切；上游把整段合成一句时，字幕就只有一条。
- 上游对无法解码的容器不报错，会返回**空文本**（比如没有音轨的视频），别把空字符串当成"没人说话"之外的结论。
- 公开演示站，身份写死 `test123`，没有配额承诺。

## 计费

上游不返回用量，一次调用按 0 token 计。该模型请用**按次定价**（或按时长自行折算），不要配按 token 的倍率表达式。
