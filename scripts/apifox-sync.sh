#!/usr/bin/env bash
# 把仓库里的 OpenAPI 文档推进 Apifox 项目。
# 用法：APIFOX_TOKEN=xxx APIFOX_PROJECT_ID=123 ./scripts/apifox-sync.sh [文档URL或本地路径]
set -euo pipefail

: "${APIFOX_TOKEN:?需要环境变量 APIFOX_TOKEN（Apifox 头像 → 账号设置 → API 访问令牌）}"
: "${APIFOX_PROJECT_ID:?需要环境变量 APIFOX_PROJECT_ID（项目设置 → 基本设置里能看到）}"

SRC="${1:-https://raw.githubusercontent.com/ZiDuNet/newapi-plugin/main/docs/openapi/metaso.json}"

if [[ -f "$SRC" ]]; then
  BODY=$(python3 -c 'import json,sys; print(json.dumps({"input": json.load(open(sys.argv[1])), "options": {"endpointOverwriteBehavior":"AUTO_MERGE","schemaOverwriteBehavior":"KEEP_EXISTING"}}))' "$SRC")
else
  BODY=$(python3 -c 'import json,sys; print(json.dumps({"input": {"url": sys.argv[1]}, "options": {"endpointOverwriteBehavior":"AUTO_MERGE","schemaOverwriteBehavior":"KEEP_EXISTING"}}))' "$SRC")
fi

curl -sS -X POST "https://api.apifox.com/v1/projects/${APIFOX_PROJECT_ID}/import-openapi?locale=zh-CN" \
  -H "X-Apifox-Api-Version: 2024-03-28" \
  -H "Authorization: Bearer ${APIFOX_TOKEN}" \
  -H "Content-Type: application/json" \
  --data "$BODY" | python3 -m json.tool
