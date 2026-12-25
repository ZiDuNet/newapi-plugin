---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

- **两种入口，一套 driver。** `protocols: [{name: "openai_video", models: MODEL_NAMES}]` 提供 `POST /v1/videos`、`GET /v1/videos/{id}`、`GET|HEAD /v1/videos/{id}/content`；`routes` 追加原生路由 `POST /v1/cmb/videos` 与 `GET /v1/cmb/videos/:task_id`。两者走同一条 `buildSubmitRequest` / `parseSubmitResponse` / `buildQueryRequest` / `parseTaskResult` 链路，不要按路由各写一份 CMB 调用逻辑。
- **原生路由自己渲染错误。** 1.8.3 加了错误呈现器，失败时返回 `{error:{code,message}}`，code 由状态推导（400/401/402/403/404/413/429，其余为 `api_error`），与内置插件同一套写法。缺了它，原生调用方拿到的是没有标注的失败，分不清是参数错还是上游故障。
- **计费是完整向量，按家族分档。** `usageSchema` 只是给未声明档案的模型兜底；真正的档位在 `usageProfiles` 里，它对该家族的模型是**替换**而非继承。Seedance 2.0 四档（480p/720p/1080p/4k），Seedance 2.5 与 MiniMax H3 三档，H3 2K 单档。同一档案里每个声明的字段都必须出现在每条 `usageExamples[].facts` 中，否则加载会被拒。
- **`resolution` 是上报事实，不是请求字段。** 客户端传的是 `size`（像素或档位字符串），插件推导出档位用于计费，并不总是把枚举原样转发。从 schema 里删掉 `resolution` 会让已存的价格表达式报 `model_price_error`。
- **`archive` 是渠道默认值，不是插件默认值。** `channelConfig.properties.archive` 只在渠道开启时才把 `archive: true` 附到每次提交，请求里显式传了 `archive` 的以请求为准。存在的理由是：CMB 的长期副本在他们那边计费，默认打开等于让每个运营方为不需要的存储付费。
- **识别不了的任务状态不能当作进行中。** CMB 返回插件不认识的状态时按轮询失败上报，让网关的重试计数最终把任务判失败并退款。不要映射成 `IN_PROGRESS` 或 `QUEUED`。
- **产物下载不带凭据。** `buildContentRequest` 返回 CMB 的 URL 并带 `credentialless: true`，不把渠道密钥发给存储主机。保持这样：存储主机不是 API 主机。

## 本地校验

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_cmb-video/1.8.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

任何改动后都值得复查的行为：`size` 传像素时解析到正确档位；`size` 传档位字符串时解析到同一档位；CMB 报失败时 `reason` 来自上游错误；状态无法识别时产生轮询失败而不是进度；`archive` 只在渠道开启时出现。
