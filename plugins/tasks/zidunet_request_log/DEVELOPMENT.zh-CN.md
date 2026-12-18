---
translations:
  en: DEVELOPMENT.md
---
# 开发说明

- **只导出 `report`。** `report` 不是阶段钩子：不能修改或拦截请求，返回值被忽略，由宿主的上报 worker 池在响应完成、计费日志写入之后执行。不要给这个插件加 `ingress`/`egress`/`reply`。
- **文本采集逻辑复制自内置 `request-redact` 插件**（`collectTexts`、`collectContent`、`TASK_TEXT_KEYS`）。该插件提取逻辑变化时同步这份副本。它读取 ingress 之后的解码请求体，即宿主给 report 记录的 `request.body`。
- **不脱敏。** 管理员要求上报用户原始提交文本，不要在实际上报路径里加回脱敏。
- **故意忽略上报结果。** `utils.fetch` 包在 try/catch 里，不检查返回值，不重试。
- **只上报请求侧。** 上报前删除 `response`、`usage`、`cost`、`task`。宿主因为插件导出 `report` 仍会捕获响应，这是宿主行为，插件无法关闭。
- **体积保护。** `utils.fetch` 拒绝超过 1 MiB 的 body，因此 payload 超过 900 KB 时逐级截短文本（8000、2000、500、100 字符）；仍放不下则发送只含 `requestId`、`sessionId`、`user`、`startedAt`、`model`、`path` 的最小记录。
- **会话 ID 是尽力而为。** New API 的 report 记录没有原生会话概念，`pickSessionId` 读取请求体里客户端常带的字段，取不到退回 `requestId`。

## 本地校验

```bash
node scripts/plugin_lint.mjs plugins/tasks/zidunet_request_log/1.0.3/plugin.js
cd tools/pluginindex && go run . generate ../.. && go run . check ../..
```
