---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

七条不能松的决定，每条都来自实测或宿主源码，不是偏好。

1. **两个主机，所以两个渠道设置。** 合成在 `<region>.tts.speech.microsoft.com`，转写在 `<region>.api.cognitive.microsoft.com`，两个主机互不服务对方的路径（都是 404）。一条中继路由只能在一个 Base URL 里选路径，因此 `upstream_path` 以 `{config.tts_url}` / `{config.stt_url}` 开头，区域变成配置。`channelConfig` 的 `url` 字段不允许带 query，所以 `?api-version=` 放在路由的 `upstream_path` 里。
2. **订阅密钥走 `Ocp-Apim-Subscription-Key`。** `Authorization: Bearer` 只有 Azure OpenAI 认，Speech 不认；所以每条路由都声明 `auth: {type: "header", name: "Ocp-Apim-Subscription-Key", value: "{api_key}"}`。
3. **识别用快速转写，不是短音频 REST。** `…/speech/recognition/conversation/cognitiveservices/v1` 大约 60 秒就到顶；`speechtotext/transcriptions:transcribe` 支持 5 小时、500 MB，同步且比实时快，价格 $0.36/小时 对 $1/小时。两者都于 2026-12-12 实调过。
4. **`api-version=2024-11-15` 拒绝 `phraseList`。** 返回 400 `Definition: Invalid JSON format`；同样的词组放在 `biasing.phrases` 下正常。不要把它改回 `phraseList`。
5. **插件不拼音频。** `utils` 没有普通 base64 解码，拼接 SSML 分段会得到坏字节。上限 10 000 字符，报错里写明分段。实测 20 000 字符也返回 200，但 40 秒、37 MB——上游自身的限制不是瓶颈。
6. **`voice` 只校验形状，不校验清单。** Azure 有 1041 个发音人，未知名字会报错，所以插件只检查 `xx-XX-NameNeural`；OpenAI 音色名做了映射让老客户端可用，拼错的仍然报错。
7. **计费两侧不对称。** 合成的输入字符就是输入 token（宿主估算），音频时长宿主也能读；识别没有 token，只能按次。不要为识别伪造 `usage`。

## 校验

```bash
node <skill>/scripts/plugin_lint.mjs plugins/providers/zidunet_azure-speech/1.0.0/plugin.js
node <skill>/scripts/fixture_test.mjs plugins/providers/zidunet_azure-speech/1.0.0/plugin.js dev/fixtures/zidunet_azure-speech.golden.json
```

fixture 30 条：两个模型的请求构造、每条拒绝消息、五种 `response_format` 的响应映射，以及 401/429/HTML 错误路径。

## 发布步骤

1. 新开版本目录，`1.0.0` 不动。
2. 写 `CHANGELOG.md`（英文，带 `translations` 映射）与 `CHANGELOG.zh-CN.md`。
3. `zip -X` 版本目录里的文件到 `dist/zidunet_azure-speech-<version>.zip`。
4. `cd tools/pluginindex && go run . generate ../.. && go run . check ../..`。
5. 版本目录、fixture、zip、OpenAPI 文件和 `index.json` 一起提交。
