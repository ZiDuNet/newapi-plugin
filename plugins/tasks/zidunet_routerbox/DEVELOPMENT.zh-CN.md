---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

`zidunet_routerbox` 的维护文档。行为、约束与被否决的方案写在这里；用户怎么配置、怎么调用写在 README。

## 上游契约

算力魔方本身也是一台 New API 网关，但插件说的是下面这套厂商侧契约。已对
`https://api.routerbox.cc/docs/video` 核对（2026-12）。

```
POST /v1/videos                Authorization: Bearer <key>
  {model, prompt, seconds, ratio, resolution, images[] | videos[] | audios[] | files[] | references[]}
  → 200 {id, object:"video", model, status:"queued", progress:0, created_at}

GET  /v1/videos/{id}           → {id, status, progress, created_at, completed_at?, seconds?, resolution?, error?}
GET  /v1/videos/{id}/content   → 视频二进制（范围请求可能返回 206）
HEAD /v1/videos/{id}/content   → 仅响应头
```

状态固定五个值：`queued`、`in_progress`、`completed`、`failed`、`unknown`。`completed` 与 `failed`
是终态。查询响应从不携带成品直链，文件一律走 `/content`。

## 钩子对照

| 钩子 | 作用 |
| --- | --- |
| `buildSubmitRequest` | 按 `MODEL_LIMITS` 校验后构造 `/v1/videos` 请求体 |
| `parseSubmitResponse` | 读取 `id`，并把提交时的模型与分辨率记进 `taskData` 供结算用 |
| `buildQueryRequest` | `GET /v1/videos/{id}` |
| `parseTaskResult` | 把上游五个状态映射到宿主状态集 |
| `extractUsage` | 预扣：按秒模型报秒数，按条模型报 `jobs: 1` |
| `extractUsageOnComplete` | 用上游回报的时长与分辨率结算 |
| `listArtifacts` / `buildContentRequest` | 一个 `video` 产物，从 `/content` 下载 |
| `protocols.openai_video` | 把 `{prompt, size, seconds}` 解码成厂商请求体；渲染 OpenAI Video 形状 |

## 不能推翻的决策

- **计费按算力魔方的定价形状拆开，不按写起来的方便程度拆。** 按秒模型报 `seconds`，按条模型报
  `jobs: 1`。如果共用一套 schema，按条模型会被迫走一个它并不存在的时长乘数，于是 4 秒和 30 秒的
  任务收不同的钱，而上游收的是一样的钱。
- **`seconds` 与 `reference_seconds` 互斥。** 算力魔方对 720p 和 1080p 带参考视频时收更高的
  **每秒单价**，不是加收一笔。同一请求同时报两个字段会把秒数算两遍。所以带参考视频的请求报
  `seconds: 0`、`reference_seconds: N`，纯文生反之。这也是两个价目能放在同一档分辨率行上的原因。
- **未知状态保持 `UNKNOWN`。** 厂商把 `unknown` 定义为「暂不可判定」，并要求接入方不要当成失败，
  因为重投会重复扣费。在本宿主上 `UNKNOWN` 计入轮询失败上限，所以卡在这个状态的任务最终会失败并
  退款，而不是挂到 `TASK_TIMEOUT_MINUTES`。这是宿主契约，比把 `unknown` 映射成 `IN_PROGRESS` 更
  安全——后者会把资源占上好几天。不要用「映射到进度状态」的方式去"修"它。
- **`-d` 系列的 `@图片N` / `@视频N` / `@音频N` 在本地校验。** 这些模型拒绝没有引用标记的素材，而
  上游错误不会指明缺的是标记。用一条正则换掉每个调用方一次费解的 400，很值。
- **素材数组与 `references` 不可互换。** `-ci-j` / `-jw` 用 `files[]`；`-d` 系列与
  `seedance2.0-fast-720p-933tr` 用统一的 `references[]`，且两个家族的键名不同（`source` 与 `url`）；
  其余用 `images` / `videos` / `audios`。混用即 400。
- **`MODEL_LIMITS` 里没有的模型故意不校验直接转发。** 为一个没测过的模型凭空编区间，会拒掉本来能
  用的调用。加行之前先对厂商的表格核一遍。
- **产物在任务产物路由上，不在 `/v1/videos/{id}/content`。** 厂商文档写的是 OpenAI Video 的下载路径，但成片实际由 `/v1/tasks/{id}/artifacts/{artifact}/content` 提供，也正是本网关对外暴露的形状。对着一条真实的 RouterBox 产物链接验证过：文档写的那个路径取不到文件，产物路径可以。该路由用 `TokenOrTaskArtifactAccessAuth`，渠道 Key 或签名 `access` 两种鉴权都认，所以插件发 Key，从不自行算签名。
- **产物钩子拿到的是 `upstreamTaskId`，不是 `taskId`。** `DriverContext` 上没有 `taskId`。读它得到 undefined，钩子抛错，宿主回落到自己的下载地址，又被自己的环路检测判成 `502 artifact_request_rejected`。这个 bug 发布过一次；fixture 没拦住，是因为它按想象的上下文写，而不是按 v1.d.ts。写代码前先核对声明形状。
- **结算读不到 `requestBody`。** `TaskQueryContext` 有 `data` 和 `state`，没有请求体。任何影响价格的请求信息——这里是「有没有带参考视频」——必须在提交时记进 `taskData`，结算时读回。
- **`enable_audio` 有三种行为，不是一种。** 三个模型固定开音轨、传 `false` 报错；两个 HappyWan 按条
  模型完全不接受该字段；其余接受。一味透传会把上游的 400 暴露成看起来像插件故障的错误。

## 本地校验

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_routerbox/1.0.0/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

任何改动后都值得复查的行为：

1. 按秒模型的边界对——`seedance2.6-flash-d` 的 3/4/30/31 秒、`seedance2.0-fast-d` 的 4/5 秒、
   `pixverse-v7` 的 60/61 秒。
2. 分辨率拒绝——`seedance2.6-flash-d` 传 `1080p`（放行）与 `4k`（拒绝）。
3. 宽高比——`magi-2` 的 `21:9`（拒绝）、`pixverse-v7` 的 `adaptive`（拒绝）、
   `happywan-seconds` 的 `adaptive`（放行）。
4. 素材上限——`seedance2.0-fast-ci-j` 带视频参考（拒绝）、带 10 张图（拒绝）。
5. 引用标记——`seedance2.6-flash-d` 带图但不写 `@图片1`（本地拒绝），写上标记后放行。
6. 计费事实——纯文生报 `seconds: N, reference_seconds: 0`；带视频参考反着报；按条模型报 `jobs: 1`。
7. 状态映射——上游五个值外加一个不认识的，最后一个应得到 `UNKNOWN`。
8. 真实 Key 的实跑：一条 5 秒的 `seedance2.6-flash-d`，轮询到 `completed`，下载成功，并核对任务
   日志里结算的用量与实际提交的分辨率一致。

## 发布

版本目录不可变：任何改动都要新建 `plugins/tasks/zidunet_routerbox/<版本>/`，内含 `plugin.js` 与
`CHANGELOG.md`（可选 `CHANGELOG.<locale>.md`）。渠道配置、模型表、接口或计费有变化时，同一次提交里
更新 README。
