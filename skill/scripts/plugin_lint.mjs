#!/usr/bin/env node
// Static + load-time checks for a New API Task Plugin API v1 single file.
// Usage: node plugin_lint.mjs <plugin.js> [--json]
// Exit: 0 clean (warnings allowed), 1 errors, 2 cannot load.

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const file = process.argv[2];
const asJson = process.argv.includes("--json");
if (!file) {
  console.error("usage: node plugin_lint.mjs <plugin.js> [--json]");
  process.exit(2);
}

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

/* ---------- utils stub, the only host global a plugin may touch ---------- */
const utf8 = new TextEncoder();
globalThis.utils = {
  hasCapability: (name) => ["json-clone@1", "submit-sse-delta@1", "json-order@1", "duration-auto@1"].includes(name),
  json: { clone: (v) => structuredClone(v) },
  unixNow: () => Math.floor(Date.now() / 1000),
  uuid: () => "00000000-0000-4000-8000-000000000000",
  sha256: () => "0".repeat(64),
  hmacSHA256: () => "0".repeat(64),
  signRS256: () => "stub",
  jwtSignHS256: () => "stub",
  base64: (s) => Buffer.from(String(s), "utf8").toString("base64"),
  base64URL: (s) => Buffer.from(String(s), "utf8").toString("base64url"),
  base64URLDecode: (s) => Buffer.from(String(s), "base64url").toString("utf8"),
  volcSignV4: () => ({}),
  fetch: () => {
    throw new Error("utils.fetch is not available in plugin_lint");
  },
};

const source = readFileSync(file, "utf8");

/* ---------- load ---------- */
let mod;
try {
  const dir = mkdtempSync(join(tmpdir(), "np-lint-"));
  const copy = join(dir, "plugin.mjs");
  writeFileSync(copy, source);
  mod = await import(pathToFileURL(copy).href);
} catch (e) {
  console.log(JSON.stringify({ ok: false, errors: [`module failed to load: ${e.message}`], warnings }));
  process.exit(2);
}

const meta = mod.meta;
const has = (name) => typeof mod[name] === "function";

/* ---------- forbidden capabilities ---------- */
const banned = [
  [/(^|[^.\w])require\s*\(/m, "require() is unavailable in the plugin runtime"],
  [/^\s*import\s+(?!\()/m, "static import is unavailable; the plugin is a single module"],
  [/\bnew\s+Function\s*\(/, "new Function() throws EvalError"],
  [/(^|[^.\w])eval\s*\(/m, "eval() throws EvalError"],
  [/(^|[^.\w])fetch\s*\(/m, "use utils.fetch; there is no global fetch"],
  [/\bprocess\.(env|argv|exit)/, "no process or environment access"],
  [/\brequire\(\s*["'](fs|node:fs|child_process)/, "no filesystem or process access"],
];
for (const [re, msg] of banned) if (re.test(source)) err(msg);

// The host strips comments and string literals, then refuses the bare tokens
// async / await / import (pluginkit/engine.go: forbiddenSyntax). An object key
// written as `async: true` fails the upload with "unsupported plugin syntax".
const stripped = source
  .replace(/`(?:\\.|[^`\\])*`/g, '""')
  .replace(/'(?:\\.|[^'\\\n])*'/g, '""')
  .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^\s*\/\/[^\n]*/gm, "")
  .replace(/([^:])\/\/[^\n]*/g, "$1");
const hostForbidden = /(^|[^A-Za-z0-9_$])(async|await|import)([^A-Za-z0-9_$]|$)/m;
const hostMatch = hostForbidden.exec(stripped);
if (hostMatch) {
  err(
    `bare "${hostMatch[2]}" token: the host compiler refuses async/await/import. ` +
      `Write the key as obj["${hostMatch[2]}"] or "quoted": value instead`
  );
}

/* ---------- manifest ---------- */
if (!meta || typeof meta !== "object") {
  err("meta is not exported");
} else {
  if (meta.apiVersion !== 1) err(`meta.apiVersion must be 1 (got ${JSON.stringify(meta.apiVersion)})`);
  if (typeof meta.key !== "string" || !/^[a-z0-9][a-z0-9._-]*$/.test(meta.key || "")) err("meta.key must be a lowercase id ([a-z0-9._-])");
  if ((meta.key || "").length > 30) err("meta.key exceeds 30 characters");
  const reserved = ["api", "v1", "v1beta", "mj", "pg", "dashboard", "tasks", "assets"];
  if (reserved.includes(meta.key)) err(`meta.key "${meta.key}" is a reserved path segment`);
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(meta.version || "")) err("meta.version must be semver (x.y.z)");
  if (!meta.author || typeof meta.author.name !== "string" || !meta.author.name.trim()) err("meta.author.name is required");
  if (meta.author?.url && !/^https?:\/\//.test(meta.author.url)) err("meta.author.url must be an absolute http(s) URL");
  if (!meta.name) err("meta.name is required");
  if (meta.website && !/^https:\/\/[^\s]+$/.test(meta.website)) warn("meta.website should be an absolute https URL");

  const localized = (v) => (typeof v === "string" ? { en: v } : v && typeof v === "object" ? v : null);
  if (meta.description !== undefined) {
    const d = localized(meta.description);
    if (!d || typeof d.en !== "string") err("meta.description must be a string or a localization map with en");
    else {
      for (const [lang, text] of Object.entries(d)) {
        if (typeof text !== "string") err(`meta.description.${lang} must be a string`);
        else if (text.length > 512) err(`meta.description.${lang} exceeds 512 characters`);
        else if (columns(text) > 80) warn(`meta.description.${lang} is ${columns(text)} columns wide; the market list shows one line (aim <= 80)`);
      }
    }
  }
  if (meta.icon && !/^(text(:.+)?|[A-Za-z0-9._-]+)$/.test(meta.icon)) err("meta.icon must be a LobeHub icon name or text / text:<label>");
  else if (meta.icon && /^https?:|^data:/.test(meta.icon)) err("meta.icon cannot be a URL or data URI");

  if (meta.baseUrl !== undefined) {
    try {
      const u = new URL(meta.baseUrl);
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) throw 0;
      if (meta.baseUrl.length > 191) err("meta.baseUrl exceeds 191 characters");
    } catch {
      err("meta.baseUrl must be an absolute http(s) URL without credentials, query or fragment");
    }
  }
  if (meta.allowedHosts !== undefined) {
    if (!Array.isArray(meta.allowedHosts)) err("meta.allowedHosts must be an array");
    else
      for (const host of meta.allowedHosts) {
        if (typeof host !== "string" || !host.trim()) err("allowedHosts entries must be non-empty strings");
        else if (/[:/?#@]/.test(host.replace(/^\[[^\]]+\]/, ""))) err(`allowedHosts entry "${host}" must be host or host:port only`);
      }
  }
  if (meta.upstreams !== undefined) {
    for (const kind of meta.upstreams) if (!["vendor", "new_api"].includes(kind)) err(`meta.upstreams: unknown kind ${kind}`);
  }

  /* parts */
  const taskPart = has("buildSubmitRequest");
  const providerPart = Array.isArray(meta.relay) && meta.relay.length > 0;
  const stageHooks = ["ingress", "request", "outbound", "egress", "reply", "report"].filter(has);
  const transformPart = stageHooks.length > 0;
  if (!taskPart && !providerPart && !transformPart) err("plugin exports no part: needs buildSubmitRequest, meta.relay, or a stage hook");
  if (!taskPart && !providerPart) {
    for (const f of ["models", "fetchMode", "routes", "protocols", "usageSchema", "usageExamples", "usageProfiles", "channelTypes", "baseUrl", "channelConfig", "keyHint", "auth"]) {
      if (meta[f] !== undefined) err(`meta.${f} belongs to the task or provider part; a request-processing-only plugin must omit it`);
    }
  }
  if (providerPart && !Array.isArray(meta.relay)) err("meta.relay must be an array of routes");

  /* task part */
  if (taskPart) {
    if (!Array.isArray(meta.models) || meta.models.length === 0) err("meta.models is required when the plugin has a task part");
    else {
      if (new Set(meta.models).size !== meta.models.length) err("meta.models has duplicates");
      for (const m of meta.models) if (typeof m !== "string" || !m.trim() || m.length > 128) err(`meta.models entry ${JSON.stringify(m)} is invalid`);
      const lower = meta.models.map((m) => String(m).toLowerCase());
      if (new Set(lower).size !== lower.length) warn("meta.models has names differing only in case; conflicts with other plugins are rejected at install");
    }
    if (!["per_task", "batch"].includes(meta.fetchMode)) err('meta.fetchMode must be "per_task" or "batch"');
    if (!has("parseSubmitResponse")) err("task part requires parseSubmitResponse");
    if (!has("parseTaskResult")) err("task part requires parseTaskResult");
    if (meta.fetchMode === "batch") {
      if (!has("buildBatchQueryRequest")) err("fetchMode batch requires buildBatchQueryRequest");
      if (!has("parseBatchResult")) err("fetchMode batch requires parseBatchResult");
    } else if (!has("buildQueryRequest")) err("fetchMode per_task requires buildQueryRequest");
    if (has("listArtifacts") !== has("buildContentRequest")) err("listArtifacts and buildContentRequest must be exported together");
    const caps = meta.requiredCapabilities || [];
    for (const c of caps) {
      if (typeof c !== "string" || !/^[a-z-]+@\d+$/.test(c)) err(`requiredCapabilities entry ${JSON.stringify(c)} is not a versioned capability`);
    }
    checkUsage(meta.usageSchema, "usageSchema", errors);
    if (Array.isArray(meta.usageExamples)) {
      for (const [i, ex] of meta.usageExamples.entries()) {
        if (!ex || typeof ex.label !== "string" || !ex.label) err(`usageExamples[${i}].label is required`);
        if (!ex || !ex.facts || typeof ex.facts !== "object") err(`usageExamples[${i}].facts is required`);
        else if (meta.usageSchema) {
          const keys = Object.keys(meta.usageSchema);
          for (const k of keys) if (!(k in ex.facts)) err(`usageExamples[${i}].facts misses "${k}"`);
          for (const k of Object.keys(ex.facts)) if (!keys.includes(k)) err(`usageExamples[${i}].facts has undeclared "${k}"`);
        }
      }
    }
    const tokenField = meta.usageSchema && Object.values(meta.usageSchema).some((f) => f && f.unit === "token");
    if (tokenField && !(Array.isArray(meta.usageExamples) && meta.usageExamples.length)) err("a token-unit usageSchema requires at least one usageExamples entry");
    if (Array.isArray(meta.usageProfiles)) {
      checkProfiles(meta, errors, warnings);
    }

    /* routes */
    if (meta.routes !== undefined) {
      if (!Array.isArray(meta.routes)) err("meta.routes must be an array");
      else {
        const native = mod.native && typeof mod.native === "object" ? mod.native : {};
        const seen = new Set();
        for (const [i, r] of meta.routes.entries()) {
          const at = `routes[${i}]`;
          if (!r || typeof r !== "object") {
            err(`${at} must be an object`);
            continue;
          }
          if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(r.method)) err(`${at}.method is invalid`);
          if (typeof r.path !== "string" || !r.path.startsWith("/")) err(`${at}.path must start with /`);
          if (!["submit", "query", "dynamic"].includes(r.type)) err(`${at}.type must be submit, query or dynamic`);
          if (r.type === "query") {
            if (r.decode) err(`${at}: query routes take no decode`);
            if (r.retainResult !== undefined) err(`${at}: retainResult is not allowed on query routes`);
            if (r.models !== undefined) err(`${at}: models is not allowed on query routes`);
          } else {
            if (!r.decode) err(`${at}: ${r.type} requires decode`);
            else if (typeof native[r.decode] !== "function") err(`${at}.decode "${r.decode}" is not a function in native`);
            if (r.retainResult !== undefined && typeof r.retainResult !== "boolean") err(`${at}.retainResult must be boolean`);
          }
          if (!r.render) err(`${at}: render is required`);
          else if (typeof native[r.render] !== "function") err(`${at}.render "${r.render}" is not a function in native`);
          if (r.type === "query" && typeof native.error !== "function") warn(`${at}: no native.error presenter; failures render with the host default`);
          const shape = `${r.method} ${String(r.path).replace(/:[A-Za-z0-9_]+/g, ":p").replace(/\*[A-Za-z0-9_]+/g, "*")}`;
          if (seen.has(shape)) err(`${at}: duplicate route shape ${shape}`);
          seen.add(shape);
          if (/^\/(v1\/tasks|assets)(\/|$)/.test(r.path)) err(`${at}.path uses the reserved namespace /v1/tasks or /assets`);
        }
      }
    } else if (mod.native && Object.keys(mod.native).length) {
      warn("native presenters are exported but meta.routes declares no route using them");
    }

    /* protocols */
    if (meta.protocols !== undefined) {
      if (!Array.isArray(meta.protocols)) err("meta.protocols must be an array");
      else {
        const p = mod.protocols || {};
        for (const [i, claim] of meta.protocols.entries()) {
          const at = `protocols[${i}]`;
          const name = typeof claim === "string" ? claim : claim && claim.name;
          if (!["openai_responses", "openai_video", "openai_image"].includes(name)) {
            err(`${at}: unknown protocol ${JSON.stringify(name)}`);
            continue;
          }
          if (name === "openai_responses" && typeof claim === "string") err(`${at}: openai_responses must be declared in object form with supports`);
          const impl = p[name];
          if (!impl || typeof impl.decodeRequest !== "function") err(`${at}: protocols.${name}.decodeRequest is required`);
          if (name === "openai_responses") {
            const supports = (claim && claim.supports) || [];
            if (!Array.isArray(supports) || supports.length === 0) err(`${at}: supports is required for openai_responses`);
            for (const mode of supports) if (!["stream", "sync", "background"].includes(mode)) err(`${at}: unknown responses mode ${mode}`);
            if (supports.includes("stream") && !(impl && typeof impl.renderEvents === "function")) err(`${at}: stream requires protocols.openai_responses.renderEvents`);
            if ((supports.includes("sync") || supports.includes("background")) && !(impl && typeof impl.renderFinal === "function"))
              err(`${at}: sync/background require protocols.openai_responses.renderFinal`);
            if (impl && typeof impl.renderEvents === "function" && !supports.includes("stream")) err(`${at}: renderEvents is exported but no supported mode uses it`);
            if (impl && typeof impl.renderFinal === "function" && !supports.includes("sync") && !supports.includes("background"))
              err(`${at}: renderFinal is exported but no supported mode uses it`);
          }
          if (name === "openai_video" && !(impl && typeof impl.render === "function")) err(`${at}: protocols.openai_video.render is required`);
          if (name === "openai_image") {
            if (!(impl && typeof impl.render === "function")) err(`${at}: protocols.openai_image.render is required`);
            if (claim && typeof claim === "object" && claim.supports) err(`${at}: openai_image defines no request modes`);
          }
          if (claim && typeof claim === "object" && Array.isArray(claim.models)) {
            for (const m of claim.models) if (!meta.models.includes(m)) err(`${at}.models: "${m}" is not in meta.models`);
          }
        }
      }
    }
  }

  /* transform part */
  if (transformPart) {
    if (!meta.configSchema && stageHooks.some((h) => h !== "report")) warn("request processing plugin without configSchema: ctx.config is always {}");
    if (meta.configSchema) checkConfigSchema(meta.configSchema, "configSchema", errors, warnings);
    if (meta.scope) {
      const s = meta.scope;
      if ((!Array.isArray(s.models) || !s.models.length) && (!Array.isArray(s.channelTypes) || !s.channelTypes.length))
        err("meta.scope needs at least one model or channelType");
      if (Array.isArray(s.models) && s.models.length > 100) err("meta.scope.models holds at most 100 names");
      if (Array.isArray(s.channelTypes) && s.channelTypes.length > 64) err("meta.scope.channelTypes holds at most 64 entries");
    }
    if (meta.optional !== undefined && typeof meta.optional !== "boolean") err("meta.optional must be boolean");
    if (meta.samples !== undefined && (!Array.isArray(meta.samples) || meta.samples.length > 8)) err("meta.samples holds at most 8 entries");
  }
  if (["login", "refresh", "revoke", "signRequest", "exchangeKey", "buildBalanceRequest"].some(has) && !taskPart && !providerPart)
    err("credential hooks need a task part or meta.relay");
}

/* ---------- report ---------- */
const report = { file, ok: errors.length === 0, errors, warnings };
if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const w of warnings) console.log(`warn  ${w}`);
  for (const e of errors) console.log(`error ${e}`);
  console.log(errors.length ? `FAIL ${errors.length} error(s), ${warnings.length} warning(s)` : `OK ${warnings.length} warning(s)`);
}
process.exit(errors.length ? 1 : 0);

/* ---------- helpers ---------- */
function columns(text) {
  let n = 0;
  for (const ch of text) n += /[\u1100-\u115F\u2E80-\uA4CF\uA960-\uA97F\uAC00-\uD7A3\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 2 : 1;
  return n;
}

function checkUsage(schema, at, errorsOut) {
  if (schema === undefined) return;
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    errorsOut.push(`${at} must be an object`);
    return;
  }
  for (const [key, field] of Object.entries(schema)) {
    const f = `${at}.${key}`;
    if (!/^[a-z][a-z0-9_]*$/.test(key)) errorsOut.push(`${f}: field key should be snake_case ASCII`);
    if (!field || typeof field !== "object") {
      errorsOut.push(`${f} must be an object`);
      continue;
    }
    const isEnum = Array.isArray(field.enum);
    if (isEnum) {
      if (!field.enum.length) errorsOut.push(`${f}.enum must not be empty`);
      if (field.type) errorsOut.push(`${f}: use either enum or type, not both`);
      if (field.enumLabels) for (const v of Object.keys(field.enumLabels)) if (!field.enum.includes(v)) errorsOut.push(`${f}.enumLabels has undeclared "${v}"`);
    } else if (field.type === "number") {
      if (!["second", "count", "token", "credit"].includes(field.unit)) errorsOut.push(`${f}.unit must be second, count, token or credit`);
      if (field.unitLabel !== undefined && field.unit !== "count") errorsOut.push(`${f}.unitLabel is only allowed with unit "count"`);
    } else if (field.type === "boolean") {
      if (field.unit !== undefined || field.unitLabel !== undefined) errorsOut.push(`${f}: boolean fields take no unit`);
    } else {
      errorsOut.push(`${f}: type must be number or boolean, or an enum array`);
    }
  }
}

function checkProfiles(meta, errorsOut, warnOut) {
  const seen = new Set();
  for (const [i, p] of meta.usageProfiles.entries()) {
    const at = `usageProfiles[${i}]`;
    if (!p || !Array.isArray(p.models) || !p.models.length) {
      errorsOut.push(`${at}.models must be a non-empty array`);
      continue;
    }
    for (const m of p.models) {
      if (!meta.models.includes(m)) errorsOut.push(`${at}.models: "${m}" is not in meta.models`);
      if (seen.has(m)) errorsOut.push(`${at}: model "${m}" belongs to another profile`);
      seen.add(m);
    }
    if (!p.schema || typeof p.schema !== "object") errorsOut.push(`${at}.schema is required`);
    else checkUsage(p.schema, `${at}.schema`, errorsOut);
    if (p.schema && Object.values(p.schema).some((f) => f && f.unit === "token") && !(p.examples && p.examples.length))
      errorsOut.push(`${at}: token-unit schema requires examples`);
    if (p.examples) for (const [j, ex] of p.examples.entries()) if (!ex || typeof ex.label !== "string" || !ex.label) errorsOut.push(`${at}.examples[${j}].label is required`);
  }
}

function checkConfigSchema(schema, at, errorsOut, warnOut) {
  if (!schema || schema.type !== "object" || typeof schema.properties !== "object") {
    errorsOut.push(`${at} must be {type:"object", properties:{...}}`);
    return;
  }
  const walk = (field, path, depth) => {
    if (depth > 4) errorsOut.push(`${path}: nesting deeper than 4 levels`);
    if (!field || typeof field !== "object") {
      errorsOut.push(`${path} must be an object`);
      return;
    }
    if (!field.title) errorsOut.push(`${path}.title is required`);
    if (!["string", "number", "integer", "boolean", "array", "object"].includes(field.type)) errorsOut.push(`${path}.type is invalid`);
    if (field.format === "url" && field.default && !/^https?:\/\//.test(String(field.default))) errorsOut.push(`${path}: url default must be absolute http(s)`);
    if (field.type === "object" && field.properties) for (const [k, v] of Object.entries(field.properties)) walk(v, `${path}.${k}`, depth + 1);
    if (field.type === "array" && field.items) walk(field.items, `${path}[]`, depth + 1);
  };
  for (const [k, v] of Object.entries(schema.properties)) walk(v, `${at}.${k}`, 0);
}
