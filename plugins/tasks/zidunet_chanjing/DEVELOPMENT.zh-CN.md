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
- **时长与宽高比按模型分档，边界来自线上实测。** `MODEL_LIMITS` 是唯一事实来源：Kling 5–15 秒、`auto`/16:9/9:16/1:1；Wan 3.0 2–30 秒、`auto`/`adaptive`/16:9/9:16/1:1/4:3/3:4；MiniMax H3 r2v 5–15 秒、六种比例全支持；Seedream 4.0 不支持 `auto` 与 21:9；Seedream 5.0 pro 六种全支持。之前共用一套列表正是 bug 根源：它对三个不接受 `21:9` 的模型放行，又把两个接受 `auto` 的模型拒在本地，客户要么撞上游错误、要么被无谓拦住。表里没有的模型故意不校验直接转发——为一个没测过的模型凭空编一个区间，会拒掉本来能用的调用。
- **由 `size` 推导出的比例与显式 `aspect_ratio` 走同一套校验。** `1024x768` 和 `aspect_ratio: "4:3"` 是同一个请求，只校验显式字段等于给推导路径开了后门。
- **未传时长时取该模型自己的下限，而不是固定 5 秒。** Kling 的下限是 5、Wan 是 2，一个常量对其中一个偏低、对另一个偏高。预扣（`extractUsage`）与提交调用同一个校验函数，保证预扣和提交不会各按一套标准。
- **只发布实测过的模型，且要测插件真正发出的那个编码。** 1.1.2 移除的三个模型回“所选参数的蝉豆价格未配置”。`cj-wan2.2-t2i` 是被连带误删的：那次“已下架”的回答来自 `wan2.2-t2i-flash`，而插件实际转发的是 `wan2.2-t2i`，后者仍能建任务。判断一个模型能不能用，要提交 `WIRE_MODEL` 里的映射值——测一个并非插件发出的编码，得不出关于插件的任何结论。模型只有提交其映射编码并拿到 task id 之后才配进 `meta.models`。
- **结算读上游的数字。** 任务完成时用回报的 `video_duration` 与实际产出 URL 数量替换预扣值。

## 测试

```bash
node skill/scripts/plugin_lint.mjs plugins/tasks/zidunet_chanjing/1.1.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```

版本目录只放 `plugin.js` 与其变更日志；本仓库的用例数据在 `dev/fixtures/`，位于 `plugins/` 之外。

动了请求包体后要实跑，按最容易定位失败的顺序：

1. 先调 `get_user_info`——它能把 App Id/Secret 错误和 Worker 故障分开，避免误判到模型上。
2. `wan3.0-video` 跑一条 5 秒文生视频，确认产物能下载。
3. 两个 Kling 模型各跑一条 5 秒，确认都能建任务；两者只有上游不同。
4. `cj-seedream-4.0`、`cj-seedream5.0-pro`、`cj-wan2.2-t2i` 各跑一条生图，确认都能返回可下载的 URL。
5. `cj-minimax-h3-r2v` 传图与不传图各一次，确认后者被本地拒（缺参考素材）。
6. 按 `MODEL_LIMITS` 跑边界对：Kling 4 秒与 5 秒、Wan 30 秒与 31 秒、Kling `4:3` 与 `auto`、Seedream 4.0 `21:9` 与 16:9。每对的前一个必须在本地被拒。
7. 分别传 `clarity: "1080p"` 与 `clarity: "720p"`，确认后者在本地被拒。

## 发布

版本目录不可变：任何改动都要新建 `plugins/zidunet_chanjing/<版本>/`，内含 `plugin.js` 与
`CHANGELOG.md`（可选 `CHANGELOG.<locale>.md`）。渠道配置、模型表、接口或计费有变化时，同一次提交里
更新 README。
