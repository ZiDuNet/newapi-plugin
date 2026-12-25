---
translations:
  en: README.md
---
# CMB 视频

通过 CMB 生成视频的任务插件，对外走标准 OpenAI Video 接口。它把请求翻译成 CMB 的作业、轮询作业，再让客户端下载成片。

## 配置

- 安装插件，新增 **任务插件** 渠道（类型 61）。
- `Base URL` 可以留空：插件默认 `https://api.cumob.com`，留空时会在建渠道那一刻复制到渠道上。
- 填入 CMB 的 API Key，作为渠道凭据发送。
- 选择要卖的模型，设置分组与价格。
- 可选渠道设置 `archive`：开启后每次提交都带 `archive: true`，让 CMB 长期保存成片。请求里自己传了 `archive` 的以请求为准。长效存储由 CMB 计费，可能需要在那边开通订阅。

## 模型与接口

所有模型都带 `cmb-` 前缀；`-enterprise` 是同样上游模型的企
业计费档。

| 接口 | 用途 | 模型 |
| --- | --- | --- |
| `POST /v1/videos` | 创建视频任务（OpenAI Video） | 全部 12 个 |
| `GET /v1/videos/{task_id}` | 查询任务 | 全部 12 个 |
| `GET /v1/videos/{task_id}/content` | 下载成片 | 全部 12 个 |
| `POST /v1/cmb/videos` | 原生路由创建任务 | 全部 12 个 |
| `GET /v1/cmb/videos/{task_id}` | 原生路由查询 | 全部 12 个 |

两条路由同时也挂在插件前缀下，按 key 寻址插件的中继渠道可以调用 `/{key}/v1/videos`。

| 模型 | 输出分辨率 | 说明 |
| --- | --- | --- |
| `cmb-seedance-2.0` | 480p / 720p / 1080p / 4k | Seedance 2.0 |
| `cmb-seedance-2.0-mini` | 480p / 720p / 1080p / 4k | Seedance 2.0 低价档 |
| `cmb-seedance-2.0-fast` | 480p / 720p / 1080p / 4k | Seedance 2.0 快速档 |
| `cmb-seedance-2.0-enterprise` | 480p / 720p / 1080p / 4k | 企业计费 |
| `cmb-seedance-2.0-mini-enterprise` | 480p / 720p / 1080p / 4k | 企业计费 |
| `cmb-seedance-2.0-fast-enterprise` | 480p / 720p / 1080p / 4k | 企业计费 |
| `cmb-seedance-2.5` | 480p / 720p / 1080p | Seedance 2.5 |
| `cmb-seedance-2.5-enterprise` | 480p / 720p / 1080p | 企业计费 |
| `cmb-minimax-h3` | 480p / 768p / 1080p | MiniMax H3 |
| `cmb-minimax-h3-enterprise` | 480p / 768p / 1080p | 企业计费 |
| `cmb-minimax-h3-2k` | 2K | H3 的 2K 档 |
| `cmb-minimax-h3-2k-enterprise` | 2K | 企业计费 |

## 计费

插件只报两个事实：`seconds`（视频时长）与 `resolution`（输出档位），不算钱。所以每个模型都要你自己定价。

因为上游不同分辨率档位的单价不同，每个模型家族都声明了自己的用量档案，定价页按家族展示对应档位：

| 档案 | 模型 | 档位 |
| --- | --- | --- |
| Seedance 2.0 家族 | 六个 `cmb-seedance-2.0*` | 480p / 720p / 1080p / 4k |
| Seedance 2.5 | 两个 `cmb-seedance-2.5*` | 480p / 720p / 1080p |
| MiniMax H3 | 两个 `cmb-minimax-h3*` | 480p / 768p / 1080p |
| MiniMax H3 2K | 两个 `cmb-minimax-h3-2k*` | 2K |

价格表达式按秒计，例如 480p 每秒 0.08 的模型写 `u("seconds") * 0.08`；要分档就写 `tier("1080p", u("seconds") * 0.12, u("seconds") * 0.05)`。没配价的模型请求会报 `model_price_error`。

## 示例

```bash
curl -X POST https://your-gateway/v1/videos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"cmb-seedance-2.0","prompt":"一只猫在窗台打盹，午后阳光","seconds":5,"size":"1280x720"}'

curl https://your-gateway/v1/videos/$TASK_ID -H "Authorization: Bearer $TOKEN"
curl -L https://your-gateway/v1/videos/$TASK_ID/content -H "Authorization: Bearer $TOKEN" -o out.mp4
```

## 限制

- 每次查询只轮询一个任务，不做批量。
- CMB 返回插件无法识别的状态时，按轮询失败上报，任务最终失败并退款，不会无限轮询。
- 成片副本存在 CMB 的存储上。`archive` 决定是否长期保留；不开则受 CMB 自身的保留策略约束。
