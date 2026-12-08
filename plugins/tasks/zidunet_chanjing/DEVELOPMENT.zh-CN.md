# 开发说明

`zidunet_chanjing` 的维护文档。行为、约束与被否决的方案写在这里；用户怎么配置、怎么调用写在 README。

## 上游契约

插件不直连蝉镜。`worker/index.js` 里的 Cloudflare Worker 维持 MCP 会话，用一个端点暴露两个工具：

```
POST {worker}/call   Authorization: Bearer {WORKER_TOKEN}
{"tool": "ai_creation_submit", "arguments": {"request": {...}}}
{"tool": "ai_creation_task",   "arguments": {"request": {"unique_id": "..."}}}
```

回包统一是 `{"code": 0, "msg": "success", "data": ...}`。提交时 `data` 就是任务 id（裸字符串，或带
`unique_id` / `id` 的对象）。查询时 `data` 带 `progress_desc`、`err_msg`、`output_url[]`、
`video_duration`、`model_code`。

`creation_type` 决定能力：`3` 图片，`4` 视频，其余请求形状完全一样。

## 钩子

| 钩子 | 职责 |
|---|---|
| `buildSubmitRequest` | 按 `creation_type` 构造 `/call` 包体 |
| `parseSubmitResponse` | 取任务 id，并把 `declared_model` 存进 `taskData` |
| `buildQueryRequest` | 用存下的 `unique_id` 调 `ai_creation_task` |
| `parseTaskResult` | 把 `progress_desc` 映射到宿主状态集 |
| `listArtifacts` / `buildContentRequest` | 一个 `video`，或每个产出 URL 一个 `image-N` |
| `extractUsage` | 预扣：视频报 `seconds`，图片报 `count` |
| `extractUsageOnComplete` | 按上游回报的时长与张数结算 |

`protocols` 同时导出 `openai_video` 与 `openai_image`，同一批模型服务两种 OpenAI 风格路径。

## 不能撤销的决策

- **一个插件，不拆两个。** 图片与视频共用同一个 Worker、同一个工具、同一个令牌。拆开意味着两个渠道、
  两份会话、两条发版线服务同一份上游契约。内置 `doubao` 插件就是同一种形态：一个插件、视频加图片、两套协议。
- **时长永不截断。** 超过上限直接拒绝并在错误里给出边界；静默截短会让客户为更短的视频付钱。
- **不足 1 秒按 1 秒。** `Math.round(0.4)` 是 `0`，上游会按 0 秒受理，预扣也算成 0。
- **提交时存 `declared_model`。** 查询响应不一定回 `model_code`；没有存下来的模型名，四张图的任务会被
  报成单个 `video` 产物。
- **只有明确的完成词、或“有产物且没有状态词”才算结束。** 把“有产物且状态不是 fail”当成功，会让多图任务
  在第一张出来时就结单。
- **视频 `clarity` 本地只放行 `1080p`。** 其它取值上游统一回“参数无效”，客户看不出是哪一步错了。
- **结算读上游的数字。** 任务完成时用回报的 `video_duration` 与实际产出 URL 数量替换预扣值。

## 测试

```bash
node ../../skill/scripts/plugin_lint.mjs plugins/zidunet_chanjing/1.0.5/plugin.js
node ../../skill/scripts/fixture_test.mjs plugins/zidunet_chanjing/1.0.5/plugin.js \
  plugins/zidunet_chanjing/tests/golden.json
```

用例在 `tests/golden.json`。动了请求包体后要实跑：

1. `wan3.0-video` 跑一条 5 秒文生视频，确认产物能下载。
2. `wan2.2-t2i` 传 `n: 2`，确认拿到两个 `image-N` 产物。
3. 分别传 `clarity: "1080p"` 与 `clarity: "720p"`，确认后者在本地被拒。

## 发布

版本目录不可变：任何改动都要新建 `plugins/zidunet_chanjing/<版本>/`，内含 `plugin.js` 与
`CHANGELOG.md`（可选 `CHANGELOG.<locale>.md`）。渠道配置、模型表、接口或计费有变化时，同一次提交里
更新 README。
