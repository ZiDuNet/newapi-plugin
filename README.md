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
| `cmb-video` | CMB Video | 通过 CUMOB 调用 Seedance 2.0 / 2.5 与 MiniMax H3 生成视频。12 个 `cmb-` 前缀模型，按秒计费，轮询取任务、下载成片。 |
| `zidunet_sy-asr` | 声云语音转文字 | 中继插件。把 `POST /v1/audio/transcriptions` 的 WAV 上传接到声云 `/ajax/asrfile`，返回普通话文本。按次定价。 |
| `zidunet_sy-tts` | 声云语音合成 | 中继插件。把 `POST /v1/audio/speech` 接到声云 `/ajax/proxy_tts`，返回 16 kHz WAV。10 个音色（普通话 7 个 + 台湾普通话 + 英语美式/英式），一次 1000 字。 |
| `zidunet_sy-transcribe` | 声云长音频转写 | 中继插件。把 `POST /v1/audio/transcriptions` 接到声云 `video_transcription` + 轮询，音频和视频都能转，返回 `json`/`text`/`verbose_json`/`srt`/`vtt`，带毫秒时间轴。与 `sy-asr` 共用入口，按模型名分流。 |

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
