# ZiDuNet Plugins

A task-plugin marketplace for [new-api](https://github.com/QuantumNous/new-api), laid out exactly like the official [`QuantumNous/new-api-plugins`](https://github.com/QuantumNous/new-api-plugins) repository. Each plugin is a single self-contained JavaScript module consumed by the new-api JS task-plugin runtime; the marketplace is a plain Git repository serving a root `index.json`.

## What each directory holds

| Path | What goes in it |
| --- | --- |
| `index.json` | The marketplace catalog: one entry per plugin with its display fields, its `latest` version and every installable version with a `sha256` of the source. **Generated, never edited by hand.** |
| `plugins/tasks/<key>/README.md` | The usage guide for every version of that plugin: channel setup, models and endpoints, billing, an example, limits. English, with `README.zh-CN.md` beside it. |
| `plugins/tasks/<key>/DEVELOPMENT.md` | Maintenance notes for that plugin: upstream contract, hook map, model table, the decisions that must not be undone, how to test and how to ship the next version. English, with `DEVELOPMENT.zh-CN.md` beside it. |
| `plugins/tasks/<key>/<version>/plugin.js` | The plugin itself. One file, synchronous, no imports. Immutable once published — ship a change in a new version directory. |
| `plugins/tasks/<key>/<version>/CHANGELOG.md` | Release notes for that version, with `CHANGELOG.zh-CN.md` beside it. Required for every new version. |
| `docs/marketplace.md` | The index format: every field the catalog carries, how versions are listed, how installs verify integrity. |
| `docs/plugin-api/` | The task-plugin API v1 contract, synchronized from `new-api/pluginkit/`: prose (`v1.md`), machine-readable schema (`v1.schema.json`) and TypeScript declarations (`v1.d.ts`). This is what a plugin author reads. |
| `tools/pluginindex/` | The generator behind `index.json`. It compiles every plugin through new-api's `pkg/jsplugin`, so every display field in the catalog comes from the compiled meta instead of from hand-written JSON. |
| `skill/` | The plugin-authoring skill used to build the plugins here: `SKILL.md`, the contract references, starter templates and the lint / fixture scripts. Development aid only — the gateway never reads it. |
| `dev/fixtures/` | Local fixture data for the published plugins. Kept outside `plugins/` on purpose: a published version directory carries only `plugin.js` and its changelog. |
| `.github/workflows/validate.yml` | CI: checks out new-api beside this repo, compiles every plugin, and fails when `index.json` is stale or a published version was modified. |
| `AGENTS.md` | The repository rules an agent or a contributor must follow when adding a plugin or a version. |

## Plugins

| Key | Name | What it does |
| --- | --- | --- |
| `cmb-video` | CMB Video | Seedance 2.0 / 2.5 and MiniMax H3 video generation through CUMOB. Twelve `cmb-` prefixed models, per-second billing, polling and artifact download. |

## Adding a plugin or a version

1. Create `plugins/tasks/<key>/<version>/plugin.js` with `meta.key` and `meta.version` matching the directory names.
2. Write `CHANGELOG.md` beside it — required for a first release too — and list its translations in the front matter.
3. Write or update `plugins/tasks/<key>/README.md` and `README.zh-CN.md` whenever channel setup, models, endpoints or billing change.
4. Regenerate the catalog and verify it:

```bash
# needs a new-api checkout as a sibling directory (../new-api)
cd tools/pluginindex && go run . generate ../..
cd tools/pluginindex && go run . check ../..
```

5. Commit the plugin, its changelog, the README changes and `index.json` together.

## Installing from this repository

In the new-api admin panel open 任务插件 → 插件市场, add this repository's raw index address as a third-party source:

```
https://raw.githubusercontent.com/ZiDuNet/newapi-plugin/main/index.json
```

The gateway verifies each source file against the `sha256` in the index, then re-validates everything from the compiled meta before saving. A raw `plugin.js` URL can also be pasted into the upload dialog for a one-off install.

Installed plugins run with administrator-level trust on the gateway — they can see channel credentials and construct upstream requests. Reviews here are as strict as the official repository about `allowedHosts`, credential handling and request construction.

## License

Apache-2.0. See [LICENSE](LICENSE).
