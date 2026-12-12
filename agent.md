# agent.md — 更新插件时的固定动作

本文件是给接手本仓库的 Agent 的操作清单。规则本身以 `AGENTS.md` 为准，这里只写「做一次插件更新要动哪些文件、按什么顺序、怎么验证」。

## 一句话

**改插件 = 新版本目录 + 双语 CHANGELOG + 重打 zip + 重生成 index.json + 同步 `docs/openapi/<插件>.json` + 一起提交。** 少任何一项，这次更新都不算完成。

## 必须同步的五件事

| # | 要改的东西 | 说明 |
| --- | --- | --- |
| 1 | `plugins/<kind>/<key>/<新版本>/` | 版本目录一提交就不可改，改一个字都要开新目录；只放 `plugin.js` 和 `CHANGELOG.md` / `CHANGELOG.<locale>.md` |
| 2 | `CHANGELOG.md` + `CHANGELOG.zh-CN.md` | 英文版带 `translations` 映射；写清用户能感知的变化，不写测试报告 |
| 3 | `dist/<key>-<新版本>.zip` | `zip -X` 版本目录里的三个文件，历史 zip 不删 |
| 4 | `index.json` | 只能用 `cd tools/pluginindex && go run . generate ../..` 生成，禁止手改 |
| 5 | `docs/openapi/<插件>.json` | **最容易漏。** `info.x-plugin-version` 必须等于插件最新版；接口契约变了正文也要改 |
| 6 | `docs/voices/`（语音类插件） | 发音人/语种变了要同步三处：名册 md+json、接口文档的 `voice.enum` / `x-voices`、`language.x-locales` |

## 接口文档 JSON 要检查什么

看一眼就知道该不该改：

1. `info.x-plugin-version` 是否等于 `index.json` 里的最新版 —— 不等就是漏更新。
2. 模型增删改名 → `tags`、每个 path 的 `description`、`components.schemas` 里的 `enum`。
3. 路径、请求字段、默认值、取值范围变化 → 对应 `schema`（如 `maxLength`、`enum`、`default`）必须跟着改。
4. 上游限制、耗时、体积、计费口径变化 → 写进 `info.description` 或该 path 的 `description`，带上实测数字。
5. 错误体形状变化（例如统一成 `{error:{code,message}}`）→ `components.responses` 的示例要能反映它。
6. 文档自身的 `info.version` 递增一位，便于追溯这份文档改过。
7. 文档是给客户看的：**不写供应商名**。模型名、路径可以保留，正文别出现上游厂商。

## 验证命令（顺序执行，全绿才算完）

```bash
# 1. 静态检查与用例
node <skill>/scripts/plugin_lint.mjs plugins/<kind>/<key>/<版本>/plugin.js
node <skill>/scripts/fixture_test.mjs plugins/<kind>/<key>/<版本>/plugin.js dev/fixtures/<key>.golden.json

# 2. 索引
cd tools/pluginindex && go run . generate ../.. && go run . check ../..

# 3. 接口文档与插件版本是否对齐（含"每个插件是否有文档"）
python3 scripts/check-openapi-versions.py

# 4. 语音类插件：枚举里每个取值是否有中文含义
python3 - <<'EOF'
import json; d=json.load(open("docs/openapi/azure-speech.json"))
v=d["components"]["schemas"]["TtsRequest"]["properties"]["voice"]
assert len(v["enum"])==len(v["x-voices"]) and all("label" in x for x in v["x-voices"])
print("OK", len(v["enum"]), "voices with labels")
EOF
```

`check-openapi-versions.py` 会同时报三种问题：文档版本落后、插件没有文档、文档指向不存在的插件。

## 提交

- 新版本目录、CHANGELOG、fixture、zip、`index.json`、`docs/openapi` 的改动**放在同一个提交里**。
- 提交信息写插件 key 和版本，例如 `zidunet_azure-speech 1.0.2: xml:lang follows the voice`。
- 作者固定：`git -c user.name="ZiDuNet" -c user.email="ZiDuNet@users.noreply.github.com"`；远端 `origin main` 已存凭据。
