# 官方插件参考（bundled snapshot）

来自 `QuantumNous/new-api-plugins`（Apache-2.0，见同目录 LICENSE），取各插件**最新已发布版本**的
`plugin.js` 原文，快照日期 2026-12-01。只读参考，不要直接改这些文件；要基于某个实现做新插件，
复制到你的 `plugins/tasks/<key>/<version>/` 再改。

先用 `node scripts/plugin_lint.mjs <文件>` 确认宿主契约没变，再读代码。

| 目录 | 部分 | 值得抄的地方 |
| --- | --- | --- |
| `sora/1.1.0` | task + 协议 | `openai_video` + `openai_responses`（stream/sync/background）双协议；`task.data` 直接作为 video 渲染结果；产物只声明 `video` key；`upstreams: ["vendor","new_api"]` 但 URL 不变（宿主协议路径已统一） |
| `kling/1.2.1` | task + 原生路由 | 厂商原生路由与 `/{key}` 双地址；AK/SK 生成 JWT；多部分上传；`ctx.requestHeaders` 读取厂商要求的头；`new_api` 上游时加 `/kling` 前缀 |
| `doubao/1.5.0` | task + 签名 | Volc V4 签名（`utils.volcSignV4`）；图片与视频共用一套 driver；`/doubao` 前缀处理类型 60 上游；逐模型 usage profile |
| `alibaba/1.5.0` | task + 大原生面 | `retainResult: false` 的同步出图路由 + `immediate` 终态；同一模型多入口（`/ali/...` 与裸路径）；DashScope SSE 提交；最完整的 usage 字段设计 |
| `typesafe/1.2.0` | task（最小完整） | 一个 driver 的最短正确写法：4 个必需钩子 + `native` 提交/查询/状态呈现，适合当第二份骨架对照 |
| `image-compress/1.0.0` | request processing | 只导出 `outbound`；`media.reencode` 无损/有损分支；`optional: true` 的取舍；`configSchema` 用 `visibleWhen` 做联动 |
| `param-override/1.0.0` | request processing（最小） | 十行级 `outbound` + `json.patch`，改请求参数最省事的写法 |
| `auto-reasoning/1.0.0` | request processing | 只导出 `request`，用 `reasoning.set` 按模型/条件注入思考档位，是唯一使用该 effect 的官方插件 |
| `request-redact/1.0.0` | request processing | `validateConfig` + `ingress` + `egress` + `reply` 四钩子齐全的脱敏实现，`json.patch` 与 `reply` 掩码配合 |
| `request-filter/1.0.0` | request processing | `ingress` 拦截 + `findings`/`reject` 语义；`egress` 只读校验；`reply` 掩码；`scope` + `samples` 的完整声明 |

## 官方仓库的插件分布（快照 2026-12-01）

20 个插件里：**14 个 task driver**、**6 个纯 request-processing**
（image-compress、param-override、auto-reasoning、content-moderation、request-filter、request-redact）、
**0 个 provider（meta.relay）**。市场 `kind` 字段目前只有 `"task"` 一种取值，所以 request-processing
插件也放在 `plugins/tasks/` 下——目录是组织方式，真正声明能力的是导出与 `meta`。

没有 `meta.relay` 的官方样例：当前仓库里所有插件都是 task 或 request-processing 部分，
provider（relay 路由）目前只有本 Skill 的 `assets/templates/provider-relay.js` 可参考，
字段细节以 `references/provider-relay.md` 和 `v1.d.ts` 为准。

## 读代码的顺序建议

1. `typesafe` — 认清一个 driver 最少要什么。
2. `sora` — 看协议怎么声明、`render` 怎么把 `task.data` 变成 OpenAI Video 对象。
3. `kling` — 看原生路由、鉴权、多部分上传。
4. `image-compress` → `request-filter` — 从单阶段到 ingress/egress/reply 全覆盖。
