#!/usr/bin/env python3
"""Compare docs/openapi/*.json with the latest plugin versions in index.json.

Fails when a document's x-plugin-version is behind the plugin's latest version,
when a plugin has no document, or when a document names a plugin that does not
exist. Run from the repository root:

    python3 scripts/check-openapi-versions.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs" / "openapi"


def latest_versions():
    index = json.loads((ROOT / "index.json").read_text(encoding="utf-8"))
    versions = {}
    for plugin in index.get("plugins", []):
        listed = [entry.get("version") for entry in plugin.get("versions", []) if isinstance(entry, dict)]
        listed = [version for version in listed if version]
        # Request-processing-only plugins have no client-facing API, so they
        # have no OpenAPI document to keep in step.
        if plugin.get("transform") and not plugin.get("task") and not plugin.get("provider"):
            continue
        versions[plugin["key"]] = plugin.get("latestVersion") or (sorted(listed)[-1] if listed else None)
    return versions


def main():
    versions = latest_versions()
    problems = []
    documented = set()

    for path in sorted(DOCS.glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        info = doc.get("info", {})
        key = info.get("x-plugin")
        version = info.get("x-plugin-version")
        if not key:
            problems.append(f"{path.name}: info.x-plugin is missing")
            continue
        documented.add(key)
        if key not in versions:
            problems.append(f"{path.name}: names plugin {key}, which index.json does not list")
            continue
        if version != versions[key]:
            problems.append(f"{path.name}: document says {version}, plugin is {versions[key]}")

    for key, version in sorted(versions.items()):
        if key not in documented:
            problems.append(f"{key}: no document under docs/openapi (latest {version})")

    for line in problems:
        print("FAIL " + line)
    if problems:
        return 1
    print(f"OK {len(documented)} documents match {len(versions)} plugins")
    return 0


if __name__ == "__main__":
    sys.exit(main())
