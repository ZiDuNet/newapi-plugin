# New API Plugins · CMB Video

A task-plugin marketplace for [new-api](https://github.com/QuantumNous/new-api), laid out the same way as the official [`QuantumNous/new-api-plugins`](https://github.com/QuantumNous/new-api-plugins) repository. Each plugin is a single self-contained JavaScript module consumed by the new-api JS task-plugin runtime.

## Layout

```
plugins/<kind>/<key>/README.md               # usage guide for every version, plus README.zh-CN.md
plugins/<kind>/<key>/<version>/plugin.js     # immutable once published
plugins/<kind>/<key>/<version>/CHANGELOG.md  # required for every new version
index.json                                   # generated — never edit by hand
tools/pluginindex/                           # the generator, from the official repository
```

- `<kind>` — plugin kind directory. Currently only `tasks` (async task plugins: video / music generation).
- `<key>` — the plugin's `meta.key`, matching the directory name.
- `<version>` — the plugin's `meta.version`, matching the directory name. Published version directories are immutable: to ship a change, add a new version directory.

## Plugins

| Key | Name | What it does |
| --- | --- | --- |
| `cmb-video` | CMB Video | Seedance 2.0 / 2.5 and MiniMax H3 video generation through CUMOB, per-second billing, twelve `cmb-` prefixed models |

## index.json is a derived artifact

`index.json` is produced by `tools/pluginindex`, the Go program from the official repository, which compiles each plugin through new-api's `pkg/jsplugin` and reads every display field from the compiled meta. The index carries the three things a single plugin file cannot: the repository catalog (raw hosting has no directory listing), the cross-version table, and the source `sha256` used for the integrity check at install time.

Regenerate after adding a plugin:

```bash
# needs a new-api checkout as a sibling directory (../new-api)
cd tools/pluginindex && go run . generate ../..
```

Verify before committing — `check` recompiles everything and fails if the committed index differs byte-for-byte:

```bash
cd tools/pluginindex && go run . check ../..
```

## Installing

From the new-api admin panel: 任务插件 → 插件市场, add this repository's raw `index.json` address as a third-party source, or paste a raw `plugin.js` URL into the upload dialog. The gateway pre-flights conflicts (routes, protocol model bindings, model names across plugins) against the live plugin generation before saving.

## Documentation

- Task plugin API v1 — [`docs/v1.d.ts`](docs/v1.d.ts), synchronized from `new-api/pluginkit/`.
- Contract and review notes — [`https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md`](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md).

## Contributing

1. Add `plugins/tasks/<key>/<version>/plugin.js` — a single file, synchronous, no imports.
2. Write `CHANGELOG.md` beside that version's `plugin.js`, English with an optional `CHANGELOG.zh-CN.md`.
3. Write or update `plugins/tasks/<key>/README.md` and `README.zh-CN.md`.
4. Regenerate `index.json`, run `check`, and commit the plugin with its changelog and the index together.

Installed plugins run with administrator-level trust on the gateway: they can see channel credentials and construct upstream requests. Reviews here are strict about `allowedHosts`, credential handling and request construction.

## License

Apache-2.0. See [LICENSE](LICENSE).
