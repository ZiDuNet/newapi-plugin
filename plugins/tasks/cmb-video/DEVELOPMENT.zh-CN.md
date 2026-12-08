---
locale: zh-CN
---
# CMB Video —— 开发说明

这份文档讲插件是怎么实现的、每个决定为什么这么做、以及下一个版本怎么发。面向用户的使用说明在 [README.zh-CN.md](README.zh-CN.md)；这份是给维护者看的。

## 插件是什么

一个任务插件（API v1）：把客户端请求变成 CUMOB 的视频任务，把任务读回来，再把产出的秒数作为计费事实上报。它只服务任务插件（61）渠道——不声明 `channelTypes`，所以 Sora (55) 渠道不会出现这些模型。

```
客户端 ── POST /v1/videos ──▶ 网关 ── buildSubmitRequest ──▶ CUMOB POST /v1/videos
                                  ◀── parseSubmitResponse ── 任务 id
客户端 ◀── GET /v1/videos/{id} ── 网关 ── buildQueryRequest ──▶ CUMOB GET /v1/status/{id}
                                  ◀── parseTaskResult ── 状态 + url + duration
客户端 ◀── GET /v1/videos/{id}/content ── buildContentRequest ──▶ CDN 或 CUMOB
```

## 上游契约

| 调用 | 形状 |
| --- | --- |
| `POST {base}/v1/videos` | JSON、`Authorization: Bearer`、`async: true` → `{id, status: "queued", created}` |
| `GET {base}/v1/status/{id}` | → `{id, status, progress, results: [{url}], duration, failure_reason, error, metadata}` |
| 状态值 | `queued` / `running` / `succeeded` / `failed`，状态接口另有 `violation` / `timeout` |

上游按成片秒数计费，所以插件只上报一个用量事实 `seconds`：提交时预扣，任务结束时按 CUMOB 回报的时长结算。

## 文件分工

| 文件 | 作用 |
| --- | --- |
| `plugin.js` | 插件本体，发布后不可修改 |
| `CHANGELOG.md` / `CHANGELOG.zh-CN.md` | 本版本的发布说明，带 index 读取的 front matter |
| `../README.md` / `../README.zh-CN.md` | 各版本共用的使用指南 |
| `../DEVELOPMENT.md` / `../DEVELOPMENT.zh-CN.md` | 本文件，维护说明，网关不读 |

## 钩子对照

| 导出 | 做什么 | 容易踩的点 |
| --- | --- | --- |
| `meta` | 声明 key、版本、12 个模型、`fetchMode: "per_task"`、`upstreams: ["vendor", "new_api"]`、`usageSchema.seconds`、`usageExamples` 与 `usageProfiles` | `usageExamples` 是插件级的，会渲染在**每个**模型的价格页上；按家族的示例要写进 `usageProfiles`，它会替换掉该家族模型的默认示例 |
| `buildSubmitRequest` | 把声明名解析成 CUMOB 的 id、校验每个字段、拼出上游请求体，返回 `{url, method, headers, body, action}` | 有参考素材时 `action` 是 `reference_to_video`，否则 `text_to_video` |
| `parseSubmitResponse` | 读 `id`（或 `task_id`），把原始返回存成 `taskData` | 没有 id 时用上游的 `failure_reason` 抛错，客户端能看到真实原因 |
| `buildQueryRequest` | `GET {base}/v1/status/{id}` | — |
| `parseTaskResult` | 把 CUMOB 的状态词映射成 `QUEUED` / `IN_PROGRESS` / `SUCCESS` / `FAILURE`，并抄出 `results[].url`、`duration`、`progress` | `violation` 与 `timeout` 归到 `FAILURE`，不是可重试状态 |
| `extractUsage` | 提交时上报 `{seconds}` 预扣 | — |
| `extractUsageOnComplete` | 按回报时长结算 | 会把所有入参及各自的 `data` 都扫一遍找终态成功标记：网关的调用点并没有统一的参数顺序 |
| `listArtifacts` / `buildContentRequest` | 暴露一个 `video` 产物与取件请求 | 取件路径不会把产物注入 `ctx`，所以链接一律从 `task.data` 里读；上游自己域名下的链接带渠道凭据取，CDN 链接走 `credentialless` |
| `native` | 上游形态的路由（`POST /v1/cmb/videos`、`GET /v1/cmb/videos/:task_id`）与 OpenAI 风格状态词 | `nativeBody` 是白名单：`async` 属于网关、`webhook` 与轮询冲突，两者都丢弃而不是报错 |
| `protocols.openai_video` | `decodeRequest` 接受 JSON 或 multipart（`input_reference` / `image`，单文件 ≤ 10 MiB），`render` 产出 OpenAI video 对象 | OpenAI 客户端传 `seconds`；两种写法都收，同时出现时以 `duration` 为准 |

## 模型表

`MODELS` 把声明名映射到 `{spec, upstream}`。`declaredOf()` 反向解析，让渠道已经把请求映射到 CUMOB 原始 id 时也能拿到正确规格；`providerModel()` 正向解析，保证 CUMOB 永远看不到 `cmb-` 前缀。

| 家族 | 规格 | 区间 | 默认 | 比例 | 参考素材 |
| --- | --- | --- | --- | --- | --- |
| Seedance 2.0 | `SEEDANCE_2_0` | 4–15 或 `-1` | 5 | 五种 | 9 图 / 3 视频 / 3 音频 |
| Seedance 2.5 | `SEEDANCE_2_5` | 4–30 或 `-1` | 10 | 五种 | 合计 50 个 |
| MiniMax H3 | `MINIMAX_H3` | 4–15 | 10 | 五种 + `21:9` | 9 / 3 / 3，另支持首尾帧 |
| 未知 | `FALLBACK` | 4–20 | 10 | 五种 | 9 / 3 / 3 |

CUMOB 以后新增的模型会按 `seedance-2.5`、`seedance-2.0`、`minimax-h3` 前缀匹配到对应规格，都不匹配就走 `FALLBACK`。

## 别推翻的决定

- **`cmb-` 前缀是硬要求。** 跨插件的模型同名在宿主里是硬错误：整个路由代构建失败，不只是某一个模型。前缀是唯一的解法，这也是为什么插件要在两个方向上翻译模型名，而不是让上游换 id。
- **不做渠道模型映射。** 在渠道里配 `seedance-2.0 → cmb-seedance-2.0` 会把模型身份拆成两个：能力和价格挂在左边的名字上，而宿主的 guardrail 要求左边必须在渠道模型列表里，12 个模型会变成 24 个。
- **区间跟模型厂商，不跟网关文档。** CUMOB 页面写 H3 是 10–15 秒；但 4 秒任务根本轮不到上游裁决就被插件拒了，而 5 秒任务实测被接受、产出 5.17 秒文件。Seedance 2.0 是 4–15，不是 CUMOB 参数表暗示的全站 4–20。
- **不做静默截断。** 越界时长直接拒，报错里带上边界；上游能接受的值绝不被悄悄改短。
- **`async` 不能以裸词出现。** 宿主会扫源码（去掉注释和字符串）里的 `async`、`await`、`import`，命中就报 `unsupported plugin syntax`。必须用字符串键赋值：`wire["async"] = true`。
- **不声明 `allowedHosts`。** 这个字段是**放宽**宿主可拨号的域名；请求本来就会按渠道 baseUrl 校验。写上只会多放开几个域名，起不到收紧作用。
- **MiniMax H3 丢弃 `resolution`。** 它的成片尺寸由模型 id 固定（768p，或 `-2k` 的 2K），转发这个字段等于承诺一件上游不会做的事。
- **`hd` 原样透传。** CUMOB 把它当成 1080p 开关，但没写明哪些模型生效，所以插件放行、由上游回答。插件不在本地把 `hd` 合并进 `resolution`：两者谁优先属于上游规则。
- **`first_frame` / `last_frame` 接受单元素数组。** CUMOB 类型标字符串、示例却是数组。单元素拆开，两个以上直接拒绝，因为 `String(["a","b"])` 会变成 `a,b`，上游会用一个不相关的错误拒绝整个请求。
- **`generate_audio` 对全部模型透传。** 上游不用这个字段就用自己的错误回，比插件替它拒绝更接近事实。H3 本身就带音轨。
- **失败任务不预扣。** 没有终态成功标记时 `extractUsageOnComplete` 返回 `null`。

## 测试

fixture 故意放在 `plugins/` 之外——仓库规则规定版本目录里只允许 `plugin.js` 和它的变更日志。fixture 数据在仓库根的 `dev/fixtures/cmb-video.golden.json`。

```bash
# lint：meta 形状、宿主扫描关键词、禁用 API
node skill/scripts/plugin_lint.mjs plugins/tasks/cmb-video/1.6.0/plugin.js

# 48 个用例：提交、校验失败、状态映射、用量、产物、协议、原生路由、模型名翻译
node skill/scripts/fixture_test.mjs \
  plugins/tasks/cmb-video/1.6.0/plugin.js \
  dev/fixtures/cmb-video.golden.json
```

两个都必须是零警告、全通过，才能提交版本目录。fixture 只覆盖同步钩子；凡是要发 HTTP 的行为都必须对着真实网关验证，连接和轮询归宿主所有。

改动触及请求体或状态映射时，线上验证清单：

1. 通过网关提交一个 5 秒 `cmb-minimax-h3` 任务，轮询到 `completed`，下载 `/content`，用 `ffprobe` 确认时长、尺寸、音轨与请求一致。
2. 确认结算用量等于**回报的**时长，不是请求的时长。
3. 确认另一个声明了同名模型的插件仍能加载——这是前缀方案成立的验证点。

## 发版流程

1. 改 `meta.version`，新建 `plugins/tasks/cmb-video/<新版本>/plugin.js`。已发布的目录绝不修改。
2. 在旁边写 `CHANGELOG.md`（front matter 里列出翻译），并补 `CHANGELOG.zh-CN.md`。
3. 渠道设置、模型、接口或计费有变化时，同步更新 `README.md` 与 `README.zh-CN.md`。
4. 重新生成并校验目录：

```bash
cd tools/pluginindex && go run . generate ../..
cd tools/pluginindex && go run . check ../..
```

5. 插件、两份变更日志、README 更新和 `index.json` 放在同一个 commit 里。
