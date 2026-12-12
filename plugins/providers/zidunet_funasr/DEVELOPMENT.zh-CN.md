# 开发说明

## 上游契约

渠道 Base URL 指向一个自建网关，网关背后是只会说 WebSocket 的 FunASR 服务。网关实现见 `funasr-asr-gateway/server.py`：收 OpenAI multipart，ffmpeg 解成 16 kHz 单声道 PCM16，按静音点切长音频，每段开一条 WebSocket 会话，最后按 OpenAI 形状返回。

| 请求 | 含义 |
| --- | --- |
| `POST {base}/v1/audio/transcriptions` | multipart：`file` 必填，另有 `mode`（`offline`/`2pass`）、`response_format`、`language`、`prompt` |
| `GET {base}/health` | 存活检查，同时报上游地址与默认模式 |

返回：`json` 给 `{"text": "..."}`，`text`/`srt`/`vtt` 给纯文本，`verbose_json` 给完整转写对象。失败是 `{"error": {"message": "..."}}`：上传有问题 4xx，上游失败 502，超时 504。

## 钩子分工

| 钩子 | 作用 |
| --- | --- |
| `convertRequest` | 校验 multipart 与格式，模型映射成 `mode`，透传 `language` 与 `prompt` |
| `convertResponse` | `json`/`verbose_json` 原样透出，文本类自己渲染，失败转成网关错误 |

没有任务钩子、不轮询、不产出产物：转写是同步的。

## 不能回退的决定

- 是 provider 插件，不是 task。宿主的 task 只给 `/v1/videos`、`/v1/images`、`/v1/responses`，音频只能走中继。
- 插件不直接连上游 WebSocket。插件拿不到客户端上传的字节（`req.form.files` 只有 field、filename、type、size），`/v1/realtime` 又是原样透传不做转换，所以协议翻译只能发生在网关进程里。
- `mode` 做成表单字段而不是环境变量，这样一个网关能同时服务两个模型。
- 报错要带上网关自己的文案：网关能区分坏文件（400）、上游失败（502）、超时（504），这些信息值得保留。

## 校验

```bash
node skill/scripts/plugin_lint.mjs plugins/providers/zidunet_funasr/1.0.0/plugin.js
node skill/scripts/fixture_test.mjs plugins/providers/zidunet_funasr/1.0.0/plugin.js dev/fixtures/zidunet_funasr.golden.json
```

上线前用真实音频打一次 8099 上的网关。

## 发布

新开版本目录、changelog 与 `plugin.js` 同放、用 `tools/pluginindex` 重新生成 `index.json`、推远端。
