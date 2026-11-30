---
locale: zh-CN
---
# __NAME__

通过厂商接口生成 __NAME__：提交任务、查询状态，再下载结果。

## 渠道设置

- 渠道类型选“任务插件”，选择本插件，再填写厂商 API 密钥。
- API 地址留空时使用插件默认地址；需要指向其他地址时填写厂商地址。
- 上游如果也是 New API 网关，渠道类型选 New API，并在两端都启用同一插件。

## 模型与接口

| 接口 | 用途 | 模型 |
| --- | --- | --- |
| `POST /v1/tasks/__KEY__` | 提交生成任务 | `__MODEL__` |
| `GET /v1/tasks/{task_id}` | 查询任务状态 | 同上 |
| `GET /v1/tasks/{task_id}/artifacts` | 列出产物 | 同上 |

## 计费

- 插件只上报用量字段，价格在实例的模型价格设置中配置。
- 本模型上报哪些字段，见插件详情页的“用量字段”。

## 示例

```bash
curl https://your-gateway.example.com/v1/tasks/__KEY__ \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model": "__MODEL__", "prompt": "雨天街道上的一只纸船"}'
```

保存返回的 `task_id`，轮询该任务，再从产物接口获取结果地址。
