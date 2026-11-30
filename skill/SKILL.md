---
name: newapi-plugin-dev
description: 编写、调试与发布 New API（new-api / newapi.pro）的插件（Task Plugin API v1）。当用户要接入新的图片、视频、音乐等异步生成上游（厂商 API 或另一台 New API 网关）、编写或修改 plugin.js、实现原生路由 / OpenAI Video / Image / Responses 协议、上报用量与计费字段、做请求处理插件（改写请求、脱敏、限流、图片重编码、审核回答）或中继渠道（relay 路由、厂商鉴权签名），以及排查 model_price_error、任务一直处理中、产物 404、allowedHosts 被拒、插件路由冲突，或向 QuantumNous/new-api-plugins 市场提交版本时使用。Use when writing, debugging, linting or publishing New API plugins（plugin.js, Task Plugin API v1）— new image/video/music upstreams, native routes, openai_video/openai_image/openai_responses protocols, usage and billing facts, request-processing and relay provider plugins, marketplace releases.
license: Apache-2.0
---

# New API 插件开发

New API 的插件是**单文件、同步执行的 ECMAScript 模块** `plugin.js`。宿主（网关）负责鉴权、选渠道、发 HTTP、任务持久化、重试、轮询与结算；插件只做三件事：**构造请求、解析响应、上报用量事实**。

契约权威顺序：`references/v1.d.ts`（签名）→ 官方 JSON Schema → 本 Skill 的 `references/*.md`（摘要）→ 线上文档 <https://docs.newapi.pro/zh/docs/plugins/api-reference>。宿主拒收某字段时以 schema 为准，不要删字段绕过校验。

## 先判断属于哪一部分

| 用户要做的 | 插件部分 | 关键导出 |
| --- | --- | --- |
| 接入生图/生视频/生音乐等异步任务上游 | task（driver） | `buildSubmitRequest` + `parseSubmitResponse` + `parseTaskResult` + 查询钩子 |
| 厂商是 chat/messages/generate 同步接口，走独立渠道 | provider | `meta.relay` + 可选 `prepareRequest`/`convertRequest` |
| 厂商是语音识别/语音合成（OpenAI 音频协议或私有音频 API） | provider | 见 `references/provider-audio.md`：`/v1/audio/*` 全都能接，实时流式不能透传 |
| 改写、脱敏、审核、压缩请求或回答 | request processing | `ingress`/`request`/`outbound`/`egress`/`reply`/`report` |

三部分可共存，但**没有 task 部分就不能声明** `models`、`fetchMode`、`routes`、`protocols`、`usageSchema`、`usageProfiles`、`channelTypes`、`baseUrl`。

## 工作流

**1. 收集上游事实**（缺就查厂商文档，不要猜）：提交路径与 body、认证方式、响应里的任务 id 字段、状态取值与终态、进度/失败字段、产物地址或内容下载接口、厂商返回的时长/张数/尺寸/积分。

**2. 生成骨架**

```bash
python3 scripts/scaffold.py <key> --out <repo>/plugins/tasks --template task-video \
  --name "显示名" --model vendor-model-1 --base-url https://api.vendor.example
```

模板：`task-basic`（最小任务闭环）、`task-video`（原生路由 + openai_video 协议 + 产物 + 用量 profile + new_api 上游）、`stage`（请求处理）、`provider-relay`（中继路由）。生成物含 `plugin.js`、CHANGELOG 中英双份、README 中英双份、`tests/golden.json`。

**3. 写钩子**（只替换模板里的厂商细节，不要改契约形状）

- `buildSubmitRequest(ctx)` → 请求描述符；上游模型用 `ctx.upstreamModel || ctx.model`。
- `parseSubmitResponse(ctx, {statusCode, headers, body})` → `{taskId, taskData?, immediate?, state?}`。
- `buildQueryRequest(ctx)`（`per_task`）/ `buildBatchQueryRequest` + `parseBatchResult`（`batch`）。
- `parseTaskResult(ctx, body, {status, headers})` → `{status, progress?, reason?}`。
- 需要下载产物：**成对**导出 `listArtifacts` + `buildContentRequest`。
- 用量：`extractUsage`（提交前预扣）、`extractUsageOnComplete`（完成结算）；只报数量，不算钱。

**4. 校验（每次改完都跑）**

```bash
node scripts/plugin_lint.mjs path/to/plugin.js                    # 静态 + 装载 + manifest 校验
node scripts/fixture_test.mjs path/to/plugin.js tests/golden.json # 钩子行为用例
```

fixture 用例格式 `{name, hook, args, expected | expectedError}`，`hook` 支持 `native.createJob`、`protocols.openai_video.decodeRequest` 这类点路径。至少覆盖：正常提交、校验失败、任务 id 缺失、状态映射（成功/失败/**未知**）、用量边界、产物列表与内容请求。有 `new-api` 二进制时再跑官方 `new-api plugin lint` / `new-api plugin test --fixture`。

**5. 装机验证**（管理员侧）

装插件 → 建渠道（Task Plugin 类型 61；上游也是 New API 时用类型 60，两端装同一插件）→ 选模型、分组、填价格 → `POST /v1/tasks/<key>` 跑一次最小任务 → 查状态、取产物、核对任务日志里的模型与用量。安装插件不会自动建渠道，也不会替你定价。

**6. 发布**：见 `references/publishing.md`。版本目录不可变，任何改动都新增版本目录；`index.json` 只能由 `tools/pluginindex` 生成。

## 必须遵守的硬规则

1. **`ctx.model` 是对外/计费身份，`ctx.upstreamModel` 是上游身份**。发上游、查费率表用 `ctx.upstreamModel || ctx.model`；回显客户端的模型保持 `ctx.model`；不要在描述符顶层改 `model`。
2. **未知状态返回 `UNKNOWN`，绝不落到 `IN_PROGRESS`**。否则异常任务会一直占资源；`UNKNOWN` 计入轮询失败，连续 20 次后失败退款。
3. **不要用模块级变量跨请求/跨轮询存数据**。运行时会复用实例，脏读会串请求；持久化用返回的 `taskData`，跨轮询用 `state`（各限 1 MiB）。
4. **上传文件只有引用，没有字节**。用 `files[].ref` 原样填 `parts[].fileRef` 或 `{__fileRef, encoding}` 占位符；不要自己拼 `request_file:xxx#0`。
5. **额外主机必须进 `meta.allowedHosts`**（`host` 或 `host:port`，不带协议/路径）。Base URL 主机默认允许；插件默认地址不会因为管理员改了域名而继续放行。
6. **`meta.baseUrl` 只在绑定类型 61 渠道且管理员留空时复制一次**，之后改插件不影响已保存渠道，也不会自动扩白名单。
7. **计费只报事实**：`second` ≤ 3600、`count` ≤ 128，token/credit 由宿主饱和；`usageSchema` 的每个字段都必须在每条 `usageExamples.facts` 中出现；`usageProfiles` 是**替换**而非继承。
8. **协议按声明精确匹配**：`openai_responses` 必须用对象形式声明 `supports`，`stream` 要 `renderEvents`，`sync`/`background` 要 `renderFinal`；多导出一个没人用的钩子会被拒。
9. **`retainResult: false` 只用于提交即完成的同步接口**；异步上游误标会丢结果。
10. **`key` ≤ 30 字符，避开 `api`/`v1`/`v1beta`/`mj`/`pg`/`dashboard` 与其他插件前缀**；路由避开 `/v1/tasks`、`/assets`。
11. **社区插件的 `key` 必须以作者 GitHub 用户名加下划线开头**，例如 `zidunet_sy-asr`（账号 `ZiDuNet`）。key 就是插件身份：改名等于换插件，已装的网关不会自动迁移，渠道和价格要重建。
12. **`index.json` 里每个版本的 `kind` 只能是 `task`。** 中继插件也写 `task`，页签归属靠条目上的 `provider: true` 布尔；写成 `"provider"` 会被前端解析器整版丢弃（`SUPPORTED_PLUGIN_KIND = 'task'`）。
13. **不要打印密钥、认证头、请求体、上游原始 payload**；`console.log` 在 DEBUG 下会转发，宿主无法脱敏。
14. 描述文案 ≤ 80 列（CJK 算 2 列），市场列表只显示一行；开头先写厂商或产品名。
15. **`<version>/` 目录里的任何文件（`plugin.js`、`CHANGELOG*.md`）一改就得开新版本目录**，哪怕只改了 `meta.key`、一句文案或 changelog 的 front matter。`README*.md` / `DEVELOPMENT*.md` 属于插件级文档，原地改即可。历史版本是给还在跑旧版的网关留的，改它等于让签名对不上。
16. **纯中继（provider-only）插件必须在 `meta` 里显式写 `models: [...]`**，哪怕契约说它 optional。不写的话 `GET /api/task_plugin_options` 会把 `models` 序列化成 `null`，而控制台渠道页到处读 `plugin.models.length`，插件一进列表整页 TypeError 白屏。插件路由的模型名要和这里保持一致。

## 常见故障定位

| 现象 | 先查 |
| --- | --- |
| 视频模型在模型/价格页被归到 chat | 端点归类只认渠道类型（55=Sora→`openai-video`）或模型管理里的 `endpoints` 字段；类型 61 落到 `default`→`openai`，`protocols` 和 `meta.relay` 都不参与归类。详见 `references/task-plugin.md` |
| 装完不能调 | 总开关、目标版本是否激活、渠道是否启用且绑对 key、模型/分组/密钥权限、入口是否被插件声明 |
| `model_price_error` | 该插件当前模型 schema 里有没有表达式引用的 `u("字段")`；共享模型要给该插件单独存 `pluginKey::model` 表达式 |
| 任务一直处理中 | 状态映射是否被写成默认 `IN_PROGRESS`；上游认证；`TASK_POLL_MAX_FAILURES` / `TASK_TIMEOUT_MINUTES` |
| 产物 404 / 打不开 | 任务是否 SUCCESS、产物钩子是否成对导出、artifact key 是否真的返回过、`TaskPublicAddress`（缺省回落 `ServerAddress`）、多节点是否共享 `CRYPTO_SECRET` |
| 请求被拒 / 主机不允许 | `allowedHosts`、`ctx.baseUrl` 拼接、重定向是否跨主机、HTTPS→HTTP |
| 安装报路由或渠道冲突 | 同 key 模型仅大小写不同、同路径同模型声明不同协议、通配与固定段冲突；先停旧插件再装 |
| 市场里看不到自己的插件，或某个页签显示“未列出此类插件” | `index.json` 版本的 `kind` 是不是 `task`；`provider: true` 才进「渠道」页签；raw CDN 有几分钟缓存 |
| 市场卡片模型数是 0 | 中继插件的模型写在 `meta.relay[].models`，`meta.models` 只有任务部分有；索引工具要回落到 relay |
| 升级后节点行为不一致 | `GET /api/plugin/task/runtime/status` 比对数据库 revision（generation 是节点本地编号） |

调试手段：`DEBUG=true` 启动后按 `task_plugin` 过滤日志；Root 在插件详情「沙盒」选钩子传 `args` JSON 数组做 dry run（只跑同步函数，不发请求）；`POST /api/plugin/task/:key/dryrun` 等价。

## 官方来源（契约可能演进，装不上或报未知字段时回原始页面核对）

| 页面 | 解决什么 |
| --- | --- |
| <https://docs.newapi.pro/zh/docs/plugins> | 插件总览、内置/覆盖/第三方区别、推荐配置顺序 |
| <https://docs.newapi.pro/zh/docs/plugins/configuration> | 渠道配置：类型 61/60、Base URL 语义、模型映射、allowedHosts |
| <https://docs.newapi.pro/zh/docs/plugins/billing> | 用量字段、计费表达式、`pluginKey::model` 覆盖、预扣与结算 |
| <https://docs.newapi.pro/zh/docs/plugins/usage> | 调用指南：`/v1/tasks`、产物接口、Image/Video/Responses 协议 |
| <https://docs.newapi.pro/zh/docs/plugins/development> | 最小完整示例、生命周期、fixture 与沙盒调试 |
| <https://docs.newapi.pro/zh/docs/plugins/api-reference> | Manifest、上下文、钩子、路由、协议、产物、限额（中文全量参考） |
| <https://docs.newapi.pro/zh/docs/plugins/faq> | 403、导入失败、SHA-256 不一致、`apiVersion:1` 不兼容、路由冲突、产物打不开 |
| <https://docs.newapi.pro/zh/docs/plugins/publishing> | 仓库结构、CHANGELOG 规范、index.json 生成与校验 |
| <https://github.com/QuantumNous/new-api-plugins> | 官方插件源码与 `docs/plugin-api/{v1.md,v1.d.ts,v1.schema.json}` |
| <https://github.com/QuantumNous/new-api/tree/main/pluginkit> | 契约源头（v1.md / v1.schema.json / v1.d.ts 的母仓库） |
| <https://www.newapi.ai/zh/plugins> | 插件市场实时数据：模型、接口、用量字段、版本与迁移说明 |
| <https://www.newapi.ai/api/v1/community/index.json> | 社区市场聚合索引（文件按 sha256 镜像，带作者仓库地址）。盘点在售插件、找同类实现时读它 |

## 参考文件

- `references/task-plugin.md`：manifest 全字段、生命周期、上下文、描述符、轮询与协议、产物、用量、限额。
- `references/request-processing.md`：四个阶段、effects、结果、失败语义、reply/report、configSchema、scope。
- `references/provider-relay.md`：relay 路由、converter、请求与凭证钩子、签名与余额。
- `references/provider-audio.md`：接 ASR / TTS 上游的实战（表单重排、二进制回包、按次 vs 按时长计费、`next`+`delayMs` 轮询），以及实时流式为什么不能透传（源码级三处断点）。
- `references/publishing.md`：仓库结构、CHANGELOG/README 规范、index.json 生成、PR 清单。
- `references/community-plugins.md`：社区市场 45 个插件的清单（作者仓库地址、形态、协议、安装量），以及社区源与官方仓库源的差异。找“某厂商怎么接”的实现时先查这里，再 clone 作者仓库读源码。
- `references/v1.d.ts`：官方 TypeScript 契约，写代码时直接对照类型。
- `references/examples/`：官方插件源码快照（sora / kling / doubao / alibaba / typesafe / image-compress / request-filter / param-override）+ `INDEX.md` 说明每个实现该抄什么。写新插件前先读 `typesafe`（最小 driver）和 `sora`（协议 + 产物），再按需看 `kling`（原生路由/鉴权）与 `image-compress`（阶段钩子）。
- 最新完整实现与新增样例：<https://github.com/QuantumNous/new-api-plugins>。
- 市场实时数据（模型、用量字段、版本、迁移说明）以 <https://www.newapi.ai/zh/plugins> 为准，不要照抄本 Skill 里的模型名或字段名。
