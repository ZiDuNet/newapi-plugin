---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# CUMOB 图像 —— 开发说明

本插件怎么实现、为什么这么定、下个版本怎么发。面向使用者的说明见 [README.zh-CN.md](README.zh-CN.md)。

## 插件定位

一个 task 插件（API v1）：把客户端请求翻译成 CUMOB 的图片任务，轮询上游状态接口，把实际交付张数作为计费事实上报。只服务 Task Plugin 渠道，不声明 `channelTypes`。

```
客户端 ── POST /v1/images/generations ──▶ 网关 ── buildSubmitRequest ──▶ CUMOB POST /v1/images/generations
                                          ◀── parseSubmitResponse ── 任务 id（async: true）
客户端 ◀── 响应 ── 网关 ── buildQueryRequest ──▶ CUMOB GET /v1/status/{id}
                        ◀── parseTaskResult ── 状态 + 图片地址
客户端 ◀── GET /v1/tasks/{id}/artifacts/image-0/content ── buildContentRequest ──▶ 上游 CDN
```

## 上游契约

| 调用 | 形状 |
| --- | --- |
| `POST {base}/v1/images/generations` | JSON，`Authorization: Bearer`，`async: true` → `{id, object: "task", status: "queued"}` |
| `GET {base}/v1/status/{id}` | `{status, progress, data: [{url, revised_prompt}], error, failure_reason}` |
| 状态 | `queued`、`running`、`succeeded`、`failed` |

失败是 `HTTP 200` + `status: "failed"`，而 `error`、`failure_reason` 都是空串；账户不可用的模型回 `HTTP 500` + `{"error": "model not found"}`，此时 `error` 是字符串而不是对象。

## 钩子映射

| 钩子 | 作用 |
| --- | --- |
| `buildSubmitRequest` | 剥 `cmb-` 前缀、校验提示词/张数/比例/参考图，固定 `async: true` |
| `parseSubmitResponse` | 拦下 `failed` 或带错误体的响应，否则返回上游 id |
| `buildQueryRequest` | `GET /v1/status/{id}` |
| `parseTaskResult` | 映射四种状态；`succeeded` 但没有 `data[]` 也判失败；其余状态一律 `UNKNOWN` |
| `listArtifacts` / `buildContentRequest` | 产物键 `image-N`，以 `credentialless` 方式代理上游地址 |
| `extractUsage` / `extractUsageOnComplete` | 提交按 `count` 预扣，完成按实际张数结算 |
| `protocols.openai_image` | 只收 JSON 的 `decodeRequest`；`render` 返回 `{created, data: [{url}]}` |

## 不可回退的决策

- **固定发 `async: true`**。Gemini 系在同步模式下会回 `HTTP 200` + `status: "failed"`，异步才成功。
- **不能只信 HTTP 200**。成功必须同时满足 `status` 为 `succeeded` 且有 `data[].url`；`error` 为空不代表成功。
- **`n` 上限 3**。四张会跑过八十秒，上游只回两张且不报错，上限把它变成明确报错。
- **`size` 只用于推比例**。两家都忽略像素值，1:1 实际出 1254 左右。
- **`stream`、`partial_images` 丢弃而非报错**。现在主流图片客户端默认带这两个字段。
- **参考图必须是公网地址**。base64 会回 `local media requires inbound transfer to be enabled on this channel`，插件在预扣前就拒掉。
- **`allowedHosts` 收录了线上出现过的图片域名**。出现新域名要发新版本，否则 `/content` 会 403。

## 校验

```bash
node scripts/plugin_lint.mjs plugins/tasks/zidunet_cmb-image/1.0.2/plugin.js
node scripts/fixture_test.mjs plugins/tasks/zidunet_cmb-image/1.0.2/plugin.js dev/fixtures/zidunet_cmb-image.golden.json
```

二十八条用例覆盖提交体、比例与尺寸折算、`n` 与提示词校验、参考图守卫、任务 id、两种失败形态、状态映射（含 `UNKNOWN`）、产物键与用量事实。

## 发版步骤

1. 把 `plugin.js` 复制到新的 `plugins/tasks/zidunet_cmb-image/<version>/`，改 `meta.version`，补 `CHANGELOG.md` 与翻译。
2. 跑 lint 与 fixture。
3. 在 `tools/pluginindex` 下执行 `go run . generate ../..`，把重新生成的 `index.json` 与新版本一起提交。
