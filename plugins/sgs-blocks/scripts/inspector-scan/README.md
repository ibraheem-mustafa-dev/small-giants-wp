# `inspector-scan/` — the block-editor inspector conformance scanner

**What it is.** A static analyser over every block's **editor surface** (`edit.js` and the shared components it mounts), checking the inspector a client actually sees against Spec 35's standard: are controls grouped into Settings/Styles, is the right control primitive used for the storage shape, is a colour row the canonical shape rather than a lookalike, does a declared control actually reach a rendered property.

It is the only thing in the repo that resolves **which blocks reach which shared component**, which is why the components adoption ledger reuses its resolver rather than growing a second.

---

## Entry point

```bash
node plugins/sgs-blocks/scripts/inspector-scan/run.js            # human-readable report
node plugins/sgs-blocks/scripts/inspector-scan/run.js --json     # machine-readable (~1.3 MB)
```

There is **no `--help`** — passing an unknown flag runs a full scan.

It runs in **both** gate chains: `prebuild`, and `.githooks/sgs-gates.sh` on any staged `src/blocks/*/edit.js` or `src/components/*.js`.

---

## Structure

| Path | Role |
|---|---|
| `run.js` | Entry point. Builds the `ctx`, discovers the roster, runs each rule, prints the report. |
| `rules.json` | **The registry.** Every rule's id, its file, and whether it is `gate` or `advisory`. |
| `rules/*.js` | One file per rule. |
| `core/` | Shared machinery used by every rule (below). |
| `baselines/` | Per-rule grandfathered findings. |
| `fixtures/` | Self-test fixtures, including the must-flag cases. |
| `placement-rule-surfaces.json` | Data for the D537 placement rule. |

### `core/`

| Module | What it owns |
|---|---|
| `sources.js` | `SourceCache` — one read + one AST parse per file per run. |
| `components.js` | `resolveComponentFiles` (name → file) and `getSharedOwnerScan` (block → shared component, one hop). |
| `golden.js` | `reachedComponents` and the golden-colour-control machinery. |
| `block-files.js` | `blockSourceCtx`: the per-block source context, so a rule reads the code that moved out of `edit.js` and `render.php` into sibling files. |
| `media-facts.js` | `mediaSystemOwns`: whether the shared media panels offer a control for an adopted block's media attribute and the shared renderer reads it, from `scripts/wiring-fingerprint/media_system_facts.mjs`. |
| `kit-facts.js` | `kitControls` and `kitRenders`: whether a block's editor mounts the built-in button kit's or carousel dots kit's panel for an attribute's prefix and its render path calls the kit's printer with it (rules 21 and 34), from `scripts/wiring-fingerprint/kit_wiring.py`, run with the first Python command that works (`pythonCandidates`). |
| `roster.js` | Which blocks exist — reconciles `roster.json` against `src/blocks/`. |
| `finding.js` | `makeFinding` — the shape every rule returns. |
| `baseline.js` | `hasRealReason` — baseline matching. |
| `extensions.js` | Universal-extension awareness. |
| `report.js` | Rendering. |
| `selftest.js` | Runs each rule's `selfTest` against isolated fixtures. |

### The registry

`rules.json` lists every rule, plus two entries with no rule file (`roster-drift`, `parse-error`): engine-level checks `run.js` runs itself. Count the split by mode with `python -c "import json,collections;print(collections.Counter(r['mode'] for r in json.load(open('plugins/sgs-blocks/scripts/inspector-scan/rules.json'))['rules']))"`.

An advisory rule reports and never fails the build. Each carries an `advisoryReason` saying *why* it is not yet promotable — usually "this is a large real backlog", with a measured figure and a date.

---

## Adding a rule

1. Write `rules/NN-name.js`.
2. **Register it in `rules.json`** with an `id`, `file` and `mode`.
3. **Export a `selfTest`** — it is mandatory and registration is enforced. A rule that is not registered does not run.
4. Give the self-test a **must-flag fixture**. A silently-disabled rule returns zero findings, which looks exactly like a clean tree; only a fixture it is required to catch can tell the difference.
5. Start `advisory` with a measured `advisoryReason`. Promote to `gate` once it runs quiet.

**The self-test is a gate.** `node scripts/inspector-scan/run.js --self-test --fixtures-only` (gate `inspector-scan-selftest`, fast tier, about 5 seconds) runs every rule against its fixtures and the harness meta-check; without `--fixtures-only` it also scans the real tree for each rule (informational, about 110 seconds). A fixture that leans on the live tree (a shared component's file, an attribute a component names) goes stale when that tree changes: on 17 December rules 18 and 21 failed because the media refactor deleted `MediaPicker` and rerouted `BackgroundPanel`. A fixture directory may seed what the live tree cannot supply: `_components-map.json` (the shared-component map), `_css-property-map.json`, `_dead-controls-dump.json`, `_placement-reach.json`.

⚠ **Prefer an AST walk to a regex.** JSX children are a tree. Two regexes were tried for the empty-container rule and both were wrong in opposite directions — one found 0 (a char class cannot cross the `=>` in an arrow-function prop) and one found 471 (it matched the closing `>` of the last self-closing child). A false absence and a false flood from one question.

---

## Data it reads and writes

**Reads:** every `src/blocks/*/edit.js`, `src/components/**/*.js`, `src/blocks/extensions/*.js`, each block's `block.json`, `scripts/consistency/roster.json`, `rules.json`, `baselines/`, and the `sgs-framework.db` `block_attributes` table (rule 31, for `css_property`).

**Writes:** nothing except `err.log` and stdout. It is a read-only analyser.

---

## Gotchas worth knowing before you trust a number

⚠ **`resolveComponentFiles` does a FLAT `readdirSync` per directory — it does not recurse.** It indexes `src/components`, `src/blocks/*/components` and `src/blocks/extensions`, so anything in a nested folder such as `src/components/colour-variants/` is **not in the map at all**. Measured 2026-08-24: `fillRow`/`textRow`/`borderRow` are invisible to it.

⚠ **`getSharedOwnerScan` resolves ONE hop and credits a block only when its JSX contains `<ComponentName`.** A helper invoked as a function call — `fillRow( { … } )` — is not seen, and a component mounted two levels deep is not either. **A zero from this resolver is not evidence of non-adoption**; check the mechanism the thing actually uses before concluding.

⚠ **A comment mentioning a component is not a use of it.** Eight files "reference" `SgsLinkControl`; every one is prose. Strip comments before matching.

⚠ **Rule counts drift and are measured, not remembered.** Every figure in an `advisoryReason` carries the date it was measured. Re-measure before quoting one.
