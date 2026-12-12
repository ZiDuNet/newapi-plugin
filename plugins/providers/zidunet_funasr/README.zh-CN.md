---
plugin: "zidunet_funasr"
---
# FunASR 语音识别网关

一个渠道接入自建 FunASR 网关的语音转写。网关是那个只会说 WebSocket 的上游的 HTTP 外壳：它按静音点切长音频、并行送上游，再按 OpenAI 的形状返回。

## 先准备网关

跑起来 `funasr-asr-gateway`（一个 Python 文件加 ffmpeg）。它提供 `POST /v1/audio/transcriptions`、`GET /v1/models`、`GET /health`，设了 `AUTH_TOKEN` 就校验。

## 渠道配置

1. 新建渠道，选列出本插件的类型，绑定 `zidunet_funasr`。
2. Base URL：网关地址。默认 `http://funasr-gateway:8099` 是 compose 服务名，同网络内可直接用；不在同一网络就填主机地址，例如 `http://10.0.0.5:8099`。
3. 密钥：网关的 `AUTH_TOKEN`；网关没设就随便填。
4. 模型：`funasr`、`funasr-2pass`。
5. 计费：按次。转写没有可结算的输出量，按字符又需要网关不上报的长度。

## 模型

| 模型 | 行为 |
| --- | --- |
| `funasr` | 每段一遍出结果：最快，不做标点精修，只有整段时长 |
| `funasr-2pass` | 流式 + 句尾精修：慢一倍，带逐字时间戳可做字幕 |

## 调用

```bash
curl http://网关地址:8099/v1/audio/transcriptions \
  -H "Authorization: Bearer sk-xxx" \
  -F "file=@会议.mp3" \
  -F "model=funasr" \
  -F "response_format=json"
```

- `file` 必填，ffmpeg 能解的格式都行，网关自己转 16 kHz 单声道。
- `response_format`：`json`（`{"text": "..."}`）、`text`、`srt`、`vtt`、`verbose_json`。
- `language` 仅作参考；写 `auto` 交给网关判断。
- `prompt` 当热词，空格或换行分隔，最多 200 字符。

长录音仍是一次请求：网关按静音切段并行跑，两小时音频约五分钟出结果。客户端超时给到十分钟，网关那侧 `RELAY_TIMEOUT` 保持 0。
