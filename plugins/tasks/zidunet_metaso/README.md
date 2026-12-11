# 秘塔 AI 视频（zidunet_metaso）

把秘塔的 mt-minimax-h3 / Seedance 视频能力接进 New API。对外原生路由用 `/mt/v2/...`，旧的 `/metaso/v2/...` 保留为兼容别名，按**秒数 × 分辨率档位**计价。

## 接入

1. 安装插件（市场「任务」页签，或本仓库 zip）。
2. 建渠道：类型选 **Task Plugin**，插件选「秘塔 AI 视频」。
   - API 地址：**留空**即用内置 `https://metaso.cn/api/minimax`；也可直接填这个值。
   - API 密钥：秘塔的 API Key（`Authorization: Bearer <key>`）。
   - 模型：按需勾选，见下表。
3. 给模型填价格表达式（下面第一节）。

## 计费表达式

用量事实只有四个，钱在后台上写：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `seconds` | second | 上游返回的输出视频秒数（无 usage 时回落提交时的时长） |
| `resolution` | enum | `480p` `512p` `720p` `768P` `1080p` `2K` `4k` |
| `input_images` | count | 参考图与首尾帧张数 |
| `input_video_seconds` | second | 参考视频秒数 |

上游的收费结构（`GET /api/h3/prices` 实测，2026-12-11）：

| 项 | 收费方式 |
| --- | --- |
| 输出视频 | 每秒单价随档位变，`baseCredit` 为 0 |
| 参考视频 | **按同档位每秒单价收费**（不是免费） |
| 参考图 / 首尾帧 | **前 5 张免费**，第 6 张起每张 4.37 积分 |
| 音频 | 不额外收费 |
| 超过 15 秒 | 整条视频总价翻倍，**含素材费**（Context IR 不翻倍） |

H3 档位单价（积分/秒）：480p 6.82 · 512p 10.20 · 768P 10.20 · 1080p 15.91 · 2K 17.00。
1 积分 ≈ 0.00686 元（10.80 元 / 1574 积分）。

完整表达式（含参考视频与第 6 张起图片，单价换成你自己的）：

```
u("resolution") == "480p"  ? tier("480p",  (u("seconds") * 0.045 + u("input_video_seconds") * 0.045 + (u("input_images") > 5 ? (u("input_images") - 5) * 0.03 : 0)) * (u("seconds") > 15 ? 2 : 1)) :
u("resolution") == "512p"  ? tier("512p",  (u("seconds") * 0.07  + u("input_video_seconds") * 0.07  + (u("input_images") > 5 ? (u("input_images") - 5) * 0.03 : 0)) * (u("seconds") > 15 ? 2 : 1)) :
u("resolution") == "768P"  ? tier("768P",  (u("seconds") * 0.07  + u("input_video_seconds") * 0.07  + (u("input_images") > 5 ? (u("input_images") - 5) * 0.03 : 0)) * (u("seconds") > 15 ? 2 : 1)) :
u("resolution") == "1080p" ? tier("1080p", (u("seconds") * 0.109 + u("input_video_seconds") * 0.109 + (u("input_images") > 5 ? (u("input_images") - 5) * 0.03 : 0)) * (u("seconds") > 15 ? 2 : 1)) :
                     tier("2K",   (u("seconds") * 0.117 + u("input_video_seconds") * 0.117 + (u("input_images") > 5 ? (u("input_images") - 5) * 0.03 : 0)) * (u("seconds") > 15 ? 2 : 1))
```

- 只按输出秒数收、不管素材时，砍掉 `input_video_seconds` 与 `input_images` 两段即可。
- **别写 `u("input_images") * 0`**：事实缺失时 `nil * number` 会直接让表达式报错。1.0.2 起四个数值事实恒有值（缺则 0），但更省事的做法是干脆不引用用不到的字段。
- 等值比较不区分大小写（`4K` 命中 `4k`），但枚举必须照抄上游：`768P`、`2K` 大写，`4k` 小写。
- 兜底分支建议留最贵档，分辨率事实缺失时宁可多收。
- Seedance 系列的参考视频是「参考秒数 + 生成秒数」合并计费（参考秒数不足 `⌈生成秒数 × 2/3⌉` 时按后者计），图片与音频不额外收。

## 定价页只列本模型的档位

1.0.1 起每个模型带自己的用量档位（`usageProfiles`）：给 `mt-minimax-h3` 定价时表格只有 **480p / 512p / 768P / 1080p / 2K** 五行，不会出现 720p 和 4k 这类它根本不输出的行。其它模型同理，各显示自己的档位。

不用 H3 以外的模型的话，渠道里只勾 `mt-minimax-h3` 就行，别的行连出现的机会都没有。

## Context IR 开关（1.0.3 / 1.0.4）

**渠道级**（1.0.4，推荐）：渠道设置页「Context IR 提示词增强」三选一，默认**强制关闭**。改一次，本渠道所有任务都不跑增强，调用方不用改代码。

**请求级**（1.0.3）：`context_ir_enabled` 字段，顶层或 `metadata` 里都认。

优先级：请求体 > 渠道设置 > 秘塔控制台。

H3 的提示词增强是**按请求固定收 8.74 积分**（`GET /api/h3/prices` 的 `contextIr.creditPerRequest`），跟时长、分辨率、图片数都无关，也不参与 >15s 翻倍。

- 不传 `context_ir_enabled` → 跟随秘塔控制台的全局开关，开着就每条任务都收。
- 传 `false` → 这条任务不跑，省 8.74 积分（5 秒 768P 纯文本任务约省 14.6%，4 秒档约 22%）。
- 传 `true` → 强制跑，优先级高于控制台设置。

顶层字段或 `metadata` 里都认，非布尔值会被忽略（不会当成 true）：

```json
{ "model": "mt-minimax-h3", "prompt": "一只猫在窗台打盹", "context_ir_enabled": false }
```

顺带：`generate_tail_frame: true` 会在任务完成后额外提取尾帧 JPEG。

## 模型与档位

| 模型 | 分辨率 | 时长 | 素材上限 |
| --- | --- | --- | --- |
| `mt-minimax-h3` | 480p / 512p / 768P / 1080p / 2K | 4–30s（2K 只能 4–15s） | 图 9 / 视频 3 / 音频 3 |
| `mt-happywan` | 480p / 720p / 1080p | 2–45s | 图 50 / 视频 10 / 音频 10 |
| `mt-seedance-2.0-mini` | 480p / 720p | 4–15s | 图 9 / 视频 3 / 音频 3 |
| `mt-seedance-2.0-fast` | 480p / 720p | 4–15s | 图 9 / 视频 3 / 音频 3 |
| `mt-seedance-2.0` | 480p / 720p / 1080p / 4k | 4–15s | 图 9 / 视频 3 / 音频 3 |
| `mt-seedance-2.5` | 480p / 720p / 1080p | 4–30s | 图 30 / 视频 10 / 音频 10 |

## 调用方式

**A. 原生路由**（完整能力，推荐）

```
POST /metaso/v2/video_generation
GET  /metaso/v2/query/video_generation/{task_id}
```

请求体就是秘塔自己的 body，插件原样透传：

```json
{
  "model": "mt-minimax-h3",
  "content": [{ "type": "text", "text": "一只猫在窗台打盹" }],
  "resolution": "768P",
  "duration": 5,
  "ratio": "16:9"
}
```

**B. OpenAI Video 协议**

```
POST /v1/videos          { "model": "mt-minimax-h3", "prompt": "...", "size": "1080p", "seconds": 6 }
GET  /v1/videos/{id}
GET  /v1/videos/{id}/content
```

`size` 直接当分辨率档位用（`480p` / `512p` / `720p` / `768P` / `1080p` / `2K` / `4k`），纯文生默认 `768P`、5 秒、16:9。

**C. 简化 body**（原生路由也接受）

```json
{
  "model": "mt-minimax-h3",
  "prompt": "一只猫在窗台打盹",
  "resolution": "2K",
  "duration": 10,
  "metadata": {
    "first_frame_image": "https://.../a.png",
    "last_frame_image": "https://.../b.png",
    "ratio": "adaptive"
  }
}
```

- `images` 一张当首帧、两张当首尾帧、三张以上整体当参考图。
- 首尾帧与参考素材**不能混用**，混了在网关侧就报错，不会白扣费。
- `metadata.content` 可以塞完整 content 数组，此时 `prompt` 可省。

## 已知行为

- 查询响应里没有 `resolution`，档位取自提交时的缓存；提交时用的值就是结算时的值。
- `processing` / `queued` / `running` 都算进行中，`succeeded` 才算成功，其它一律 `UNKNOWN`（连续 20 次轮询失败后退款），不会把任务吊死在处理中。
- `callback_url` 不支持，请用轮询。
- 产物是带时效签名的 MP4，直接透传给客户端，不下发渠道密钥。
