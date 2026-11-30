#!/usr/bin/env python3
"""Create a New API plugin version directory that matches the marketplace layout.

    python3 scaffold.py <key> --out <repo>/plugins/tasks \
        [--version 1.0.0] [--template task-video|task-basic|stage|provider-relay] \
        [--name "Display name"] [--author "Author"] [--model model-id] \
        [--base-url https://api.vendor.example] [--force]

Writes:
    <out>/<key>/<version>/plugin.js
    <out>/<key>/<version>/CHANGELOG.md
    <out>/<key>/<version>/CHANGELOG.zh-CN.md
    <out>/<key>/README.md, README.zh-CN.md   (only when missing)
    <out>/<key>/tests/golden.json            (only when missing)

Published version directories are immutable: never re-run this into an existing
version, bump --version instead.
"""

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATES = HERE.parent / "assets" / "templates"
PUBLISH = HERE.parent / "assets" / "publish"

TEMPLATE_FILES = {
    "task-basic": "task-basic.js",
    "task-video": "task-video.js",
    "stage": "stage.js",
    "provider-relay": "provider-relay.js",
}

KIND = {
    "task-basic": "task",
    "task-video": "task",
    "stage": "transform",
    "provider-relay": "provider",
}


def substitute(text: str, values: dict) -> str:
    for key, value in values.items():
        text = text.replace(f"__{key}__", value)
    left = sorted(set(re.findall(r"__[A-Z_]+__", text)))
    if left:
        raise SystemExit(f"unreplaced placeholders: {', '.join(left)}")
    return text


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("key")
    ap.add_argument("--out", required=True, help="plugins/<kind> directory, e.g. repo/plugins/tasks")
    ap.add_argument("--version", default="1.0.0")
    ap.add_argument("--template", default="task-video", choices=sorted(TEMPLATE_FILES))
    ap.add_argument("--name", default=None)
    ap.add_argument("--author", default="Your Name")
    ap.add_argument("--model", default=None)
    ap.add_argument("--base-url", default="https://api.vendor.example")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    key = args.key.strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", key) or len(key) > 30:
        raise SystemExit("key must be lowercase [a-z0-9._-], at most 30 characters")
    if not re.fullmatch(r"\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?", args.version):
        raise SystemExit("version must be semver, e.g. 1.0.0")

    out = Path(args.out).expanduser().resolve()
    version_dir = out / key / args.version
    plugin_file = version_dir / "plugin.js"
    if plugin_file.exists() and not args.force:
        raise SystemExit(f"{plugin_file} exists; published versions are immutable — pass a new --version")

    name = args.name or key
    model = args.model or f"{key}-model"
    values = {
        "KEY": key,
        "NAME": name,
        "VERSION": args.version,
        "AUTHOR": args.author,
        "MODEL": model,
        "BASE_URL": args.base_url,
    }

    source = (TEMPLATES / TEMPLATE_FILES[args.template]).read_text(encoding="utf-8")
    version_dir.mkdir(parents=True, exist_ok=True)
    plugin_file.write_text(substitute(source, values), encoding="utf-8")

    for name_in, name_out in (("CHANGELOG.md", "CHANGELOG.md"), ("CHANGELOG.zh-CN.md", "CHANGELOG.zh-CN.md")):
        text = (PUBLISH / name_in).read_text(encoding="utf-8")
        (version_dir / name_out).write_text(substitute(text, values), encoding="utf-8")

    plugin_dir = out / key
    for name_in, name_out in (("README.md", "README.md"), ("README.zh-CN.md", "README.zh-CN.md")):
        target = plugin_dir / name_out
        if not target.exists():
            target.write_text(substitute((PUBLISH / name_in).read_text(encoding="utf-8"), values), encoding="utf-8")

    fixture = plugin_dir / "tests" / "golden.json"
    if not fixture.exists():
        fixture.parent.mkdir(parents=True, exist_ok=True)
        extra = {"key": key, "version": args.version, "model": model, "template": args.template}
        fixture.write_text(json.dumps({"cases": []}, indent=2) + "\n", encoding="utf-8")
        (fixture.parent / "scaffold.json").write_text(json.dumps(extra, indent=2) + "\n", encoding="utf-8")

    print(f"created {plugin_file}")
    print(f"kind    {KIND[args.template]}")
    print(f"next    node plugin_lint.mjs {plugin_file}")
    print(f"        node fixture_test.mjs {plugin_file} {fixture}   # after filling cases")
    return 0


if __name__ == "__main__":
    sys.exit(main())
