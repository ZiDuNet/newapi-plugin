# ZiDuNet Plugins

这是给 [new-api](https://github.com/QuantumNous/new-api) 用的插件市场仓库（任务插件与中继插件），目录结构照搬官方仓库 [`QuantumNous/new-api-plugins`](https://github.com/QuantumNous/new-api-plugins)。每个插件都是一个自包含的单文件 JavaScript 模块，由 new-api 的 JS 任务插件运行时加载；整个市场就是一个普通的 Git 仓库，根目录提供 `index.json`。

## 各个目录放什么

| 路径 | 内容 |
| --- | --- |
| `index.json` | 市场目录：每个插件一条，含展示字段、`latest` 版本，以及所有可安装版本和它们的 `sha256`。**由工具生成，禁止手工修改。** |
| `plugins/tasks/<key>/`、`plugins/providers/<key>/` | 插件的两种形态：异步任务插件走 `tasks/`，中继（provider，即同步接口接入）插件走 `providers/`。官方仓库目前只有 `tasks/`，`providers/` 是本仓库对索引工具的扩展；两者在 `index.json` 里都声明 `kind: "task"`。 |
| `plugins/tasks/<key>/README.md` | 该插件所有版本共用的使用指南：渠道设置、模型与接口、计费、示例、限制。英文版旁边配 `README.zh-CN.md`。 |
| `plugins/tasks/<key>/DEVELOPMENT.md` | 该插件的开发文档：上游契约、钩子对照、模型表、不能推翻的设计决定、怎么测试、怎么发版。旁边配 `DEVELOPMENT.zh-CN.md`。 |
| `plugins/tasks/<key>/<version>/plugin.js` | 插件本体。单文件、同步、无 import；**发布后不可修改**，要改就开新版本目录。 |
| `plugins/tasks/<key>/<version>/CHANGELOG.md` | 该版本的发布说明，首次发布也要有；旁边配 `CHANGELOG.zh-CN.md`。 |
| `docs/marketplace.md` | index 格式规范：目录里每个字段的含义、版本怎么列、安装时怎么校验完整性。 |
| `docs/plugin-api/` | 任务插件 API v1 规范，同步自 `new-api/pluginkit/`：正文 `v1.md`、机器可读 schema `v1.schema.json`、TypeScript 声明 `v1.d.ts`。写插件先读这里。 |
| `tools/pluginindex/` | 生成 `index.json` 的 Go 程序。它通过 new-api 的 `pkg/jsplugin` 编译每个插件，所以目录里的展示字段全部来自编译后的 meta，而不是手写 JSON。本仓库对它有四处本地改动，见文末。 |
| `skill/` | 开发这些插件用的技能包：`SKILL.md`、契约参考（含社区市场 45 个插件的仓库清单 `references/community-plugins.md`、音频上游实战 `references/provider-audio.md`）、脚手架模板，以及 lint / fixture 脚本。只是开发辅助，网关不读它。 |
| `dev/fixtures/` | 已发布插件的本地 fixture 数据。故意放在 `plugins/` 之外——发布版本目录里只允许 `plugin.js` 和变更日志。 |
| `AGENTS.md` | 仓库规则：加插件、改版本时必须遵守的约定。 |

## 本仓库的插件

| Key | 名称 | 做什么 |
| --- | --- | --- |
| `zidunet_cmb-video` | CMB Video | 通过 CMB 调用 Seedance 2.0 / 2.5 与 MiniMax H3 生成视频。12 个 `cmb-` 前缀模型，按秒计费，轮询取任务、下载成片。 |
| `zidunet_cmb-image` | CMB Image | 通过 CMB 生图与参考图编辑，对外标准 OpenAI Images，18 个 `cmb-` 前缀模型。 |
| `zidunet_chanjing` | 蝉镜 AI 创作 | 蝉镜的文生视频、图生视频、参考视频与文生图，经 Cloudflare Worker 维持 MCP 会话。Worker 地址可在渠道设置里覆盖。 |
| `zidunet_minimax-meta` | 秘塔视频（官方） | 秘塔官方插件：MiniMax-H3 / happywan / Seedance 视频生成，6 个模型及 `-mt` 后缀别名，OpenAI Video 与 OpenAI Responses 协议，按「秒数 × 分辨率档位」计价。 |
| `zidunet_shengyun` | 声云语音平台 | 声云全套语音能力，10 个模型：合成（17 音色）、克隆、降噪、三路识别（含 119 语种）、同步转写与两段式转写、视频摘要。三条原生音频路径加 chat 路径，按次计费。 |

声云早期的三个独立插件（`zidunet_sy-tts`、`zidunet_sy-asr`、`zidunet_sy-transcribe`）已全部并入 `zidunet_shengyun`，目录已移除，历史版本留在 git 记录里。
## 接口文档

`docs/openapi/` 下每个插件一份 OpenAPI 3.0，可直接导入 Apifox：

| 文件 | 插件 | 说明 |
| --- | --- | --- |
| `shengyun.json` | `zidunet_shengyun` | 语音合成、克隆、降噪、三路识别、转写、摘要 |
| `cmb-video.json` | `zidunet_cmb-video` | 视频任务提交、轮询、下载与生图 |
| `chanjing.json` | `zidunet_chanjing` | 蝉镜视频/图片任务与产物下载 |
| `metaso.json` | `zidunet_minimax-meta` | 官方插件视频任务提交（Video / Responses）、轮询、下载，含分辨率档位与计费口径 |

服务器地址写在 `servers` 里（主站与备用站），导入后选环境即可；鉴权用 Bearer Token。

## 新增插件或新增版本

1. 新建 `plugins/tasks/<key>/<version>/plugin.js`，`meta.key` 与 `meta.version` 必须与目录名一致。
2. 在旁边写 `CHANGELOG.md`（首次发布也要写），front matter 里列出翻译文件。
3. 渠道设置、模型、接口或计费有变化时，同步更新 `README.md` 与 `README.zh-CN.md`；改动请求体、状态映射或模型表时，同步更新 `DEVELOPMENT.md` 与 `DEVELOPMENT.zh-CN.md`。
4. 重新生成并校验目录：

```bash
# 需要把 new-api 检出在兄弟目录（../new-api）
cd tools/pluginindex && go run . generate ../..
cd tools/pluginindex && go run . check ../..
```

5. 插件、变更日志、README 更新和 `index.json` 放在同一个 commit 里提交。

## 从本仓库安装

在 new-api 管理后台打开 任务插件 → 插件市场，把本仓库的 raw index 地址加为第三方源：

```
https://raw.githubusercontent.com/ZiDuNet/newapi-plugin/main/index.json
```

网关会先用 index 里的 `sha256` 校验每个文件，再完全依据编译后的 meta 重新校验一次才保存。也可以把某个 `plugin.js` 的 raw 地址直接粘进上传框做一次性安装。

安装后的插件在网关上拥有管理员级信任：它能读到渠道凭据、能构造上游请求。所以这里的审查标准与官方仓库一致，重点看 `allowedHosts`、凭据处理和请求构造。

## 对官方工具的五点本地改动

`tools/pluginindex/` 与 `skill/` 抄自官方，为了让本仓库能用，改了四处，升级工具时不要丢掉：

| 位置 | 改动 | 原因 |
| --- | --- | --- |
| `tools/pluginindex/main.go` | 市场名常量改为 `"ZiDuNet Plugins"` | 索引里要显示本仓库名 |
| `tools/pluginindex/main.go` | `pluginReadmePattern` 放宽，允许 `DEVELOPMENT.md` 这类侧车文档 | 官方正则只认 `README*.md` |
| `tools/pluginindex/main.go` | `kindDirs` 增加 `"providers": "task"` | 官方仓库只有 `plugins/tasks/`，没有中继插件目录；kind 仍必须是 `task`，否则网关的索引解析器会把该版本丢掉 |
| `tools/pluginindex/main.go` | 中继插件的 `models` 从 `meta.relay[].models` 收集 | `meta.models` 只属于任务插件，不改的话市场卡片上模型数是 0 |
| `skill/scripts/plugin_lint.mjs` | 增加宿主扫描门禁：裸 `async` / `await` / `import` 直接报错 | 宿主按裸词扫描，命中即拒绝加载 |

市场页面按插件部分分了「任务 / 渠道 / 请求处理」三个页签，`plugins/providers/` 下的插件在「渠道」页签里，默认停在任务页签时看不到它们。注意 `kind` 字段只能是 `task`：网关的索引解析器（`web/src/features/task-plugins/lib/marketplace.ts` 里的 `SUPPORTED_PLUGIN_KIND`）会直接丢弃其它取值，页签归属只看 `provider` 这个布尔。

## 许可证

Apache-2.0，见 [LICENSE](LICENSE)。
