# 语音合成发音人 · 使用说明书

面向调用方和运营：怎么挑音色、怎么填参数、哪些坑会白花钱。名册本体在同目录 `azure-speech-voices.md`（人读）和 `azure-speech-voices.json`（机读）。**接口文档 `docs/openapi/azure-speech.json` 里已经把 1041 个音色做成 `voice` 的下拉枚举，每个取值带中文含义（语种 · 性别 · 类型 · 风格数），154 个语种也带中文名——调接口时不用回来翻这份名单。**

## 一、先弄明白三件事

1. **音色名就是参数值。** 形如 `zh-CN-XiaoxiaoNeural`、`zh-CN-Xiaoxiao:DragonHDFlashLatestNeural`、`en-US-AriaNeural`。开头两段是语种（`zh-CN`），最后一定是 `Neural`，中间的 `:XXX` 是 HD/MAI 系列的型号后缀。
2. **语种由音色决定，不由请求决定。** 插件把音色的前两段拿去做 SSML 的 `xml:lang`；请求里的 `language` 只是覆盖项，写错会引起语种不匹配。
3. **文本语言必须和音色语种一致。** 中文文本配 `en-US-*` 音色，上游返回 HTTP 200 但音频是 0 字节——钱照扣、听不到声。插件 1.0.2 起在网关侧直接拒绝这种组合。

## 二、怎么挑音色

| 场景 | 推荐音色 | 说明 |
| --- | --- | --- |
| 通用女声、客服播报 | `zh-CN-XiaoxiaoNeural` | 也是最稳的默认值，风格多达十余种 |
| 男声、新闻播报 | `zh-CN-YunyangNeural` | 语速稳，适合长文本 |
| 年轻男声、口语 | `zh-CN-YunxiNeural` | 短视频、轻松场景 |
| 沉稳男声 | `zh-CN-YunjianNeural` | 解说、纪录片 |
| 儿童 / 绘本 | `zh-CN-XiaoshuangNeural` | 童声，速度偏快 |
| 粤语 | `zh-HK-HiuMaanNeural`、`zh-HK-WanLungNeural` | 粤语只有一个地区（zh-HK） |
| 台湾普通话 | `zh-TW-HsiaoChenNeural`、`zh-TW-YunJheNeural` | 用词与大陆不同，别混 |
| 方言口音 | `zh-CN-liaoning-*`、`zh-CN-sichuan-*`、`zh-CN-shaanxi-*` 等 | 名册里 locale 带方言标记的那几行 |
| 高保真（贵一倍） | 名册里 `类型 = NeuralHD` 的，如 `zh-CN-Xiaoxiao:DragonHDFlashLatestNeural` | $30/百万字符，短广告、品牌片值得，长文本不划算 |

挑的时候三步：先按语种筛 → 再看类型（Neural / NeuralHD） → 最后看风格清单里有你要的情绪。

## 三、参数怎么写

```json
{
  "model": "azure-tts",
  "input": "各位同事，评审在十分钟后开始。",
  "voice": "zh-CN-XiaoxiaoNeural",
  "response_format": "mp3",
  "speed": 1,
  "style": "newscast",
  "pitch": "+1st"
}
```

| 参数 | 取值 | 注意 |
| --- | --- | --- |
| `voice` | 名册里的 `shortName` | 拼错直接报错，不会静默换音色 |
| `language` | `zh-CN`、`en-US`… | 一般不用填，填了要跟音色一致 |
| `response_format` | `mp3` / `wav` / `opus` / `pcm` | mp3 适合网页，wav 适合后期，pcm 适合电话网关 |
| `speed` | 0.25–4 | 1 为原速；写成 SSML 的百分比，会与原音色语速叠加 |
| `style` | 名册 `风格` 列里有的名字 | 音色不支持该风格时上游回空音频，等于白付钱 |
| `pitch` | `+2st`、`-1st` | 半音为单位 |

OpenAI 音色名也能用（`alloy`、`nova`、`echo`、`onyx`、`fable`、`shimmer` 等 13 个），分别落到一个中文音色；这是给老客户端兜底的，新接入直接用名册里的全名。

## 四、会踩的坑

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 200 但音频 0 字节 | 文本语言与音色语种不一致；或该音色没有这个 `style` | 换音色 / 去掉 `style`；1.0.2 起语种不匹配会被网关拦住 |
| `voice` 报"没有这个音色" | 名字拼错，或用了别的区域的专有音色 | 从名册复制，别手打 |
| 中文被读成英文腔 | 用了 `en-US-*` 音色读中文 | 换 `zh-*` |
| 数字被读成"3:00" | 上游把数字规范化了 | 想要纯中文读法，把文本写成"下午三点" |
| 长文本超时 | 10 000 字符上限，且耗时线性增长 | 分段请求；3 000 字约 12.6 秒 |
| 响应头都是 `audio/mpeg` | 网关版本旧 | 升级插件到 1.0.1 以上 |

## 五、计费对照

| 类型 | 官方单价 | 1 万字符成本 |
| --- | --- | --- |
| Neural（标准） | $15 / 百万字符 | 约 $0.15（≈¥1.07） |
| NeuralHD / MAI | $30 / 百万字符 | 约 $0.30（≈¥2.14） |

插件按输入字符计费（1 字符 = 1 输入 token），音频输出单价填 0。

## 六、名单怎么更新

上游随时会加音色（这次拉取是 1041 个，2026-12-12）：

```bash
curl -s 'https://eastus.tts.speech.microsoft.com/cognitiveservices/voices/list' \
  -H "Ocp-Apim-Subscription-Key: $KEY" -o voices.json
```

拿到 JSON 后覆盖 `azure-speech-voices.json`，重生成 Markdown，并把新名单同步进 `docs/openapi/azure-speech.json` 的 `voice.enum` / `x-voices` 和 `language.x-locales`——三处不同步，接口文档就会和实际能力对不上。换区域只改主机名里的 `eastus`。

## 七、为什么没有在线 `list` 接口

宿主的插件只能接管已经存在的原生路径（`/v1/audio/speech`、`/v1/audio/translations`、`/v1/audio/transcriptions`、`/v1/chat/completions`），自定义路径属于任务型插件的 `routes`，而任务插件只为生图/生视频/生音乐设计，硬塞一个语音插件进去会让渠道类型、计费、任务队列全部错位。所以名单以静态文件交付，配一行 curl 刷新；真要在线上查询，正确做法是在网关前面挂一个只读小服务，而不是往插件里加。
