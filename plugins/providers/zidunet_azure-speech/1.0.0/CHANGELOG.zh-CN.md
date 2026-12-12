---
changelogVersion: 1
plugin: "zidunet_azure-speech"
version: "1.0.0"
locale: "zh-CN"
---
# 更新记录

## [1.0.0]

### 新增

- 文字转语音 `azure-tts`，入口 `POST /v1/audio/speech`：输出 mp3、wav、opus、pcm，语速 0.25–4，可选 `style` 风格与 `pitch` 音高，1041 个发音人都能用全名调用。
- 语音转文字 `azure-stt`，入口 `POST /v1/audio/transcriptions`：同步返回，单文件小于 5 小时、500 MB，输出 json、text、verbose_json、srt、vtt。
- 请求不给语种时用 `auto` 自动探测；`prompt` 作为热词送入上游；`diarization` 打开说话人分离，`verbose_json` 的每段会带 `speaker`。
- OpenAI 音色名（`alloy`、`nova`、`echo` 等）继续可用，各自映射到一个中文发音人；拼错的音色名直接报错，不会静默换音色。
- 两个方向共用一个渠道和一份订阅密钥；两个上游主机放进渠道设置（`合成地址`、`转写地址`），换区域只改配置，默认 `eastus`。

### 已知限制

- 单次合成最多 10 000 字符，更长的文本要分多次请求：插件拼不了音频。
- 没有流式，也没有翻译：识别是一次性同步返回，长录音请把客户端超时给到 120 秒以上。
