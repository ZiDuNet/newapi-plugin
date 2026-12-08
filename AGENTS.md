# AGENTS.md — Plugin Repository Rules

## Plugin keys carry the author prefix

- A plugin published from this repository is a community plugin, and the community marketplace identifies it by key: `<github-user>_<name>` in lowercase, for example `zidunet_sy-asr`. Use the GitHub account that owns the repository, not a person's name.
- Renaming a key creates a new plugin: gateways that installed the old key keep it, and its channels and prices have to be rebuilt.

## Plugin directories carry no test code

- A published version directory contains exactly two kinds of file: `plugin.js` and its `CHANGELOG.md` (plus changelog translations). Nothing else — no fixtures, no harnesses, no golden files.
- Fixture data for the plugins in this repository lives in `dev/fixtures/`, outside `plugins/`, so an artifact can never be mistaken for a published file. Nothing automated runs it.
- Plugin test code of any other kind stays out of this repository entirely.

## Anything inside a version directory needs a new version

- `plugins/<kind>/<key>/<version>/` is immutable once committed: `plugin.js`, `CHANGELOG.md`, `CHANGELOG.<locale>.md`. A key rename, a wording fix, a front-matter field — all of them ship as a new version directory.
- Only `README*.md` and `DEVELOPMENT*.md` (one level up, plugin-wide) are edited in place.

## Changelogs for new versions (required)

- Every new plugin or version, including a version synchronized from another repository, MUST include `CHANGELOG.md` beside that version's `plugin.js`:

  ```text
  plugins/<kind>/<key>/<version>/plugin.js
  plugins/<kind>/<key>/<version>/CHANGELOG.md
  ```

- Repository rules and the canonical `CHANGELOG.md` MUST be written in English. Optional translations belong in `CHANGELOG.<locale>.md` in the same version directory. They supplement, rather than replace, the complete English changelog.
- Changelogs MUST follow the spec's [changelog format](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md#changelog). The `plugin` and `version` metadata MUST match the directory and `plugin.js`. The English changelog MUST list every translation in its `translations` map.
- Changelogs MUST describe actual changes and their required migration steps: additions, behavior changes, deprecations, removals, fixes, and security changes. Include compatibility, default-parameter, and billing impacts of those changes where applicable. Initial releases MUST describe their initial capabilities. Do not include validation or test reports, verification limits, generic upgrade instructions, or lists of unrelated unchanged behavior; put those details in commit or PR descriptions. Empty files and placeholders are not acceptable.
- Changelogs MUST be readable by plugin users and administrators without reading the source code. Use natural sentences, one main change per bullet, and familiar feature names. Lead with what users can do or what behavior changes. Avoid literal translations, internal terminology, parameter inventories, and long sentences that combine unrelated changes. Include exact model names, paths, or fields only when they help users select a feature, call it, or upgrade correctly. Review English and translated prose for both readability and equivalent meaning.
- Describe only actions users need to take. Omit statements such as "no price reconfiguration is required", "existing settings are unchanged", or "no action is needed" from changelogs and handoffs. If an area needs no action and has no relevant behavior change, omit it.
- Include `Migration` when the release requires a user action. Put required pricing changes first: name the affected models/settings, explain the price impact, and give the concrete changes to prices, resolution tiers, billing mode, or expressions. Then describe other required compatibility steps. Explain automatic migration only when it affects a decision or remaining action. Omit `Migration` when no action is required.
- When synchronizing a plugin, synchronize its changelog too. If the source repository has no changelog, write one from the verified changes. A new version without its sibling changelog is incomplete.
- Apply these requirements to new and unpublished versions. Do not modify immutable published version directories just to backfill or reformat changelogs.
- Commit the new plugin, its changelog and translations, and the generated `index.json` together. Never edit the index by hand. Before completion, run `go run . check ../..` from `tools/pluginindex` and validate the changelog metadata and Markdown structure against the spec. The index checker only checks that listed translations exist and are named correctly.

## Plugin development notes (required for a new plugin)

- Every plugin carries `plugins/<kind>/<key>/DEVELOPMENT.md` and `DEVELOPMENT.zh-CN.md` beside its READMEs: the upstream contract it speaks, a hook map, the model table, the decisions a maintainer must not undo, how to lint and fixture-test it, and the release steps.
- It is maintenance documentation, not user documentation — behaviour, constraints and rejected alternatives belong here; what a user configures or calls belongs in the READMEs.
- Update it in the same commit as a version that changes the wire body, the status mapping or the model table.

## Plugin READMEs (required)

- Every plugin has `plugins/<kind>/<key>/README.md` (English) and `README.zh-CN.md`. `README.md` lists the translation in its front matter.
- A new version that changes channel setup, models, endpoints or billing updates both files in the same commit.
- READMEs follow the spec's [usage guide rules](https://github.com/QuantumNous/new-api/blob/main/pluginkit/v1.md#usage-guide-readme): no HTML, no images.

## Development aids and local fixtures

- `skill/` holds the plugin-authoring skill (`SKILL.md`, contract references, templates and the lint/fixture scripts). It is a development aid copied verbatim from its own home; it is not part of the marketplace contract and the gateway never reads it.
- `dev/fixtures/` holds local fixture data for the published plugins. Fixtures stay outside `plugins/` on purpose: a plugin directory contains only `plugin.js` and its changelog, so nothing test-shaped can be mistaken for a published artifact.
- This repository has no CI. Before a version directory is committed, run `go run . check ../..` from `tools/pluginindex` and the lint and fixture scripts under `skill/scripts/` by hand.
