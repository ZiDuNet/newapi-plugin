#!/usr/bin/env node
// Offline fixture runner for New API Task Plugin API v1 plugins.
// Same case format as `new-api plugin test --fixture`, no Go binary needed.
//
// Usage:
//   node fixture_test.mjs <plugin.js> <golden.json> [--verbose]
//
// Case: {name?, hook, member?, args, expected?, expectedError?}
//   hook    export name, or a dotted path such as "native.createJob" /
//           "protocols.openai_video.decodeRequest"
//   member  optional sub-key, appended to hook when hook itself is an object
//   args    array of positional arguments
// Exit: 0 all cases pass, 1 a case failed, 2 cannot load plugin/fixture.

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [pluginPath, fixturePath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const verbose = process.argv.includes("--verbose");
if (!pluginPath || !fixturePath) {
  console.error("usage: node fixture_test.mjs <plugin.js> <golden.json> [--verbose]");
  process.exit(2);
}

/* ---------- host globals a plugin may rely on ---------- */
globalThis.utils = {
  hasCapability: (name) => ["json-clone@1", "submit-sse-delta@1", "json-order@1", "duration-auto@1"].includes(name),
  json: { clone: (v) => structuredClone(v) },
  unixNow: () => 1700000000,
  uuid: () => "00000000-0000-4000-8000-000000000000",
  sha256: (data) => "0".repeat(64),
  hmacSHA256: () => "0".repeat(64),
  signRS256: () => "stub-signature",
  jwtSignHS256: () => "stub.jwt.token",
  base64: (s) => Buffer.from(String(s), "utf8").toString("base64"),
  base64URL: (s) => Buffer.from(String(s), "utf8").toString("base64url"),
  base64URLDecode: (s) => Buffer.from(String(s), "base64url").toString("utf8"),
  volcSignV4: () => ({ Authorization: "stub" }),
  fetch: () => {
    throw new Error("utils.fetch is not available in fixture_test");
  },
  paramOverride: undefined,
  attachments: () => [],
  media: () => null,
  mediaText: () => null,
  keywords: () => [],
};

/* ---------- load ---------- */
let mod;
try {
  const dir = mkdtempSync(join(tmpdir(), "np-fixture-"));
  const copy = join(dir, "plugin.mjs");
  writeFileSync(copy, readFileSync(pluginPath, "utf8"));
  mod = await import(pathToFileURL(copy).href);
} catch (e) {
  console.error(`cannot load ${pluginPath}: ${e.message}`);
  process.exit(2);
}

let fixture;
try {
  fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
} catch (e) {
  console.error(`cannot read ${fixturePath}: ${e.message}`);
  process.exit(2);
}
const cases = Array.isArray(fixture) ? fixture : fixture.cases;
if (!Array.isArray(cases) || cases.length === 0) {
  console.error("fixture has no cases array");
  process.exit(2);
}

/* ---------- run ---------- */
let pass = 0;
const failures = [];
for (const [i, c] of cases.entries()) {
  const name = c.name || `${c.hook}[${i}]`;
  let fn;
  try {
    fn = resolve(c);
  } catch (e) {
    failures.push({ name, reason: e.message });
    continue;
  }
  let actual;
  let thrown = null;
  try {
    const args = Array.isArray(c.args) ? c.args : [c.args];
    actual = await fn(...structuredClone(args));
    if (actual && typeof actual.then === "function") actual = await actual;
  } catch (e) {
    thrown = e;
  }

  if (c.expectedError !== undefined) {
    if (!thrown) failures.push({ name, reason: `expected error ${JSON.stringify(c.expectedError)}, hook returned`, actual });
    else if (!errorMatches(thrown.message || String(thrown), c.expectedError))
      failures.push({ name, reason: `error ${JSON.stringify(thrown.message)} does not match ${JSON.stringify(c.expectedError)}` });
    else pass++;
    continue;
  }
  if (thrown) {
    failures.push({ name, reason: `hook threw: ${thrown.message || thrown}` });
    continue;
  }
  if (!deepEqual(actual, c.expected)) failures.push({ name, reason: "result differs", expected: c.expected, actual });
  else pass++;
}

if (failures.length) {
  for (const f of failures) {
    console.log(`FAIL  ${f.name}\n      ${f.reason}`);
    if (verbose) {
      if ("expected" in f) console.log(`      expected: ${stringify(f.expected)}`);
      if ("actual" in f) console.log(`      actual  : ${stringify(f.actual)}`);
    }
  }
  console.log(`\n${pass}/${cases.length} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${pass}/${cases.length} passed`);

/* ---------- helpers ---------- */
function resolve(c) {
  const path = c.member ? `${c.hook}.${c.member}` : c.hook;
  let cur = mod;
  for (const part of String(path).split(".")) {
    cur = cur && cur[part];
  }
  if (typeof cur !== "function") throw new Error(`hook "${path}" is not an exported function`);
  return cur;
}

function errorMatches(message, expected) {
  const want = String(expected);
  return message === want || message.includes(want) || want.includes(message);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return a === b || (Number.isNaN(a) && Number.isNaN(b));
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function stringify(v) {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
