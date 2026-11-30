# Community 市场里的插件（开发参考）

源：<https://www.newapi.ai/api/v1/community/index.json>（官方站 `www.newapi.ai` 托管的聚合索引，2026-12 快照，45 个插件）。

## 这个源跟官方仓库源的区别（读之前先看）

| 维度 | 官方仓库源 `QuantumNous/new-api-plugins` | 社区源 `www.newapi.ai/api/v1/community` |
| --- | --- | --- |
| 宿主 | 一个 Git 仓库，`raw.githubusercontent.com` 直接服务 | 官方站点服务端，文件**按 `sha256` 镜像**到 `files/<sha256>`，不在 GitHub 上 |
| 版本路径 | `plugins/tasks/<key>/<version>/plugin.js` | `files/<sha256>`（路径即哈希） |
| 作者信息 | 无（meta.author 自述） | 每个插件带 `repo`、`author.login/url`、`website`、`installs30d`、`recommended` |
| 追溯源码 | 路径就是源码路径 | 版本的 `readme.sourceUrl` 钉在作者仓库的具体 commit blob 上 |
| 撤销机制 | 无 | 顶层 `revoked[]` 列出被下架的 `sha256` + 原因 |
| 上架方式 | 往官方仓库提 PR | 站点 “Publish a plugin” 绑定作者仓库（会校验仓库 owner），抓 tag 自动镜像 |

结论：社区插件**没有统一仓库可以 clone**，要读源码就按 `repo` 字段逐个 clone；文件内容以 `files/<sha256>` 为准，`repo` 里可能是更新的版本。

## 用法建议

1. 想找“某个厂商怎么接”的实现，先在下面表里按厂商/能力定位，再 `git clone` 对应 `repo`，读它的 `plugin.js`。
2. 注意许可：这些是第三方作者仓库，不是官方仓库，抄代码前确认其 LICENSE。
3. 只把 `repo` 里的实现当**写法参考**，契约仍以本 Skill 的 `references/v1.d.ts` 与 `references/task-plugin.md` 为准。
4. 索引本身只用来看：谁解决了同类问题、用了哪些 `protocols`、配了几条 `relay`、`channelTypes` 怎么填。

## 插件清单（按 30 天安装量排序）

| 插件 key | 名称 | 作者 | 形态 | 模型数 | 最新版 | 30 天安装 | 协议 | relay | 仓库 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `byaiden_minimax` | MiniMax | ByAiden | task+provider | 30 | 2.2.0 | 124 | openai_image,openai_responses,openai_video | 6 | https://github.com/ByAiden/newapi-minimax-plugin |
| `feitianbubu_search` | Web Search | feitianbubu | task | 6 | 1.1.0 | 119 | — | — | https://github.com/feitianbubu/new-api-plugin-search |
| `byaiden_gemini` | Gemini (Gemini API) | ByAiden | task+provider | 21 | 2.1.0 | 95 | openai_responses,openai_video | 12 | https://github.com/ByAiden/newapi-gemini-plugin |
| `byaiden_secret_guard` | Secret Guard | ByAiden | transform | — | 1.0.1 | 64 | — | — | https://github.com/ByAiden/newapi-secret-guard-plugin |
| `seefs001_comfyui` | ComfyUI | seefs001 | task | 1 | 1.0.0 | 58 | openai_image | — | https://github.com/seefs001/new-api-plugin-comfyui |
| `byaiden_ark` | Volcengine Ark | ByAiden | task+provider | 24 | 1.1.0 | 54 | openai_image,openai_video | 5 | https://github.com/ByAiden/newapi-ark-plugin |
| `byaiden_content_guard` | Content Guard | ByAiden | transform | — | 1.0.1 | 50 | — | — | https://github.com/ByAiden/newapi-content-guard-plugin |
| `byaiden_bailian` | Alibaba Cloud Bailian | ByAiden | task+provider | 53 | 1.4.0 | 49 | openai_image,openai_video | 7 | https://github.com/ByAiden/newapi-bailian-plugin |
| `byaiden_upstream_balance` | Upstream Balance | ByAiden | provider | 1 | 1.0.1 | 41 | — | 6 | https://github.com/ByAiden/newapi-upstream-balance-plugin |
| `gorquan_muse` | Muse | gorquan | task | 1 | 1.2.3 | 37 | openai_image | — | https://github.com/gorquan/new-api-plugin-muse |
| `byaiden_hunyuan` | Tencent Cloud TokenHub: Hunyuan & Kling | ByAiden | task+provider | 31 | 1.3.0 | 33 | openai_image,openai_video | 5 | https://github.com/ByAiden/newapi-hunyuan-plugin |
| `visduo_endpoint-restriction` | Endpoint Restriction | visduo | transform | — | 1.3.0 | 31 | — | — | https://github.com/visduo/new-api-plugin-endpoint-restriction |
| `visduo_error-webhook` | Error Webhook | visduo | transform | — | 1.0.0 | 31 | — | — | https://github.com/visduo/new-api-plugin-error-webhook |
| `feitianbubu_volc_visual` | Volcengine Visual | feitianbubu | task | 1 | 1.0.0 | 30 | openai_responses | — | https://github.com/feitianbubu/new-api-plugin-volc-visual |
| `byaiden_xai` | xAI Grok | ByAiden | task+provider | 13 | 1.0.0 | 28 | openai_image,openai_video | 5 | https://github.com/ByAiden/newapi-xai-plugin |
| `gorquan_grok_image` | Grok Image | gorquan | task | 4 | 1.2.9 | 27 | openai_image | — | https://github.com/gorquan/new-api-plugin-grok-image |
| `changeyu0229_luma` | Luma | ByAiden | task | 3 | 1.2.0 | 26 | openai_image,openai_video | — | https://github.com/ByAiden/newapi-luma-plugin |
| `byaiden_gemini_vertex` | Veo 3.1 & Gemini Omni (Vertex AI) | ByAiden | task | 4 | 1.2.0 | 25 | openai_responses,openai_video | — | https://github.com/ByAiden/newapi-gemini-vertex-plugin |
| `byaiden_fal` | fal.ai | ByAiden | task | 37 | 1.2.0 | 21 | openai_image,openai_video | — | https://github.com/ByAiden/newapi-fal-plugin |
| `xuu1998_ollama_cloud_tools` | Ollama Cloud Tools | xuu1998 | task | 6 | 1.0.5 | 21 | — | — | https://github.com/xuu1998/ollama-cloud-tools |
| `byaiden_heygen` | HeyGen | ByAiden | task | 7 | 1.2.0 | 20 | openai_video | — | https://github.com/ByAiden/newapi-heygen-plugin |
| `byaiden_tripo` | Tripo | ByAiden | task | 11 | 1.1.0 | 20 | — | — | https://github.com/ByAiden/newapi-tripo-plugin |
| `byaiden_flux` | FLUX | ByAiden | task | 15 | 1.1.1 | 19 | openai_image | — | https://github.com/ByAiden/newapi-flux-plugin |
| `byaiden_ollama_rerank` | Ollama Rerank | ByAiden | provider | 1 | 1.2.0 | 19 | — | 2 | https://github.com/ByAiden/newapi-ollama-rerank-plugin |
| `rexcoding-yu_artdance` | ArtDance Video | RexCoding-Yu | task | 10 | 1.0.2 | 19 | openai_responses | — | https://github.com/RexCoding-Yu/artdance-plugin |
| `byaiden_pixverse` | PixVerse | ByAiden | task | 7 | 1.1.1 | 18 | openai_video | — | https://github.com/ByAiden/newapi-pixverse-plugin |
| `byaiden_replicate` | Replicate | ByAiden | task | 11 | 1.1.1 | 18 | openai_image,openai_video | — | https://github.com/ByAiden/newapi-replicate-plugin |
| `visduo_deepseek-reasoning-fix` | DeepSeek reasoning_content fix | visduo | transform | — | 1.0.1 | 18 | — | — | https://github.com/visduo/new-api-plugin-deepseek-reasoning-fix |
| `byaiden_runway` | Runway | ByAiden | task | 6 | 1.1.1 | 17 | openai_image,openai_video | — | https://github.com/ByAiden/newapi-runway-plugin |
| `visduo_kimi-request-guard` | Kimi Request Guard | visduo | transform | — | 1.1.4 | 17 | — | — | https://github.com/visduo/new-api-plugin-kimi-request-guard |
| `byaiden_elevenlabs` | ElevenLabs | ByAiden | provider | 8 | 1.0.2 | 16 | — | 1 | https://github.com/ByAiden/newapi-elevenlabs-plugin |
| `fatwang2_search1api` | Search1API | fatwang2 | task | 9 | 1.0.3 | 16 | — | — | https://github.com/fatwang2/newapi-search1api |
| `visduo_ais-file-oss` | EchoStack File OSS | visduo | task | 1 | 3.4.0 | 15 | — | — | https://github.com/visduo/new-api-plugin-ais-file-oss |
| `visduo_ais-image-generations` | EchoStack Image Generations | visduo | task | 36 | 3.4.0 | 15 | — | — | https://github.com/visduo/new-api-plugin-ais-image-generations |
| `feitianbubu_zhipu` | Zhipu Web Search (deprecated) | feitianbubu | task | 4 | 1.0.1 | 14 | — | — | https://github.com/feitianbubu/new-api-plugin-zhipu |
| `rixapi_ephone` | ePhone AI Async Tasks | RixAPI | task | 298 | 1.0.0 | 14 | — | — | https://github.com/RixAPI/new-api-plugin-ephone |
| `rtx233_bionic` | Bionic | rtx233 | provider | 1 | 1.0.0 | 14 | — | 7 | https://github.com/rtx233/newapi-bionic-plugin |
| `visduo_ais-video-generations` | EchoStack Video Generations | visduo | task | 18 | 3.8.1 | 14 | — | — | https://github.com/visduo/new-api-plugin-ais-video-generations |
| `demomagic_beeuni` | Beeuni | demomagic | task | 1 | 0.2.1 | 13 | — | — | https://github.com/demomagic/beeuni-newapi-plugin |
| `byaiden_muse` | Muse (Meta Model API) | ByAiden | provider | 10 | 1.0.0 | 12 | — | 8 | https://github.com/ByAiden/newapi-muse-plugin |
| `feitianbubu_tokenhub` | Tencent TokenHub | feitianbubu | task | 4 | 1.0.0 | 10 | openai_video | — | https://github.com/feitianbubu/new-api-plugin-tokenhub |
| `visduo_ais-seedance-video-t1` | EchoStack Seedance Video Generations T1 | visduo | task | 6 | 1.3.0 | 10 | openai_responses,openai_video | — | https://github.com/visduo/new-api-plugin-ais-seedance-video-t1 |
| `visduo_ais-seedance-assets-t1` | EchoStack Seedance Assets T1 | visduo | task | 1 | 1.2.1 | 8 | — | — | https://github.com/visduo/new-api-plugin-ais-seedance-assets-t1 |
| `artomyuan_opencode-go` | OpenCode Go | ArtomYuan | provider | 14 | 1.0.0 | 6 | — | 5 | https://github.com/ArtomYuan/new-api-plugin-opencode-go |
| `t0ng7u_tokenhub-kling` | TokenHub Kling | t0ng7u | task | 10 | 1.0.1 | 5 | openai_responses,openai_video | — | https://github.com/t0ng7u/newapi-plugin-tokenhub-kling |

## 值得先读的几个
- **OpenCode Go**（`https://github.com/ArtomYuan/new-api-plugin-opencode-go`）— OpenCode Go
- **Volcengine Ark**（`https://github.com/ByAiden/newapi-ark-plugin`）— 火山方舟：多模型 family（文本/图片/视频）在一个 driver 里的分层
- **Alibaba Cloud Bailian**（`https://github.com/ByAiden/newapi-bailian-plugin`）— 百炼：官方插件里也有同名实现，可对照两版差异
- **Content Guard**（`https://github.com/ByAiden/newapi-content-guard-plugin`）— 内容审核类：阶段钩子阻断请求并返回自定义错误
- **ElevenLabs**（`https://github.com/ByAiden/newapi-elevenlabs-plugin`）— ElevenLabs：语音合成，产物是音频不是视频
- **fal.ai**（`https://github.com/ByAiden/newapi-fal-plugin`）— fal.ai 队列式 API：submit→queue→result 三段轮询
- **FLUX**（`https://github.com/ByAiden/newapi-flux-plugin`）— BFL flux：图片生成，openai_image 协议
- **Gemini (Gemini API)**（`https://github.com/ByAiden/newapi-gemini-plugin`）— 12 条 relay 路由 + openai_responses/openai_video 双协议，参考 Responses 流式与视频任务共存的写法
- **Veo 3.1 & Gemini Omni (Vertex AI)**（`https://github.com/ByAiden/newapi-gemini-vertex-plugin`）— Vertex：provider 形态 + 服务账号鉴权
- **HeyGen**（`https://github.com/ByAiden/newapi-heygen-plugin`）— 数字人视频：长任务 + 外部渲染，看 artifact 取件
- **Tencent Cloud TokenHub: Hunyuan & Kling**（`https://github.com/ByAiden/newapi-hunyuan-plugin`）— 腾讯混元，视频+图片混合
- **MiniMax**（`https://github.com/ByAiden/newapi-minimax-plugin`）— task+provider 双形态：一个渠道同时接文本/语音/H3 视频/图片/音乐，6 条 relay 路由 + 三种协议，是“一个厂商多渠道能力”最完整的样板
- **Muse (Meta Model API)**（`https://github.com/ByAiden/newapi-muse-plugin`）— muse 视频
- **Ollama Rerank**（`https://github.com/ByAiden/newapi-ollama-rerank-plugin`）— 重排序：非生成类任务插件，看用量字段怎么定义
- **PixVerse**（`https://github.com/ByAiden/newapi-pixverse-plugin`）— PixVerse：老牌视频 API，原生路由 + 视频协议双开
- **Replicate**（`https://github.com/ByAiden/newapi-replicate-plugin`）— Replicate predictions：状态词与 fal 不同，映射表写法
- **Runway**（`https://github.com/ByAiden/newapi-runway-plugin`）— Runway：任务型 API 与轮询间隔策略
- **Secret Guard**（`https://github.com/ByAiden/newapi-secret-guard-plugin`）— transform 插件（无模型、无路由）：纯请求改写，看 effects / reply 的最小实现
- **Tripo**（`https://github.com/ByAiden/newapi-tripo-plugin`）— 3D 生成：产物不是 mp4，看自定义产物类型与下载
- **Upstream Balance**（`https://github.com/ByAiden/newapi-upstream-balance-plugin`）— 查询上游余额并回填渠道，看 provider 侧的凭证与余额钩子
- **xAI Grok**（`https://github.com/ByAiden/newapi-xai-plugin`）— xAI，provider 形态下的 Responses 对接
- **Luma**（`https://github.com/ByAiden/newapi-luma-plugin`）— Luma 的第三方实现
- **Beeuni**（`https://github.com/demomagic/beeuni-newapi-plugin`）— BeeUni 聚合
- **Search1API**（`https://github.com/fatwang2/newapi-search1api`）— search1api 搜索
- **Web Search**（`https://github.com/feitianbubu/new-api-plugin-search`）— task 插件里带渠道类型 26/43（非 61），看它怎么在不绑 61 的情况下完成归类
- **Volcengine Visual**（`https://github.com/feitianbubu/new-api-plugin-volc-visual`）— 火山视觉理解
- **Grok Image**（`https://github.com/gorquan/new-api-plugin-grok-image`）— 同 grok 图片的另一实现
- **Muse**（`https://github.com/gorquan/new-api-plugin-muse`）— 同 muse 的另一实现，可对比两人写法
- **ArtDance Video**（`https://github.com/RexCoding-Yu/artdance-plugin`）— artbox 视频/图像
- **ComfyUI**（`https://github.com/seefs001/new-api-plugin-comfyui`）— openai_image 协议 + 非标准上游（ComfyUI），看轮询与产物拼装
- **DeepSeek reasoning_content fix**（`https://github.com/visduo/new-api-plugin-deepseek-reasoning-fix`）— transform：为特定模型修 reasoning 字段
- **Endpoint Restriction**（`https://github.com/visduo/new-api-plugin-endpoint-restriction`）— transform：按端点做准入限制
- **Error Webhook**（`https://github.com/visduo/new-api-plugin-error-webhook`）— transform：错误上报 webhook（注意 host 白名单）
- **Kimi Request Guard**（`https://github.com/visduo/new-api-plugin-kimi-request-guard`）— transform：请求护栏，看 effects 与短路
- **Ollama Cloud Tools**（`https://github.com/xuu1998/ollama-cloud-tools`）— 工具调用类

## 形态分布（45 个）

- `task` 27 个：异步任务（视频/图片/音乐/搜索），跟本仓库 `cmb-video` 同类
- `task+provider` 6 个：同一插件既当任务驱动又当 provider relay
- `provider` 6 个：纯请求转发，接 chat/responses
- `transform` 6 个：无模型无路由，只做请求/响应改写

协议使用情况：`openai_video` 与 `openai_image` 最常见，`openai_responses` 多出现在 provider 形态里。

## 已知被下架

`visduo_audit-report` 在 `revoked` 里，原因（原文）：「此类插件建议内部使用，不建议上架。」——写插件时别把内部审计类逻辑做成公开市场插件。
