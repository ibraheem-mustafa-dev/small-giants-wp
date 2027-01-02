---
doc_type: generated-catalogue
title: Tooling catalogue - every gate, audit and codemod
---

# Tooling catalogue - every gate, audit and codemod

**GENERATED** by `plugins/sgs-blocks/scripts/generate-tooling-catalogue.py`. Do not hand-edit; edits are overwritten. Refresh: `python plugins/sgs-blocks/scripts/generate-tooling-catalogue.py` (`--check` exits 1 if stale).

"I could not find a tool for that" has repeatedly meant "I looked in one of the script directories". There is more than one, and the big one holds hundreds of files. Before building any new checker, codemod or audit, grep this file and every directory it lists.

Derived from the build chain (the `prebuild` generators plus the `plugins/sgs-blocks/scripts/gates.json` roster run by `scripts/run-gates.py`, in execution order), the commit-time chain `.githooks/sgs-gates.sh`, and each script's own header.

<!-- TOOLING-CATALOGUE:START -->

### Where the tooling lives — **plural, and that matters**

Searching one directory and concluding a tool does not exist is a live failure mode here — it is how something gets rebuilt that already existed. Check every row before building anything new.

| Directory | Runnable files | Holds |
|---|---|---|
| `scripts/` | 3353 | repo-wide tooling (naming lint, site utilities) |
| `plugins/sgs-blocks/scripts/` | 1115 | **the bulk** — every gate, audit, codemod, DB and pipeline tool |
| `.claude/hooks/` | 11 | session + commit hooks (handoff preflight, doc gates) |
| `.claude/skills/wp-sgs-deploy/scripts/` | 0 | deploy-skill helpers |

Worktrees under `.claude/worktrees/` mirror this tree — never cite them as a source.

### The prebuild gate chain — what actually blocks a build

Derived from `package.json`'s `prebuild` PLUS `scripts/gates.json`, in execution order. ⛔ **These are TWO tiers, not one chain.** The five generators and the `fast` tier run on every build. The `full` tier — `check-render-undefined-vars`, `check-render-undefined-vars-selftest`, `audit-block-file-consistency`, `wiring-fingerprint-tests`, `wiring-fingerprint-mutation-proof`, `survey-spacing-defaults`, `survey-spacing-defaults-selftest`, `run-motion-gates`, `migrate-core-blocks-tests`, `check-fx-off-switch-css`, `check-tap-area-fits-shape`, `block-identity-facts-check`, `test-media-adoption-selftest`, `assert-gate-wiring`, `test-media-base-css`, `test-scrim-state`, `setting-record-fixture-split`, `setting-record-dead-paint`, `setting-record-dead-paint-selftest`, `retire-calibration`, `php-suite-1`, `php-suite-2`, `php-suite-3`, `php-suite-4`, `php-suite-5`, `php-suite-6`, `php-suite-7`, `php-suite-8`, `php-suite-9`, `php-suite-10`, `php-suite-11`, `php-suite-12`, `setting-record-stamps-current`, `colour-part-hover-check`, `check-nav-state-matrix`, `test-header-row-controls`, `test-drawer-chrome-row`, `test-product-card-price-pin`, `test-testimonial-review-footer`, `test-choice-flow-strip-name`, `test-choice-flow-summary-effect`, `test-commerce-note-link`, `check-form-column-zero-floor`, `test-shop-filter-groups`, `test-shop-filters-drawer`, `container-fullwidth-grid-standalone`, `cart-badge-letter-spacing-standalone`, `business-info-open-status-standalone`, `svg-document-standalone` — was measured at 76.1% of the old chain's time and now runs PRE-DEPLOY only, via `build-deploy.py`'s `step_gate_full()`. Every gate that blocked before still blocks; only the timing changed. Run `npm run gate:list` for each gate's tier and measured cost, and `npm run gate:wired` to prove the `full` tier is still reachable. This chain is what `npm run build` runs first, and what every `/handoff` and deploy relies on. Each entry's purpose is quoted from the script's own header.

| # | Script | Purpose (from its own header) |
|---|---|---|
| 1 | `build-roster.py` | Spec 35 UNIT A0 — enumerate the block roster + per-block surface flags from the DB. |
| 2 | `sync-block-composition.py` | every sgs/* block has a row in scripts/data/block-composition.json. |
| 3 | `check-focus-switch-home.js` | The "Keyboard focus" switch (`sgsFocusRests`) is one block-wide row, not a panel of its own (Bean, 2026-11-25). Where it lands depends on the block (Bean… |
| 4 | `generate-icons.js` | Generates includes/lucide-icons.php from lucide-static SVG files, plus the SGS icon library (assets/icons/sgs-icons.json) merged into the same PHP map so… |
| 5 | `generate-extension-attributes.js` | Single source of truth for the cross-block `sgs*` editor-extension attributes. |
| 6 | `generate-svg-allowlist.js` | Single source of truth for the SVG sanitiser allowlist, PHP -> JS. |
| 7 | `generate-media-attributes.mjs` | Writes the atoms' attributes into each adopting block's committed `block.json` (marked `"_generated": "media-atoms"`) and the matching entries of… |
| 8 | `generate-button-attributes.mjs` | Writes the built-in button kit's attributes into each declaring block's committed `block.json` (marked `"_generated": "button-kit"`) and the matching… |
| 9 | `generate-carousel-dots-attributes.mjs` | Writes the carousel dots kit's attributes into each declaring block's committed `block.json` (marked `"_generated": "carousel-dots"`) and the matching… |
| 10 | `run-motion-fx-generators.js` | motion-fx generator chain (seed-motion-fx-registry.py, generate-fx-effects-php.py, generate-fx-qualifying-blocks.py, generate-motion-presets-json.py). |

**10 gating scripts.** Regenerate this whole section with:

```bash
python plugins/sgs-blocks/scripts/generate-tooling-catalogue.py
```

### I/O inventory — what each prebuild + commit-gate script reads/writes

Scope: every script actually executed by the **prebuild chain** (10 resolved scripts) and the **commit-gate chain** (`.githooks/sgs-gates.sh`, 2 resolved scripts) — 12 unique scripts after de-duplication (2 run in both chains). This is the set that runs automatically, so it is the set documented with inputs/outputs first; the other ~450 scripts in the full library below are NOT covered here.

Every field below is extracted from the script's own executable code (regex over `open()`/`.read_text()`/`.write_text()`/`fs.readFileSync`/`fs.writeFileSync`/`sqlite3.connect()`/SQL keywords/argparse/`sys.exit()`/`process.exitCode`) — **never from a docstring or comment**, per this generator's own stale-header finding above. A script with no recognised call shape (e.g. I/O built dynamically, or delegated to a helper module) shows **UNVERIFIED** rather than an invented mechanism. `Read-only` is stated explicitly whenever no write call site was found at all.

**`plugins/sgs-blocks/scripts/check-focus-switch-home.js`** (build)
- Reads: UNVERIFIED (no recognised read call site found)
- Writes: `jsonPath`
- Non-zero exit sites found: exit(2)

**`plugins/sgs-blocks/scripts/consistency/build-roster.py`** (build)
- Path constants: `OUT` = Path(__file__).parent / "roster.json"; `BLOCKS_DIR` = Path(__file__).parent.parent.parent / "src" / "blocks"
- Reads: `OUT`, `css_path`, `out_path`, `sqlite3:str(DB_PATH`
- Writes: `OUT`, `tmp_out`
- DB tables (sgs-framework.db): block_attributes, block_supports, blocks, sqlite_master
- Non-zero exit sites: UNVERIFIED (none found by regex — may exit via an uncaught exception, or always exit 0)

**`plugins/sgs-blocks/scripts/generate-button-attributes.mjs`** (build)
- Reads: `OVERRIDES_FILE`
- Writes: `OVERRIDES_FILE`
- Non-zero exit sites found: exit(0), exit(1), exit(2)

**`plugins/sgs-blocks/scripts/generate-carousel-dots-attributes.mjs`** (build)
- Reads: `OVERRIDES_FILE`
- Writes: `OVERRIDES_FILE`, `tmp`
- Non-zero exit sites found: exit(0), exit(1), exit(2)

**`plugins/sgs-blocks/scripts/generate-extension-attributes.js`** (build)
- Reads: `OUT_FILE`, `ROSTER_FILE`, `SCOPE_FILE`
- Writes: `OUT_FILE`, `SCOPE_FILE`
- Non-zero exit sites found: exit(1)

**`plugins/sgs-blocks/scripts/generate-icons.js`** (build)
- Reads: `ALLOWLIST_FILE`, `LIBRARY_FILE`, `OUTPUT_FILE`, `WP_ICONS_PHP`, `tagsSrc`, `target`
- Writes: `OUTPUT_FILE`, `target`
- Non-zero exit sites found: exit(0), exit(1)

**`plugins/sgs-blocks/scripts/generate-media-attributes.mjs`** (build)
- Reads: `OVERRIDES_FILE`
- Writes: `OVERRIDES_FILE`
- Non-zero exit sites found: exit(0), exit(1), exit(2)

**`plugins/sgs-blocks/scripts/generate-svg-allowlist.js`** (build)
- Reads: `OUT_FILE`
- Writes: `OUT_FILE`
- Non-zero exit sites: UNVERIFIED (none found by regex — may exit via an uncaught exception, or always exit 0)

**`plugins/sgs-blocks/scripts/run-motion-fx-generators.js`** (build)
- Reads: UNVERIFIED (no recognised read call site found)
- Writes: **read-only** — no write call site found in source
- Non-zero exit sites: UNVERIFIED (none found by regex — may exit via an uncaught exception, or always exit 0)

**`plugins/sgs-blocks/scripts/sync-block-composition.py`** (build)
- Reads: `composition`, `composition_file`, `manifest`
- Writes: `composition`, `composition_file`
- DB tables (sgs-framework.db): plugins
- CLI flags read: `--check`, `--self-test`, `--write`
- Non-zero exit sites: UNVERIFIED (none found by regex — may exit via an uncaught exception, or always exit 0)

**`scripts/causes.py`** (commit)
- Path constants: `HERE` = os.path.dirname(os.path.abspath(__file__))
- Reads: `'scripts/computed-route/lib/resolve.mjs'`, `os.path.join(os.path.dirname(work_file('x'`, `os.path.join(transcripts(`
- Writes: `'A:/tmp/out.txt'`, `json.dump->fh`, `path + '.tmp'`
- CLI flags read: `--other`, `--quote`, `--trial`, `do`, `record`
- Env vars read: `CLAUDE_CODE_SESSION_ID`
- Non-zero exit sites: UNVERIFIED (none found by regex — may exit via an uncaught exception, or always exit 0)

**`scripts/check-route-test-deletions.py`** (commit)
- Reads: UNVERIFIED (no recognised read call site found)
- Writes: **read-only** — no write call site found in source
- Non-zero exit sites found: 2


### The full library — grep this BEFORE building or hand-doing anything

Every runnable script, with the purpose its own author wrote and HOW IT RUNS - npm / commit-gate / hook / skill / manifest / script-call / test-import / dynamic. A dash means NO execution path was found, which is a QUESTION (superseded, or built and forgotten?) and never a verdict. Before writing a new checker, codemod, census, probe or audit — or before doing that work by hand — search this list. Adapting one of these is nearly always cheaper than a fresh build plus its brainstorm, QC and tests.

⚠ The naming is not consistent — the same idea appears as `census-*`, `survey-*`, `audit-*`, `check-*`, `scan-*`, `probe-*` and `report-*`. Grep for the SUBJECT (colour, gradient, token, element, inline, parity), never for the verb you happen to have in mind.

#### `plugins/sgs-blocks/scripts/` — 945 scripts

| Script | Wired | Purpose (its own words) |
|---|---|---|
| `adopt-media-blocks.mjs` | manifest+script-call | Stage B adoption script (Spec 49 §8.3, §14.1, §14.4). |
| `audit-bindable-attrs.py` | manifest+npm | C15-5/C15-12 detector: which SGS block attributes are SAFE Block Bindings targets? |
| `audit-block-file-consistency.py` | manifest+script-call+test-import | WHOLE-BLOCK CROSS-FILE CONSISTENCY CHECKER. |
| `audit-block-uniformity.py` | manifest+script-call+test-import | SGS Block Uniformity Audit |
| `audit-declared-vs-seeded-roles.py` | manifest+script-call+test-import | Audit: which `sgs/%` attributes LACK A MECHANISM that reaches them — the gate. |
| `audit-feature-parity.py` | manifest+script-call+test-import | Spec 35 UNIT A — feature-parity audit. ⚠ **header disputes this — it IS wired** |
| `audit-inline-styling.js` | manifest+npm+script-call+skill | WIRED INTO `prebuild` AS A REAL GATE — `node scripts/audit-inline-styling.js --check` runs on every `npm run build` and sets `process.exitCode = 1`… ⚠ **header disputes this — it IS wired** |
| `audit-live-script-closure.py` | — | which scripts are TRANSITIVELY reachable from a live root. |
| `audit-post-content-blocks.py` | manifest+npm+script-call+test-import | Audit stored post_content for SGS blocks that can no longer render their content. |
| `audit-scoped-selector-live.js` | npm+script-call | "scoped selector whose class the element never carries" bug class (the multi-button regression, an earlier change). |
| `audit-script-reachability.py` | script-call | which scripts in this library actually RUN, and how. |
| `audit-shrink-to-fit.js` | — | WHY LIVE (not static) |
| `audit-typography-attr-declarations.js` | manifest+script-call | bug introduced while rolling out the full TypographyControls control set |
| `background_check.py` | commit-gate+script-call | runs `build-deploy.py --gate-only` for each new tip of main in the background, so a deploy finds |
| `behavioural-analyser/assign-canonical.py` | manifest+script-call+skill+test-import | Backfills `canonical_slot`, `role`, and `derived_selector` for every row in |
| `behavioural-analyser/check-state-exhaustiveness.py` | manifest+script-call | Gate: every state-bearing selector in the framework's styles maps to a setting, a `states` row, or a recorded fixed behaviour. |
| `behavioural-analyser/extract-signatures.py` | manifest+script-call+skill+test-import | SGS Block Behavioural Signature Extractor |
| `behavioural-analyser/helper_maps.py` | script-call+test-import | Derive the seeder's helper contracts from the helper PHP source. |
| `behavioural-analyser/hover_states.py` | script-call | Which values a helper paints only in the hover state, read from the helper body. |
| `behavioural-analyser/php_include_graph.py` | script-call+test-import | The PHP text the seeder's supplementary pass scans for one block. |
| `behavioural-analyser/php_preprocess.py` | script-call+test-import | Source rewrites that let the seeder's statement scanner read more PHP shapes. |
| `behavioural-analyser/php_source_index.py` | script-call+test-import | Index of the PHP functions the css_property seeder can follow. |
| `behavioural-analyser/seeder_shapes.py` | script-call+test-import | Evidence shapes the css_property seeder adds on top of its statement tracer. |
| `behavioural-analyser/state-cssom-scan.mjs` | script-call | Live CSSOM pass of the states exhaustiveness gate (check-state-exhaustiveness.py --live). |
| `behavioural-analyser/state_exhaustiveness.py` | script-call | - find every state-bearing selector in the framework's styles and map it (states wave, Step 2). |
| `behavioural-analyser/state_vocabulary.py` | script-call+test-import | - the framework state vocabulary for the classifier (Spec 48 FR-48-81, the states wave). |
| `block-source-scan/common.py` | script-call+skill+test-import | Paths, class-token rules and the seeder modules the scanner reuses. |
| `block-source-scan/css_read.py` | script-call | Stylesheet reading for the scanner: rules (with their at-rule), selector lists and the |
| `block-source-scan/js_lex.py` | script-call | JavaScript lexing for the scanner: string and template literals (nested `${}` included) |
| `block-source-scan/parts.py` | manifest+script-call+skill+test-import | Part reading: the classes and tags a block prints (render.php, the PHP files it |
| `block-source-scan/php_lex.py` | script-call | PHP lexing for the scanner: string and inline-HTML segments, a code mask, brace |
| `block-source-scan/reference.py` | manifest+script-call+skill+test-import | The measured reference the score compares the scan with: a block's slot map from the |
| `block-source-scan/rules.py` | manifest+script-call+skill+test-import | Rules written in PHP, read through the selector evaluator, and the precedence rule. |
| `block-source-scan/scan.py` | script-call+skill+test-import | Block source scanner: a block's parts and where each of its settings paints, read |
| `block-source-scan/score.py` | manifest+script-call+skill+test-import | Score a block source scan against the measured reference (reference.py), counting |
| `block-source-scan/selector_eval.py` | script-call+test-import | The selector evaluator: what a PHP expression can hold, as a value tree, and the CSS |
| `block-source-scan/settings.py` | manifest+script-call+skill+test-import | Setting reading: where each block setting paints (part, CSS properties, state, tier) |
| `block-source-scan/values.py` | manifest+script-call+skill+test-import | Which block settings a PHP expression carries: direct `$attributes['x']` reads, |
| `border-settings/calls.py` | script-call | Border settings, part 2: the editor side. |
| `border-settings/map_hover.py` | — | Border settings: map a hover attribute into its block's supports.sgs.elements manifest by a text edit (no re-serialise). |
| `border-settings/names.py` | manifest+script-call+skill | Border settings, part 1: the names, the groups and the target-shape rules. |
| `border-settings/narrowed_types.py` | — | Border settings: every block attribute whose type on a branch lacks a type the base ref declares (WordPress drops a saved |
| `border-settings/render.py` | manifest+script-call+skill+test-import | Border settings, part 3: how each group is painted in PHP. |
| `border-settings/selftest.py` | script-call | Border settings, part 4: the self-test. Every rule and every UI kind fails on a seeded wrong shape; a right shape |
| `border-settings/survey.py` | manifest+script-call | Border-settings detector: does every border setting group have the target shape? |
| `build-deploy.py` | commit-gate+manifest+script-call+skill+test-import | One-shot SGS build, gates, upload of only what the site lacks, checked remote apply, verify. |
| `build-tier-fixture-page.py` | script-call | Build (and publish) ONE canary page carrying every block that has migrated |
| `build-with-gates.mjs` | manifest+npm+script-call | The fast tier (scripts/gates.json, 245 s on 2026-11-11) used to run at the end of `prebuild`, before webpack (159 s) started. Nothing makes them… |
| `business_info/__init__.py` | script-call | Business-details extraction and push for Spec 33 FR-33-14. |
| `business_info/credentials.py` | script-call+test-import | REST credential resolution for the Site Info push (mirrors push-theme-snapshot.py). |
| `business_info/extract.py` | manifest+script-call+skill+test-import | Extraction of high-confidence business-details fields from a draft's HTML. |
| `business_info/label_context.py` | script-call | Where a label is allowed to sit. A label inside a form, dialog, wizard or review summary is |
| `business_info/placeholder_map.py` | script-call | The placeholder map: which `{{ binding }}` in a draft template resolves to which Site Info key. |
| `business_info/push.py` | script-call+test-import | The Site Info REST push: POST /wp-json/sgs/v1/site-info (fill-if-empty unless overwrite). |
| `business_info/script_source.py` | script-call+test-import | Source 1: the draft script's runtime data object (`key: 'value'` pairs in VOCABULARY). |
| `business_info/shapes.py` | script-call+skill+test-import | Shape validation: a value is kept only if it LOOKS like the field it claims to be. |
| `business_info/vocabulary.py` | script-call+test-import | Vocabulary and shape tables for the business-details extractor. DATA only, no behaviour. |
| `capture-tier-fixture.py` | script-call | Measure the tier-fixture page — one scoped measurement per block, three viewports. |
| `check-authored-text-rich.py` | manifest | : every text setting whose words the author types is rich text (Bean 2026-10-30). |
| `check-background-panel-mount.js` | manifest+script-call | `BackgroundMediaPanel` renders the shared Background panel in place inside the caller's own `<InspectorControls group="styles">`… |
| `check-background-part-effects.mjs` | — | (Spec 49 section 10.5). Open a page built from tests/fixtures/motion/background-part-effects.json at 1440 and 375 with a pointer, and check for every… |
| `check-bare-imports-kept.js` | manifest | (`import './x';`) is named in package.json `sideEffects`. |
| `check-block-asset-targets.js` | npm+script-call | STRUCTURAL GUARD (post-D382 hardening) — stops the "block.json names a source filename that never gets compiled" class of bug from regressing. |
| `check-block-font-family.js` | manifest | No block stylesheet names a font family of its own (Spec 32: a block consumes the site's tokens). A declaration such as `font-family: 'Inter'… |
| `check-blockjson-metadata-only.py` | script-call | visual-diff-gate helper. |
| `check-blocks-manifest.php` | npm | Gate: build/blocks-manifest.php (block.json decoded once, at build) holds every block and matches its block.json. |
| `check-border-preview-twin.js` | manifest | check-border-preview-twin — every block that mounts the shared border panel previews that border through the panel's twin. |
| `check-border-style-without-width.py` | manifest+script-call | the "no width = no border" detector. |
| `check-border-tiers-printed.py` | manifest | - every border caller prints the per-device widths. |
| `check-border-width-defaults.py` | manifest | "the stylesheet never chooses a border width". |
| `check-border-width-without-style.py` | manifest | the "a width paints solid" detector. |
| `check-box-family-guard.py` | manifest+npm+script-call+skill+test-import | STRUCTURAL GUARD — box-object interface contract (2026-07-09 plan §6). |
| `check-box-shape-labels.py` | manifest | : every box setting's label in the framework database is the one its block's render proves. |
| `check-breakpoint-bounds.py` | manifest+script-call | : no device tier may end on a whole-pixel upper bound. |
| `check-breakpoint-literals.py` | manifest | device-tier breakpoints come from the shared source, never typed. |
| `check-button-empty-custom-props.js` | manifest+npm | `src/blocks/button/style.css` drops a preset's hover lift, scale or rotate by declaring the matching variable EMPTY |
| `check-button-preset-names.py` | manifest | "a button preset name comes from the site's snapshot, never from a list in code". |
| `check-carousel-package.py` | manifest | every carousel block draws its arrows and dots, styles them and scrolls them through the one shared package. |
| `check-child-lift.py` | manifest | check-child-lift — every child-lift rule in the tree stays at ZERO specificity. |
| `check-child-sizing-coverage.py` | manifest+npm | : every block that can sit in a grid or a row takes the child-sizing extension (Spec 02 FR-2-36). |
| `check-client-navigation.py` | manifest+npm | Every SGS block states whether it is safe to swap in when a product list changes in place. |
| `check-colour-attr-css-property.py` | manifest+npm | D962-adjacent gate: no colour attribute may reach the DB with a NULL/empty |
| `check-colour-count.py` | manifest+script-call | counts every block's base colours and checks where the two kits' colour rows sit. |
| `check-colour-preview-resolver.js` | manifest | check-colour-preview-resolver — the editor canvas must resolve a colour the same way the server does. |
| `check-container-band-layers.py` | manifest+npm | Container band layers: contentWidth, padding and margin on their one layer each. |
| `check-control-helper-parity.py` | manifest | Which shared controls ship the standard helper pair, and which still don't. |
| `check-control-ux.js` | manifest+npm+script-call+test-import | STRUCTURAL GUARD (Step 7a, 2026-06-11) — prevents the two editor anti-patterns that produce a sub-standard inspector UX: |
| `check-custom-colour-survives.py` | manifest+npm+script-call | a custom colour picked in the editor must reach the live page. |
| `check-dead-api-calls.py` | manifest+npm+script-call | STRUCTURAL GUARD — catches a call to a PHP/WordPress/WooCommerce function |
| `check-dead-controls.js` | manifest+npm+script-call+skill+test-import | STRUCTURAL GUARD (HC2, 2026-06-08) — stops the "dead control" class of bug from regressing. A dead control is an editor control a client can change… |
| `check-dead-pattern-attrs.py` | manifest+npm+script-call+test-import | Find block attributes in theme patterns/parts that WordPress silently DISCARDS |
| `check-device-toggle.js` | npm+script-call | (src/blocks/extensions/responsive-device-toggle.js). ⚠ **header disputes this — it IS wired** |
| `check-doc-citations.py` | manifest | a `file:line` citation in a doc must land on what it names. |
| `check-duplicate-controls.js` | manifest+script-call+test-import | STRUCTURAL GUARD (WARN-ONLY) — finds the "duplicate control" class of bug: the SAME setting exposed to the client through TWO different editor… |
| `check-editor-census-e3.py` | — | reads the editor census for the Stage E3 panel rules of a block owner and fails on what Pass 2 must have fixed. |
| `check-editor-census.py` | manifest+script-call | reads the editor census and fails on what Stage E2's codemods must have removed. |
| `check-editor-css-imported.js` | manifest | Fails when a block ships `src/blocks/<block>/editor.css` but no JavaScript file in that block imports it. The build bundles a stylesheet only if an… |
| `check-editor-render-parity.js` | manifest+npm+script-call | NEW STRUCTURAL GUARD (2026-08-13) — closes a class of bug no existing gate in this repo catches: "a control is set up correctly on ONE side (editor… |
| `check-element-manifest-conformance.js` | manifest+npm+script-call+test-import | Spec 35 Task 2 — the CLUSTER-COHERENCE rule, made computable. |
| `check-element-map-attributes.py` | manifest | Gate: every block.json element map names a real attribute, and the settings that paint a part have one. |
| `check-empty-inspector-containers.js` | manifest+npm+script-call | STRUCTURAL GUARD — an inspector container rendered with NO children. |
| `check-enum-control-shape.py` | manifest | the enum control-shape GATE. |
| `check-exit-guards.py` | manifest | Fail when a PHP file's direct-access guard names a constant WordPress never defines. |
| `check-extension-roster.js` | manifest+script-call+skill | Fails when src/blocks/extensions/extension-roster.json drifts from the code it describes. The roster feeds… |
| `check-focus-rests-static.py` | manifest | a static stylesheet hover look keeps the resting look on keyboard focus when asked. |
| `check-focus-switch-home.js` | manifest+npm+script-call | The "Keyboard focus" switch (`sgsFocusRests`) is one block-wide row, not a panel of its own (Bean, 2026-11-25). Where it lands depends on the block… |
| `check-focus-system.js` | manifest+npm+script-call | (theme/sgs-theme/assets/css/focus.css) draws every keyboard focus indicator; no block, theme stylesheet, emitter or token draws its own. |
| `check-font-weight-allowlist.py` | manifest+npm | Gate: every font-weight a PHP file prints is allowlisted, never stripped or only escaped. |
| `check-framework-db-resolver.py` | manifest+script-call | every script a reseed runs asks lib/framework_db for its database. |
| `check-fx-registration.py` | manifest+script-call | every shipped fx module is registered everywhere it must be. |
| `check-gate-disposition.py` | manifest | Spec 49 gate-disposition completeness check. |
| `check-hardcoded-render-defaults.js` | manifest+npm+script-call+test-import | STRUCTURAL GUARD (Gate B) — stops the "hardcoded render default" class of bug (F3) from regressing. An F3 violation occurs when a block declares an… |
| `check-hover-state-classification.py` | script-call | Compatibility entry point: the hover-only gate became the general states gate, scripts/check-state-classification.py. |
| `check-hover-transform-step-aside.js` | manifest | The universal motion panel (`sgsMotion`) writes an element's hover growth, lift and turn through the individual CSS properties `scale`, `translate`… |
| `check-id-scoped-emits.js` | manifest+npm+script-call | STRUCTURAL GUARD — ID-scoped CSS selector emissions. |
| `check-import-shadowing.js` | manifest | Fails when an editor file destructures a block attribute whose name is also a module-level binding in the same file: an import, or a top-level… |
| `check-inert-controls.py` | manifest+npm+script-call | Find block attributes that are OVERWRITTEN in render.php before being used. |
| `check-inner-section-depth.js` | manifest | A panel holds light inner sections (`SgsInnerSection`) one level deep and no more. A `PanelBody` or `SgsInnerSection` with two collapsible ancestors… |
| `check-interaction-only-css.py` | — | visual-diff-gate helper. |
| `check-item-field-roles.py` | manifest | - every repeater item field in a block.json declares a role from the role vocabulary. |
| `check-json-duplicate-keys.py` | manifest | a committed JSON file the plugins or theme load never repeats an object key. |
| `check-jsonld-flags.py` | manifest+npm | guard the ONE json_encode flag combination that is unsafe. |
| `check-ksort-before-hash.py` | manifest+npm+script-call | STOP-NO-KSORT gate — never reorder $attributes before it is hashed into a uid. |
| `check-length-unit-partners.py` | manifest+npm | Gate: no single length setting stores a bare number beside a `<name>Unit` attribute. |
| `check-line-centred.py` | manifest | a box whose text is centred by a line height equal to its height must also centre with flex or grid. |
| `check-link-source-adoption.py` | manifest | every shared link field offers the link source choice. |
| `check-markup-neutral.py` | script-call | visual-diff-gate helper. |
| `check-media-atom-purity.js` | manifest+npm+script-call | Gate: a media atom's LOGIC module must be importable by plain Node. |
| `check-media-breakpoints.js` | manifest+npm | Gate: the media stylesheets' breakpoints must match the ONE source. |
| `check-media-contract.py` | manifest | Spec 49 media contract gate (AC-2 and AC-18), active from cutover. |
| `check-media-disclosure-coverage.js` | manifest | Gate: every media atom's `disclosure()` is exercised against REAL fixtures derived from its own `requires` map in registry.js — not a static scan. |
| `check-motion-atoms.py` | — | one control kit, one sanitiser per field type (Spec 38A FR-38A-54, FR-38A-56). |
| `check-motion-bundle-budget.py` | npm+script-call | Spec 38 (Motion System) Tier G bundle-size budget gate. |
| `check-motion-control-sets.py` | manifest+script-call | per-effect control sets and Intensity presets agree with Spec 38A section 5.4 |
| `check-motion-db-rows.py` | manifest+script-call | every motion field and every declared part has a row in `motion_field_rows` (Spec 38A FR-38A-3). |
| `check-motion-entrance-cascade.py` | — | a Spec 38A entrance owns its animation longhands in a real browser cascade. |
| `check-motion-fx-list-match.py` | script-call | no reader of `data-sgs-fx` may match the whole value (Spec 38A FR-38A-23). |
| `check-motion-item-parts.py` | manifest+npm+skill | - a block that repeats items names its repeated-item motion parts "Each ..." and lists them first. |
| `check-motion-literals.py` | manifest+script-call | no hard-coded motion time or easing in block CSS (Spec 38A FR-38A-53). |
| `check-motion-off-switch-coverage.py` | manifest | Detector: which motion effects honour the per-tier off switch (Spec 38A). |
| `check-motion-paint-slots.py` | — | every paint slot has one owner or a refusal (Spec 38A FR-38A-49, section 10). |
| `check-motion-param-reads.py` | — | : every effect parameter is read by that effect's runtime (FR-38A-48). |
| `check-motion-part-render-paths.py` | manifest+script-call | every offered motion part reaches an element on every render path (Spec 38A |
| `check-motion-part-selectors.py` | script-call | every declared motion part reaches an element (Spec 38A section 6.2, FR-38A-16). |
| `check-motion-pause-control.py` | manifest+npm | content that moves on its own carries the shared pause control. |
| `check-motion-schema.py` | script-call | the sgsMotion schema is well formed and complete (Spec 38A FR-38A-2, FR-38A-55). |
| `check-motion-stagger-drift.py` | script-call+test-import | stored stagger delays must match what the helper would write (Spec 38A FR-38A-25). |
| `check-motion-style-writes.py` | — | front-end motion scripts write custom properties only (Spec 38A FR-38A-47). |
| `check-motion-token-consumers.py` | script-call | motion tokens and their readers agree (Spec 38A section 7, FR-38A-14, FR-38A-15). |
| `check-named-extension-scope.py` | manifest+npm+script-call | Detector: a `named` extension's attributes are registered on its named blocks only. |
| `check-nav-panels.py` | manifest | checks the inspector panel layout of the menu, header, footer and logo blocks (Stage E3, track W7). |
| `check-nav-state-matrix.mjs` | manifest | Every part of a menu item follows the item's state (sgs/nav-bar-menu, sgs/nav-drawer-menu). |
| `check-nested-global-settings.py` | manifest | reject nested-path wp_get_global_settings() reads. |
| `check-nested-panel-title-rule.py` | manifest | the nested-ToolsPanel title rule lives once, in assets/css/inspector-controls.css. |
| `check-no-core-blocks.py` | manifest+test-import | Prebuild gate: NO banned core blocks in theme pattern/part/template FILES. |
| `check-no-fluid-typography.py` | manifest | "WordPress's fluid type engine stays off". |
| `check-no-src-requires.py` | manifest | Fail when plugin-level PHP loads a file from src/. |
| `check-overlay-element.py` | manifest+npm | : every block that prints the background overlay declares what its overlay settings paint (Spec 02 FR-2-37). |
| `check-palette-slug-refs.py` | manifest+npm | every referenced colour slug must actually exist. |
| `check-panel-initial-open.js` | manifest+script-call | Rule (Spec 49 §9.1): only the first panel of each inspector tab opens on first select; every other panel starts closed. Which panel is first is… |
| `check-partial-use-imports.py` | manifest | : a render partial imports every class it names that its parent imports. |
| `check-placed-setting-css.py` | manifest | Gate: a setting the block has been measured to paint with MUST carry its CSS property and state. |
| `check-preset-token-naming.py` | manifest+npm | STRUCTURAL GATE — Spec 32 FR-32-9 (Naming Convention) self-verifier. |
| `check-product-search-guards.js` | manifest+npm+script-call+test-import | STATIC PRE-FLIGHT GUARD for the product-search REST endpoint. |
| `check-raw-box-control.py` | manifest+script-call | every 4-side box editor in the inspector is SgsBoxControl. |
| `check-raw-spacing-controls.py` | manifest | Detector: inspector spacing controls that still use a raw numeric/text input. |
| `check-render-tier-object-spacing.py` | manifest+npm | GUARD gate (Step 8 shape 2 — 'compares a derived copy to its source; 0 |
| `check-render-undefined-vars.py` | manifest+npm+script-call | Undefined-variable gate for block render templates (PHPStan level 1). |
| `check-reserved-attribute-names.py` | manifest+script-call | a block setting never takes a WordPress-reserved attribute name with another type. |
| `check-reset-only-menus.js` | manifest+script-call | A three-dots menu whose only job is "reset" is a permanent 24 to 32 px button on a panel that may hold no value. The small reset… |
| `check-rest-route-require.py` | npm | STRUCTURAL GUARD — catches a REST route registered against a callback class |
| `check-retired-blocks.py` | manifest+npm+skill | - a block that has been removed leaves no trace in live sources or the framework DB. |
| `check-row-flex-wrap.py` | manifest | a row of items the block authors has a wrap control. |
| `check-script-strategy.py` | manifest | no SGS front-end script blocks the page. |
| `check-scrollbar-mechanism.py` | manifest+npm | : every block scrolling area's scrollbar goes through the one shared mechanism (Spec 02 FR-2-35). |
| `check-separators-through-helper.py` | manifest | lines between items go through the helper. |
| `check-setting-meanings.py` | manifest+script-call+skill | Gate: every setting listed in effect-settings.json carries a complete sgs.meaning. |
| `check-shader-sources.py` | npm | structural gate for Tier W `*.frag.js` shader sources. |
| `check-shadow-clip.py` | manifest | a block container that can hold shadowed children never clips their shadows. |
| `check-shadow-fallback-php.py` | manifest+npm+script-call | Every PHP writer of a `box-shadow:` declaration must carry the forced-colours fallback. |
| `check-shadow-sources.py` | manifest | the shadow-source detector (D4/D5 follow-on, survey stage). |
| `check-shared-css-state-rules.js` | manifest+npm+script-call+test-import | STRUCTURAL GUARD — stops the "state-only shared-CSS size literal" class of bug from regressing. This is the class of defect that shipped LIVE on… |
| `check-shared-panel-schema.js` | manifest+npm+script-call | STRUCTURAL GUARD — closes the gap in the "dead control" family that check-dead-controls.js (control exists, nothing renders it) and… |
| `check-simple-surface-cap.js` | manifest+script-call+test-import | FR-37-27 (Spec 37, .claude/specs/37-HEADER-FOOTER-BUILDER.md) — the SIMPLE SURFACE CAP, made computable. The Simple surface (`sgs/site-header` and… |
| `check-single-instance-invariants.py` | manifest+npm | Single-instance invariant register — four named prohibitions, one shared mechanism. |
| `check-snapshot-focus-tokens.py` | npm+script-call+test-import | : a hand-run check (in no gate tier; contrast warns only) and fixer for `settings.custom.focus` (focus plan section 2.3, owner decision Q1-B). |
| `check-snapshot-inline-format-tokens.py` | manifest+npm+script-call | : the gate for `settings.custom.highlight` and `settings.custom.inlinePhoto` (Spec 02 FR-2-4, FR-2-5). |
| `check-snapshot-palette-roster.py` | manifest+npm+script-call | : every client snapshot carries the whole framework palette roster |
| `check-snapshot-scrollbar-tokens.py` | npm+script-call | : a hand-run check (in no gate tier; contrast warns only) for `settings.custom.scrollbar` (Spec 32 FR-32-26). |
| `check-snapshot-token-roster.py` | script-call | : every client snapshot keeps the framework's picker slots valued from its draft's scale |
| `check-spacing-panel.js` | manifest+script-call | One shared Spacing panel on every block (Stage E2, item 3). `components/ResponsiveBoxControls.js` is the shared panel |
| `check-state-classification.py` | manifest+npm+script-call | Gate: a setting painted under a state selector MUST carry a `css_state` in the derived layer. |
| `check-style-blob-sanitisation.py` | manifest+npm+script-call | Gate: every render.php `<style>` blob echo must pass through wp_strip_all_tags(). |
| `check-styled-part-has-setting.py` | manifest+npm+script-call | Detector: a part an SGS block draws itself, whose look has no setting. |
| `check-tap-floors.py` | manifest | "a tap area fits its own shape; 44px is only the default". |
| `check-test-shell-exec.py` | manifest | : every test and test trait runs commands through sgs_shell_exec(), so a block render costs a |
| `check-text-boxes.py` | manifest | a multi-line text box grows downwards only. |
| `check-text-colour-defaults.py` | manifest | : no SGS text defaults to the brand colour. |
| `check-text-gradient-companion.js` | manifest+npm | THE TRAP THIS GATE CATCHES. `sgs_text_decls()` (`includes/helpers-colour- variants.php`) returns `color:` DECLARATIONS ONLY. When a text GRADIENT is… |
| `check-text-on-primary.py` | manifest | text on a primary-coloured ground must use the palette's |
| `check-text-stroke-routing.py` | manifest+npm | Gate: every `*TextStroke*` (text outline) attribute must be routable by the cloning resolver. |
| `check-tier-object-cast.py` | manifest+npm+script-call | Tier-object-cast gate — never coerce a whole object-typed attribute to a string. |
| `check-tier-storage-shape.py` | manifest+script-call | Find per-device attribute families that are HALF-MIGRATED between storage shapes. |
| `check-trim.js` | manifest | Fails when a block's trim list names a control that does not exist. |
| `check-typography-family-has-part.py` | manifest | Gate: every typography family and paint-table setting a block paints has a part (`css_element`), and one only. |
| `check-typography-helper-owns-font.py` | manifest+script-call | Gate: every font setting a block offers is painted by the shared typography helper, so a weight is never settable where a family is not. |
| `check-undeclared-attrs.py` | manifest+npm+script-call | Find block attributes destructured in edit.js that WordPress silently DISCARDS. |
| `check-undeclared-hover-settings.py` | manifest+npm | Gate: a colour setting measured to paint a part under the pointer MUST be declared for that part. |
| `check-undefined-refs.js` | manifest+npm+script-call | THE GAP THIS CLOSES. On 2026-08-22 three blocks shipped broken editors: sgs/text, sgs/quote and sgs/testimonial referenced `borderColourHover` /… |
| `check-undefined-refs.selftest.js` | script-call | Self-test for check-undefined-refs.js. |
| `check-ungated-paint-rules.py` | manifest+npm | STRUCTURAL GUARD (WARN-ONLY for this build) — Spec 41 FR-41-35 / gate §11 G20c. |
| `check-universal-fit.js` | manifest+script-call+test-import | WARN-ONLY STRUCTURAL REPORT — maps every universal editor extension |
| `check-unsanitised-length-emit.py` | manifest+npm | Gate: a responsive length emitter is never fed raw tier values without a unit or a sanitiser. |
| `check-used-before-set.mjs` | manifest | A `const`, `let` or class read in the same function above the line that sets it throws the moment that line runs, and an editor component that throws… |
| `check-wiring-fingerprint.py` | manifest+script-call | : every attribute that paints must be wired end to |
| `check-withdrawn-figures.py` | manifest | a figure withdrawn in one file stays withdrawn everywhere. |
| `check-wp-package-exports.mjs` | manifest+script-call | The build maps @wordpress/* imports to WordPress's own script globals (wp.dom, wp.blockEditor, ...), and webpack does not check that the name exists… |
| `check-wrapper-capability-preconditions.js` | manifest+npm | STRUCTURAL GUARD for the shared-wrapper capability declarations in each block's `supports.sgs` — Spec 35A §F.2.1 + §F.2.2 (step 7 of the… |
| `codemods/add-box-families.js` | test-import | Declares the per-device box settings that were missing from `supports.sgs.boxFamilies`. Each one stores a `{desktop, tablet, mobile}` object whose… |
| `colour-codemod/adopt.js` | manifest+script-call | `<SgsColourPanel rows={[...]}>`) into a call to the shared row helper it is semantically identical to: fillRow / textRow |
| `colour-codemod/classify-end-shape.js` | manifest+npm+script-call | WHY THIS EXISTS (2026-09-06, colour-conformance). Adversarial-council pre-mortem (6/6 personas graded D) found survey.js's AUTOFIXABLE verdict is… |
| `colour-codemod/fix.js` | manifest+script-call+skill | Scope: TIER A ONLY — rows survey.js verdicts as `AUTOFIXABLE:helper-at-existing-selector`, AND (this file's own further narrowing, documented in… |
| `colour-codemod/migrate-shadow-mounts.js` | manifest+npm | WHY. ShadowControl was parameterised by VALUES AND CALLBACKS: six props hand-wired at every mount, where GradientOverlayControl's callers pass one… |
| `colour-codemod/survey.js` | manifest+script-call | WHY THIS EXISTS. rule 31 already answers "which rows are wrong?" (388 findings across 61 blocks). It does NOT answer "which of those can a codemod… |
| `colour-codemod/wire-border-contrast.js` | manifest+npm | (a WCAG 3:1 border-contrast warning, built and working on the component itself — see `src/components/SgsBorderControl.js`) into every block's… |
| `complete-typography-groups.js` | script-call | A group whose block.json declares `<p>FontSize` also declares family, weight, line height, letter spacing and case |
| `compute-font-fallback-metrics.py` | script-call | Compute size-matched fallback-face metrics for every woff2 under the theme's assets/fonts/. |
| `consistency/audit-serverside-render-disabled.js` | manifest+npm | Finds every `<ServerSideRender` JSX usage across `src/blocks/*\/edit.js` and flags any that is NOT wrapped in `<Disabled>` (from… |
| `consistency/audit-ssr-http-method.js` | manifest | Every `<ServerSideRender>` preview under `src/` must come from the SGS drop-in `src/components/ServerSideRender.js`, which always POSTs. Fails when: |
| `consistency/build-roster.py` | manifest+npm+script-call+test-import | Spec 35 UNIT A0 — enumerate the block roster + per-block surface flags from the DB. |
| `consistency/check-box-flat.py` | manifest+script-call | DISCOVERY GATE — flags box-object-capable controls still stored as FLAT |
| `consistency/check-cluster-coverage.py` | manifest+script-call | Spec 35 FR-35-3 — assert that every css:* and anim:* setting row belongs to exactly one cluster. |
| `consistency/check-reclassified-keys.py` | manifest+script-call | Spec 35 — REGENERATION GUARD for Bean-ruled reclassified setting keys. |
| `consistency/report-colour-alpha.py` | script-call | REPORT-ONLY (never non-zero exit) — surfaces colour controls that lack an |
| `consistency/run-consistency-gates.py` | manifest+npm+script-call+test-import | Single orchestrator for the SGS blocks consistency-gate suite. Runs a fixed |
| `content-role-detect/classify_detector1.py` | script-call+test-import | Detector 1 (step 2 of 2) — classify raw escaping-call facts extracted by |
| `content-role-detect/detector1_render_escaping.php` | script-call+test-import | Detector 1 — render.php output-escaping walk (structural, token-based). |
| `content-role-detect/detector2_editjs_controls.py` | script-call+test-import | Detector 2 — edit.js control-binding walk (structural, JSX-tag-aware). |
| `content-role-detect/detector3_i18n_default.py` | script-call+test-import | Detector 3 — i18n-wrapped default walk (structural, statement-scoped). |
| `content-role-detect/detector4_referenced_not_output.py` | script-call | Detector 4 — "referenced in code, but never escaped to output and never CSS". |
| `content-role-detect/detector5_image_alt_companion.py` | manifest+script-call | Detector 5 -- derive the image<->alt COMPANION relationship from render.php. |
| `content-role-detect/detector6_native_support_and_style_emission.py` | manifest+script-call+test-import | Detector 6 -- "WP-core native support" + "value painted inside a <style> element". |
| `content-role-detect/detector7_css_paint_flow.php` | script-call | Detector 7 — CSS PAINT FLOW (forward variable tracking to a paint site). |
| `content-role-detect/fingerprint_content_roles.py` | script-call+test-import | Deterministic content-role fingerprint (Track A / Spec 35, Step 2). |
| `content-role-detect/view_text_flow.py` | script-call+test-import | Does a block's view script write a `data-*` attribute's value into visible text? |
| `copy-built-styles.js` | npm+script-call | Postbuild: copy style-index.css to style.css per block. |
| `db-consistency/__init__.py` | script-call | db-consistency — F6 DB-as-code consistency suite. |
| `db-consistency/check_composition.py` | script-call | Check #2: block.json hasInnerBlocks override sanity. |
| `db-consistency/check_css_property_reseed.py` | manifest+script-call | Check #8: css_property/css_layer reseed-survival. |
| `db-consistency/check_fx_qualifying_blocks_stale.py` | script-call | Spec 38 fx qualifying-blocks map |
| `db-consistency/check_motion_fx_reseed.py` | script-call | Spec 38 motion-fx registry reseed-survival guard. |
| `db-consistency/check_orphan_roles.py` | script-call | Check #6: role referential integrity. |
| `db-consistency/check_tier_composition.py` | script-call | Check #7: tier ↔ composition_role/container_kind. |
| `db-consistency/check_variant_reseed.py` | script-call | Check #5: variant_slots ↔ block.json determinism. |
| `db-consistency/models.py` | script-call | shared data types for the F6 DB-consistency suite. |
| `db-consistency/run.py` | manifest+npm+script-call+skill+test-import | F6 DB-as-code consistency suite shared runner. |
| `dbschema/block-source-choices.js` | script-call+test-import | The allowed values of a block's "choose from a list" settings, read from the block's own editor source. |
| `dbschema/block-source-php.php` | script-call | What a block's own PHP states about its settings, read with PHP's tokenizer. |
| `dbschema/block_source.py` | script-call+test-import | What a block's own source declares that block.json does not: allowed values and item fields. |
| `dbschema/capture_seed_data.py` | manifest+script-call | Capture the Phase-1 Group-5 seed tables from a LIVE database into data files. |
| `dbschema/check_schema_drift.py` | manifest+script-call+test-import | Detect drift between the committed ``schema.sql`` and the live database's DDL. |
| `dbschema/check_value_identity.py` | manifest+script-call+test-import | Assert that named, load-bearing DB rows still hold the EXACT value they must. |
| `dbschema/enrich-db.py` | script-call+skill | SGS Framework DB Enrichment — 10 targets in one idempotent pass. |
| `dbschema/migrate.py` | script-call+test-import | Migration runner + tracking table for the SGS knowledge-base DB. |
| `dbschema/motion_presets_seed.py` | script-call | - seeds `motion_presets` from scripts/data/motion-presets.json (Spec 38A FR-38A-6). |
| `dbschema/motion_registry_columns.py` | script-call | - the `fx_effects.owned_properties` and `fx_effects.panels` values, read from the schema. |
| `dbschema/rebuild_compare.py` | script-call | Rebuild the knowledge base from NOTHING and report honestly what returns. |
| `dbschema/retire_table.py` | script-call+test-import | Retire a knowledge-base table: back up, archive it reversibly, then DROP it. |
| `dbschema/sandbox.py` | script-call+skill | Run DB-touching scripts against a throwaway database, never the live one. |
| `dbschema/seed_history.py` | manifest+script-call | Record the last N seeding runs' row counts and REPORT what moved unexpectedly. |
| `dbschema/seed_motion_fields.py` | script-call+test-import | - seeds `motion_targets` and `motion_fields` (Spec 38A FR-38A-3, section 6.4). |
| `dbschema/seed_reference_data.py` | manifest+script-call+skill+test-import | - idempotent seeders for the framework DB's reference tables. |
| `dbschema/tree_guard.py` | script-call+test-import | - refuse to write the shared framework DB from a stale checkout. |
| `dbschema/wp_reference_archive.py` | script-call+test-import | Preserve the ORPHANED WordPress reference corpus (`hooks` + `docs`). |
| `dead-api-checker/tokenize-calls.php` | script-call | Tokenize-calls.php |
| `dedupe-shadow-colour-rows.py` | manifest+script-call | One writer for a shadow's colour: the ShadowControl. Any other colour row for the same attribute |
| `deploy-small-plugin.py` | — | : deploys one of the plugins that has no build step (sgs-client-notes, sgs-consent). |
| `deploy_cache.py` | manifest+script-call | build-deploy.py's memory of commits that already built and passed gate:full. |
| `deploy_cart_trigger_guard.py` | script-call | TEMPORARY deploy refusal: a build with the shared cart trigger settings never ships to a target whose saved content still holds the old ones. |
| `deploy_common.py` | script-call+test-import | Shared settings and helpers for build-deploy.py: the deploy targets, paths, run ID, |
| `deploy_delta.py` | script-call | what a deploy ships, what the live site already holds, and a package of only the difference. |
| `deploy_editor_check.py` | script-call | build-deploy.py's opt-in editor-crash check (`--editor-check local-<site>`). |
| `deploy_guards.py` | script-call | build-deploy.py's checks before anything ships: the scoped dirty-file gate, the |
| `deploy_media_guard.py` | script-call | Spec 49 §13 deploy refusal: a post-cutover build never ships to a target whose saved content still holds old media attributes. |
| `deploy_minify.py` | script-call | minify the hand-written CSS and JavaScript a deploy ships. |
| `deploy_multi.py` | script-call | build-deploy.py's multi-site run: one build and gate:full, then every site at once. |
| `deploy_page_cache.py` | script-call | page caching on every SGS site, set up and proved by each deploy. |
| `deploy_qa_tier.py` | script-call | build-deploy.py's choice of live motion-QA tier: smoke, or the full set. |
| `deploy_scratch.py` | script-call+test-import | Where the deploy scripts put their temporary worktrees, upload batches, logs and locks. |
| `deploy_selftest.py` | script-call | build-deploy.py --self-test: each case proves a deploy guard rejects its unsafe case, |
| `deploy_ship.py` | script-call | build-deploy.py's build and shipping steps: npm build, collecting the payload, sending only what |
| `deploy_shop_migrate.py` | script-call | TEMPORARY deploy step: a site's shop Customizer settings are copied onto its shop template's blocks by the deploy itself. |
| `deploy_timing.py` | script-call | wall-clock time of each deploy stage, a summary table and an append-only history. |
| `deploy_verify.py` | script-call | build-deploy.py's checks after the files land: cache purge, the theme.json and |
| `derive-dark-palette.py` | script-call+test-import | automatic dark palette derivation (U-12 §D). |
| `dump-sgs-posts.php` | — | WP-CLI read-only dump: every saved post that holds an SGS block, one JSON object per line. |
| `editor-crash/check-editor-loads.mjs` | script-call | drawers, mega menus, modals, forms, flows) of a LOCAL mirror in the block editor, with List View open, and fails when any block cannot render there… |
| `editor-render-parity/check-a-editor-canvas-desync.js` | script-call | CHECK A: editor-canvas desync. |
| `editor-render-parity/check-b-invalid-keyword.js` | script-call | CHECK B: invalid CSS keyword passthrough. |
| `editor-render-parity/lib-a-control-surface.js` | script-call | CHECK A: which JSX components are control surfaces, and which edit.js uses server-side render. |
| `editor-render-parity/lib-a-destructure.js` | script-call | CHECK A: destructured, aliased and written attribute collection outside excluded ranges. |
| `editor-render-parity/lib-a-exemptions.js` | script-call | CHECK A exemption signals 2 (companion co-write) and 3 (no-preview Notice branch). |
| `editor-render-parity/lib-a-helper-reads.js` | script-call | CHECK A signal 6 — an attribute the editor canvas reads through a helper. |
| `editor-render-parity/lib-a-live-data.js` | script-call | CHECK A exemption signals 4 (live-data placeholder) and 5 (declared open-state scrim). |
| `editor-render-parity/lib-ast.js` | script-call | JSX AST helpers shared by the checks. |
| `editor-render-parity/lib-baseline.js` | script-call | Baseline file loading and finding keys. |
| `editor-render-parity/lib-blocks.js` | script-call | Reading a block directory: block.json attributes, context keys, keyword table, file helpers. |
| `editor-render-parity/lib-ceiling.js` | script-call | Blocking flags and the CHECK A open-backlog ceiling, with the full ratchet history. |
| `editor-render-parity/lib-config.js` | script-call | Paths, the shared component-file map and the Babel options every check reads. |
| `editor-render-parity/lib-editor-invisible.js` | script-call | Attribute names that are editor-invisible by design (CHECK A exemption set). |
| `editor-render-parity/lib-php-attrvars.js` | script-call | Traces render.php variables back to the attributes they read (one and two hops). |
| `editor-render-parity/lib-php-gates.js` | script-call | Classifies if-condition gates and boolean keywords around a usage site (SIGNAL 1). |
| `editor-render-parity/lib-php-html-context.js` | script-call | Finds the assignment target or HTML attribute a render.php offset sits in. |
| `editor-render-parity/lib-php-mask.js` | script-call | PHP source masks (strings, comments) and bracket matching. |
| `editor-render-parity/lib-php-sinks.js` | script-call | Classifies CSS declaration sinks in render.php source. |
| `editor-render-parity/lib-php-usage.js` | script-call | Collects and classifies every render.php usage site of an attribute (SIGNAL 1 driver). |
| `editor-render-parity/lib-report.js` | script-call | Prints one check section of the survey report. |
| `editor-render-parity/lib-survey.js` | script-call | Runs both checks over every block directory. |
| `editor-render-parity/self-test-a-basic.js` | script-call | Self-test: CHECK A positive, negative, SSR and exemption fixtures. |
| `editor-render-parity/self-test-a-context.js` | script-call | Self-test: CHECK A block-context fixtures and the CHECK A verdict. |
| `editor-render-parity/self-test-a-exemptions.js` | script-call | Self-test: CHECK A hover and rename (alias) exemption fixtures. |
| `editor-render-parity/self-test-a-own-component.js` | script-call | Self-test: CHECK A reads a block's own canvas component (a preview card moved out of edit.js) as canvas code, and the same component mounted only… |
| `editor-render-parity/self-test-assert.js` | script-call | Assertion helper for the self-test fixtures. |
| `editor-render-parity/self-test-b-keyword.js` | script-call | Self-test: CHECK B fixtures. |
| `editor-render-parity/self-test-real-tree.js` | script-call | Self-test: regression tests that read the real block tree. |
| `editor-render-parity/self-test-signals-12.js` | script-call | Self-test: SIGNAL 1 and SIGNAL 2 fixtures. |
| `editor-render-parity/self-test-signals-345.js` | script-call | Self-test: SIGNAL 3, 5 and 4 fixtures. |
| `editor-render-parity/self-test.js` | script-call+test-import | Self-test runner: positive and negative fixtures for both checks. |
| `extract-comment-narrative.py` | — | Find comment blocks that NARRATE CHANGES rather than describe behaviour. |
| `fanout-overlay-sibling-attrs.py` | manifest+npm+script-call | D6 (hover + responsive-tier siblings) and |
| `fanout-shadow-lift-attr.py` | manifest | adds the `shadowLiftOnHover` block-level switch (boolean, |
| `fanout-surface-ground-attrs.py` | manifest+script-call | U-1 commit 4e fan-out of `surfaceBlur` / |
| `find-scalar-tier-attrs.py` | manifest+npm+script-call+test-import | Find saved old-shape (scalar) values of attributes that became per-breakpoint objects. |
| `fix-render-tier-object-spacing.py` | script-call | One-off fix (2026-09-06): render.php CSS-emission side of the tier-object |
| `focus-system/census.js` | manifest+script-call | The census for check-focus-system.js: runs the right scanner over every corpus file and tallies items (each in exactly one category) per category and… |
| `focus-system/check.js` | manifest+npm+script-call+skill | The binary gate for check-focus-system.js (plan §3, "Gate"): --check fails on any finding in a target category, on `unrecognised`, on a stale allow… |
| `focus-system/classify-css.js` | manifest+script-call | The CSS classifier for check-focus-system.js. Parses CSS (postcss) or SCSS (postcss-scss), puts every focus-related rule in exactly one category, and… |
| `focus-system/config.js` | script-call+skill+test-import | Configuration for check-focus-system.js (Spec 38A, unified focus system plan §3). |
| `focus-system/corpus.js` | script-call | Corpus for check-focus-system.js: `git ls-files` filtered by config.INCLUDE and config.EXCLUDE, plus the dumb wide enumeration the corpus control… |
| `focus-system/diff.js` | hook+manifest+script-call+skill+test-import | A line-based unified diff (Myers O(ND)) for check-focus-system.js --fix. The diff is the artefact the owner inspects, so it carries three lines of… |
| `focus-system/emitters.js` | manifest+script-call+test-import | PHP, JS and JSON scanning for check-focus-system.js. |
| `focus-system/fixer.js` | script-call | The --fix transform for check-focus-system.js. Deletes `bespoke`, `suppress` and `radius-on-focus` declarations from CSS and SCSS, then drops any… |
| `focus-system/hidden-controls.js` | script-call | A real control that a stylesheet hides (see-through, or clipped away) keeps keyboard focus but its ring is hidden with it. Every such control must… |
| `focus-system/json-io.js` | script-call | JSON file loading for check-focus-system.js. A missing or malformed file raises a FocusInputError whose message is one line naming the file and the… |
| `focus-system/lexer.js` | manifest+script-call | A small PHP / JS lexer for check-focus-system.js: splits source into code, string and comment segments, then groups them into statements (ended by… |
| `focus-system/selector.js` | manifest+script-call+skill+test-import | Selector helpers for check-focus-system.js: split a selector list at top level, resolve nesting (`&` and implicit descendant), and describe each… |
| `focus-system/self-test.js` | script-call+test-import | Self-test for check-focus-system.js: the six migration-method fixtures. |
| `fx_registration_core.py` | script-call | the parsing core of check-fx-registration.py: the tree under test (`Tree`), the |
| `generate-attr-role-map.py` | manifest+script-call | Spec 35 orphan-triage support. Dumps `block_attributes.role` for every |
| `generate-block-reference.py` | script-call+test-import | SGS Blocks Reference Generator |
| `generate-button-attributes.mjs` | manifest+npm+script-call | Writes the built-in button kit's attributes into each declaring block's committed `block.json` (marked `"_generated": "button-kit"`) and the matching… |
| `generate-carousel-dots-attributes.mjs` | manifest+npm+script-call | Writes the carousel dots kit's attributes into each declaring block's committed `block.json` (marked `"_generated": "carousel-dots"`) and the… |
| `generate-commerce-look-table.js` | manifest+script-call | The Cart and Checkout look table (includes/woocommerce/commerce-look/selectors.json: `columns` and each row's `columns`) defines settings by row… |
| `generate-extension-attributes.js` | commit-gate+manifest+npm+script-call | Single source of truth for the cross-block `sgs*` editor-extension attributes. |
| `generate-fx-effects-php.py` | script-call+skill | writes includes/generated-fx-effects.php from fx_effects. |
| `generate-fx-qualifying-blocks.py` | manifest+script-call+skill | : derives the block -> offered-effects map for the Effects panel. |
| `generate-handoff-block-list.py` | script-call | Write the list of what the site platform has, in design words, for upload to a Claude Design project. |
| `generate-helper-catalogue.py` | script-call | DERIVE the helper/component/atom catalogue in |
| `generate-icons.js` | manifest+npm+script-call | Generates includes/lucide-icons.php from lucide-static SVG files, plus the SGS icon library (assets/icons/sgs-icons.json) merged into the same PHP… |
| `generate-markup-examples.py` | script-call+skill | Generate markup examples for all 69 SGS blocks with block.json files. |
| `generate-media-attributes.mjs` | manifest+npm+script-call | Writes the atoms' attributes into each adopting block's committed `block.json` (marked `"_generated": "media-atoms"`) and the matching entries of… |
| `generate-media-slot-schema.mjs` | manifest+script-call | Writes `schemas/media-slot.schema.json` (Spec 49 FR-49-34): the one JSON Schema of a media slot that the cloner and `scripts/wp-build-page.js` write… |
| `generate-motion-base-transitions.py` | manifest+script-call | the stylesheet transition entries a hover state would otherwise replace. |
| `generate-motion-editor-defs.py` | script-call | - writes src/components/motion/generated-motion-defs.json. |
| `generate-motion-presets-json.py` | script-call+skill | - writes src/components/motion/generated-motion-presets.json. |
| `generate-motion-stagger-columns.py` | manifest+npm+script-call+skill | - writes the grid-columns attribute map the stagger helper reads (FR-38A-24). |
| `generate-shop-settings-attributes.js` | manifest+script-call | The shop settings that moved from the Customizer onto WooCommerce's shop blocks are defined once, in includes/woocommerce/shop-settings/settings.json… |
| `generate-svg-allowlist.js` | manifest+npm+script-call | Single source of truth for the SVG sanitiser allowlist, PHP -> JS. |
| `generate-tooling-catalogue.py` | script-call | DERIVE the tooling catalogue in .claude/catalogues/tooling.md. |
| `generative-background/capture-render.mjs` | script-call | Render the SHIPPING generative-background module and capture a PNG. |
| `generative-background/extract-reference-matrices.mjs` | script-call | Extract GROUND-TRUTH transform matrices from the reference rig. |
| `generative-background/fidelity-compare.mjs` | npm+script-call | The driver. Captures BOTH sides (the shipping generative-background engine, via poc-replica.html, and the reference rig… |
| `generative-background/flip-probe.mjs` | script-call | decision baked into poc-replica.html. |
| `generative-background/harness-lib.mjs` | script-call | scripts. |
| `generative-background/sweep-position-ranges.mjs` | — | static orientation/scale/framing overrides (rotationX/Y/Z, scaleX/Y/Z, offsetX/Y) added to `createGenerativeBackground()`. |
| `generative-background/verify-field-texture.mjs` | npm | Bean's live report ("so many white splotches") after the D939-era blob- density change shipped without checking its own white-coverage stat against… ⚠ **header disputes this — it IS wired** |
| `generative-background/verify-transform.mjs` | manifest+npm+script-call | Verify the PRODUCTION transform maths against ground truth from the rig. |
| `hover-guard/check.js` | manifest+npm+script-call+skill | Hover on touch screens: the detector (Spec 38A FR-38A-17). Four jobs: |
| `hover-guard/php-hover-scan.php` | manifest+script-call | Static PHP-side hover-guard coverage scan. |
| `hover-guard/run-transform.js` | npm+script-call | Apply the hover-on-touch contract (transform.js) to stylesheets in place. |
| `hover-guard/sources.js` | manifest+script-call+skill+test-import | The stylesheets the hover-on-touch contract covers (Spec 38A FR-38A-17), in one place for run-transform.js and check.js: |
| `hover-guard/transform.js` | manifest+script-call+skill+test-import | Hover and press looks on touch screens, for stylesheets (Spec 38A FR-38A-17). The PHP twin for generated CSS is… |
| `image-sequence-prep.py` | — | turns a video into frames the sgs/image-sequence block can use. |
| `inspector-scan/core/baseline.js` | manifest+script-call+skill+test-import | source=spec evidence=hybrid baseline shape (keyed identity + mandatory human reason) is the design's explicit synthesis of the two shapes found in… |
| `inspector-scan/core/block-files.js` | script-call | The per-block source context every rule shares. A block's behaviour is not only in edit.js and render.php: edit.js imports components from inside the… |
| `inspector-scan/core/components.js` | manifest+script-call+skill+test-import | source=file evidence=live-read plugins/sgs-blocks/src/components/index.js on 2026-08-03 — confirms the `export { default as Name } from './Name'` /… |
| `inspector-scan/core/extensions.js` | manifest+script-call+test-import | GROUND-TRUTH: spec=task brief 2026-08-08 (extensionsDir plumbing) source=file evidence=live-read plugins/sgs-blocks/src/blocks/extensions/ on… |
| `inspector-scan/core/finding.js` | manifest+script-call | GROUND-TRUTH: spec=none source=file evidence=live-read plugins/sgs-blocks/scripts/inspector-scan/core/roster.js (`BLOCKS_DIR =… |
| `inspector-scan/core/golden.js` | manifest+script-call | core/golden.js — the shared GOLDEN-CONTROL engine (C4 step 1, 2026-08-19). |
| `inspector-scan/core/kit-facts.js` | script-call | The built-in button kit's and the carousel dots kit's attribute wiring, for the rules that ask "does a control reach this attribute?" and "does the… |
| `inspector-scan/core/media-facts.js` | script-call | The media system's attribute ownership, for the rules that ask "does a control reach this attribute?" and "does the render side read it?". |
| `inspector-scan/core/report.js` | hook+manifest+script-call+skill+test-import | Report is generated by iterating the rule REGISTRY (rules.json order), never a second hand-written order list — this is the direct mitigation for H7… |
| `inspector-scan/core/roster.js` | manifest+script-call+skill+test-import | source=file evidence=live-read scripts/consistency/roster.json: a `blocks` array of "sgs/x" strings plus `_meta.count`; src/blocks/ holds one… |
| `inspector-scan/core/selftest.js` | script-call+skill | source=file evidence=live-read plugins/sgs-blocks/scripts/check-dead-controls.js self-test (`:844-987`, `:912-924` "confirm the plant landed on… |
| `inspector-scan/core/sources.js` | manifest+script-call+skill+test-import | source=file evidence=`@babel/*` confirmed NOT a declared devDependency of plugins/sgs-blocks/package.json (checked live 2026-08-03); it resolves only… |
| `inspector-scan/export-colour-css-property.py` | script-call+skill | DB-first mechanism source for rule 31. |
| `inspector-scan/rules/01-tab-group.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 1 source=file evidence=live-read… |
| `inspector-scan/rules/03-dense-panel-candidate.js` | manifest | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 3 source=file evidence=PORTED VERBATIM from… |
| `inspector-scan/rules/04-colour-alpha.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 4 source=file evidence=PORTED VERBATIM from… |
| `inspector-scan/rules/07-preset-only-shadow.js` | manifest | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 7 source=file evidence=PORTED VERBATIM from… |
| `inspector-scan/rules/08-raw-url-link.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 8 source=file evidence=PORTED VERBATIM from… |
| `inspector-scan/rules/14-media-upload-check.js` | manifest | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 14 source=file evidence=PORTED VERBATIM from… |
| `inspector-scan/rules/17-reduced-motion-gate.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/plans/spec-35-inspector-DONE-checklist.md item 17 source=file evidence=PORTED WHOLE (not re-derived — the migration order… |
| `inspector-scan/rules/18-decorative-image-aria.js` | manifest | source=file evidence=row 18 verdict "ABSENT (claim CORRECT)" — no script in the tree checks a decorative-image toggle or an ARIA-label control.… |
| `inspector-scan/rules/20-pattern-template-lock.js` | manifest | source=file evidence=row 20 verdict "ABSENT (claim FALSE)" — a repo-wide grep for `templateLock` across scripts/ + theme/ hit exactly one unrelated… |
| `inspector-scan/rules/21-render-without-control.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §"The defect register" ("The fourth quadrant: declared + rendered + NO… |
| `inspector-scan/rules/22-placement-rule-surfaces.js` | manifest | GROUND-TRUTH: (read verbatim 2026-08-09) + .claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §"THE PLACEMENT RULE". |
| `inspector-scan/rules/23-content-width-needs-inner-band.js` | manifest | GROUND-TRUTH: (read verbatim 2026-08-10) + .claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md, the bullet beginning… |
| `inspector-scan/rules/24-raw-canonical-component.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §1 COLOUR / §2 LINK. Canonical colour control = `DesignTokenPicker` (the… |
| `inspector-scan/rules/25-no-own-device-switcher.js` | manifest | GROUND-TRUTH: spec=task brief 2026-08-10 (global device toggle regression guard) + live read of src/components/ResponsiveControl.js… |
| `inspector-scan/rules/26-responsive-duplicate.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §12 (THE RESPONSIVE WRAPPER FAMILY) source=file evidence=live-read… |
| `inspector-scan/rules/27-superseded-link-control.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §2 LINK |
| `inspector-scan/rules/28-fix-durability.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md (Part F, anti-patterns) source=file evidence=live-read… |
| `inspector-scan/rules/29-duplicate-visible-label.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md §5 (canonical-assignment + banned-lookalike table) + Part A5 (nested ToolsPanel… |
| `inspector-scan/rules/30-raw-box-control.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md §5 canonical-assignment line |
| `inspector-scan/rules/31-golden-colour-control.js` | manifest+script-call | GROUND-TRUTH: spec=plugins/sgs-blocks/scripts/consistency/golden-controls.json (written 2026-08-19, read live before writing this rule)… |
| `inspector-scan/rules/33-ineffective-typography-selector.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md Part F.1 source=file evidence=live-read 2026-08-18. |
| `inspector-scan/rules/34-declared-attr-unrendered.js` | manifest+script-call | GROUND-TRUTH: spec=.superpowers/sdd/task-2-brief.md ("make rule 34 consume the gate's verdicts, split by SURFACE") source=file evidence=live-read… |
| `inspector-scan/rules/35-pinned-panel-position.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md PART O §"THE PLACEMENT ORDER CONVENTION" (added alongside… |
| `inspector-scan/rules/36-box-control-presets-missing.js` | manifest+script-call | GROUND-TRUTH: (the C16 spacing-presets design) + src/components/SgsBoxControl.js's own file header ("Default OFF (`presets = false`) ... Pilot… |
| `inspector-scan/rules/40-media-svg-sanitised.js` | manifest | GROUND-TRUTH: spec=coordinator brief 2026-09-01 ("Write ONE new inspector-scan rule module: media-svg-sanitised") source=file evidence=live-read… |
| `inspector-scan/rules/41-co2-element-grouping-order.js` | manifest+script-call | GROUND-TRUTH: spec=.claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md PART O §"THE PLACEMENT RULE" (2026-08-09) + Spec 35A CO-2 ("element-first… |
| `inspector-scan/rules/42-no-op-reset-controls.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md PART F |
| `inspector-scan/rules/43-colour-only-state-indicator.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md PART F |
| `inspector-scan/rules/44-help-text-not-described.js` | manifest | GROUND-TRUTH: spec=.claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md PART F |
| `inspector-scan/rules/45-typography-full-replacement.js` | manifest | GROUND-TRUTH: spec=plugins/sgs-blocks/CLAUDE.md "Block Customisation Standard" item 2 (Bean FP-13, 2026-06-11) +… |
| `inspector-scan/rules/46-inspector-fill-crosses-tab.js` | manifest | An inspector fill nested inside a fill that belongs to a DIFFERENT inspector tab never renders. |
| `inspector-scan/run.js` | manifest+npm+script-call+skill+test-import | source=spec evidence=this is the entry point described in §4.1/§4.6/§4.9 — CLI contract `default report \| --check \| --json`, mode table read from… ⚠ **header disputes this — it IS wired** |
| `lib/block-json-edit.mjs` | script-call | Minimal text-level editing of a `block.json`, so an edit changes only the lines it names. |
| `lib/block-source-files.js` | manifest+script-call | Block source-file resolver shared by the gate scripts. |
| `lib/block_identity_facts.py` | manifest+script-call+test-import | block_identity_facts -- each SGS block's identification facts, read from code, as `block_identity_facts` rows (Spec 48 |
| `lib/block_source_files.py` | manifest+script-call | Block source-file resolver shared by the gate scripts. |
| `lib/builtin-button-sweep.php` | script-call | The built-in button migration's attribute rewrite: the one function the WP-CLI sweep of saved content |
| `lib/button-block-json.mjs` | script-call | Writes the built-in button kit's attributes into each declaring block's committed `block.json`, and the framework-database override entries that… |
| `lib/carousel-dots-block-json.mjs` | script-call | Writes the carousel dots kit's attributes into each declaring block's committed `block.json`, and the framework-database override entries that… |
| `lib/cart-trigger-sweep.php` | script-call | The cart trigger sweep's rewrite: the icon button's and the text pill's separate padding, size and radius become one shared set. |
| `lib/changed_blocks.py` | manifest+script-call | which block folders under src/blocks/ this branch has changed. |
| `lib/colour-panel-rows.js` | manifest+script-call | Reads the rows each block hands its main `SgsColourPanel`, and where the two kits mount, for check-colour-count.py. |
| `lib/context-keys.js` | script-call | The one answer to "is this context key consumed?" for check-dead-controls.js, check-editor-render-parity.js and the wiring-fingerprint gate. A key is… |
| `lib/db-ahead.js` | script-call | db_ahead.py decides, and names the blocks the branch changed; this file only runs `python db_ahead.py --json` and wraps the answer. A gate that… |
| `lib/db_ahead.py` | manifest+script-call | tell "the framework DB is ahead of this branch" from "this branch is ahead of the DB". |
| `lib/drawn_buttons.py` | manifest+script-call | Which blocks draw a button of their own, read from their shipped files. |
| `lib/e14-js-leaf.js` | script-call | E14: a control whose element no PHP markup emits because front-end JS builds it (`const time = el( 'span', 'sgs-x__time', '0:00' );`). |
| `lib/e14-markup-splice.js` | script-call | E14 markup splice (triage section 7, gap 13). |
| `lib/e14-unknown-tag.js` | script-call | E14: a bare tag in a declaring selector (`.x figcaption`) against an element whose tag name the markup builds at run time (`<%1$s class="x__cap">`). |
| `lib/emit_shape.py` | manifest+script-call+test-import | emit_shape -- how does a block carry one content attribute? ⚠ **header disputes this — it IS wired** |
| `lib/framework-db.js` | script-call | $SGS_FRAMEWORK_DB names a database copy; without it the first non-empty shared database under ~/.claude/skills/sgs-wp-engine/ is used. A script asks… |
| `lib/framework_db.py` | script-call+test-import | the one answer to "which framework database does this process use?". |
| `lib/identity_early.py` | script-call+test-import | Stage 14's code read in a process of its own, started before Stage 1 of a whole reseed (sgs-update-v2.py::main). |
| `lib/identity_editor.py` | script-call | identity_editor -- the editor-side and stylesheet reads behind two `block_identity_facts` facts. |
| `lib/identity_facts_selftest.py` | script-call | identity_facts_selftest -- planted fixtures for `block_identity_facts.py --self-test`. |
| `lib/identity_markup.py` | script-call+test-import | identity_markup -- the tags, ARIA roles and ARIA attributes each SGS block can print, followed through every source |
| `lib/identity_pinned.py` | manifest+script-call | identity_pinned -- the markup that code outside the repo prints, read from pinned source. |
| `lib/identity_scan.py` | script-call | identity_scan -- read the markup a piece of PHP or JS source can print, from its text alone. |
| `lib/identity_sources.py` | script-call+test-import | identity_sources -- which code can print into a block's output, followed from the block's own files. |
| `lib/identity_values.py` | script-call | identity_values -- the values a block's code settles (the resolving half of `identity_markup.py`). |
| `lib/jsx-scan.js` | manifest+script-call | Shared reader for the editor-inspector detectors (Stage E2 codemods): parse one source file with @babel/parser, walk its JSX with the chain of… |
| `lib/kit-show-when.mjs` | script-call | Validation of a kit declaration's `showWhen` (the condition under which a built-in button or the carousel dots print), shared by the button kit's and… |
| `lib/machine_cores.py` | script-call+test-import | the default worker or job count of a Python tool, set by the machine it runs on. |
| `lib/media-block-json.mjs` | manifest+script-call | Writes the media atoms' attributes into each adopting block's committed `block.json`, and the framework-database override entries that describe them. |
| `lib/media-slot-schema.mjs` | script-call | Builds `schemas/media-slot.schema.json` (Spec 49 FR-49-34) from the adopted settings and the value shapes in… |
| `lib/motion_spec_pins.py` | script-call | motion_spec_pins -- the motion schema's spec-stated values, compared with Spec 38A itself. |
| `lib/object_attr_shape.py` | script-call+test-import | shared object-attribute shape discriminator. |
| `lib/proven_shape.py` | script-call+test-import | : whether a setting holds one value per device, from what its block renders. |
| `lib/render_emits.py` | script-call+test-import | render_emits -- does a block's own render emit a given attribute? |
| `lib/reseed_inputs.py` | script-call+test-import | What the last good full reseed read and wrote, so that a run with nothing changed is skipped (sgs-update-v2.py::main). |
| `lib/scalar_tier_rules.py` | script-call+test-import | Rules for attributes that moved from one scalar to a {desktop, tablet, mobile} object. |
| `lib/scan_parts.py` | script-call | One block's parts as the source scanner reads them, importable by name so a process pool can run it. |
| `lib/seed_stamp.py` | script-call | which code a framework database was seeded from. |
| `lib/setting_record_cache.py` | script-call+test-import | Keeps the setting-record render cache (setting-record/render.py::CACHE_ROOT) from growing without end. |
| `lib/setting_record_fast.py` | manifest | the build gate `setting-record/check.py --changed`, with the run-long memos switched on. |
| `lib/site-secrets.mjs` | script-call+test-import | A site's login file and key for the plugin's Node probes: they come from the site's entry in scripts/computed-route/calibration-targets.json… |
| `lib/site_secrets.py` | script-call+test-import | A site's secrets file and key, from its entry in scripts/computed-route/calibration-targets.json. |
| `lib/source-stamp.js` | — | Writes build/.source-stamp-<script\|module>.json: the md5 (LF line endings) of every repository file a webpack compile read, and the list of files… |
| `lib/spacing-sweep.php` | script-call | The spacing migration's attribute rewrite: the one function the WP-CLI sweep of saved content |
| `lib/stage8-cli.js` | script-call | to keep stage8-audit.js under the repo's 250-line limit. No browser, no network — `makeRunId` is deterministic given an explicit `now` (never calls… |
| `lib/stage8-lighthouse.js` | script-call | out purely to keep stage8-audit.js under the repo's 250-line limit. This is the ONLY module in the stage8 family that touches a real browser/network… |
| `lib/stage8-network-console-builders.js` | script-call | stage8-audit.js. CWV builder + the shared LHR helpers (`hasRuntimeError`, `auditErrored`, `auditItems`, `hostnameOf`) live in the sibling… |
| `lib/stage8-report-builders.js` | script-call | stage8-audit.js. Network/console report builders live in the sibling `stage8-network-console-builders.js` (split purely to keep both files under the… |
| `lib/stage8-self-test-console.js` | script-call | purely so no self-test file exceeds the repo's 250-line limit. Orchestrated by `stage8-self-test.js` via `runConsoleSelfTests(check)`. |
| `lib/stage8-self-test-cwv.js` | script-call | purely so no self-test file exceeds the repo's 250-line limit. Orchestrated by `stage8-self-test.js` via `runCwvSelfTests(check)`. |
| `lib/stage8-self-test-fixtures.js` | script-call | family, split out purely so no self-test file exceeds the repo's 250-line limit. |
| `lib/stage8-self-test-network.js` | script-call | purely so no self-test file exceeds the repo's 250-line limit. Orchestrated by `stage8-self-test.js` via `runNetworkSelfTests(check)`. |
| `lib/stage8-self-test.js` | script-call | launches a browser or touches the network — every assertion runs against fixture Lighthouse Result objects, so the SAME pure functions that a real… |
| `lib/sweep-preg.php` | script-call | What the saved-content sweeps share for matching a block delimiter's attributes: one pattern and one result check. |
| `lib/worker_pool.py` | manifest+script-call | process-pool workers that end when the process that made the pool ends. |
| `lint-responsive-controls.py` | manifest+script-call | FR-36-24 structural gate (FP-9 for responsive controls). |
| `lints/bem-lint.py` | — | BEM compliance lint — Stage 0.1 of /sgs-clone (Spec 31). |
| `lints/lint-spec-drift.py` | manifest+npm+script-call+test-import | Spec-drift lint — do the specs describe things that actually EXIST? ⚠ **header disputes this — it IS wired** |
| `lints/lint-theme-css-hardcodes.py` | manifest+test-import | Theme-CSS hardcode lint — arbitrary typography/colour literals in THEME CSS. |
| `lints/token-lint.py` | — | Token-discovery lint — Stage 0.5 of /sgs-clone (Spec 31, FR38). |
| `make-outline-safe-fonts.py` | — | Write overlap-free static woff2 instances of a variable font, for text drawn with -webkit-text-stroke. |
| `make-visual-diff-reports.py` | script-call | Emit visual-diff reports, each citing ITS OWN measurement. |
| `mark-postbuild-done.js` | npm | The last step of npm's postbuild: writes build/.postbuild-done once every postbuild step has passed. |
| `migrate-border-control.js` | script-call | an already block-private border UI (width + style + colour) in edit.js. |
| `migrate-border-element.py` | manifest+script-call | Border-element census: HOW each block's PHP glues its border CSS together today. |
| `migrate-border-shape-b.js` | manifest+npm | ⛔ THIS IS NOT A BRANCH OF migrate-border-control.js. That script's header declares a hard Shape-B exclusion, on the stated grounds that "there is no… |
| `migrate-box-alignment.py` | manifest+npm | physical `left\|right` to logical `start\|end` for four settings. |
| `migrate-box-control-presets.py` | script-call | - roll the C16 spacing-preset dropdown out from its |
| `migrate-box-longhands.py` | manifest+npm+script-call | CR6: move padding, margin and corner-radius boxes off the shorthands that zero-fill unset sides. |
| `migrate-breakpoint-bounds.py` | script-call | : rewrite whole-pixel device upper bounds to the fractional-safe form. |
| `migrate-close-standard.py` | — | Move the close-button settings of sgs/cart and the shop filter panel onto sgs/nav-drawer's standard names (source tree). |
| `migrate-connector-line-style.php` | — | Live-content sweep that moves the connector line style onto `connectorLineStyle` (FP-14: the render carries no fallback, the saved content is… |
| `migrate-core-blocks/block_parser.py` | script-call+test-import | Span-preserving WordPress block-comment parser. |
| `migrate-core-blocks/build_register.py` | script-call | Track C register builder — read-only survey of replaceable core blocks. |
| `migrate-core-blocks/contract.py` | manifest+script-call | Shared contract between the migration driver and pairing modules. |
| `migrate-core-blocks/driver.py` | script-call+test-import | Track C migration driver — swaps core blocks for their SGS replacements. |
| `migrate-core-blocks/lint-page.py` | script-call+test-import | Lint (and optionally fix) banned core blocks in a PAGE's block markup. |
| `migrate-core-blocks/migrate-details-to-accordion.py` | — | core/details -> sgs/accordion + sgs/accordion-item (N sibling details -> 1 accordion). |
| `migrate-core-blocks/pairings/__init__.py` | script-call |  |
| `migrate-core-blocks/pairings/button_pairing.py` | script-call(dynamic) | core/button -> sgs/button transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/buttons_pairing.py` | script-call(dynamic) | core/buttons -> sgs/multi-button transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/column_pairing.py` | script-call(dynamic) | core/column -> sgs/container (a grid cell). Track C pairing module. |
| `migrate-core-blocks/pairings/columns_pairing.py` | script-call(dynamic) | core/columns -> sgs/container (a grid row). Track C pairing module. |
| `migrate-core-blocks/pairings/cover_pairing.py` | script-call+script-call(dynamic) | core/cover → sgs/hero transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/group_pairing.py` | script-call+script-call(dynamic) | core/group -> sgs/container (Track C pairing module). |
| `migrate-core-blocks/pairings/heading_pairing.py` | script-call(dynamic) | core/heading → sgs/heading transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/image_pairing.py` | script-call(dynamic) | core/image → sgs/media transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/latest_posts_pairing.py` | script-call+script-call(dynamic) | core/latest-posts → sgs/post-grid transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/list_item_pairing.py` | script-call+script-call(dynamic) | core/list-item -> sgs/icon-list: REFUSE every standalone instance. |
| `migrate-core-blocks/pairings/list_pairing.py` | manifest+script-call+script-call(dynamic)+test-import | core/list (with its core/list-item children) -> sgs/icon-list (Track C pairing module). |
| `migrate-core-blocks/pairings/paragraph_pairing.py` | script-call(dynamic) | core/paragraph → sgs/text transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/post_template_pairing.py` | script-call(dynamic) | core/post-template -> sgs/post-grid — REFUSE-ALL (no standalone target exists). |
| `migrate-core-blocks/pairings/query_pairing.py` | script-call+script-call(dynamic) | core/query -> sgs/post-grid — REFUSE-ALL (design-decision gap, not a bug). |
| `migrate-core-blocks/pairings/row_pairing.py` | script-call(dynamic) | core/row -> sgs/container (Track C pairing module). |
| `migrate-core-blocks/pairings/separator_pairing.py` | script-call(dynamic) | core/separator -> sgs/separator transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/site_logo_pairing.py` | script-call(dynamic) | core/site-logo → sgs/responsive-logo transformer (Track C pairing module). |
| `migrate-core-blocks/pairings/stack_pairing.py` | script-call(dynamic) | core/stack -> sgs/container (Track C pairing module). |
| `migrate-core-blocks/pairings/typography_common.py` | script-call+script-call(dynamic) | Shared helpers for the core/heading + core/paragraph pairing modules. |
| `migrate-core-blocks/publish-pattern-pair.py` | — | Publish a BEFORE/AFTER canary page pair for a migrated pattern file. |
| `migrate-counter-number-type.py` | — | Move sgs/counter's saved native font size and line height onto the number type group in source files (patterns, build trees, fixtures). |
| `migrate-easing-option-lists.js` | — | (Spec 38A FR-38A-54, unit M1.9). |
| `migrate-fx-list-match.py` | script-call | Make every reader of `data-sgs-fx` match a TOKEN, not the whole attribute value (Spec 38A FR-38A-23). |
| `migrate-gallery-layout.php` | script-call | Live-content sweep for the sgs/gallery per-device layout (FW-E, FP-14). |
| `migrate-hero-custom-fit.php` | — | Live-content sweep that retires the hero's `splitMediaObjectFit: "custom"` value (FP-14: the render carries no fallback, the saved content is… |
| `migrate-icon-list-gap.py` | — | Move sgs/icon-list's stored `gap` string onto the shared per-device gap shape in source files (patterns and build trees). |
| `migrate-length-sanitiser.py` | manifest+script-call | Move every LENGTH-valued call site from the crude sanitiser to the hardened one. |
| `migrate-media-system/apply-content.php` | script-call | Writes rewritten block markup straight to the database (never `wp_update_post`: kses and revisions mangle markup). |
| `migrate-media-system/apply_selftest.py` | script-call | Offline proof of `apply-content.php` with a fake `$wpdb` that logs every statement: it refuses a non-InnoDB table before |
| `migrate-media-system/blocks.py` | manifest+script-call+skill+test-import | Block-level parts of the §13 transform: the background family, attributes outside the prefix grammar, item sets, |
| `migrate-media-system/cli.py` | manifest+npm+script-call | Spec 49 §13 migration detector: survey, fix, check, self-test. |
| `migrate-media-system/corpus.py` | script-call | The targets of the §13 detector: where saved blocks live, and a reader/rewriter for each carrier. |
| `migrate-media-system/export-content.php` | script-call | Read-only: prints a JSON array of every saved block-markup record in this WordPress database. |
| `migrate-media-system/export_selftest.py` | script-call | Offline proof of `export-content.php` with a fake `$wpdb`: plain post meta is exported, serialised or JSON-encoded post |
| `migrate-media-system/mapping.py` | manifest+script-call | The Spec 49 §13 mapping rows as data. |
| `migrate-media-system/markup.py` | manifest+script-call | Serialized block markup and JSON block trees: find every block and let a caller rewrite its attributes. |
| `migrate-media-system/mirror.py` | script-call | Saved content on a local mirror: rewrite, back up, restore (Spec 49 §13). |
| `migrate-media-system/mirror_selftest.py` | script-call | Proof of the saved-content tools on a scratch mirror: `cli.py self-test --mirror`. |
| `migrate-media-system/remote.py` | script-call | Saved content on a live test site over SSH: rewrite, back up, restore (Spec 49 §13, the per-site deploy-and-migrate step). |
| `migrate-media-system/remote_selftest.py` | script-call | Offline proof of `remote.py` with a fake server behind the `Runner` seam (no SSH, no network). |
| `migrate-media-system/selftest.py` | script-call | Self-test of the §13 detector: a fixture per mapping family (with its expected output written out), negative |
| `migrate-media-system/sizes.py` | manifest+script-call | Image sizes for the §13 migration (FR-49-16: an image Source needs an attachment id, or its own width and height). |
| `migrate-media-system/transform.py` | manifest+script-call+skill+test-import | The §13 transform: one block's old attributes to its new ones. A pure function of (block name, attributes). |
| `migrate-media-system/values.py` | manifest+script-call+skill+test-import | Value converters for the §13 mapping: lengths, ratios, focal points, corners, device objects. All pure. |
| `migrate-mega-panel-drawer-type.py` | script-call | Move sgs/mega-panel's stored drawer type settings onto the shared typography group shape in source files (patterns and build trees). |
| `migrate-motion/consumers.py` | script-call | Consumer census for the M6.6 removal groups (Spec 38A section 13.2 step 4, unit M6.6C). |
| `migrate-motion/consumers_report.py` | script-call | The M6.6C census report: the unit-map evidence counts and the markdown writer. Split from consumers.py to keep each file to one job. |
| `migrate-motion/migrate_motion.py` | manifest+script-call | Detector for the old motion attributes (Spec 38A section 13, FR-38A-31). |
| `migrate-motion/strip-retired-motion-attrs.py` | script-call | Strip retired motion attributes from a site's stored block content (Spec 38A M6.6). |
| `migrate-motion/sweep-easing-vocabulary.py` | manifest | Move stored easing names to the CSS-keyword vocabulary (Bean, 2026-10-18). |
| `migrate-motion-part-kinds.py` | manifest+script-call | Mark the kind of every motion part in block.json (Spec 38A section 5.4, plan unit M3.6 part-kind markers). |
| `migrate-motion-resting-shadows.py` | — | Mark every block element whose own stylesheet paints a resting box-shadow (Spec 38A FR-38A-42, the hover ring). |
| `migrate-motion-support.py` | script-call | Declare `supports.sgs.motion: true` in every block.json that can carry the motion model (Spec 38A FR-38A-1). |
| `migrate-nav-drawer-panel-position.php` | — | Live-content sweep: `sgs/nav-drawer` saves where its panel sits under `panelPosition`, not `anchor` (FP-14). |
| `migrate-palette-roster-slugs.py` | script-call | Palette roster migration (Spec 32 FR-32-14): five palette slugs for heading text, link, link hover |
| `migrate-panel-initial-open.js` | manifest | The codemod behind `check-panel-initial-open.js` (Spec 49 section 9.1: only the first panel of each inspector tab opens). It rewrites every… |
| `migrate-render-closures.py` | manifest+npm | Adopt the shared render helpers in place of per-file inline sanitiser closures. |
| `migrate-scalar-tier-live.php` | script-call+test-import | Live-content sweep for attributes that became per-breakpoint objects (FW-F, FP-14), the generalised form of migrate-gallery-layout.php. |
| `migrate-scalar-tier.py` | manifest+npm+script-call | turn a scalar block.json attribute family into per-breakpoint objects. |
| `migrate-section-gutter-tokens.py` | manifest+npm+script-call | Per-tier section padding and gutter tokens (Spec 32 FR-32-15), added to the framework theme.json and every |
| `migrate-shadow-presets.py` | manifest | Shadow preset migration (U-1 commit 4f-1 step 6): the four old theme shadows are replaced by |
| `migrate-spacing-panel.js` | manifest | The fix half of `check-spacing-panel.js` (Stage E2, item 3): moves every hand-built Padding and Margin pair (a `ResponsiveOverride` around an… |
| `migrate-stored-tier-scalars.py` | — | fold a flat per-device scalar into ONE tier object, |
| `migrate-theme-attr-rename.py` | — | rename ONE attribute key, scoped to ONE block slug, |
| `migrate-theme-native-spacing.py` | manifest+npm | Migrate hand-authored `style.spacing` to the block-OWNED padding/margin attrs. |
| `migrate-theme-tier-scalars.py` | script-call | fold a flat per-device scalar into ONE tier object, |
| `migrate-tier-object.py` | manifest+npm+script-call | collapse a flat per-device attribute trio into ONE tier object. |
| `migrate-trust-bar-ticker.php` | — | Saved-content sweep that gives every saved trust bar with no marquee of its own the overflow-only ticker, so it scrolls when its badges do not fit… |
| `migrations/2026-06-13-testimonial-selector-fingerprint-override.py` | manifest | Migration: write multi-alias derived_selector for sgs/testimonial styling attrs. |
| `migrations/2026-06-26-testimonial-media-role-selector.py` | manifest | Migration: set role + derived_selector for sgs/testimonial object media attrs. |
| `migrations/2026-08-24-drop-fossil-columns.py` | manifest+script-call | retire three provably dead columns. |
| `migrations/2026-09-10-add-tier-shape-column.py` | manifest | add block_attributes.tier_shape. |
| `migrations/2026-10-13-motion-fields-tables.py` | manifest+script-call | - Spec 38A FR-38A-3 (DB clause), decision 3 option B. |
| `migrations/2026-10-13-motion-presets-and-fx-columns.py` | manifest+script-call | - Spec 38A FR-38A-6 (DB clauses). |
| `migrations/2026-10-20-drop-css-state-selector.py` | manifest | - Spec 48 FR-48-81, the states wave. |
| `migrations/2026-10-20-property-equivalents-table.py` | manifest+script-call | - Spec 48 FR-48-8 step 5 (Bean, 2026-10-19). |
| `migrations/2026-10-20-states-table.py` | manifest | - Spec 48 FR-48-81, the states wave. |
| `migrations/2026-10-21-property-equivalents-intrinsic-ratio.py` | manifest | - Spec 48 FR-48-8 step 5, the `intrinsic-ratio` condition. |
| `migrations/2026-10-30-block-identity-facts-table.py` | manifest+script-call | - Spec 48 F1 step A0/A1 ("F1: identify blocks by elimination"). |
| `migrations/2026-11-22-setting-record-tables.py` | manifest+test-import | - the setting record's three tables. |
| `migrations/2026-12-11-property-equivalents-sole-child.py` | manifest | - Spec 48 FR-48-8 step 5, the `sole-child` condition. |
| `minify-css.mjs` | script-call | Minify hand-written CSS for the deploy payload (deploy_minify.py calls it). |
| `minify-js.mjs` | script-call | Minify hand-written JavaScript for the deploy payload (deploy_minify.py calls it). |
| `motion-qa/lib/form-states-judges.mjs` | script-call | Pure judges, self-test and argument parsing for `probe-motion-form-states.mjs`. |
| `motion-qa/lib/form-states-readers.mjs` | script-call | Page actions and reads for `probe-motion-form-states.mjs`: animation tagging, the shake and slide readers. |
| `motion-qa/lib/nav-drawer-judges.mjs` | script-call | Shared judges, self-test and argument parsing for `probe-motion-nav-drawer.mjs` (the nav bar probes import the judges through that probe, which… |
| `motion-qa/probe-ambient-float.mjs` | script-call | Spec 38A FR-38A-37: live acceptance of the ambient-float effect on a deployed site. |
| `motion-qa/probe-carousel-loop.mjs` | — | Live probe — looping carousels (Spec 38, Bean's independent-control ruling). |
| `motion-qa/probe-close-clip-edge-live.mjs` | script-call | Probe: on a live page, a one-edge clip wipe with a stored close value closes only its own edge (Spec 38A §10 clip-path row, FR-38A-8's per-edge… |
| `motion-qa/probe-close-clip-edges.mjs` | script-call | Probe: a one-edge clip wipe closes only its own edge (Spec 38A §10 clip-path row, the `open` trigger's close values). |
| `motion-qa/probe-cursor-field-reveal.mjs` | script-call | Spec 38A unit M5.11: live acceptance of the cursor-field `image-reveal` type (FR-38A-34, FR-38A-47, FR-38A-49). |
| `motion-qa/probe-cursor-field.mjs` | script-call | Live probe — cursor-reactive field (Spec 38 §3.3, FR-38-25). |
| `motion-qa/probe-drawer-entrances-lib.mjs` | script-call | The pure judges and the offline harness of `probe-drawer-entrances.mjs` (Spec 38A M5.D): the expected clip extents and band insets from the fixture's… |
| `motion-qa/probe-drawer-entrances.mjs` | script-call | Spec 38A unit M5.D: acceptance of the drawer entrances on the motion model in real engines: the one-edge clip |
| `motion-qa/probe-drawer-open.mjs` | script-call | Open a nav drawer the way a visitor does, for the drawer probes. |
| `motion-qa/probe-editor-canvas-lib.mjs` | script-call+test-import | Helpers for probe-editor-canvas.mjs (Spec 38A unit M3.7): the site's credentials, the verdict reporter, the in-page readers (each is serialised into… |
| `motion-qa/probe-editor-canvas.mjs` | script-call | Spec 38A unit M3.7 (FR-38A-28): the block editor shows motion at its final state, carries the shared motion assets in the canvas iframe, mounts the… |
| `motion-qa/probe-entrance-input-scope.mjs` | — | Probe: a nested motion element never takes its ancestor's entrance or hover inputs (Spec 38A §10, FR-38A-18). |
| `motion-qa/probe-first-paint.mjs` | — | gate's `first_paint_capture_passed` field is supposed to attest. |
| `motion-qa/probe-follow-pointer.mjs` | — | Spec 38A unit M5.6: live acceptance of Follow pointer and glare (FR-38A-41, FR-38A-47, FR-38A-50). |
| `motion-qa/probe-good-by-default.mjs` | npm+script-call | Gap-register claim 7 — is "good by default" true for pin-scrub / scrub / scramble / split-reveal? (2026-08-21) |
| `motion-qa/probe-horizontal-panel-focus.mjs` | — | Horizontal-panel keyboard-focus probe — Spec 38 FR-38-8 follow-up |
| `motion-qa/probe-horizontal-panel-params.mjs` | script-call | Spec 38A unit M5.5: live acceptance of the horizontal-panel parameters and proximity focus |
| `motion-qa/probe-horizontal-panel.js` | script-call | Horizontal-panel travel probe — Spec 38 FR-38-8. |
| `motion-qa/probe-layer-off-per-effect.mjs` | script-call | Spec 38A FR-38A-23 (per-effect `off`): live proof that a motion layer's per-device `off` list reaches the Tier G boot gate… |
| `motion-qa/probe-loop-lib.mjs` | manifest+script-call | Shared helpers for the looping-effect probes (Spec 38A FR-38A-37, 44 and 52): the CSS cubic-bezier curve, a Web Animations loop's iteration progress… |
| `motion-qa/probe-looping-media.mjs` | manifest+script-call | Spec 38A FR-38A-52: live acceptance of the looping media effects on a deployed site. |
| `motion-qa/probe-magnet.mjs` | — | Spec 38A unit M5.4: live acceptance of the magnet effect (FR-38A-40) on a deployed site, in Chromium and Firefox. |
| `motion-qa/probe-marquee.mjs` | manifest+script-call | Spec 38A FR-38A-44: live acceptance of the shared marquee on a deployed site. |
| `motion-qa/probe-morph-geometry.mjs` | npm+script-call | close-out (2026-08-21) — does `fx-morph` actually morph on the live canary? |
| `motion-qa/probe-motion-a11y-checks.mjs` | script-call | Checks (a), (b) and (d) of probe-motion-a11y.mjs (FR-38A-30): hover-revealed content under `hover: none`, keyboard parity with the pointer hover, and… |
| `motion-qa/probe-motion-a11y-lib.mjs` | script-call | Shared helpers for probe-motion-a11y.mjs (Spec 38A unit M3.10, FR-38A-30): the expectations read from the fixture tree and the pure judges. The live… |
| `motion-qa/probe-motion-a11y-loop.mjs` | script-call | Check (c) of probe-motion-a11y.mjs (FR-38A-30): a looping effect over five seconds has a working pause control. |
| `motion-qa/probe-motion-a11y-page.mjs` | script-call | Page-context and browser helpers for probe-motion-a11y.mjs: the readings that run inside the page, a real keyboard Tab to a target, the touch (no… |
| `motion-qa/probe-motion-a11y.mjs` | script-call | Spec 38A unit M3.10: live acceptance of motion accessibility (FR-38A-30, Spec 38A section 12), on the page built from… |
| `motion-qa/probe-motion-drawer-close-together.mjs` | manifest+script-call | Spec 38A FR-38A-51, Track S open item 1: a drawer whose item stagger on close is off closes all at once. |
| `motion-qa/probe-motion-form-states.mjs` | script-call | Spec 38A plan unit M5.17 (FR-38A-53): live acceptance of the form and choice-flow motion states on a deployed page that links a saved `sgs_form` post… |
| `motion-qa/probe-motion-loop-delays.mjs` | script-call | Spec 38A unit M4.3: live acceptance of the server-written loop delays (FR-38A-26) on a deployed archive or a page holding a post-grid, a core… |
| `motion-qa/probe-motion-model-entrance.mjs` | script-call | Entrance, reveal, keyframes, scroll-driver and asset-loading checks for probe-motion-model.mjs (Spec 38A unit M2.9). |
| `motion-qa/probe-motion-model-hover.mjs` | manifest+script-call | Hover, focus, tilt, reduced-motion and inline-style checks for probe-motion-model.mjs (Spec 38A unit M2.9). |
| `motion-qa/probe-motion-model-lib.mjs` | manifest+script-call+test-import | Shared helpers for probe-motion-model.mjs (Spec 38A unit M2.9): argument parsing, site lookup, fixture schema validation, the result reporter and the… |
| `motion-qa/probe-motion-model.mjs` | script-call | Spec 38A unit M2.9: live acceptance of the motion model on a deployed site. |
| `motion-qa/probe-motion-nav-bar-judges.mjs` | script-call | Spec 38A unit M4.6 (Gate 5b): the pure half of `probe-motion-nav-bar.mjs`, its expectations read from the fixture trees, its judges and the offline… |
| `motion-qa/probe-motion-nav-bar.mjs` | script-call | Spec 38A unit M4.6 (Gate 5b): live acceptance of the nav bar's mega panel on the Entrance model (FR-38A-51 clause a, the bar and mega half; clause d… |
| `motion-qa/probe-motion-nav-drawer.mjs` | script-call | Spec 38A unit M4.5: live acceptance of the nav drawer on the Entrance model (FR-38A-51, clause d; the stored-delay measurement that clauses a and b… |
| `motion-qa/probe-motion-path-repeat.mjs` | npm+script-call | close-out (2026-08-21) — does motion-path re-animate on a SECOND downward pass? |
| `motion-qa/probe-motion-per-device-editor.mjs` | script-call | The inspector round trip for probe-motion-per-device.mjs (Spec 38A FR-38A-12): in the block editor, the Hover panel's Easing field takes a custom… |
| `motion-qa/probe-motion-per-device-lib.mjs` | script-call | Shared helpers for probe-motion-per-device.mjs (Spec 38A unit M3.9): the expectations read from the fixture tree, and the pure judges. The live… |
| `motion-qa/probe-motion-per-device-page.mjs` | script-call | Page-context helpers shared by the probe-motion-per-device checks: one computed-style reading, scrolling an element into steady view (Lenis stops)… |
| `motion-qa/probe-motion-per-device-tilt.mjs` | script-call | FR-38A-42 checks for probe-motion-per-device.mjs: tilted cards that each rest at their own angle and straighten on hover and focus, the polaroid… |
| `motion-qa/probe-motion-per-device.mjs` | script-call | Spec 38A unit M3.9: live acceptance of per-device values, custom easing, element targeting and tilted cards, on the page built from… |
| `motion-qa/probe-motion-stacks-lib.mjs` | script-call | Spec 38A unit M5.Z: the pure judges, the offline harness and the in-page readers for `probe-motion-stacks.mjs`. |
| `motion-qa/probe-motion-stacks.mjs` | script-call | Spec 38A unit M5.Z: live acceptance of stacked-effect composition (FR-38A-23, FR-38A-47, FR-38A-49, FR-38A-50) and the page-weight budget (spec… |
| `motion-qa/probe-motion-support.mjs` | — | Editor probe: the motion support registers `sgsMotion` for blocks that declare it and for no others (Spec 38A FR-38A-1). |
| `motion-qa/probe-parallax.mjs` | script-call | Spec 38A unit M5.7: live acceptance of the parallax effect (FR-38A-43, FR-38A-50) on a deployed site. |
| `motion-qa/probe-ripple.mjs` | — | Spec 38A unit M5.9: live acceptance of the ripple effect (FR-38A-45, FR-38A-47, FR-38A-49) on a deployed site. |
| `motion-qa/probe-row-collapse-reduced-motion.mjs` | — | Header row-collapse under `prefers-reduced-motion` (Spec 37 FR-37-40 / Spec 38 §12). |
| `motion-qa/probe-scheduler.mjs` | manifest+script-call | Probe scheduling for `run-live-probes.mjs`: command-line options, tier and `--only` selection, and the parallel scheduler with its captured-output… |
| `motion-qa/probe-scroll-progress.mjs` | script-call | Spec 38A unit M5.8b: live acceptance of the scroll-progress effect (FR-38A-36) on a deployed site. |
| `motion-qa/probe-sheen.mjs` | script-call | Spec 38A unit M5.10: acceptance of the sheen sweep (FR-38A-35, FR-38A-49) in real engines. |
| `motion-qa/probe-step13-pin-focus.mjs` | script-call | Step 13 (Motion Wave D register) — pin + horizontal-panel keyboard story. |
| `motion-qa/probe-tier-w-surface.mjs` | — | Live probe — Tier W surface-treatment effect (Spec 38 §1.2b). |
| `motion-qa/probe-vanilla-off-per-tier.mjs` | script-call | Spec 38A FR-38A-23: live proof that a layer's per-device `off` reaches the Tier V runtimes and the effect stylesheets, not only the Tier G boot gate… |
| `motion-qa/probe-wave-c.mjs` | — | Spec 38 Wave C — live browser probe for every shipped Wave C effect. |
| `motion-qa/run-live-probes.mjs` | manifest+npm+script-call | Live motion-QA runner — the standing post-deploy motion check. |
| `motion-qa/run-live-probes.selftest.mjs` | script-call | Offline test for `run-live-probes.mjs` and `probe-scheduler.mjs`. Touches no site, browser or network. |
| `motion-qa/snapshot-motion-attrs.mjs` | — | Snapshot the motion markup a live page's server prints, and compare two snapshots (Spec 38A M6.6, decision B). |
| `motion_control_sets.py` | script-call | the rules behind check-motion-control-sets.py (Spec 38A FR-38A-10, 11 and 46). |
| `motion_gate_allowlist.py` | script-call | the one motion-gate allow-list and the "has this unit landed" rule (Spec 38A). |
| `motion_literals_scan.py` | script-call | find hard-coded motion times and easings in CSS text (Spec 38A FR-38A-53). |
| `motion_param_reads.py` | script-call | : every effect parameter must be READ by that effect's runtime (FR-38A-48). |
| `motion_source_scan.py` | script-call | comment-aware source reading for the motion gates (PHP and JS/JSX). |
| `move-control.js` | — | Stage E3 (plan Task 13): every owner applies the register's moves ("this control goes into that panel"). The same JSX surgery, run over a list of… |
| `n8n/push-site-events.py` | — | Push or check the "Build emails" code of the live SGS site-events N8N workflow. |
| `n8n/site-events-build-emails.js` | script-call | SGS site events: turns one webhook POST into zero or more ready-to-send emails. |
| `named-extension-scope-probe.php` | script-call | Probe for check-named-extension-scope.py: reads a site's block registry and reports every block type that carries an attribute of a `named` extension… |
| `nav-qa/axe-run.mjs` | script-call | blocks (Spec 36 §8 / FR-36-16: "axe = 0 on the OPEN drawer AND an OPEN desktop mega"). |
| `nav-qa/build-header-fixtures.py` | — | nav QA fixtures whose nav blocks sit INSIDE a real site header. |
| `nav-qa/build-poc-fixtures.py` | manifest+skill | create the nav-drawer variant POC fixtures on the canary. |
| `nav-qa/check-fixture-fidelity.py` | manifest | compare the nav-drawer POC content plan to the harvest. |
| `nav-qa/crawl-assert.mjs` | — | bar+dropdown+mega link AND mega content must be present in the PRE-JS HTML (what a crawler / no-JS user gets), never injected client-side. |
| `nav-qa/elementfrompoint-sweep.mjs` | manifest+script-call | occlusion sweep, carried verbatim from Spec 34 FR-S9-5 / FR-34-7. |
| `nav-qa/gate3c/parity-indus.mjs` | script-call | Parity config: the wholesale-food client's mega-menu draft against its copy on sandybrown (page 4465, header 4461). |
| `nav-qa/gate3c/parity-lamalama.mjs` | script-call | Parity config: the reference site's floating pill against its copy on sandybrown (page 4446, header 4435). |
| `nav-qa/late-css-ab.mjs` | — | WHAT IT ASSERTS |
| `nav-qa/lib/elementfrompoint-sweep-selftest.mjs` | script-call | `elementFromPoint` occlusion sweep. |
| `nav-qa/lib/openness-guard.mjs` | script-call | for every nav-qa script that measures or captures an interactive surface. |
| `nav-qa/lib/shoot-drawer-pairs-selftest.mjs` | script-call | WHY |
| `nav-qa/lib/sweep-drawer-variants-selftest.mjs` | script-call | A sweep whose assertions cannot fail reads green forever. Every control here runs one of the sweep's REAL decision functions (handed in as `targets`… |
| `nav-qa/logical-props-lint.py` | manifest | RTL-readiness lint for the SGS nav blocks |
| `nav-qa/m03-direction-probe.mjs` | — | U-13 M-03 live probe: direction-keyed restyle (fixture `direction-fade`, fantasy's cell). |
| `nav-qa/palette-contrast-sweep.mjs` | script-call | drafts (mega-menu panels and any other self-contained SGS-BEM draft). |
| `nav-qa/qa-item-markup-fixture.php` | script-call | U-6 + U-7 live-check fixture on sandybrown (wp eval-file qa-item-markup-fixture.php <case>). Idempotent. |
| `nav-qa/qa-u1-owed-fixture.php` | script-call | U-1 owed live checks on sandybrown (wp eval-file qa-u1-owed-fixture.php <case>). Idempotent. |
| `nav-qa/shoot-drawer-pairs.mjs` | script-call | WHY |
| `nav-qa/submenu-harness.php` | — | Stubbed harness for SGS_Nav_Menu_Bar_Renderer — walker AND render_items. |
| `nav-qa/sweep-drawer-variants.mjs` | script-call | WHY THIS SHAPE |
| `nav-qa/u1-owed-probe.mjs` | — | U-1 + U-2 owed live checks (Wave 3C), run against `qa-u1-owed-fixture.php`. |
| `nav-qa/u13-ink-probe.mjs` | — | U-13 live probe: section-adaptive header ink on /qa-section-ink/. |
| `nav-qa/u18-copy-probe.mjs` | — | U-18 copy-parity probe (Wave 3C Gate 3C item 4): measures a composed header copy while it is the ACTIVE header, and screenshots it closed and open at… |
| `no-inline/check-no-inline.py` | manifest+npm+script-call | Anti-regression GATE for the framework-wide inline-zero win (Spec 32 FR-32-1 / |
| `no-inline/check-stranded-guards.py` | manifest+npm | Anti-regression GATE for STRANDED inline-style guards (Spec 32). |
| `no-inline/detect.py` | manifest+script-call | No-inline detector — the worklist generator for the framework-wide inline-zero |
| `pattern-classify.py` | script-call | SGS Pattern Classifier |
| `pattern-fingerprint.py` | script-call | Compute a deterministic fingerprint for an HTML pattern + CSS bundle. |
| `pattern-register.py` | script-call | Pattern registration orchestrator — Step 6 of /sgs-clone pipeline. 2026-05-06. |
| `perf/lib/args.mjs` | manifest+script-call+skill+test-import | Command-line flags and the credentials file for the editor typing harness. |
| `perf/lib/config.mjs` | script-call+skill+test-import | Paths and constants shared by the editor typing harness (measure-editor-typing.mjs) and its lib/ modules. |
| `perf/lib/editor-session.mjs` | manifest+script-call | Browser work for the editor typing harness: opening the editor, one timed typing run, and the reads that prove the page was not saved and which… |
| `perf/lib/output.mjs` | script-call+skill | Console output for the editor typing harness: the run summary and the comparison against a baseline file. |
| `perf/lib/recorder.mjs` | script-call | /* eslint-disable no-undef */ |
| `perf/lib/stats.mjs` | manifest+script-call+skill | Statistics for the editor typing harness: median, percentile, rounding and the per-run summary. |
| `perf/measure-editor-typing.mjs` | manifest+script-call | FR-38A-29 — editor typing performance: p95 keystroke-to-paint latency and JS heap after a minute of typing on a 200-block page in the real block… |
| `perf/measure-frame-cost.mjs` | — | Q6 (generative-background engine) — what does a frame of the WebGL folded-ribbon layer actually cost? |
| `placement-reach.py` | manifest+npm+script-call | how far does THE PLACEMENT RULE actually reach? |
| `playwright-fetch.js` | script-call+skill | Usage: node playwright-fetch.js <url> Writes the fully-rendered HTML to stdout. Used by sgs-update-v2.py Stage 2 Source 4 as a fallback when urllib… |
| `probe-early-open.mjs` | — | The menu and bag drawers answer a tap whether or not the page's module scripts have arrived, and stay right when they do (includes/drawer-early.php… |
| `probes/build-noJS-autoplay-fixture.py` | — | Create (or verify) the canary page for owed-debt item 3: the no-JS autoplay/muted |
| `probes/build-smil-bypass-fixture.py` | script-call | Create the canary page carrying the REAL-PATH SMIL bypass payload for |
| `probes/extend-page-3145-video-svg.py` | script-call | Extend canary page 3145 (`[GATE - DO NOT DELETE] media atom object-fit |
| `probes/probe-smil-bypass.mjs` | script-call | (`<a><animate attributeName="href" to="javascript:...">`) was reasoned about during an earlier change's SVG-sanitiser unification and written down as… |
| `product-search-leak-check.php` | script-call | SGS Product Search — Behavioural Leak Test (FR-30-5 Named Enforcement Runner). |
| `programme-progress.py` | npm+script-call | burn-down reporter for the tier-object migration programme. |
| `prove-selftest-can-fail.py` | script-call | Prove a detector's --self-test is LOAD-BEARING, not decorative. |
| `provision-site-info-from-draft.py` | manifest+script-call+test-import | : fill a client site's Site Info from the clone pipeline's handover report. |
| `provision-site-mail.py` | script-call | : give a client site working SMTP email through FluentSMTP. |
| `publish-framework-db.py` | script-call+test-import | reseed on a private copy, publish it to the shared framework DB in a short locked step. |
| `push-theme-snapshot.py` | script-call+skill+test-import | Deploy a per-client theme.json snapshot to a WP site. |
| `qa/button-preset-parity.py` | — | : prove a change to the button preset code renders byte for byte as before. |
| `qa/check-border-roundtrip.js` | script-call | Border round-trip probe — does the FRONTEND actually paint the border the block's `borderWidth` / `borderStyle` / `borderColour` attributes describe? |
| `qa/fr30-15-alerts-live-proof.php` | — | FR-30-15 live proof: saved-item alerts and the Notify me sender, on a real site (unified-email plan phase 3 — the emails now go through the… |
| `qa/lib/collect-css-stub.php` | script-call | The per-request CSS buffer for the render harness, loaded only by `--render-block-filters`: a front-end render hands its finished CSS to… |
| `qa/lib/first-section-stub.php` | manifest+script-call | The page's first-section state for the render harness, loaded only by `--first-section`: the block being rendered sits inside the page's first… |
| `qa/lib/focus-before-after.mjs` | script-call | Before/after slider focus fixture. The real block renders the divider (with the visible handle, class `sgs-focus-proxy`) BEFORE the hidden range… |
| `qa/lib/focus-local-defects.mjs` | script-call | The `--local` fixture's regression block for defects the first live run proved. |
| `qa/lib/focus-local.mjs` | script-call | `--local` mode of probe-focus-system.mjs: a generated HTML fixture plus the focus CSS file, tabbed through in each engine. Three grounds (light… |
| `qa/lib/focus-measure.mjs` | script-call | The browser side of probe-focus-system.mjs: press Tab, read what the focused element paints, take an unfocused and a focused screenshot of its box… |
| `qa/lib/focus-probe-lib.mjs` | script-call | Pure helpers for probe-focus-system.mjs (unified keyboard focus system, plan 2026-10-17 Task 2): colour maths, the box-shadow layer reader, the… |
| `qa/lib/focus-selftest-browser.mjs` | script-call | The browser half of probe-focus-system.mjs --self-test: a small fixture that exercises the probe's own measuring rules |
| `qa/lib/focus-site.mjs` | script-call+test-import | `--site` mode of probe-focus-system.mjs: resolve a target's URL from its secrets file, load each requested page SERIALLY (parallel loads trip the… |
| `qa/lib/google-reviews-settings-stub.php` | script-call | Thin stand-in for SGS\Blocks\Google_Reviews_Settings |
| `qa/lib/host-render.php` | script-call | The render of a host block: a WooCommerce block SGS adds settings to (plugins/sgs-blocks/scripts/setting-record/host_block.py). |
| `qa/lib/live-colour-probe.php` | script-call | WP-CLI probe for check-custom-colour-survives.py --live: renders each job's block through the real render_block() on a live site and prints the… |
| `qa/lib/manifest-stub.php` | script-call | A variable product's configurator for the render harness, loaded only by `--manifest-file` (with `--product-file` naming a `"type": "variable"`… |
| `qa/lib/motion-targets-stubs.php` | script-call | Stand-ins the render harness loads only under `--motion-targets` (scripts/check-motion-part-render-paths.py is the caller): the block type registry… |
| `qa/lib/php-service/client.php` | manifest+script-call+skill+test-import | sgs_shell_exec(): shell_exec() for tests, with the offline block renders answered by one warm PHP process. |
| `qa/lib/php-service/keeper.php` | manifest+script-call | Starts the render server, prints its port, and stops it when the caller's pipe closes: the server cannot outlive the process that started it, however… |
| `qa/lib/php-service/router.php` | script-call+skill | One render inside the long-lived `php -S` process (client.php, php_render_service.py). Each request is a fresh PHP request (no state is left from the… |
| `qa/lib/php_render_service.py` | script-call | The warm PHP render process for Python callers: the same server the PHP tests use (php-service/), so a script that runs |
| `qa/lib/render-block-registrars.php` | script-call | Which plugin files register a render_block filter, for render-css-harness.php's --render-block-filters. |
| `qa/lib/render-css-harness.php` | script-call+test-import | Standalone render.php executor for CSS-effect assertions |
| `qa/lib/sgs-is-frontend-render-stub.php` | script-call | Reproduces SGS\Blocks\sgs_is_frontend_render() (class-sgs-css-registry.php) verbatim, for plugins/sgs-blocks/src/blocks/business-info/render.php. |
| `qa/lib/social-icon-measure.mjs` | script-call | Measures round social-icon links on a rendered page (a Claude Design draft or an SGS page) so two renders can be compared property by property: the… |
| `qa/lib/social-icon-targets.mjs` | script-call | The footer social-icon targets of the two Claude Design drafts (tests/fixtures/social-icon-drafts.json) and of the SGS QA page that reproduces them.… |
| `qa/lib/tag-processor-stub.php` | script-call | A minimal WP_HTML_Tag_Processor for the render harness, loaded on every render: the opening-tag walk Sgs_Motion_Loop_Delays::tag_by_class runs over… |
| `qa/lib/wc-product-stub.php` | script-call | One minimal WooCommerce product for the render harness, loaded only by `--product-file` (the motion part render-path gate… |
| `qa/lib/wp-stubs.php` | manifest+script-call+test-import | Minimal WordPress core function/class stubs for standalone render.php execution (scripts/qa/lib/render-css-harness.php). |
| `qa/lib-length-control-live.mjs` | script-call | Shared steps for the SgsLengthControl live probes: log in, open a page in the post editor, pick a block, open the inspector control by its label, and… |
| `qa/mutate-php.py` | — | : prove a PHPUnit test can fail. Apply each listed mutation, run the test, require it to go red, restore. |
| `qa/probe-focus-editor.mjs` | — | Probe: the unified keyboard focus system inside the block editor's canvas (Task 14). focus.css loads in the canvas iframe too (theme… |
| `qa/probe-focus-system.mjs` | script-call | Probe: the unified keyboard focus system, measured. |
| `qa/probe-gap-control.mjs` | — | Live probe: SgsGapControl on sgs/container Gap. In the real inspector it unlinks the gap, types a row gap and a column gap, and checks (1) the stored… |
| `qa/probe-length-control.mjs` | — | Live probe: SgsLengthControl in the inspector, the editor canvas and the published page, on both scales. |
| `qa/probe-shop-filters.mjs` | — | Live probe for the shop filter panel (theme/sgs-theme/assets/js/sgs-shop-filters.js and woocommerce.css section 8). Checks what a shopper sees, on… |
| `qa/social-icon-draft-compare.mjs` | script-call | Measures the footer social icons of two design drafts and the SGS QA rows that reproduce them, at rest, with :hover forced and with :focus-visible… |
| `qa/social-icon-local-render.mjs` | — | Renders the QA tree's social-icons rows through the real render.php files (the PHPUnit child fixture) into one static page that links the built block… |
| `regenerate-generated-files.py` | script-call+test-import | Run every generator of a committed file, in dependency order, those of one wave side by side. |
| `remove-vacuous-style-engine-guard.py` | manifest+npm | Delete the vacuous `function_exists( 'wp_style_engine_get_styles' )` guard. |
| `report-label-less-responsive-overrides.py` | manifest | lists every <ResponsiveOverride> mount that passes no `label`. |
| `row-fit-sweep.mjs` | — | row-fit-sweep — reusable Playwright width-sweep verification harness. |
| `run-gates.py` | commit-gate+manifest+npm+script-call+skill+test-import | the consolidated gate runner. |
| `run-motion-fx-generators.js` | manifest+npm+script-call+skill | motion-fx generator chain (seed-motion-fx-registry.py, generate-fx-effects-php.py, generate-fx-qualifying-blocks.py, generate-motion-presets-json.py). |
| `run-motion-gates.py` | manifest+npm | run every motion gate and print one table (Spec 38A phase M1). |
| `run-php-suite-shard.py` | manifest | : run one part of the PHPUnit suite, so the full-tier gates run its parts side by side. |
| `scan-component-adoption.js` | script-call | WHY THIS EXISTS |
| `scrim/check-scrim.py` | manifest | the viewport-scrim detector (Wave 3C U-2, family M-14). |
| `seed-48-sku-fixture-v2.php` | — | SGS 48-SKU Fixture — v2 ADDITIVE presentation-meta seeder (Spec 27 Phase 2). |
| `seed-48-sku-fixture.php` | script-call | SGS 48-SKU WooCommerce Fixture — Developer Script |
| `seed-component-adoption.py` | script-call+test-import | write the unification ADOPTION LEDGER to `components`. |
| `seed-motion-fx-registry.py` | script-call+skill | idempotent editorial seeder for the Spec 38 motion system. |
| `seed_motion_fx_data.py` | manifest+script-call+skill | the data seed-motion-fx-registry.py writes: FX_EFFECTS (one row per fx_effects effect) |
| `setting-record/accept.py` | manifest+script-call+skill+test-import | Entries accepted because the same shape is proved on another block (Bean, 2026-11-22: the certainty an entry needs). |
| `setting-record/browser/apply_verdicts.py` | — | Apply the browser pass's verdicts (browser/verdicts/<block>.json) to the committed records, without re-running the offline proof. |
| `setting-record/browser/capture_host.py` | script-call | Capture the markup WooCommerce draws for each host block (../host_block.py) from a scratch copy, for the offline record check. |
| `setting-record/browser/prove_script_parts.py` | script-call | Settle every `script-built-part` record entry in a real browser, on a local scratch WordPress site. |
| `setting-record/browser/wp_content_fixtures.php` | script-call | Scratch fixtures for the browser pass on the blocks that read the site's own content (browser/README.md): four published posts, each with a featured… |
| `setting-record/browser/wp_fixtures.php` | script-call | Scratch fixtures for the browser pass: a branded simple product (20) and a variable product whose one variation costs 10, both purchasable. |
| `setting-record/browser/wp_nav_fixtures.php` | script-call | Scratch fixtures for the browser pass on sgs/nav-bar-menu: the stand-in posts of ../fixtures/menu-post.json (the menu, its mega panel, a page) at the… |
| `setting-record/browser/wp_pages.php` | script-call | $spec = json_decode( file_get_contents( $args[0] ?? '/mnt/e/sgs-tmp/setting-record-task2/lane-c/pages.json' ), true ); $out = array(); foreach (… |
| `setting-record/browser/wp_product.php` | script-call | A plain simple product for a basket (capture_host.py): wp eval-file wp_product.php. Made once on a scratch copy, found again by its SKU; prints its… |
| `setting-record/browser/wp_template.php` | script-call+test-import | Sets the content of block templates of the active theme on a scratch copy: wp eval-file wp_template.php <file.json> where the file maps a template… |
| `setting-record/cascade.py` | script-call | A small CSS cascade: flatten stylesheets (nesting, @media, @supports, @layer, @container), match rules to elements |
| `setting-record/changed.py` | manifest+script-call+test-import | Which blocks the setting check runs on in a build gate (check.py --changed): only those a change can touch, never the |
| `setting-record/check.py` | manifest+script-call+skill | The setting-record check: run a block's real render code offline for every setting and compare what changes with the |
| `setting-record/check_dead_paint.py` | manifest | A setting the record tested as painting nothing, that the route cannot place from the database either, and that could paint. |
| `setting-record/computed.py` | manifest+script-call | Compute a property's value on an element of a rendered page, offline: the cascade (cascade.py), inheritance, var() |
| `setting-record/diff.py` | hook+manifest+script-call+test-import | What one setting changes: a plain render and a changed render of the same block compared, as placements. |
| `setting-record/host_block.py` | script-call | Host blocks: the WooCommerce blocks SGS adds settings to (Spec 48 FR-48-119). |
| `setting-record/included-files.php` | script-call | Loaded before the offline runner (php -d auto_prepend_file=...) by the setting check's renderer (render.py::Renderer): when the render ends it writes… |
| `setting-record/instances.py` | manifest+script-call | The renders an offline block check needs to see what every setting of one block changes. |
| `setting-record/leaf_values.py` | script-call | Test values for the settings `instances.py` cannot value from a type and a name alone, read from the block's own code. |
| `setting-record/loaded.py` | manifest+script-call+skill | Which files of src/shared a block's front end loads: what its browser verdicts depend on beyond its own folder. |
| `setting-record/proof.py` | manifest+script-call | Prove each placement the run found with the cascade, and decide its kind. |
| `setting-record/removals.py` | script-call | The guard against a regeneration that silently drops placements (R248, 2026-12-16). |
| `setting-record/render.py` | manifest+script-call+skill+test-import | Render a block offline through the plugin's own runner (scripts/qa/lib/render-css-harness.php), with a cache. |
| `setting-record/scriptsets.py` | script-call | What a front-end script sets on the page after the server render: the classes and attributes only a browser shows. |
| `setting-record/seed_fixtures.py` | manifest+script-call | Give every block a fixture in fixtures.json from the curated source that exists, never by hand per block. |
| `setting-record/selftest.py` | script-call | Prove the setting-record check can fail: plant four faults, one per scratch copy of the plugin, and see the check name each. |
| `setting-record/service-harness.php` | script-call | The offline runner inside the warm PHP render process (render.py::warm_render), which takes no `-d` settings: loads the included-files hook the… |
| `setting-record/shipped-css.js` | script-call | The CSS a block's stylesheet ships as: the source text with the build's own postbuild rewrites applied, in the order package.json's `postbuild` runs… |
| `setting-record/split_fixtures.py` | manifest+npm | Each fixtures.json entry holds the plain block in `attributes` (what a new node renders, plus the stand-ins it needs to |
| `setting-record/stamp.py` | manifest+script-call+test-import | What a block's record was checked against, and which blocks a change touches. |
| `setting-record/summarise.py` | script-call+skill | The library report: every block's check report (<block>.check.json, written by check.py --out DIR) read into one |
| `setting-record/theme.py` | hook+manifest+script-call+skill+test-import | The CSS a page carries from the framework theme before any block sheet, and the page frame's measurements. |
| `setting-record/vocab.py` | script-call+test-import | The vocabulary rules that decide when two descriptions of a block name the same thing, kept apart from the |
| `sgs-update-v2.py` | manifest+script-call+skill+test-import | 14-stage holistic refresh of the SGS framework knowledge base. |
| `shadow-fallback/run.js` | manifest+npm+script-call+skill+test-import | Forced-colours shadow fallback for static stylesheets: census, fix and gate in one script. |
| `shadow-fallback/transform.js` | manifest+script-call+skill+test-import | Forced-colours shadow fallback for STATIC stylesheets (Wave 3C U-1 commit 4f-1). |
| `shadow-lift/fixtures.js` | manifest+script-call+test-import | Self-test fixtures for scripts/shadow-lift — one CSS input + an assertion function per case. run.js's `--self-test` drives these; kept in their own… |
| `shadow-lift/run.js` | manifest+npm+script-call+skill+test-import | Shadow lift on hover for static stylesheets: census, fix and gate in one script, mirroring scripts/shadow-fallback/run.js's shape (design H4… |
| `shadow-lift/transform.js` | manifest+script-call+skill+test-import | Shadow lift on hover for STATIC stylesheets (design H4, stylesheet part). |
| `shared_utils.py` | script-call+skill | Shared, zero-dependency utilities for the SGS clone scripts. |
| `ship.py` | manifest+script-call+test-import | one command from a committed tree to a deployed, published, pushed release. |
| `shop-settings-readers.py` | manifest | Detector and fixer: every theme reader of a shop setting the owner block carries reads the block's value first. |
| `site-look/capture_host_css.py` | script-call | Capture the stylesheets WooCommerce loads for each host block (../setting-record/host_block.py), for the site look. |
| `site-look/look_inputs.py` | script-call | Which files of the plugin one block's site look is drawn from, and whether a kept look still matches them. |
| `site-look/site_look.py` | manifest+script-call | The site look: what each SGS block looks like by default on one site, worked out offline from the block's code and the |
| `site_info_intake.py` | script-call+test-import | : the confirmed Site Info proposal from intake as provision-site-info-from-draft.py entries. |
| `snapshot_focus_tokens.py` | script-call+test-import | : the keyboard-focus tokens every client snapshot carries (focus plan section 2.3, owner decision Q1-B). |
| `snapshot_inline_format_tokens.py` | script-call | : the highlight and inline-photo tokens every client snapshot carries (Spec 02 FR-2-4, FR-2-5). |
| `snapshot_layout_tokens.py` | script-call | : the per-tier layout tokens every client snapshot must carry (Spec 32 FR-32-15). |
| `snapshot_motion_tokens.py` | script-call | : the motion tokens every client snapshot must carry (Spec 38A section 7, FR-38A-14, FR-38A-15). |
| `snapshot_palette_roster.py` | script-call | : the palette roster rule every client snapshot must satisfy (Spec 32 FR-32-14). |
| `snapshot_scrollbar_tokens.py` | script-call | : the scrollbar tokens every client snapshot carries (Spec 32 FR-32-26). |
| `snapshot_selection_tokens.py` | script-call | : the optional text-selection tokens a client snapshot may carry (Spec 32 FR-32-26a). |
| `snapshot_token_roster.py` | script-call | : the picker-scale rule every client snapshot must satisfy (Spec 32 FR-32-29). |
| `stage-c/stage_c.py` | manifest+script-call | Stage C detector: where a page's per-instance CSS comes from, and whether a change kept the cascade. |
| `stage-c/survey-probe.php` | script-call | Stage C survey probe (must-use plugin, local mirrors only; never deployed). |
| `stage8-audit.js` | npm+script-call | ONE Lighthouse run. ⚠ **header disputes this — it IS wired** |
| `survey-border-control-migration.py` | manifest+npm+script-call | Classify every block's border UI against the SgsBorderControl target shape. |
| `survey-colour-row-hover.py` | manifest | Colour-row hover survey: every textRow / fillRow call that gives only a resting colour for an element that has a hover or focus state. |
| `survey-length-control-scale.py` | manifest+npm+script-call | Classify every <SgsLengthControl> mount by the scale its ROLE needs ("spacing" or "font-size"). |
| `survey-link-underline-family.js` | manifest | link-underline setting set, wires it into its inspector and its canvas preview, and is registered (Spec 32 FR-32-24). |
| `survey-rich-text-formats.js` | manifest | render that prints one sanitises it without inline style (Spec 02 FR-2-4, FR-2-5). |
| `survey-spacing-defaults.py` | manifest | census of the Spacing control's untouched sides. |
| `survey-typography-opt-in-props.js` | manifest | in step: every place that passes `showTextWrap` to `<TypographyControls>` also states `showTextStroke` (hollow outlined lettering, Spec 32 FR-32-23). |
| `surveys/census-tier-siblings.sh` | — | Re-runnable census of per-device tier-sibling attribute instances |
| `surveys/check-control-parity-live.js` | — | property, against a native control on the same page. |
| `surveys/compare-reach-depth.py` | manifest+script-call | Does resolution DEPTH change the answer? Measure, do not assume. |
| `surveys/extract-native-contracts.py` | manifest | Extract the REQUIRED props (and the __next* opt-ins) from Gutenberg's own |
| `surveys/fetch-native-control-contracts.sh` | script-call | Fetch the CANONICAL prop contract for each WordPress core control primitive straight from the Gutenberg source, so a golden describes the real… |
| `surveys/lib/primitive-alias-imports.js` | script-call | PROBLEM THIS EXISTS FOR |
| `surveys/survey-background-colour-support.py` | manifest+npm+script-call | Track A completion audit — native colour/gradient background support. |
| `surveys/survey-box-controls.py` | npm | "--survey" census of the BOX (4-side) and BORDER |
| `surveys/survey-colour-controls.py` | npm+script-call | Phase 0.0 "--survey" census of the COLOUR property |
| `surveys/survey-colour-coverage.py` | npm | census of which PAINTED colours across sgs/ blocks ⚠ **header disputes this — it IS wired** |
| `surveys/survey-control-gaps.py` | npm | the SHOULD-BE census: a control weaker than its value. |
| `surveys/survey-control-mounts.py` | manifest+npm+script-call | Re-measure every control-population figure Spec 35 Part O asserts. |
| `surveys/survey-control-parity.py` | manifest+npm+script-call | do SGS inspector controls look like NATIVE WordPress? |
| `surveys/survey-dead-css.py` | manifest+npm | the DEAD-CSS census: a selector whose precondition the |
| `surveys/survey-enum-control-shape.py` | script-call | Every declared block.json enum, its option count, and the control shape rendering it. |
| `surveys/survey-experimental-imports.js` | manifest+npm+script-call | ONE DETECTOR, THREE MODES (Bean-locked): |
| `surveys/survey-golden-conformance.js` | manifest+npm+script-call | WHAT THIS IS FOR. `golden-controls.json` states what shape a control must have. Rule 31 enforces the colour contract and reports 409 findings.… |
| `surveys/survey-inspector-surface.js` | manifest+npm | inspector surface across all 83 sgs/ blocks. |
| `surveys/survey-length-controls.py` | npm+script-call | Phase 0.0 "--survey" census of the LENGTH property |
| `surveys/survey-native-supports.py` | npm+script-call | Phase 2.2 census — native WordPress `supports` capability routing. |
| `surveys/survey-responsive-shape.py` | npm+script-call | the responsive STORAGE-SHAPE census. |
| `surveys/survey-typography-controls.py` | manifest+npm | Phase 0.0 "--survey" census of the TYPOGRAPHY |
| `sweep-builtin-button-attrs.php` | manifest+script-call | WP-CLI sweep: the built-in button migration's rename and reshape of saved content. |
| `sweep-cart-trigger-attrs.php` | script-call | WP-CLI sweep: the basket trigger's shared settings (one radius, size and padding for the icon button and the text pill). |
| `sweep-spacing-attrs.php` | script-call | WP-CLI sweep: the spacing migration's move of saved flat padding and margin into the owned attributes. |
| `sync-block-composition.py` | manifest+npm+script-call | every sgs/* block has a row in scripts/data/block-composition.json. |
| `sync-business-info.py` | script-call+skill+test-import | Tier-1 business-data extractor + pusher (Spec 33 FR-33-14). |
| `sync-container-wrapping-blocks.py` | script-call+test-import | Detects every SGS block that is container-bearing (wraps children via InnerBlocks, |
| `sync-snapshot-shadow-presets.py` | manifest | Every client theme snapshot carries the framework's shadow presets, shadow colour and hover map. |
| `test-hover-state-guard.php` | manifest+test-import | Gate: the touch-safe hover emitter emits the shape it claims to. |
| `theme-extractor/button_components.py` | script-call | a draft's button component and the presets it names (Spec 48A FR-48A-17). |
| `theme-extractor/colour.py` | manifest+script-call+skill+test-import | colour parsing + CIEDE2000 dedup for the Spec 33 extractor. |
| `theme-extractor/confirmed_palette.py` | script-call+skill | apply Bean's confirmed palette roles to the snapshot (Spec 48 FR-33-2). |
| `theme-extractor/declared_layout.py` | script-call | Spec 33 declared layout and shape: the README's content width and corner radius as theme settings. |
| `theme-extractor/declared_reconcile.py` | script-call | Spec 33 declared design checked against the RENDERED page (FR-33-1: computed wins). |
| `theme-extractor/declared_sources.py` | script-call+test-import | Spec 33 declared-source readers: the design system a draft states outright. |
| `theme-extractor/declared_tokens.py` | script-call | the typography, layout and focus values an export's ``tokens/*.css`` declares (FR-33-1). |
| `theme-extractor/derive.py` | script-call | Pass B: PROVISIONAL palette derivation for drafts that declare NO :root tokens (FR-33-5). |
| `theme-extractor/entry_buttons.py` | script-call | button facts gathered across every entry draft of a Spec 48A export (FR-33-1). |
| `theme-extractor/extract.py` | manifest+script-call+skill+test-import | the Spec 33 draft global-styles extractor (CLI orchestrator). |
| `theme-extractor/font-usage.js` | script-call | FONT_USAGE_SRC is serialised into the browser context by measure.js, so it must not close over anything in Node scope. |
| `theme-extractor/font_weights.py` | script-call | weight evidence for the Google fonts the extractor self-hosts (Spec 33). |
| `theme-extractor/hand_values.py` | script-call | The two parts of a client's saved stylesheet, sites/<client>/theme-snapshot.json: the extractor's answer, and the |
| `theme-extractor/heading_weight.py` | script-call | Heading font weight from measurement (Spec 33, declared-design path only). |
| `theme-extractor/layout-census.js` | script-call | LAYOUT_CENSUS_SRC is serialised into the browser context by measure.js, so it must not close over anything in Node scope. measure.js runs it once per… |
| `theme-extractor/measure-node.js` | manifest+script-call | state reads, the component probe). The *_SRC functions run in the browser: they are serialised into the page and therefore must not close over… |
| `theme-extractor/measure.js` | script-call | THE IRON LAW (Spec 33 FR-33-1/33-3): the value the extractor ships is always the COMPUTED value on a really-rendered node — never a raw source… |
| `theme-extractor/merge.py` | script-call+skill | lay a generated snapshot over the client's existing one (FR-33-11, non-destructive). |
| `theme-extractor/motion_tokens.py` | script-call+skill | the draft's easing curves and hover movement timing (FR-33-1). |
| `theme-extractor/palette.py` | manifest+script-call+skill+test-import | build the theme colour palette from draft tokens (Spec 33 FR-33-1/2/9). |
| `theme-extractor/palette_refs.py` | script-call | Spec 33: route palette colours into buttons and the page base. |
| `theme-extractor/palette_vocab.py` | script-call | Spec 33 declared-design vocabulary: every role word and threshold as DATA, in one place. |
| `theme-extractor/patch_merge.py` | script-call | lay a Fill snapshot patch over an extracted snapshot (FR-33-1). |
| `theme-extractor/presets.py` | manifest+script-call | button presets, layout, and font families for the Spec 33 extractor. |
| `theme-extractor/reveal_tokens.py` | script-call | the draft's scroll reveal as site tokens (Spec 38A FR-38A-61). |
| `theme-extractor/role_defaults.py` | script-call | Role defaults: a framework slug the draft gives no colour follows the client's own colours (Spec 48 FR-33-2). |
| `theme-extractor/role_readings.py` | script-call | : read the roles no alias or confirmed mark names from what the draft paints in that role's job (Spec 32 FR-32-28). |
| `theme-extractor/roles.py` | manifest+script-call+skill+test-import | colour ROLE inference by usage-context (Spec 33 FR-33-2). |
| `theme-extractor/schema_validate.py` | script-call | theme.json v3 structural validation (Spec 33 FR-33-7). |
| `theme-extractor/shade_palette.py` | manifest+script-call | : a cloned client's palette is its draft's own shades; the framework roles are hidden pointers (Spec 32 FR-32-28). |
| `theme-extractor/site_palette.py` | script-call | Spec 33 declared-design overlay: a per-site palette built from what a draft DECLARES. |
| `theme-extractor/token_extras.py` | script-call | : four draft token groups the other passes leave out of a snapshot (Spec 32 FR-32-18, FR-32-26a). |
| `theme-extractor/token_families.py` | script-call | : tokens are defaults, presets are the picker scale (Spec 32 FR-32-29). |
| `theme-extractor/token_files.py` | script-call | the export's own ``tokens/*.css`` as the declared colour source (FR-33-1, FR-33-9). |
| `theme-extractor/token_map.py` | script-call+test-import | declared-CSS parsing for the Spec 33 extractor (tinycss2, not regex). |
| `theme-extractor/typography.py` | manifest+script-call+skill+test-import | base + heading typography from COMPUTED nodes (Spec 33 FR-33-3, the drift-killer). |
| `theme-extractor/usage_census.py` | script-call | Colour usage census for a draft's HTML and JavaScript. |
| `theme-extractor/usage_js.py` | script-call | Quote-aware bracket structure of a draft's script, for the colour census' JS-bound scan. |
| `theme-extractor/usage_roles.py` | script-call | Spec 33 usage-proposed fallback roles: neutral palette slots a README's wording did not fill. |
| `theme-extractor/used_fonts.py` | script-call | FR-33-18: every font family a draft LOADS and actually RENDERS becomes a |
| `theme-extractor/used_layout.py` | script-call | FR-33-19: the site's content width and wide width, read from the draft's RENDERED layout. |
| `theme-extractor/variant_sets.py` | script-call | Spec 33 script variant sets: switchable brand colour sets a draft holds in its own script. |
| `theme-extractor/verify_against_draft.py` | script-call | compare a theme snapshot with the design its export declares (FR-33-1 gate). |
| `tls_urlopen.py` | script-call | open an HTTPS request against a live SGS site with a trust-store fallback. |
| `validate-motion-presets.mjs` | manifest+script-call+skill+test-import | Each preset is wrapped in the smallest sgsMotion document that carries it (the layer its panel and effect name, on the root target) and run through… |
| `value-matcher/inheritance.py` | test-import | Default-inheritance lookup module. |
| `value-matcher/match.py` | manifest+script-call+skill+test-import | Token value-matcher for the SGS Deterministic Draft-to-SGS Converter pipeline. |
| `variant-value-extractor/extract-variation-values.js` | script-call | each variation's `attributes` object as PLAIN JSON to stdout. |
| `verify-reseed-identity.py` | script-call | proves a faster reseed produces exactly what the old one did. |
| `visual-report-sha.py` | script-call | Content hash binding a visual-diff report to the change it actually describes. |
| `what-paints.py` | hook+script-call | which settings can paint a CSS property on a part of a block, from the framework database. |
| `wiring-fingerprint/editor_facts.js` | script-call | Editor-side facts for the wiring-fingerprint gate (read-only). |
| `wiring-fingerprint/editor_facts_resolve.js` | script-call | Module resolution for editor_facts.js: parsing (cached), each file's exports, relative import specifiers, barrel re-exports followed to the declaring… |
| `wiring-fingerprint/kit_wiring.py` | script-call | The kit attributes each block really wires, for detectors that read attribute names literally. |
| `wiring-fingerprint/media_system_facts.mjs` | script-call | The media system's wiring facts for check-wiring-fingerprint.py (Spec 49 §8, §9.3). |
| `wiring-fingerprint/wf_acceptance.py` | — | Acceptance measurements for the wiring-fingerprint gate (Task 2 of |
| `wiring-fingerprint/wf_baseline.py` | script-call | Ratchet baseline (Bean's decision D2, 2026-10-04): the gate blocks NEW gaps |
| `wiring-fingerprint/wf_bugs.py` | script-call | Bug-class rules and the selector-shaped links. |
| `wiring-fingerprint/wf_button_kit.py` | script-call | The built-in button kit and the carousel dots kit as sources of wiring links (blind spot: a kit builds its attribute names from a prefix). |
| `wiring-fingerprint/wf_channel.py` | script-call | Front-end value flow (links L4 and L5, and the tokens L6/L7/C1/B3 read). |
| `wiring-fingerprint/wf_cli.py` | script-call | Command line for check-wiring-fingerprint.py. |
| `wiring-fingerprint/wf_css.py` | script-call+test-import | CSS consumer index (link L6 and the editor.css shadowing rule S1). |
| `wiring-fingerprint/wf_editor.py` | script-call+test-import | Editor model: links L2 (control) and L3 (editor canvas) from the collected |
| `wiring-fingerprint/wf_extensions.py` | script-call | Extension attributes from the roster (`src/blocks/extensions/extension-roster.json`, |
| `wiring-fingerprint/wf_frontend.py` | script-call | Front-end model per block: the PHP texts a block's render reaches, the |
| `wiring-fingerprint/wf_inputs.py` | script-call | Gate inputs: the framework DB (read-only), block.json files, the extension |
| `wiring-fingerprint/wf_links.py` | script-call | The wiring links one painting attribute must show (a finding is |
| `wiring-fingerprint/wf_media.py` | manifest+script-call | Media-atom read sites (blind spot: media atoms build their attribute keys). |
| `wiring-fingerprint/wf_media_system.py` | script-call | The shared media system as a source of wiring links (Spec 49 §8, §9.3). |
| `wiring-fingerprint/wf_paint.py` | script-call | Population: does an attribute paint, and through which category? |
| `wiring-fingerprint/wf_pass.py` | script-call | The front-end pass: for every block, the PHP texts its render reaches, the |
| `wiring-fingerprint/wf_paths.py` | script-call | Path resolution for the wiring-fingerprint gate. |
| `wiring-fingerprint/wf_php.py` | script-call+test-import | PHP source model: comment stripping, statement bounds, literal and variable |
| `wiring-fingerprint/wf_resolve.py` | manifest+script-call+test-import | Each attribute's final channel and paint category, as the scan uses them. |
| `wiring-fingerprint/wf_returns.py` | script-call | Keyed call returns (used by wf_channel.ChannelAnalyser.flow). |
| `wiring-fingerprint/wf_scan.py` | script-call | The scan: every SGS block attribute (DB `source='sgs'`) through the paint |
| `wiring-fingerprint/wf_table.py` | script-call | The names the Cart and Checkout look table builds (`includes/woocommerce/commerce-look/selectors.json`). |
| `wiring-fingerprint/wf_tokens.py` | manifest+script-call | Channel tokens: what one PHP statement emits. |
| `wp_slug.py` | manifest+script-call | : WordPress's own naming of a preset slug (`_wp_to_kebab_case`), ported for the pipeline and its gates. |

#### `scripts/` — 1347 scripts

| Script | Wired | Purpose (its own words) |
|---|---|---|
| `causes.py` | commit-gate+hook+manifest+script-call+settings | The cause record: the questions every fault is asked, the check that each has an answer, and the gate that lets fix work start. |
| `check-draft-loads.py` | manifest | A draft is loaded through the check that it came up: refuses a new page load in draft-reading code that skips it. |
| `check-first-paint.mjs` | manifest+script-call | First-paint gate against a LIVE site (F-lite). |
| `check-image-sizes.mjs` | manifest+script-call | Image-sizes gate: does every photo the framework draws ask the browser for a file the right width? node scripts/check-image-sizes.mjs --site <name>… |
| `check-login-click-timeout.py` | manifest | Every click on WordPress's Log In button names its own timeout: refuses a `click( '#wp-submit' )` that leaves Playwright's 30 s default. |
| `check-md-wrap.py` | commit-gate+script-call+skill | No hard-wrapped Markdown: every paragraph, list item and blockquote paragraph is one unbroken line. |
| `check-no-client-names.py` | manifest+script-call+skill | : keep client names and reference-site names out of the framework. |
| `check-page-weight.mjs` | manifest+script-call | Page-weight gate against a LIVE site. |
| `check-route-test-deletions.py` | commit-gate | Refuse a commit that deletes cloning-route tests without a stated reason. |
| `check-rule-labels.py` | manifest | : the framework principles are cited as FP-<n>, never by an archived spec's number. |
| `check-secrets-lookup.py` | manifest+script-call | A site's secrets file and key come from its calibration-targets entry, never from its name: refuses a secrets path or key built from a site name. |
| `check-shop.mjs` | script-call | Can a shopper still buy? A real browser at phone size adds a real product with the page's own button, opens the basket (the line is there and its… |
| `check-spec-id-landing.py` | manifest | Prove every ID the Spec 32 and Spec 47 section ledgers carry lands in a live spec. |
| `computed-route/after-clone.mjs` | manifest+script-call | The check after a clone: every visible difference between the finished clone and its draft, each once, on the thing whose own value is wrong; which… |
| `computed-route/answer-sheet.mjs` | script-call+skill | Answer-sheet scorer (Spec 48 route-accuracy R1). |
| `computed-route/apply-options.mjs` | manifest+script-call | The applier's site-option step: values that live in site options, not block settings, read from the draft and written on the local mirror. Today: the… |
| `computed-route/apply.mjs` | manifest+script-call+test-import | The applier: sets existing block settings on an already-built client site from the draft, on the local mirror. It reads each paired block's draft and… |
| `computed-route/backlog-recheck.mjs` | manifest+script-call+skill | Framework backlog re-check (Spec 48 FR-48-68): after a framework change, re-runs G3 to G6 (lib/gate-chain.mjs) for every open row of… |
| `computed-route/build-compare.mjs` | manifest+script-call+skill | The sgs-blocks build check before a mirror is pushed to its test site (scripts/local-wp/push-to-remote.sh runs it). |
| `computed-route/build-foundation.mjs` | manifest+script-call | The foundation command: a site's foundation (tokens, media, menus, business details, then the header, footer and nav drawer) built from a client's… |
| `computed-route/capabilities.mjs` | manifest+script-call+skill | The capability inventory and the clone coverage gate (clone coverage plan Phase 1). |
| `computed-route/census-all.mjs` | manifest+script-call | The mechanism census across every surface and client: groups each surface's newest walker report and Fill run by mechanism signature (block family… |
| `computed-route/census-drops.mjs` | — | Writes the conservation drops of Fill runs as a markdown report (the list Track R works from). |
| `computed-route/census-reads.mjs` | script-call | Saves the read set of an existing Fill run: the draft read again with the surface's skeleton and draft, written beside the run as reads.json (the… |
| `computed-route/census.mjs` | manifest+script-call | Fill census: classifies every UNMAPPED and already-held row of a Fill run into a named cause, then checks conservation. |
| `computed-route/check-approved.mjs` | script-call+skill | The skeleton standing rules measured against the client's approved review outcomes (Spec 48 FR-48-6): node scripts/computed-route/check-approved.mjs… |
| `computed-route/check-refs.mjs` | — | Checks that every draft link of a skeleton names exactly one draft element (Spec 48 §3.4, R-47-4). |
| `computed-route/clone-surface.mjs` | manifest+script-call | The surface command: one or more surfaces of a client cloned onto a site through every stage, passing only when every stage ran. |
| `computed-route/confirm-canvas.mjs` | manifest+script-call | Live confirmation of lib/triage.mjs::canvasSettable's claims, BY FAMILY, read-only. |
| `computed-route/content-coverage.mjs` | manifest+script-call | The content coverage check: every content setting of an SGS block has a way a re-clone fills it from the draft, or a named gap row… |
| `computed-route/content-sync.mjs` | manifest | Copies a client's built surfaces from its local mirror to the test site it mirrors (lib/content-sync.mjs): node… |
| `computed-route/custom-css-log.mjs` | manifest+script-call | The per-draft Custom CSS log (Spec 48 FR-48-109, ruling F): merges every surface's latest Fill report's Custom CSS rules and refusals into… |
| `computed-route/data/runtimes/14ab1225237e.support.js` | manifest | @license React react.production.min.js |
| `computed-route/data/runtimes/8fe7df74405f.support.js` | manifest | GENERATED from dc-runtime/src/*.ts — do not edit. Rebuild with `cd dc-runtime && bun run build`. |
| `computed-route/data/runtimes/c60c49083997.support.js` | manifest | GENERATED from dc-runtime/src/*.ts — do not edit. Rebuild with `cd dc-runtime && bun run build`. |
| `computed-route/fill.mjs` | manifest+script-call+skill+test-import | Fill (FR-47-4): from a skeleton tree (which blocks, nested how, with the draft's words, each node naming the draft element it copies) to a tree… |
| `computed-route/form-submit-check.mjs` | manifest+script-call+skill | The live form submission check (Spec 48 FR-48-57, FR-48-83 §10.1). |
| `computed-route/framework-backlog.mjs` | manifest+script-call+skill | Framework backlog merge (Spec 48 FR-48-68): merges the F-class rows of every client's sites/<client>/build/qa/gaps.json, and the residual Custom CSS… |
| `computed-route/freeze.mjs` | manifest+script-call+skill | The cross-client guard for the skeleton rules (handoff readers plan, "The cross-client guard"): node scripts/computed-route/freeze.mjs snapshot… |
| `computed-route/gate-chain.mjs` | manifest+script-call+skill | Gate chain command (Spec 48 FR-48-64, FR-48-66): runs G0 to G7 (lib/gate-chain.mjs) on every distinct open issue of a Solve report, prints each row's… |
| `computed-route/handoff-check.mjs` | script-call+skill | The Claude Design handoff folder check (Spec 48A, FR-48A-2 to FR-48A-8 and FR-48A-10). |
| `computed-route/handoff-repackage.mjs` | skill | Brings a Claude Design export made before MANIFEST.json existed (one carrying MANIFEST.md) to the Spec 48A format without changing a byte the export… |
| `computed-route/head-check.mjs` | manifest+script-call+skill | The draft head check (Spec 48 FR-48-84): reads every entry draft's head through the census and checks it against the client's theme snapshot (fonts… |
| `computed-route/intake.mjs` | hook+manifest+script-call+skill | Stage 1 of a client build (Spec 48 FR-48-17): intake, closed by the review (Bean's marks are optional: --go-through). |
| `computed-route/ledger.mjs` | manifest+script-call | Divergence ledger command (FR-47-5). |
| `computed-route/lib/act-checks.mjs` | manifest+script-call | What a comparison of styles at rest cannot see, read draft against clone by doing it (tools/act-check.mjs, run beside the group sweep): stays  : a… |
| `computed-route/lib/after-clone-act.mjs` | manifest+script-call | The states a visitor makes on a page, made on the draft and the clone alike: scrolling, pressing, pointing, typing. Each returns the views it read, {… |
| `computed-route/lib/after-clone-agreed.mjs` | manifest+script-call | The differences agreed with the owner and the known false readings that the pipeline itself has no use for, each tied to the thing it is about. |
| `computed-route/lib/after-clone-browsers.mjs` | manifest+script-call | The browsers a run opens its pages in, and what happens when one stops answering. A machine that runs out of memory can lose the process that draws a… |
| `computed-route/lib/after-clone-count.mjs` | manifest+script-call | A second count of what one side shows, by code that shares nothing with the reader (`readVisitor`): the page's own text and elements are walked here… |
| `computed-route/lib/after-clone-fit.mjs` | manifest+script-call | Whether a saved view can be judged at all. A side that read nothing, or far fewer things than the other side or than the same view of the last run… |
| `computed-route/lib/after-clone-gaps.mjs` | manifest+script-call | What the rules of the check leave out of the views they judge, gathered page by page, so that a person is told of every thing by its name, page and… |
| `computed-route/lib/after-clone-health.mjs` | manifest+script-call | Which stages of a clone run crashed, were refused or never ran: read from the run's own records, apart from any difference on the page. |
| `computed-route/lib/after-clone-judge.mjs` | manifest+script-call | Turns the views the check after a clone read (after-clone-surface.mjs) into its list: one row per fault, on the thing whose own value is wrong, with… |
| `computed-route/lib/after-clone-list.mjs` | manifest+script-call | The list a person works through: one row for each thing that looks wrong, holding every value of it that differs. `faults` stays the full record, one… |
| `computed-route/lib/after-clone-looks.mjs` | manifest+script-call | What a picture or an icon looks like, as a small drawing two pages can be compared by: the clone keeps a picture under another file name and size… |
| `computed-route/lib/after-clone-motion.mjs` | manifest+script-call | What moves on a page while a visitor scrolls it, read the same way on the draft and on the clone, and how the two are held against each other. What… |
| `computed-route/lib/after-clone-own.mjs` | manifest+script-call | The own-value rule of the check after a clone: two full readings of one page in one state (parity/lib/visitor-read.mjs with `full`) become the faults… |
| `computed-route/lib/after-clone-reach.mjs` | manifest+script-call | What the check did not read, said in full: what was left unpressed and why, what is read at one width only, and the states the walker can set in the… |
| `computed-route/lib/after-clone-read.mjs` | manifest+script-call | Opens a page of the draft and the same page of the clone in one state, and reads both as a visitor sees them (parity/lib/visitor-read.mjs). |
| `computed-route/lib/after-clone-register.mjs` | manifest+script-call | Says, for every item of the open register and every fault of the approved cause lists that names this site, whether the clone just read still shows… |
| `computed-route/lib/after-clone-room.mjs` | manifest+script-call | The empty room at the foot and the top of a box, measured on each side straight from what is drawn in it: the box's edge less the edge of the lowest… |
| `computed-route/lib/after-clone-scene.mjs` | manifest+script-call | Whether both sides show the same thing after a press. A press that leads the two to other pages, or that leaves other things on show, makes every row… |
| `computed-route/lib/after-clone-site.mjs` | manifest+script-call | What the check after a clone needs of a site before a page is opened: its surfaces with their walker configurations, one draft server per draft page… |
| `computed-route/lib/after-clone-stage.mjs` | manifest+script-call | The check after a clone, the stage of a site run before its site check (after-clone.mjs), run as its own process so that nothing it does can end the… |
| `computed-route/lib/after-clone-surface.mjs` | manifest+script-call | Reads one surface of the clone beside its draft, in every state that applies: the jobs of a surface, and what one job does. A job opens the page once… |
| `computed-route/lib/after-clone-ties.mjs` | script-call | Ties a register item or a listed fault to the things on the page it is about, from what is already on record: the ledger rows the register map holds… |
| `computed-route/lib/after-clone-walk.mjs` | manifest+script-call | Joins the walk's computed values (parity/draft-live-walk.mjs, one report per surface) to what a visitor sees. A value that differs on a thing the… |
| `computed-route/lib/after-clone-worse.mjs` | manifest+script-call | What got worse since another result of the check after a clone, over every page, width and state both of them read. Both are judged by the same rules… |
| `computed-route/lib/answer-sheet.mjs` | script-call+skill | The answer sheet (Spec 48 route-accuracy R1): a frozen set of hand-labelled rows every route change is scored on. |
| `computed-route/lib/apply-card-group.mjs` | script-call | Applier: card hover groups. A card the draft hovers as one changes its children with it (heading and text turn gold, an icon grows and tilts, a row's… |
| `computed-route/lib/apply-chrome-aside.mjs` | manifest+script-call | Chrome rule: the drawer's feature card (the mega panel's aside) is one link with a hover shadow in the draft. The card's address is read from the… |
| `computed-route/lib/apply-chrome-cards.mjs` | manifest+script-call | Chrome rules: hover on the parts a block draws itself, read from the draft's records on the elements inside the block's own span |
| `computed-route/lib/apply-chrome-chips.mjs` | manifest+script-call | Applier rule: a post grid's filter chips show in the draft's order. The block prints its own "All" chip, then the taxonomy's terms by name, so a… |
| `computed-route/lib/apply-chrome-closeicon.mjs` | manifest+script-call | The nav drawer's close glyph size (closeIconSize): the draft draws the cross as two rotated bars of a set length; the live glyph is the svg saved in… |
| `computed-route/lib/apply-chrome-data.mjs` | manifest+script-call | Client data the chrome, drawer and motion families read: `sites/<client>/build/skeleton/*.inventory.json`, the draft's elements with their boxes at… |
| `computed-route/lib/apply-chrome-drawer-grid.mjs` | manifest+script-call | Chrome rule: the drawer copy of a mega panel's repeated grid and its link button. The drawer reuses each mega panel's post, so a grid of tiles or… |
| `computed-route/lib/apply-chrome-drawer-look.mjs` | manifest+script-call | Chrome rule: the drawer copy of a mega panel. The drawer reuses each mega panel's post inside its accordion row, and the draft draws that row's panel… |
| `computed-route/lib/apply-chrome-drawer-row.mjs` | manifest+script-call | The nav drawer's top row inside the padding of the draft's drawer root. The draft draws its drawer as one padded panel whose first child is the row… |
| `computed-route/lib/apply-chrome-drawer-tiers.mjs` | manifest+script-call | Chrome rule: the tablet and mobile tiers of the blocks inside a mega panel. The drawer reuses each mega panel's post inside its accordion row, and… |
| `computed-route/lib/apply-chrome-ground.mjs` | script-call | Chrome rule: a hover ground the draft does not have. When the draft element's background is the same hovered as at rest and the live block holds a… |
| `computed-route/lib/apply-chrome-heading.mjs` | script-call | Chrome rule: the level a heading block renders (sgs/heading `level`, default h2, no value for "not a heading"). The draft's paired element names its… |
| `computed-route/lib/apply-chrome-hover.mjs` | manifest+script-call | Chrome rules, hover looks the draft's records state: the drawer's row shift and caret glow (sgs/nav-drawer-menu), the drawer panel's text shift, card… |
| `computed-route/lib/apply-chrome-iconcolour.mjs` | script-call | Chrome rule: an icon block's colour on hover (sgs/icon). A draft icon that takes its colour from a hover on itself or on its card (a parent-driven… |
| `computed-route/lib/apply-chrome-icons.mjs` | script-call | Chrome rule: the hover ground of icons a block draws as child blocks (a row of social icons inside the drawer). The skeleton names the row but not… |
| `computed-route/lib/apply-chrome-logo.mjs` | manifest+script-call | Chrome rules, logo: the animated SVG logo. Its part animation is read from the draft's animation records of the inlined SVG's parts drawn on the… |
| `computed-route/lib/apply-chrome-number.mjs` | script-call | Chrome rule: the process steps' number badge hover as the number part's own motion hover (sgs/process-steps). The draft's badge moves only when the… |
| `computed-route/lib/apply-chrome-records.mjs` | manifest+script-call | The chrome family's record helpers: the animations.json records that name the draft ids a target owns (or reaches), read as hover looks. A record… |
| `computed-route/lib/apply-chrome-rows.mjs` | script-call | Chrome rule: a mega panel's link rows hover twice in the drawer. The row container's own hover (sgsMotion, an indent that moves the whole row, number… |
| `computed-route/lib/apply-chrome-state.mjs` | manifest+script-call | Chrome rules, states and measured parts: the open-status badge (sgs/business-info), the header's top row leaving with the page |
| `computed-route/lib/apply-column-hold.mjs` | script-call | Apply's last pass (apply-space.mjs): a draft column that starts at the top of its holder, and one the draft keeps in view while the longer one beside… |
| `computed-route/lib/apply-draft-side.mjs` | manifest+script-call | The draft side of a block in Apply's last pass (apply-space.mjs): the element it is paired with and every other draft element Fill read a part of it… |
| `computed-route/lib/apply-drawer-core.mjs` | manifest+script-call | Shared pieces of the applier's drawer family (lib/apply-family-drawer.mjs): which draft records are open-triggered entrances, how one becomes an… |
| `computed-route/lib/apply-drawer-devices.mjs` | script-call | Drawer rules on the mega posts' own blocks (surfaces `mega-<name>`): the drawer draws the same post as the header's panel, so the drawer's values are… |
| `computed-route/lib/apply-drawer-entrance.mjs` | manifest+script-call | The drawer family's open entrances: an animation the draft starts when a disclosure opens (a drawer, a menu panel, an accordion section) becomes an… |
| `computed-route/lib/apply-drawer-misc.mjs` | manifest+script-call | The drawer family's other motion: a drawer close button's hover, a decorative ring's scale drift, a form's step and success entrances, and a floating… |
| `computed-route/lib/apply-drawer-pin.mjs` | manifest+script-call | Applier: a draft drawer that scrolls its middle and keeps its ends in place. The draft's panel is a fixed flex column: a header row that does not… |
| `computed-route/lib/apply-drawer-settings.mjs` | manifest+script-call | The drawer family's plain settings, written beside (never inside) sgsMotion. The framework DB gives each attribute's type and enum… |
| `computed-route/lib/apply-families.mjs` | manifest+script-call | The applier's families, each { name, props, decide( ctx ) -> items }. An item is { status, prop, why } and, for status `op`, { writes, checks… |
| `computed-route/lib/apply-family-chrome.mjs` | manifest+script-call | Applier family: chrome. Header, footer and drawer settings the clone leaves at their defaults and the draft shows: the animated logo, the header… |
| `computed-route/lib/apply-family-clip.mjs` | script-call | Applier family: corners. A draft box with a radius that clips its children has an overflow the live box lacks, so a square child or a hover layer… |
| `computed-route/lib/apply-family-drawer-pin.mjs` | manifest+script-call | Applier family: a drawer panel that scrolls its middle between a header and a footer band. The draft keeps the footer at the bottom of the panel… |
| `computed-route/lib/apply-family-drawer.mjs` | manifest+script-call | Applier family: drawer. The nav drawer, its menu and the mega panels it and the header open: the draft's records |
| `computed-route/lib/apply-family-form.mjs` | manifest+script-call | Applier family: forms. One value on the form block serves every field (fieldBackground, fieldTextColour, labelColour and the focus settings), so… |
| `computed-route/lib/apply-family-layers.mjs` | script-call | Applier family: decorative layers. A bare layer the draft paints (a glow, a gradient stripe, a gold bar, a shadow blob) that the skeleton found and… |
| `computed-route/lib/apply-family-link.mjs` | script-call | Applier family: whole-card links. A draft card that is one anchor (or a div whose click goes somewhere) with a call to action inside it as a cue… |
| `computed-route/lib/apply-family-motion.mjs` | manifest+script-call | Applier family: motion. A target's draft motion against the sgsMotion saved on its block, one op per block writing the merged document (it must pass… |
| `computed-route/lib/apply-family-pin.mjs` | script-call | Applier family: pins. A draft column with position sticky and a top stays in view while its neighbour scrolls. The live block's native pin… |
| `computed-route/lib/apply-family-state.mjs` | manifest+script-call | Applier family: states, verify only (lib/apply-state-verify.mjs). A draft element's real-pointer hover look (lib/apply-hover.mjs) against the live… |
| `computed-route/lib/apply-family-statemotion.mjs` | manifest+script-call | Applier family: state motion. Looks the block's sgsMotion holds, which the motion family (entrances, loops, magnets) does not: the hover layer… |
| `computed-route/lib/apply-family-tiles.mjs` | script-call | Applier family: tiles. The first tile of an sgs/form-field-tiles block read at rest, hovered and selected (a click; lib/apply-probes.mjs) in the… |
| `computed-route/lib/apply-family-width.mjs` | manifest+script-call | Applier family: widths. A paired box whose max-width, grid fill or column count differs from the draft's is set through the block's own width… |
| `computed-route/lib/apply-form-width.mjs` | manifest+script-call | Forms, field width. A field the draft puts in one column of a grid of two or more tracks, where the live field sits in a grid of a nested container… |
| `computed-route/lib/apply-gate.mjs` | manifest+script-call | The applier's closing gate. A no-setting row is a claim that the block cannot do something, so it is checked against the block's own settings: a row… |
| `computed-route/lib/apply-group-read.mjs` | script-call | The applier's card-hover read. A card that is hovered as one (a hover group) changes its children together, so each such card is hovered once by a… |
| `computed-route/lib/apply-hold.mjs` | manifest+script-call | How a site run holds an applier between its reads and its writes. The run starts each applier with a message channel (`ipc` in its stdio). An applier… |
| `computed-route/lib/apply-hover-span.mjs` | script-call | A hover whose effect spans several elements. A draft element's `style-hover` can set its own colour and custom properties its children paint with… |
| `computed-route/lib/apply-hover.mjs` | manifest+script-call | The applier's state reads, shared by the state, form, motion and chrome families. After a surface's resting read at 1440, `stateReads` puts a real… |
| `computed-route/lib/apply-ink.mjs` | manifest+script-call | The last pass compares an icon by what it draws. A draft's icon is often a picture whose drawing fills less than its box, and Fill has sized the… |
| `computed-route/lib/apply-intent.mjs` | script-call | How the draft opens a menu's panel: the handler its menu buttons run on mouse enter and on focus, and whether that handler waits. |
| `computed-route/lib/apply-lanes.mjs` | manifest+script-call | The order a site run's appliers work in. Reading the draft and the live page and deciding what to write is most of an apply and changes nothing, so… |
| `computed-route/lib/apply-late-write.mjs` | manifest+script-call | The rule for a step that runs after Fill and writes over a value already saved: it may add and correct, but it may not take something away unread.… |
| `computed-route/lib/apply-layer-targets.mjs` | script-call | The applier's layer targets (lib/apply-family-layers.mjs): one target per bare decorative layer the skeleton found in the draft that something other… |
| `computed-route/lib/apply-ledger.mjs` | manifest+script-call | The client's accepted differences (qa/divergences.json) as the applier reads them. A row naming a cr-ref matches on the ref, its state and its… |
| `computed-route/lib/apply-lengths.mjs` | manifest+script-call | Lengths the applier measures at one width. A width, inset or offset read as one pixel value at 1440 is wrong at 768 and 375, so it is written per… |
| `computed-route/lib/apply-looks.mjs` | manifest+script-call | The step for parts inside a block that no reader maps. Every part the block prints (its words, fields, pictures, painted boxes and drawn marks) is… |
| `computed-route/lib/apply-motion-behaviours.mjs` | manifest+script-call | The applier's behaviour decisions: a draft record the writer recognises as a script behaviour (lib/motion-behaviours.mjs:: recogniseBehaviour… |
| `computed-route/lib/apply-motion-calls.mjs` | manifest+script-call | The applier's motion reads: a draft Element.animate call (lib/apply-read.mjs::factsOf) as the animation record the motion writer already turns into… |
| `computed-route/lib/apply-motion-default.mjs` | script-call | The site reveal default as the applier reads it (Spec 38A §8.1, FR-38A-64): a block stores an entrance only where it differs from… |
| `computed-route/lib/apply-motion-entrance.mjs` | script-call | The applier's entrance decision: a target's draft entrance (its Element.animate call per width) against the entrance saved in its sgsMotion. The… |
| `computed-route/lib/apply-motion-items.mjs` | script-call | Draft calls on a block's descendants, placed on the block's own motion parts (the framework DB's `motion_targets`): |
| `computed-route/lib/apply-motion-loops.mjs` | script-call | The applier's loop decisions: an endless Element.animate call as an effect on the target (lib/motion-loops.mjs::loopEffect), and a ring's scale peak. |
| `computed-route/lib/apply-motion-parts.mjs` | script-call | Which motion target (the block's root or a part its motion_targets name) each draft animate call belongs to. A call on the paired element itself is… |
| `computed-route/lib/apply-motion-rules.mjs` | manifest+script-call | Motion rules that write block settings beside the sgsMotion document (the motion family calls them): |
| `computed-route/lib/apply-ops.mjs` | script-call | Applier operations: an op is { surface, postId, ref, block, family, writes: [ { attr, value, merge } \| { attr, unset: true } ], why, checks: [ {… |
| `computed-route/lib/apply-origin-gate.mjs` | manifest+script-call | The applier's guard on its pairing (apply.mjs): a draft element is written to a saved block only when it is the element the run that saved the post… |
| `computed-route/lib/apply-owned.mjs` | manifest+script-call | Who owns a draft record. A block takes the records on the draft elements it owns: its own element and the ids its skeleton node owns… |
| `computed-route/lib/apply-panel-gap.mjs` | manifest+script-call | The gap the draft leaves between the header's bottom and a panel the header opens (a mega menu), written on the header menu's `submenuTopOffset`… |
| `computed-route/lib/apply-part-hover.mjs` | manifest+script-call | The applier's part hover read. A hover look held by a recorded part of a block (an icon list's text and icons, an icon's circle) is read on that… |
| `computed-route/lib/apply-partners.mjs` | script-call | Which part of the draft each part of the clone is, for Apply's last pass (apply-space.mjs, apply-looks.mjs, apply-ink.mjs). Parts that say the same… |
| `computed-route/lib/apply-position.mjs` | manifest+script-call | Position matching, the applier's last pairing step. A draft element a record names that no pair or skeleton node reaches is looked for among the… |
| `computed-route/lib/apply-probe-items.mjs` | manifest+script-call | Items from a probe (lib/apply-probes.mjs): one differing computed value of a part becomes a setting write through the resolver, found by the DB's… |
| `computed-route/lib/apply-probes.mjs` | manifest+script-call | The applier's element probes: parts of a block the pairing does not reach, read on both sides at 1440 into facts[ key ].probes. |
| `computed-route/lib/apply-reach.mjs` | script-call | Whether the pointer can reach the draft elements the hover records name, read on the draft at 1440: facts[ key ].reach = { tpl: { hit, fills } } for… |
| `computed-route/lib/apply-read-cache.mjs` | manifest+script-call | Where apply.mjs keeps its draft reads between runs: one folder per draft content and reading code, so a read taken from another export, or by other… |
| `computed-route/lib/apply-read.mjs` | manifest+script-call | The applier's reads: one surface at one width on one side, every paired element's facts after entrances have played. |
| `computed-route/lib/apply-records.mjs` | manifest+script-call | The handoff's animations.json as the applier's families read it: which records name a paired draft element, and what a state record asks for. A… |
| `computed-route/lib/apply-reveal-read.mjs` | manifest+script-call | The applier's read of draft elements that exist only in a reveal state (lib/skeleton-reveal.mjs): an accordion's answer, a later step of a form. A… |
| `computed-route/lib/apply-rulings.mjs` | script-call | Rulings the applier carries out. A divergence entry (sites/<client>/build/qa/divergences.json) that overrules the draft names the block, node, state… |
| `computed-route/lib/apply-run-files.mjs` | manifest+script-call | The files every applier process of a client shares (sites/<client>/build/qa/apply/): verify.json     what each re-read measured, one row per record… |
| `computed-route/lib/apply-skeleton.mjs` | manifest+script-call | The applier's second pairing input: a client's Claude Design skeleton (schema sgs-skeleton/0.1), found by directory search at sites/<client>/<any… |
| `computed-route/lib/apply-space-close.mjs` | script-call | What Apply's last pass (apply-space.mjs) decides about its rules together: which of them stay once every view is read with all of them on the page… |
| `computed-route/lib/apply-space-states.mjs` | script-call | The views Apply's last pass opens beyond rest, form steps, errors, sent and no results (lib/apply-space.mjs::eachView): each state the reading… |
| `computed-route/lib/apply-space.mjs` | manifest+script-call | The step for space inside a block. It runs after every other write, so it measures the page as those left it: draft and clone parts that stand in the… |
| `computed-route/lib/apply-state-indent.mjs` | manifest+script-call | State motion, indent. A hover the draft gives as a start-padding change (`style-hover="padding-left:16px"`) is the motion hover layer's Indent… |
| `computed-route/lib/apply-state-resolve.mjs` | script-call | One state look through the framework's resolver (lib/fill-prop.mjs::resolveProperty): the setting the DB holds for `prop` in `state`, written with… |
| `computed-route/lib/apply-state-scope.mjs` | script-call | Whether a pair compares like with like. A block that groups other blocks (a multi-button's buttons) can be paired with the draft's first button: the… |
| `computed-route/lib/apply-state-timing.mjs` | script-call | Per-property duration and easing of a state's records (hover, focus), against the block's timing settings for that state |
| `computed-route/lib/apply-state-verify.mjs` | manifest+script-call | Apply's state family verifies and never writes a state look: Fill writes every one (lib/fill-state.mjs::fillStates, the hover cover of… |
| `computed-route/lib/apply-stray.mjs` | manifest+script-call | Effects and hovers that belong to another element. A paired block whose saved sgsMotion carries a script effect (parallax, glare, magnet, sheen… |
| `computed-route/lib/apply-summary.mjs` | manifest+script-call | The applier's summary table (apply.mjs, summary.md and the .apply.log) and its reader in the site run (site-run.mjs::applyDetail): one status list… |
| `computed-route/lib/apply-svg-file.mjs` | script-call | A hero whose background is an SVG file that animates itself. The draft draws such a background inline and plays its parts from a script (the hero's… |
| `computed-route/lib/apply-targets.mjs` | manifest+script-call | The applier's targets (scripts/computed-route/apply.mjs): every surface with a post behind it or a saved template of its own |
| `computed-route/lib/apply-template-surface.mjs` | manifest+script-call | A surface whose blocks live in a saved block template and not in a post of their own: the applier (apply.mjs) reads and patches the template post… |
| `computed-route/lib/apply-writable.mjs` | script-call | The CSS properties an applier family can write. A divergence-ledger ruling about one of these must name what it covers |
| `computed-route/lib/apply-write.mjs` | manifest+script-call | The writing half of an applier run: patch the posts, re-read the live page, take back what had no effect. It runs in the site's turn |
| `computed-route/lib/approved-check.mjs` | script-call | One Bean approval measured against the rows the skeleton rules propose now (Spec 48 FR-48-6, FR-48-7; check-approved.mjs prints the totals). An… |
| `computed-route/lib/approved-identity.mjs` | script-call | Which proposed row a Bean approval (sites/<client>/build/intake/approved-decisions.json) still names. An approval's `rowId` is… |
| `computed-route/lib/backlog-recheck.mjs` | manifest+script-call+skill | Re-check of the cross-client framework backlog (Spec 48 FR-48-68): re-runs G3 to G6 (lib/gate-chain.mjs's own gate functions) for every width of… |
| `computed-route/lib/block-choice.mjs` | manifest+script-call | Which block the route chose for each draft section, against the block a person chose when building the same page by hand (tools/block-choice.mjs).… |
| `computed-route/lib/block-sheet.mjs` | manifest+script-call | A block's own stylesheet as rules, and which of them reach a part at rest. A leaf module: the readers and writers of a block's look import it without… |
| `computed-route/lib/block-wordings.mjs` | manifest+script-call | The words a block says of its own accord, read from its source (Spec 48 FR-48-7, for lib/draft-wordings.mjs's report): a block.json default the saved… |
| `computed-route/lib/brand-registry.mjs` | manifest+script-call | The brand and contact registry (plugins/sgs-blocks/includes/data/brand-registry.json, FP-1): read from the one file, never copied into a table here.… |
| `computed-route/lib/browser-close.mjs` | script-call | Closing a Chromium browser without waiting on a page that cannot answer. A graceful close waits on every page's main thread (Playwright's own bound… |
| `computed-route/lib/build-compare.mjs` | manifest+script-call+skill | The sgs-blocks build on a local mirror against the build on a test site, before a mirror's database is pushed |
| `computed-route/lib/build-turn.mjs` | manifest+script-call | Turns at writing a site, across processes (site runs, Solves and appliers started by hand alike). A turn is a folder in the route's cache… |
| `computed-route/lib/cache.mjs` | hook+script-call+skill+test-import | What a reader works from for one block (§3.2): the setting record and the client's site look, in the keys the route reads… |
| `computed-route/lib/calibrate-content.mjs` | manifest+script-call | The content side of the setting record's instance planning (FR-47-2, Spec 48 §3.2): which elements a setting makes appear or disappear |
| `computed-route/lib/calibrate-instances.mjs` | manifest+script-call | Which instances one block's plan holds (FR-47-2): a default per fixture variant, then one marked instance per setting and marker, each carrying the… |
| `computed-route/lib/calibrate-markers.mjs` | manifest+script-call | The marker values the record's instance plans write into one setting (Spec 48 §3.2 marker table). Each marker: { label, attrs, expect: { width: value… |
| `computed-route/lib/calibrate-props.mjs` | manifest+script-call | The properties the route and the site look read, and how a setting's css_property maps onto them (FR-47-2). |
| `computed-route/lib/calibrate.mjs` | manifest+script-call+skill | Pure functions kept from calibration (FR-47-2, R-47-6), which the setting record's instance planning and the readers reuse. Builds one tree per block… |
| `computed-route/lib/calibration-refs.mjs` | manifest+script-call | Site references a fixture can name (Spec 48 §3.2); only the token functions' test calls them now, and `wpCommand` and `evalScript` serve the site… |
| `computed-route/lib/cap-centres.mjs` | manifest+script-call | Whether a calibrated setting of a block's root caps its width and switches side margins on beside the cap (the setting record's `effects`: sgs/text… |
| `computed-route/lib/capabilities.mjs` | manifest+script-call+skill | The capability inventory (clone coverage plan Phase 1, steps 1.1 and 1.2): everything the SGS framework offers and everything a draft can hold, as… |
| `computed-route/lib/catalogue-brands.mjs` | manifest+script-call | The brands a shop draft lists (Spec 48 FR-48-92), read from the draft's own logic, never from the names: |
| `computed-route/lib/catalogue-card-facts.mjs` | manifest+script-call | The product card's per-product words a draft holds in its product records (Spec 48 FR-48-92, MERGED F-34): the badge on the card's picture, the note… |
| `computed-route/lib/catalogue-choices.mjs` | manifest+script-call | A product page text that changes with the chosen option (Spec 48 FR-48-116). A draft builds some of a product's words from the option the shopper… |
| `computed-route/lib/catalogue-derived.mjs` | manifest+script-call | A product field the draft builds with one of its own methods (Spec 48 FR-48-92, FR-48-96). A draft often decorates each record before its page reads… |
| `computed-route/lib/catalogue-facets.mjs` | manifest+script-call | The draft catalogue's filter facets (Spec 48 FR-48-92): each record field a filter callback over the product records tests… |
| `computed-route/lib/catalogue-labels.mjs` | manifest+script-call | The name a choice shows shoppers (Spec 48 FR-48-92), read from what the draft shows for it, never made up from its state key while the draft names it: |
| `computed-route/lib/catalogue-omitted.mjs` | manifest+script-call | A choice the draft's product page offers but its basket line forgets (Spec 48 FR-48-92; Bean's ruling 2026-11-21: the cloner infers it and records… |
| `computed-route/lib/catalogue-options.mjs` | manifest+script-call | The choices a product offers before it goes in the basket (Spec 48 FR-48-92), read from the draft code: the record the basket is handed (a basket… |
| `computed-route/lib/catalogue-picks.mjs` | manifest+script-call | A product's pick group (Spec 48 FR-48-92, Spec 27 FR-27-PS1): a choice the shopper picks several options of (a multi-choice: its state starts as an… |
| `computed-route/lib/catalogue-picture.mjs` | manifest+script-call | A product's own picture fit and ground (Spec 48 FR-48-92). A draft can show one product's picture differently from the rest: a logo held at a share… |
| `computed-route/lib/catalogue-read.mjs` | manifest+script-call | The draft catalogue (Spec 48 FR-48-92): the products a client draft's shop, product cards and product page draw, read from the draft code into the… |
| `computed-route/lib/catalogue-records.mjs` | manifest+script-call | The product records of a draft and what each field of them is (Spec 48 FR-48-92), read from the draft code |
| `computed-route/lib/catalogue-source.mjs` | script-call | The draft code the catalogue reader (lib/catalogue-read.mjs, Spec 48 FR-48-92) reads, and the static evaluation it reads it with. A Claude Design… |
| `computed-route/lib/catalogue-texts.mjs` | manifest+script-call | The product page's texts that change from product to product (Spec 48 FR-48-116). A draft prints some of a product's words from its own record (`{{… |
| `computed-route/lib/census-conservation.mjs` | manifest+script-call | The conservation check of a Fill run (plan register R7): every property the draft's code declares on a paired part |
| `computed-route/lib/census-drops-report.mjs` | script-call | The conservation drops of Fill runs as one markdown document: a status table of every run folder given, then, for the newest run of each client and… |
| `computed-route/lib/census-gap-class.mjs` | script-call | FR-48-65 classes for census rows. A row's base class is its Fill reason's (data/census-classes.json `frClass`, the resolver-gap reading of… |
| `computed-route/lib/census-mechanism.mjs` | manifest+script-call | The mechanism census: reads one surface's walker report and Fill run into rows and gives each row a mechanism signature, so rows with one cause group… |
| `computed-route/lib/census-reads.mjs` | script-call | The read set of a Fill run (reads.json): every longhand the draft's code declares on a measured part, per read width, from… |
| `computed-route/lib/checkout-content-markup.mjs` | manifest+script-call | The checkout page's saved block markup, read and written without losing a byte (Spec 48 FR-48-55, the checkout content step… |
| `computed-route/lib/choice-flow-items.mjs` | manifest+script-call | What each option of a choice-flow question holds and does, read option by option from the draft's code (Spec 48 FR-48-6, Spec 43). The fact record… |
| `computed-route/lib/choice-flow-limit.mjs` | manifest+script-call | How many answers a choice-flow question takes, read from the draft's click handler (Spec 43 FR-43-27). The question's loop draws a render value… |
| `computed-route/lib/choice-flow-options.mjs` | manifest+script-call | What a choice flow's questions set beyond their options' words, from the option facts lib/choice-flow-items.mjs reads in the draft's code (Spec 48… |
| `computed-route/lib/choice-flow-pictures.mjs` | manifest+script-call | The picture each option of a choice-flow question shows (Spec 43 FR-43-15, Spec 48 FR-48-6). A draft draws an option's picture in code, with a… |
| `computed-route/lib/cite-emission.mjs` | script-call | FR-48-15: a canvas citation is `canvas-settable` only when the cited attribute is shown to emit CSS on the cited element, by one of two proofs: the… |
| `computed-route/lib/clone-coverage.mjs` | manifest+script-call | The clone coverage map (clone coverage plan Phase 1, steps 1.3 and 1.4): for every capability ID in data/capabilities.json, how the route recognises… |
| `computed-route/lib/clone-surface.mjs` | manifest+script-call | The surface command's logic (clone-surface.mjs): one or more surfaces of a client taken through every stage by site-run.mjs, with nothing left to a… |
| `computed-route/lib/close-glyph.mjs` | manifest+script-call | The geometry of a close glyph drawn as straight strokes, and the size and line thickness that draw a given cross with it: what… |
| `computed-route/lib/composed-read.mjs` | script-call | What the draft shows in a view a composer builds from its markup (an empty list, a saved password) and the element's own attributes do not state: a… |
| `computed-route/lib/confirm-live.mjs` | manifest+script-call | The rendered-live half of the confirm record (Spec 48 FR-48-36). Fill writes the record with the declared and rendered-draft values (D–R) before the… |
| `computed-route/lib/content-coverage.mjs` | manifest+script-call | Content coverage (clone coverage register, per-setting): every content setting of an SGS block has exactly one way a re-clone fills it from the… |
| `computed-route/lib/content-sync.mjs` | manifest+script-call | Copying a mirror's built content to the site it mirrors (Spec 48 FR-48-55, Bean 2026-10-26): a client's surfaces are built and walked on its local… |
| `computed-route/lib/coverage-register.mjs` | script-call | The coverage map as a register of solved gaps: worked examples for a new gap (--like), the gaps a draft's review reports (--drafts) and the one-off… |
| `computed-route/lib/css-equivalence/effect.mjs` | manifest+script-call+skill | Layer 4 of the equivalence engine (Spec 48 FR-48-86): the setting's measured effect replaces its declared name. |
| `computed-route/lib/css-equivalence/index.mjs` | manifest+script-call+skill+test-import | The equivalence engine (Spec 48 FR-48-86): consulted before any "no setting" verdict, so a draft declaration reaches every setting that paints the… |
| `computed-route/lib/css-equivalence/inert.mjs` | script-call | Layer 3 of the equivalence engine (Spec 48 FR-48-86): values that paint nothing. A draft value is inert at a width when the property does not apply… |
| `computed-route/lib/css-equivalence/keywords.mjs` | manifest+script-call+skill | Layer 2 of the equivalence engine (Spec 48 FR-48-86), alignment keywords: `flex-start` and `start`, and `flex-end` and `end`, align an item to the… |
| `computed-route/lib/css-equivalence/tolerance.mjs` | manifest+script-call | The one rule two computed values compare by (Spec 48 FR-48-86), shared by the equivalence engine (./values.mjs), Fill's tier comparison… |
| `computed-route/lib/css-equivalence/values.mjs` | manifest+script-call+skill+test-import | Layer 2 of the equivalence engine (Spec 48 FR-48-86): canonical values. Two CSS values paint the same when their canonical forms are equal: a timing… |
| `computed-route/lib/css-families.mjs` | manifest+script-call | CSS shorthand families, derived from mdn-data and @webref/css (FP-1: no hand-written property lists). A family is a shorthand whose longhands differ… |
| `computed-route/lib/css-matrix.mjs` | manifest+script-call | A CSS transform list as the 4x4 matrix a browser draws it with (CSS Transforms 1 and 2), in Node, so the motion writer's render check can compare the… |
| `computed-route/lib/custom-css-log.mjs` | manifest+script-call | The per-draft Custom CSS log and its check (Spec 48 FR-48-109; Bean's ruling F, 2026-10-24). Every surface's latest Fill report |
| `computed-route/lib/db.mjs` | manifest+script-call | Read-only access to the framework database (R-47-2). Opened with node:sqlite in read-only mode, which refuses every write; the route never seeds… |
| `computed-route/lib/decoration-layers.mjs` | script-call | The bare decorative layers of a draft: one reading of which of them something else delivers (the skeleton rule `decorationDelivered` and the… |
| `computed-route/lib/deep-merge.mjs` | manifest+script-call | Merges a write's value into what a setting holds at every level (other tiers and sides are kept): the merge lib/tree.mjs::setAttr applies for a… |
| `computed-route/lib/deploy-hash.mjs` | manifest+script-call | The block-build hashes: md5 of a block's front-end build files, locally and on the site, so a build comparison and the foundation chain can tell… |
| `computed-route/lib/discovered-layout.mjs` | manifest+script-call | Which discovered values may answer a row (lib/resolve.mjs::resolveDiscovered, lib/css-equivalence/effect.mjs::discoveredWrite). A discovered… |
| `computed-route/lib/discovered-reads.mjs` | manifest+script-call | The one reader of a discovered setting's recorded reads (the site look's `discovered`, lib/calibrate.mjs::discoverEffects… |
| `computed-route/lib/draft-add-press.mjs` | manifest+script-call | What the draft does when its own add-to-bag button is pressed (Spec 48 FR-48-87, FR-48-61), found by pressing the button and watching the page, never… |
| `computed-route/lib/draft-boot.mjs` | manifest+script-call | Whether a draft page came up, so that what reads missing on it is really not shown. A Claude Design draft whose runtime file (React, from the… |
| `computed-route/lib/draft-branches-io.mjs` | script-call | The files lib/draft-branches.mjs::branchIndex joins for one surface: `<surface>.origin.json` (written by fill.mjs), the fact record… |
| `computed-route/lib/draft-branches.mjs` | manifest+script-call | FR-48-12 item 2: a row whose draft side is blank is classed by the draft's `sc-if` branches (Spec 48 §3.7). The row's live element is joined to its… |
| `computed-route/lib/draft-defects-file.mjs` | manifest+script-call | Reads, merges and writes a client's `sites/<client>/build/qa/draft-defects.json` (Spec 48 FR-48-69) and renders the text that goes to Claude Design… |
| `computed-route/lib/draft-defects.mjs` | manifest+script-call | The per-client draft-defects list (Spec 48 FR-48-69, FR-48-34): every draft defect intake found (intake.json `draftDefects`, grouped by the class… |
| `computed-route/lib/draft-identity.mjs` | manifest+script-call | A Solve row's draft identity and its declared draft value, as G2 (lib/gate-chain.mjs) and gaps.json read them. A Solve row names its live node… |
| `computed-route/lib/draft-internet.mjs` | manifest+script-call | The files a draft loads from the internet (its React runtime, font files and stock photos), kept on this computer after the first load and served… |
| `computed-route/lib/draft-link.mjs` | manifest+script-call | A draft link's destination as the site address of the page-map row it reaches (Spec 48 FR-48-6 "Links", over FR-48-26's routing adapters and… |
| `computed-route/lib/draft-list.mjs` | manifest+script-call | What a draft's logic does with a list its template loops over: the variables it is made from, and whether it is cut to a part of them (Spec 48… |
| `computed-route/lib/draft-shop-empty.mjs` | manifest+script-call | The draft's empty shop (Spec 48 FR-48-92): what a product list shows when it comes up empty (a brand's page with no product, a filter or a search… |
| `computed-route/lib/draft-shop-heading.mjs` | manifest+script-call | The heading a shop draft names after its filter state (Spec 48 FR-48-61): a heading element bound to a chain of "exactly one choice of this filter… |
| `computed-route/lib/draft-shop-query.mjs` | manifest+script-call | The shop query a draft's own filter settings make (Spec 48 FR-48-6 "Links"): what a click handler sets on the shop's filter state… |
| `computed-route/lib/draft-toast.mjs` | manifest+script-call | The draft's add-to-bag message, read into the two places a site holds it (Spec 48 FR-48-87, EC-027): its look is the theme snapshot's… |
| `computed-route/lib/draft-tokens.mjs` | script-call | The draft's own tokens as a lookup for the shared var() reader (scripts/parity/lib/css-vars.mjs::resolveVars): every custom property declared in the… |
| `computed-route/lib/draft-wordings.mjs` | manifest+script-call | Every wording a draft can say, read from its own code (Spec 48 FR-48-7). A read of the draft records only the wording that shows in the state it… |
| `computed-route/lib/draft.mjs` | manifest+script-call+skill+test-import | Serves a draft that exists only as local files (Fill step 1, FR-47-4): a static server on 127.0.0.1 at an ephemeral port, so the browser reads the… |
| `computed-route/lib/drawing.mjs` | manifest+script-call+skill+test-import | The unsaved drawing (Spec 48 route-accuracy R6), the pure parts: what a drawing request carries, how two drawn pages are compared, and which settings… |
| `computed-route/lib/effect-css-equivalent.mjs` | manifest+script-call | The CSS equivalent of a script-driven effect no SGS effect expresses (Bean 2026-11-01, Spec 48 FR-48-17 and the Custom CSS route, Spec 32 FR-32-20)… |
| `computed-route/lib/element-facts.mjs` | manifest+script-call | Reads of an inventory element's computed values for the skeleton rules (Spec 48 section 3.4). The inventory's browser read records, at each width an… |
| `computed-route/lib/entrance.mjs` | manifest+script-call+test-import | Entrance start (Spec 38A): a block with an entrance that the draft shows at rest while live still holds it hidden is one whose draft plays its… |
| `computed-route/lib/enum-read-plan.mjs` | manifest+script-call | Which per-value renders the site look reads a block's enum settings from (what each value of a choice paints: the `enumReads` that… |
| `computed-route/lib/equal-context.mjs` | manifest+script-call | Whether a site-look default paint describes the node it is compared with (mechanism A of the 2026-11-20 fault census). |
| `computed-route/lib/fact-key.mjs` | script-call+skill | The two key levels of a draft element, built and read here and nowhere else (tests/fact-key.test.mjs refuses a key built from a template literal in… |
| `computed-route/lib/fact-record.mjs` | manifest+script-call | The shared fact record (Spec 48 FR-48-7, Spec 48A §3): the template, logic and surfaces readers joined into `sites/<client>/build/intake/facts.json`… |
| `computed-route/lib/failure-class.mjs` | manifest+script-call | The class of a failed stage, recorded in status.json beside its message (site-run.mjs::stageRecord), so a run's failures are counted by class and no… |
| `computed-route/lib/file-lock.mjs` | manifest+script-call | A short exclusive lock for a file several processes change: each reads, changes and writes it inside `withFileLock`, so no process writes over what… |
| `computed-route/lib/fill-absorbed.mjs` | manifest+script-call | The padding of a wrapper the block absorbed (lib/skeleton-absorb-wrapper.mjs; Bean, 2026-11-21), summed with the block's own. |
| `computed-route/lib/fill-align-row.mjs` | script-call | A draft alignment on a row: which rows state a word no setting holds, what the row's children need, and whether the block's box and the draft's apply… |
| `computed-route/lib/fill-ancestor.mjs` | manifest+script-call | A host's part-wide setting written once (Spec 48 FR-48-14b), Fill's side of the ancestor hop. A block that holds other blocks can own one setting… |
| `computed-route/lib/fill-appearing.mjs` | manifest+script-call | A part the draft draws only in a state of its own surface (Spec 48 FR-48-81): an account icon wears a dot while the visitor is signed in (`<sc-if… |
| `computed-route/lib/fill-auto-basis.mjs` | script-call | A flex item in a row whose basis is `auto` is sized by the width its code declares, so where a setting of the block paints the basis (a swipe or… |
| `computed-route/lib/fill-auto-centre.mjs` | manifest+script-call | A draft box that sits off its parent's start edge because of automatic side margins (`margin: 0 auto`) or a self-alignment |
| `computed-route/lib/fill-auto-tracks.mjs` | manifest+script-call | The draft's own auto-fill or auto-fit track list on one element (Spec 48 FR-48-8). A grid the draft declares as `repeat(auto-fill, minmax(150px… |
| `computed-route/lib/fill-band-stretch.mjs` | manifest+script-call | A container whose draft element is itself the grid or flex box, and whose parent stretches it to a neighbour's height |
| `computed-route/lib/fill-band.mjs` | manifest+script-call | The content band's width (Spec 48 FR-48-8, Spec 02 container `contentWidth`) for Fill. A block built on the shared container wrapper renders its… |
| `computed-route/lib/fill-behaviour.mjs` | manifest+script-call | Writes the recognised script-driven effects of one skeleton node (Spec 48 FR-48-77; lib/motion-behaviours.mjs recognises them… |
| `computed-route/lib/fill-below-step.mjs` | script-call | A value held only by the block's own default, where the draft steps to another value further up (Spec 48 FR-48-50). |
| `computed-route/lib/fill-binding-group.mjs` | script-call | Binding grouping (Spec 48 FR-48-41, row 5): elements that share one `{{ }}` binding in their style attribute share one setting. The fact record… |
| `computed-route/lib/fill-bleed.mjs` | manifest+script-call | A full-bleed element held by its margins (Spec 48 FR-48-1): a draft element whose code states a viewport-wide width |
| `computed-route/lib/fill-brand-glyph.mjs` | manifest+script-call | A Site Info brand icon's glyph colours (Spec 48 FR-48-131): how the draft paints each generated brand icon's mark decides the icon's colour mode… |
| `computed-route/lib/fill-builtin-button.mjs` | manifest+script-call | The look of a built-in button, read from the draft (template-rework, the button kit: plugins/sgs-blocks/src/components/button-kit). |
| `computed-route/lib/fill-burger-trigger.mjs` | manifest+script-call | The header menu's button face (Spec 48 FR-48-8; sgs/nav-bar-menu `triggerMode` and `triggerLabel`, Spec 36) from the draft. A draft menu button draws… |
| `computed-route/lib/fill-buybox-columns.mjs` | manifest+script-call | Fill's writer of the buy box's two-column layout (F-50, FR-48-60): a placed `sgs/buybox` read at the draft's grid holding the gallery and the… |
| `computed-route/lib/fill-buybox-tick.mjs` | manifest+script-call | The buy box's second tick colour. A draft's logic may draw the tick of a ticked dot in one colour on some options and another on the rest; the look… |
| `computed-route/lib/fill-capped-place.mjs` | manifest+script-call | Where a width-capped box sits in its parent (Spec 48 FR-48-8, R-47-5). A block's width cap can switch side margins on (the setting record's… |
| `computed-route/lib/fill-caret-stroke.mjs` | manifest+script-call | The width of the line a block's drawn glyph is painted with, from the draft's glyph: a menu's caret (sgs/nav-bar-menu and sgs/nav-drawer-menu… |
| `computed-route/lib/fill-carousel-track.mjs` | manifest+script-call | A carousel that draws its own sliding track (Spec 48 FR-48-1 declared forms): a block whose settings tie the room round its `track` part to padding… |
| `computed-route/lib/fill-census.mjs` | script-call | The Fill census: every UNMAPPED row of a Fill run (and every already-held row) belongs to a named cause. |
| `computed-route/lib/fill-centred-line.mjs` | manifest+script-call | One line of text a draft centres in a fixed box with flex or grid (Spec 48 FR-48-8, Fill's dimension pass). A text block |
| `computed-route/lib/fill-child-held.mjs` | manifest+script-call | A parent's read of an element a block inside it reads itself (Spec 48 FR-48-6). A block that keeps its children's parts' look as its own settings (an… |
| `computed-route/lib/fill-choice-state.mjs` | manifest+script-call | A choice setting that paints one look at rest and another in a state (Spec 48 FR-48-81): a link the draft draws plain and underlines on hover is… |
| `computed-route/lib/fill-colour-echo.mjs` | manifest+script-call | One setting that paints a colour on several parts (Spec 48 FR-48-8): a burger's colour setting sits on the button and reaches its bars, which draw… |
| `computed-route/lib/fill-competing-write.mjs` | manifest+script-call | One setting reaches several parts of a block (itemMotionDuration times the row link, its number and its caret), so it holds one value for all of… |
| `computed-route/lib/fill-config.mjs` | manifest+script-call | The walker config Fill generates (FR-47-4 step 4): one pair per skeleton node that has a draftRef, drawn from the node's own ref class, with… |
| `computed-route/lib/fill-confirm.mjs` | manifest+script-call | The confirm record (Spec 48 FR-48-8, FR-48-36): for every value Fill writes, at each read width, the value the draft's code declares on the element… |
| `computed-route/lib/fill-content-selector.mjs` | manifest+script-call | The content-selector settings of a block (Spec 48 FR-48-97): an enum with no CSS property whose value decides which parts the block renders (Site… |
| `computed-route/lib/fill-control-part.mjs` | script-call | The draft's element for a block can be the form control the block draws inside its own wrapper (a search box whose draft element is the input). The… |
| `computed-route/lib/fill-cross-start.mjs` | manifest+script-call | A flex column that stretches its items (align-items normal or stretch) where the draft keeps one of them at its own width, and the clone would… |
| `computed-route/lib/fill-current-attr.mjs` | manifest+script-call | The current item a draft marks through a bound attribute (Spec 48 FR-48-81, register row C3): a header component takes the page it sits on as a prop… |
| `computed-route/lib/fill-current-hover.mjs` | manifest+script-call | The hover look of a list's current item (Spec 48 FR-48-81). A block that has a current-state and a hover-state setting for a property ranks them one… |
| `computed-route/lib/fill-current-indicator.mjs` | manifest+script-call | The underline a draft reveals under the current item of a list (Spec 48 FR-48-81, G131). A draft draws the current page's mark as an element the… |
| `computed-route/lib/fill-current-item.mjs` | manifest+script-call | The current item of a repeated list (Spec 48 FR-48-81, T3): a draft marks the item whose route is current (a nav item with a colour and an underline)… |
| `computed-route/lib/fill-data-branches.mjs` | manifest+script-call | Fill's draft read shows the data branches the surface's inventory read (lib/skeleton-data-branches.mjs). The inventory marks each element a branch… |
| `computed-route/lib/fill-declared.mjs` | manifest+script-call | Declared values for Fill (Spec 48 FR-48-8, code first): what the draft's code sets on each target, beyond Fill's own property list. readDraft reads… |
| `computed-route/lib/fill-default-ticker.mjs` | manifest+script-call | The overflow ticker a code-built bar starts with (Spec 48 FR-48-78; Spec 38A FR-38A-44; Bean, 4 December, Design 12). |
| `computed-route/lib/fill-device-mode.mjs` | manifest+script-call | A block that draws itself one way on one device and another way on another (Spec 48 FR-48-8): a setting choosing how the block draws (a fixture… |
| `computed-route/lib/fill-diagram.mjs` | — | Measure a rendered draft's dimension diagram into sgs/diagram-dimension settings. R-47-4: every number comes from the rendered page in a real… |
| `computed-route/lib/fill-diff.mjs` | manifest+script-call | What one Fill wrote, as a list two runs can be compared by, and the comparison (tools/value-check.mjs). Pure: records in, lists out. |
| `computed-route/lib/fill-dimensions.mjs` | manifest+script-call | A draft's size against a block's built-in size (Spec 48 FR-48-8) for Fill. The generic resolver writes a plain size property to the setting that… |
| `computed-route/lib/fill-drawer-geometry.mjs` | manifest+script-call | A panel the draft pins to one screen edge (Spec 48 FR-48-8): a drawer whose own CSS is `position: fixed` with `top: 0`, a pinned side (`left: 0` or… |
| `computed-route/lib/fill-edge-border.mjs` | manifest+script-call | The padding an edge strip was drawn over, shortened by the border that stands for it (lib/skeleton-edge-border.mjs). |
| `computed-route/lib/fill-em-glyph.mjs` | manifest+script-call | A glyph part the block draws one em square is sized by its font size (Spec 48 FR-48-6). The nav drawer's trailing icon is a box of `font-size` whose… |
| `computed-route/lib/fill-empty-slot.mjs` | manifest+script-call | A picture slot the draft leaves empty (Spec 49 empty-state atom, R106, IN-180): an `<image-slot>` the client fills later draws the tool's placeholder… |
| `computed-route/lib/fill-entrance-default.mjs` | script-call | A Fill scroll entrance against the draft's start line and the site reveal default (Spec 38A §8.1, FR-38A-62 to 64): the entrance carries the line the… |
| `computed-route/lib/fill-entrance.mjs` | manifest+script-call | Entrances for Fill (Spec 48 FR-48-47, the render check of the motion writer in lib/fill-motion.mjs): what a draft element does as it paints in… |
| `computed-route/lib/fill-equal-copies.mjs` | manifest+script-call | A colour one copy of a repeated part shows that the setting every copy shares was written with another value for is no "equal" row. |
| `computed-route/lib/fill-equivalents.mjs` | manifest+script-call | Same look, different setting (FR-48-8 step 5, Bean 2026-10-19): a draft property no setting holds on its own element, painted the same by a setting… |
| `computed-route/lib/fill-filter-band.mjs` | manifest+script-call | An accordion's search box and topic chips drawn inside the section above it (Spec 48 FR-48-8; a help page whose coloured title section ends with the… |
| `computed-route/lib/fill-finder-tag.mjs` | manifest+script-call | A tpl finder names its draft element by position, so a finder written on one version of the draft can resolve to a neighbour on another. |
| `computed-route/lib/fill-fixture.mjs` | manifest+script-call | A setting-record fixture's styling preconditions, as Fill sees them (Spec 48 §3.4). The site look renders a block's default instance with its… |
| `computed-route/lib/fill-font-relative.mjs` | manifest+script-call | A calibrated default stated in the element's own font size (an icon drawn `width: 1em`) is that length only at the font size calibration read it at… |
| `computed-route/lib/fill-foot-pin.mjs` | script-call | A growing item that pushes the next one to the foot of its card (Spec 48 FR-48-7): the block does that with a switch of its own… |
| `computed-route/lib/fill-form-behaviour.mjs` | manifest+script-call | A cloned form keeps its behaviour (Spec 48 FR-48-100, FR-48-57), the parts Fill's form pass (lib/fill-form.mjs::formWrites) writes beside each… |
| `computed-route/lib/fill-form-buttons.mjs` | manifest+script-call | The words of a multi-step form's own buttons (Spec 48 FR-48-57). The skeleton absorbs the draft's Next and Back buttons into the form block… |
| `computed-route/lib/fill-form-inset.mjs` | manifest+script-call | The inner padding of a form card whose steps came out of a padded body wrapper (Spec 48 FR-48-57; the finished site pads the form itself: `sgs/form`… |
| `computed-route/lib/fill-form-parts.mjs` | script-call | The look of the form parts the draft draws and no field node stands for: a file field's drop area, a field's line of help and the review step's… |
| `computed-route/lib/fill-form-prompt.mjs` | manifest+script-call | The prompt option of a draft select (Spec 48 FR-48-57): the first option that asks the visitor to choose instead of being a choice. |
| `computed-route/lib/fill-form-schema.mjs` | manifest+script-call | What the draft's logic says about a form (Spec 48 FR-48-57; the logic half of the form writer in lib/fill-form.mjs). |
| `computed-route/lib/fill-form-sent.mjs` | manifest+script-call | What a cloned form shows once it is sent (Spec 48 FR-48-100): the draft's sent view, read in a browser with the draft put in its sent state… |
| `computed-route/lib/fill-form-steps-read.mjs` | manifest+script-call | The look of the fields on a multi-step form's later steps (Spec 48 FR-48-57). A draft renders one step at a time, so the skeleton builds every other… |
| `computed-route/lib/fill-form-tile-look.mjs` | manifest+script-call | The label look every tile field of a form shares is the form's own setting (`sgs/form` `tileLabel*`, painted on every `.sgs-form-tile__label` inside… |
| `computed-route/lib/fill-form.mjs` | manifest+script-call | The form writer (Spec 48 FR-48-57, FR-48-48; the route half of Spec 04 FR-4-3 to FR-4-11). A draft form control that the skeleton proposed as an… |
| `computed-route/lib/fill-full-bleed.mjs` | manifest+script-call | A full-bleed child in a block whose content column its stylesheet holds (Spec 48 FR-48-8). Such a block draws no band element until its content width… |
| `computed-route/lib/fill-gap-axes.mjs` | manifest+script-call | One gap setting holds a grid's row gap and its column gap (lib/fill-resolve-state.mjs::gapAgreement), so writing one axis moves the other: an axis… |
| `computed-route/lib/fill-gap-items.mjs` | manifest+script-call | What a gap separates (lib/fill-resolve-state.mjs::planSpacing). A flex or grid gap runs between the items of the element that holds it. A node's… |
| `computed-route/lib/fill-gap-margin.mjs` | manifest+script-call | A gap the draft puts between an element's stacked children, painted by the margin one of the block's settings puts under the child above (an item… |
| `computed-route/lib/fill-glyph-ink.mjs` | manifest+script-call | A glyph is sized by the ink it draws, not by its box. A draft's icon is often an image or a typed character whose drawing fills less than its box (a… |
| `computed-route/lib/fill-glyph-mark.mjs` | manifest+script-call | The mark a block draws for a draft's own mark (a plus, a cross, an arrow beside a question), whether the draft types it as a character or draws it as… |
| `computed-route/lib/fill-glyph-marker.mjs` | manifest+script-call | A block's leading marker layer (`::before`, lib/skeleton-conserve-slots.mjs::LEADING_LAYER) paints its colour as a background |
| `computed-route/lib/fill-grid-tracks.mjs` | manifest+script-call | A grid node's explicit tracks against what the clone puts in them (Spec 48 FR-48-8, the post-Fill track check). Fill writes a grid node's… |
| `computed-route/lib/fill-gutter.mjs` | manifest+script-call | The theme's side gutter on a page-level section, which a site-look default paint cannot show. |
| `computed-route/lib/fill-handover.mjs` | script-call | The handover list (§3.3, shared with Solve): content a draft shows that no block setting could hold, because it lives outside the tree. Each entry… |
| `computed-route/lib/fill-header-sticky.mjs` | manifest+script-call | A header the draft pins by its own CSS (Spec 48 FR-48-8): the draft's header element computes `position: sticky` or `fixed` at a read width, with no… |
| `computed-route/lib/fill-height-floor.mjs` | manifest+script-call | A declared height on a block that holds both a height and a minimum height (Spec 48 FR-48-8; Bean, 2026-12-04: minimum height preferred). The generic… |
| `computed-route/lib/fill-held-band.mjs` | manifest+script-call | A width wrapper that holds only some of its block's children (Spec 48 FR-48-8; the finished site sets the width on the rows that wrapper holds). The… |
| `computed-route/lib/fill-held.mjs` | manifest+script-call | The "already held" classifier (Spec 48 Fill, UNMAPPED finalisation). A row is raised when no setting writes the property; that is decided by name.… |
| `computed-route/lib/fill-host-holds.mjs` | manifest+script-call | A look a child block's own settings cannot hold that the block holding it can (Spec 48 FR-48-8: the finished site decides which block's setting… |
| `computed-route/lib/fill-host-paint.mjs` | manifest+script-call | What a surface mounted inside another surface inherits from the place it is mounted (Spec 48 FR-48-117). A header's mega panel is its own surface… |
| `computed-route/lib/fill-host-wrappers.mjs` | manifest+script-call | The wrappers a split hero lays out itself (Spec 48 section 3.4; lib/skeleton-hero-wrappers.mjs): the draft holds the hero's content column and… |
| `computed-route/lib/fill-hover-cover.mjs` | manifest+script-call | The rule that a hover the route sets from the draft covers what the block's default would paint (Spec 48 FR-48-81, R243): where the draft's hover was… |
| `computed-route/lib/fill-icon.mjs` | manifest+script-call | Icons for Fill (FR-48-39, the inline-SVG part): the one writer for a whole `<svg>` subtree. The draft's SVG reaches Fill as markup with its painted… |
| `computed-route/lib/fill-inherit-pin.mjs` | manifest+script-call | An inherited text property written as a Custom CSS rule on a part passes to the words of every part inside it. Fill judged those parts before the… |
| `computed-route/lib/fill-initial-keeps.mjs` | script-call | A CSS initial value never removes a declared size (Spec 48 FR-48-8). Fill judges one slot and one property at a time, so a write of `auto` or `none`… |
| `computed-route/lib/fill-injected-svg.mjs` | manifest+script-call | The SVG a draft's code injects into an element at run time (Spec 48 RC12): a fetched SVG written into a stamped holder, or a custom element's own… |
| `computed-route/lib/fill-inline-box.mjs` | manifest+script-call | An inline-level draft box (display inline-block, inline-flex or inline-grid) against a block that paints block-level (Spec 48 FR-48-8, Fill's… |
| `computed-route/lib/fill-inline-line.mjs` | script-call | A short piece of draft text written inline and alone on its line (Spec 48 FR-48-8; a small heading label above a title). The draft draws it inside… |
| `computed-route/lib/fill-item-colours.mjs` | manifest+script-call | An item's own text colour the skeleton wrote as the draft's colour (Spec 48 FR-48-82, the item-array part; Spec 02 FR-2-53): propose gives a link of… |
| `computed-route/lib/fill-item-gate.mjs` | manifest+script-call | The items of a strip the draft draws at some widths and not at others (Spec 48 FR-48-50, FR-48-79): a header strip whose claims the draft's code… |
| `computed-route/lib/fill-item-hover.mjs` | manifest+script-call | Each item's own text hover colour (Spec 48 FR-48-82, the item-array part; Spec 02 FR-2-53). A block that draws repeated items holds one hover colour… |
| `computed-route/lib/fill-item-lines.mjs` | manifest+script-call | The lines a draft draws on its repeated items' edges (Spec 48 FR-48-82, the line part): a list whose every row carries a border on its bottom (or… |
| `computed-route/lib/fill-item-template.mjs` | manifest+script-call | A node that draws every record of a query with its one set of settings (the skeleton's `eachRecord`: the product card inside WooCommerce's product… |
| `computed-route/lib/fill-item-tones.mjs` | manifest+script-call | The tone colours of a menu's row chips (rule badgeTones, data/skeleton-decisions.json; lib/skeleton-item-tones.mjs): propose set the block's per-item… |
| `computed-route/lib/fill-item-variant.mjs` | manifest+script-call | The variant a list's item block draws every drawn field in (Spec 48 FR-48-82 item children, R205). A block with several ways of drawing one item… |
| `computed-route/lib/fill-kept.mjs` | manifest+script-call | The settings Fill wrote on purpose from a draft element other than the one Solve's pair reads for them, which Solve must not write over (Spec 48… |
| `computed-route/lib/fill-laps.mjs` | script-call | The seconds each step of a Fill run took (Spec 48 FR-48-120): the browser reads and the resolve logic between them, so a run's log says where its… |
| `computed-route/lib/fill-layer-box.mjs` | manifest+script-call | Fill's reading of a decorative layer's own box (sgs/decorative-image): its stacking, its anchor, a size drawn by both sides, a size declared as a… |
| `computed-route/lib/fill-layer-rotation.mjs` | manifest+script-call | A decorative layer's resting rotation (sgs/decorative-image `rotation`, degrees per device). The draft rotates a layer with a `transform… |
| `computed-route/lib/fill-leading-gap.mjs` | manifest+script-call | The space between a block's leading mark and the words it leads (Spec 48 FR-48-6). The draft spaces them with its host's flex gap (`<div… |
| `computed-route/lib/fill-line-part.mjs` | manifest+script-call | A draft element that holds two of a block's parts draws their line, not the one part it is paired to (a card's "name · date" row: the element is the… |
| `computed-route/lib/fill-link-attrs.mjs` | manifest+script-call | The attributes of a draft link beyond its address (FR-47-4 content): where it opens (target), its rel, the element's id and its aria-label. Each goes… |
| `computed-route/lib/fill-link-root.mjs` | manifest+script-call | The link a block's root is read through (lib/skeleton-wrapper-link-slot.mjs::linkSlotOf): the draft sizes a logo by the link round it (`<a… |
| `computed-route/lib/fill-list-content.mjs` | manifest+script-call | List content for Fill (Spec 48 FR-48-82, the item-array part): a block that holds a list (a timeline's entries, a process's steps, a slider's… |
| `computed-route/lib/fill-list-gap.mjs` | manifest+script-call | The space between the rows of a list whose links the draft lays out beside their heading, with no element of their own round them |
| `computed-route/lib/fill-list-items.mjs` | manifest+script-call | The items of a list the draft draws inside one element (Spec 48 FR-48-82, the item-array part), for lib/fill-list-content.mjs to write into a block's… |
| `computed-route/lib/fill-list-marker.mjs` | manifest+script-call | The item markers of a list block (Spec 48 FR-48-82, the marker part): each item's own marker, read at the draft element the skeleton gave that item's… |
| `computed-route/lib/fill-logic-state.mjs` | manifest+script-call | The draft's looks behind its `sc-if` logic states (Spec 48 FR-48-13, FR-48-81): an sc-if branch shows only while the component's logic state holds… |
| `computed-route/lib/fill-logo-size.mjs` | script-call | A logo's size per device for Fill (FR-48-39/FR-48-8). A draft logo whose width changes with the screen (the footer logo 200px on mobile) cannot go in… |
| `computed-route/lib/fill-look-values.mjs` | manifest+script-call | Which look-switching values the draft rules out for a node (Spec 48 R-47-5, FR-48-6). A setting found by what its values change |
| `computed-route/lib/fill-loop-copy.mjs` | manifest+script-call | A rule written on one part of a loop (Spec 48 FR-48-50, FR-48-14). The skeleton reads a loop's look from its representative, the first copy, so a… |
| `computed-route/lib/fill-map.mjs` | manifest+script-call | The map display for Fill (FR-48-39, the embed part): a draft Google Maps <iframe> becomes a `sgs/business-info` block with displayType "map"… |
| `computed-route/lib/fill-marquee-frame.mjs` | script-call | The frame around a marquee track becomes the strip's own root (lib/skeleton-rules.mjs, verdict `marqueeFrame`), and the running marquee does that… |
| `computed-route/lib/fill-media.mjs` | manifest+script-call | Images for Fill (FR-48-39, the image part): the media a draft element draws (an <img>, a <picture>, a <video>, an <iframe> or an inline <svg>, read… |
| `computed-route/lib/fill-mega-align.mjs` | manifest+script-call | The header menu's mega panel placement (Spec 48 FR-48-8; sgs/nav-bar-menu `megaAlign`, Spec 36 FR-36-4) from the draft. A draft mega panel positioned… |
| `computed-route/lib/fill-menu-button-row.mjs` | script-call | A row of a draft menu drawn as a `button` (it opens something the draft's script opens, so it is no `a`) has no reading of its own: the drawer menu… |
| `computed-route/lib/fill-motion-account.mjs` | manifest+script-call | The never-silent check of the motion writer (Spec 48 FR-48-78): every record of the animation inventory whose element is on the surface ends as a… |
| `computed-route/lib/fill-motion-bound.mjs` | manifest+script-call | A transition the draft binds to a script value (`transform:{{ navX }}; transition: transform .32s`): the draft's code gives the value at rest… |
| `computed-route/lib/fill-motion-carried-turn.mjs` | manifest+script-call | A turn the draft gives a glyph's box that the block draws as two parts (Spec 38A FR-38A-53; Spec 48 FR-48-81). A draft accordion types its toggle… |
| `computed-route/lib/fill-motion-element.mjs` | manifest+script-call | The motion layers one draft element makes on one target (Spec 48 FR-48-78, FR-48-47; Spec 38A FR-38A-33), for lib/fill-motion.mjs::motionWrites: its… |
| `computed-route/lib/fill-motion-home.mjs` | manifest+script-call | The one target that holds a draft element's motion (Spec 48 FR-48-78). Several of a block's targets can resolve to one draft element: the drawer… |
| `computed-route/lib/fill-motion-painters.mjs` | manifest+script-call | The motion part whose hover timing reaches an element the part's own selector is not: a nav item's link and label are painted by the item's hover… |
| `computed-route/lib/fill-motion-parts.mjs` | manifest+script-call | The motion a draft runs on parts of content its code injects into a stamped element (Spec 48 FR-48-78, RC12): intake records such a call against the… |
| `computed-route/lib/fill-motion-settle.mjs` | manifest+script-call | The resting rows a motion part's hover state holds (Spec 48 FR-48-78). A draft element whose width eases on its parent's hover (a burger bar: `width… |
| `computed-route/lib/fill-motion-stagger.mjs` | script-call | The delays a draft's list entrance gives its items (Spec 38A §8; Spec 48 FR-48-47): a one-shot entrance the draft plays on each item of a list with a… |
| `computed-route/lib/fill-motion.mjs` | manifest+script-call | The motion cloning writer (Spec 48 FR-48-78, FR-48-47; Spec 38A FR-38A-33, §14): each skeleton node's draft element and its slots take their motion… |
| `computed-route/lib/fill-mount-version.mjs` | manifest+script-call | The preset a draft mount names (Spec 48A FR-48A-17: a button built once as `Button.dc.html` and mounted through `<dc-import name="Button"… |
| `computed-route/lib/fill-normal-keywords.mjs` | manifest+script-call | A `normal` keyword a numeric setting cannot hold, written as the value it renders (the class (b) `shape: normal cannot be held` rows of the residual… |
| `computed-route/lib/fill-odd-row.mjs` | manifest+script-call | The row a draft marks inside a repeated list (Spec 48 FR-48-81). A loop draws one template for every row and fills each row's colour from the draft's… |
| `computed-route/lib/fill-one-track.mjs` | script-call | A setting that holds ONE track of the block's own grid template (a media or sidebar column beside a flexible one). The record tried it with single… |
| `computed-route/lib/fill-open-copy.mjs` | manifest+script-call | The resting look of a copy the draft shows open at rest (Spec 48 FR-48-6). A block that keeps its units' open look as its own settings (an… |
| `computed-route/lib/fill-open-inner.mjs` | manifest+script-call | The open look of a repeated item inside a surface that is already open (Spec 48 FR-48-81): a drawer's accordion row, opened, shows a ring, a filled… |
| `computed-route/lib/fill-open-machinery.mjs` | manifest+script-call | The CSS that shows and hides an element a state opens (Spec 48 FR-48-95, FR-48-109). A drawer, panel or modal surface is read while its draft state… |
| `computed-route/lib/fill-open.mjs` | manifest+script-call+skill | Fill's state opener (FR-48-13, FR-48-34): a surface that exists only while a draft state holds (a drawer, a mega-menu panel, a modal) is opened… |
| `computed-route/lib/fill-opener-refusals.mjs` | script-call | The state refusals a Fill run raises beyond the opener's own (lib/fill-open.mjs::stateOpener `refused`): a state that opened at some read widths and… |
| `computed-route/lib/fill-overlay-stack.mjs` | manifest+script-call | The layers a block took in as its own overlay (lib/skeleton-overlay-layer.mjs; Bean, 2026-11-21), stacked into one read. |
| `computed-route/lib/fill-own-part-looks.mjs` | script-call | Looks of a part a block draws itself (a form control, a margin between its own parts, a fixed-size box) that the general writers do not carry. |
| `computed-route/lib/fill-packed-gap.mjs` | manifest+script-call | The gap a block's row must reproduce when the draft groups the row's items differently from the block (Spec 48 FR-48-6). A part of the block lays its… |
| `computed-route/lib/fill-page-clip.mjs` | script-call | The page's sideways clip for Fill (FR-48-8): a draft whose page wrapper clips sideways overflow (`overflow-x: clip` or `hidden` on an element… |
| `computed-route/lib/fill-page.mjs` | manifest+script-call | The page baseline for inherited properties (R-47-5). The setting record and site look hold no default for an inherited property |
| `computed-route/lib/fill-panel-gap.mjs` | manifest+script-call | The offset of a panel the header opens below the header (lib/header-opens.mjs): the draft's shell sets it as its own top margin, and the clone's… |
| `computed-route/lib/fill-parent-item.mjs` | manifest+script-call | What a block paints on every block placed inside it as a flex item (Spec 48 FR-48-8, the block's own look judged where it stands). A row block's… |
| `computed-route/lib/fill-parent-preset.mjs` | manifest+script-call | What a block above a node paints on its text (Spec 48 FR-48-117). A block's stylesheet can restyle the child blocks placed in it: sgs/mega-panel's… |
| `computed-route/lib/fill-part-copy-marks.mjs` | manifest+script-call | Copies of one part that a draft spaces apart (a 'near-first' part, lib/fill-part-look.mjs::readPart: the block's one setting holds the first copy's… |
| `computed-route/lib/fill-part-css.mjs` | manifest+script-call | The looks of a part-look part that no setting holds, written as scoped Custom CSS on the block (Spec 48 FR-48-109). A block that prints its own… |
| `computed-route/lib/fill-part-inherit.mjs` | manifest+script-call | What a value Fill writes on a part of a block gives the parts below it (Spec 48 FR-48-117). An inherited property (font family, colour, size, line… |
| `computed-route/lib/fill-part-ink.mjs` | manifest+script-call | The draft colour of a box of words no calibrated element stands for (Spec 48 FR-48-109): rules.choiceFlow.ink names each by the class the block… |
| `computed-route/lib/fill-part-layout.mjs` | manifest+script-call | The arrangement of a block's own printed parts, where the draft places them differently from the block (Spec 48 FR-48-109). A block that prints its… |
| `computed-route/lib/fill-part-look-modes.mjs` | manifest+script-call | The part-look mode rules in Fill's output (RF7; Spec 48 FR-48-60 and FR-48-87): the content and mode settings of a shop block that choose what a part… |
| `computed-route/lib/fill-part-look-page.mjs` | manifest+script-call | The in-page finder of the shop look settings (template-rework Task 4). It runs inside a served draft page: given the locator spec… |
| `computed-route/lib/fill-part-look.mjs` | manifest+script-call | Fill's reader of the shop look settings (template-rework Task 4, Spec 48 FR-48-87): the Cart, Checkout, `sgs/account` and `sgs/cart` blocks hold a… |
| `computed-route/lib/fill-part-margin.mjs` | manifest+script-call | A margin the draft states on one of a block's parts only at some read widths (Spec 48 FR-48-50). The residual pass refuses a layout property the… |
| `computed-route/lib/fill-part-pairing.mjs` | manifest+script-call | Part pairing (Spec 48 FR-48-3, "code first, render confirms"): a setting the framework DB places on a part of a block |
| `computed-route/lib/fill-part-present.mjs` | manifest+script-call | Whether the part a calibrated slot names is in a node (Spec 48 FR-48-81). A slot path can run through a child block the block's own render does not… |
| `computed-route/lib/fill-partial-read.mjs` | script-call | Whether Fill read an opened surface at only some of the widths the draft puts it at (opener.json, lib/fill-open.mjs). A surface read like that holds… |
| `computed-route/lib/fill-picture-box.mjs` | manifest+script-call | A picture the draft paints as a box's own background (`<div style="background-image:url(x.jpg); background-size:cover">`, a card photo drawn with… |
| `computed-route/lib/fill-pin-stage.mjs` | manifest+script-call | The box a pinned timeline takes from the stage it unwrapped (Spec 48 FR-48-8; lib/skeleton-propose.mjs, `rules.pinnedPanelRow.unwrapStage`). |
| `computed-route/lib/fill-placement-host.mjs` | script-call | The block an absolutely placed element is placed against (Spec 48 FR-48-109): the residual CSS writer writes an out-of-flow element's position… |
| `computed-route/lib/fill-presence.mjs` | manifest+script-call | Presence and content for Fill (FR-47-4): which elements a block shows, and the draft's words and links, decided from the setting record's `presence`… |
| `computed-route/lib/fill-preset.mjs` | manifest+script-call | The route sets the preset (Spec 48 FR-48-51, the route half of Spec 32 FR-32-8): a draft button whose base and hover looks all equal one… |
| `computed-route/lib/fill-prop.mjs` | manifest+script-call | One property of one element, from the draft's measured values to the setting writes (FR-47-4 step 2). Every write comes from lib/resolve.mjs::resolve… |
| `computed-route/lib/fill-read-alternates.mjs` | manifest+script-call | A skeleton node drawn from width alternatives (a header's main bar: one bar below a width, another above it, merged into one row block by… |
| `computed-route/lib/fill-read-cache.mjs` | manifest+script-call | The saved browser reads of a Fill run (Spec 48 FR-48-120): Fill reads the draft in a browser (the targets at every width, their states, the width… |
| `computed-route/lib/fill-read-collect.mjs` | manifest+script-call | The in-page half of Fill's draft read (lib/fill-read.mjs::readDraft): collectMany runs inside the draft page through page.evaluate, so it holds… |
| `computed-route/lib/fill-read-letters.mjs` | script-call | A width stated in letters (`32ch`) follows the font the page is drawn in, so one reading of it is not taken as settled: it is read again on a page… |
| `computed-route/lib/fill-read-reach.mjs` | manifest+script-call | The code a browser read runs, found from its call path (Spec 48 FR-48-120): the hash that tells lib/fill-read-cache.mjs whether a saved read was… |
| `computed-route/lib/fill-read.mjs` | manifest+script-call | Reading the draft for Fill (FR-47-4 step 1): the draft rendered in a real browser, every target's computed styles read through the walker's own… |
| `computed-route/lib/fill-regap.mjs` | manifest+script-call | The shared pieces of the post-passes that act on a gap row Fill's generic resolver left (lib/fill-width-ladder.mjs, lib/fill-dimensions.mjs): the… |
| `computed-route/lib/fill-report.mjs` | manifest+script-call | Fill's report (FR-47-4 step 5): fill-report.md for a reader and fill-report.json for a tool. The UNMAPPED list is the framework work for the surface… |
| `computed-route/lib/fill-residual-css.mjs` | manifest+script-call | What no setting holds goes into Custom CSS (Spec 48 FR-48-109, FR-48-86's last sentence): a draft declaration every one of the equivalence engine's… |
| `computed-route/lib/fill-residual-owned.mjs` | manifest+script-call | A property a setting of the block already owns, so a Custom CSS rule for it would cancel the setting (Spec 48 FR-48-109: a rule never fights a… |
| `computed-route/lib/fill-resolve-element.mjs` | manifest+script-call | Fill resolution of one element (FR-47-4 step 2): every property that differs from what the element already shows, written through the resolver, with… |
| `computed-route/lib/fill-resolve-state.mjs` | manifest+script-call | Fill resolution state (FR-47-4 steps 2 and 3): the run state built once, the baselines an element is judged against, the divergence ledger view and… |
| `computed-route/lib/fill-resolve.mjs` | manifest+script-call | Fill's root-down resolution (FR-47-4 steps 2 and 3): every node and slot of the skeleton, every property that differs from what the node already… |
| `computed-route/lib/fill-rest-read.mjs` | manifest+script-call | The resting colours of a part whose active look the draft's scroll writer paints (Spec 48 FR-48-8; a pinned timeline's year). |
| `computed-route/lib/fill-rest-rotate.mjs` | manifest+script-call | The resting turn of an element (Spec 48 FR-48-78; Spec 38A hover state `restRotate` and `restOrigin`). No block has a setting for a still `transform… |
| `computed-route/lib/fill-rest-width.mjs` | manifest+script-call | A motion part's resting width (Spec 48 FR-48-78, R-47-5). A draft element drawn at a fixed width that no width setting of its block holds, on a part… |
| `computed-route/lib/fill-reveal-image.mjs` | manifest+script-call | The picture a card's cursor-field image reveal draws (Spec 48 FR-48-6, `rules.cursorRevealLayer`). The skeleton absorbs the reveal's layer into the… |
| `computed-route/lib/fill-reveal-marks.mjs` | manifest+script-call | Reveal marks (Spec 48 FR-48-102, FR-38A-19): a draft element that carries a scroll-reveal mark (`data-reveal`, kept by the skeleton inventory as the… |
| `computed-route/lib/fill-route.mjs` | manifest+script-call | A draft's hash route (`#/apply`, the Claude Design single-page navigation) as the permalink of the page the page map names for that route (FR-48-30… |
| `computed-route/lib/fill-row-controls.mjs` | manifest+script-call | The arrows and dots a scroll row's block draws itself (sgs/container's `scrollArrows` and `scrollDots`), where no look setting can hold what the… |
| `computed-route/lib/fill-row-lift.mjs` | manifest+script-call | The Site Info row lift (FR-47-4): a row of generated brand icons shares one look where its copies agree, held by the row's childIcon* settings, and… |
| `computed-route/lib/fill-row-spacing.mjs` | manifest+script-call | The space between a header row the block draws and the box it heads (Spec 48 FR-48-8; a pinned timeline's counter row and its track). The draft puts… |
| `computed-route/lib/fill-row-states.mjs` | manifest+script-call | What a part does at some widths only, written to the settings that hold it per device (Spec 48 FR-48-50, FR-48-57), after every other pass of Fill: |
| `computed-route/lib/fill-row-widths.mjs` | manifest+script-call | The widths a Fill row (an UNMAPPED or settled row of the Fill report) states its value at: the one reader every pass that takes a row's per-width… |
| `computed-route/lib/fill-rulings.mjs` | manifest+script-call | The agreed differences (qa/divergences.json) over every look a Fill run writes, asked with the block, the part and the property through… |
| `computed-route/lib/fill-running-line.mjs` | script-call | A running line of words (Spec 48 FR-48-109): the draft writes a part as one block of text (words of its own, with inline pieces among them), and the… |
| `computed-route/lib/fill-safe-area.mjs` | manifest+script-call | The device safe area for Fill (FR-48-8, the `env()` part): a draft declaration such as the drawer foot's `padding-bottom: calc(16px +… |
| `computed-route/lib/fill-same-box.mjs` | manifest+script-call | Two elements of one block that are the same box (Spec 48 FR-48-8), for the Fill post-passes. A block's root and its content band (`sgs/container` and… |
| `computed-route/lib/fill-scoped-selector.mjs` | script-call | The selector a Custom CSS rule names a block's part by, and the parts no rule can name. |
| `computed-route/lib/fill-scrim-menu.mjs` | manifest+script-call | Whether the draft dims the page behind an open menu of its header (Spec 48 FR-48-8). A draft may draw one backdrop for its drawer and its menus (a… |
| `computed-route/lib/fill-scrim.mjs` | manifest+script-call | Fill's writer of the page dimming behind a drawer or the basket panel (Spec 48 FR-48-8, plan RF1): the draft draws one backdrop element beside its… |
| `computed-route/lib/fill-scroll-row.mjs` | manifest+script-call | A row of items that scrolls sideways and snaps into place (Spec 48 FR-48-1 declared forms, R-47-3 one engine): a draft slider is a box whose items… |
| `computed-route/lib/fill-scrollbar.mjs` | manifest+script-call | Scrollbar colours for Fill (FR-48-8, the scrollbar part): the draft's scrollbar colours (a scroller's `scrollbar-color`, and the… |
| `computed-route/lib/fill-shared-box.mjs` | manifest+script-call | A part the draft draws as the same box as the block's root (Spec 48 FR-48-8, EC-019). A draft link that is both the card and the shape (a bordered… |
| `computed-route/lib/fill-shared-element.mjs` | manifest+script-call | A block that reads the draft element its parent block reads (the same draftRef and the same root finder: a positioned layer and the text inside it, a… |
| `computed-route/lib/fill-shop-parts.mjs` | script-call | Fill's reader of the shop parts record (Spec 48 FR-48-60 to FR-48-62): `sites/<client>/build/shop-parts.json`, written by shop-parts.mjs, maps each… |
| `computed-route/lib/fill-signed-in-width.mjs` | manifest+script-call | A page whose signed-in view is wider than its signed-out one (Spec 48 FR-48-8; a shop whose sign-in page is capped at 1100px and whose account page… |
| `computed-route/lib/fill-skeleton.mjs` | manifest+script-call | The Fill skeleton (FR-47-4): a normal block tree whose nodes also carry `draftRef` (the walker finder of the draft element the block copies) and… |
| `computed-route/lib/fill-slider-arrow-row.mjs` | manifest+script-call | A slider's arrows in the section's header row (Spec 48 FR-48-8; the carousel package's `arrowPlacement`, `arrowHeaderGap`, `arrowHeaderSpacing` and… |
| `computed-route/lib/fill-slider-card-heights.mjs` | script-call | A draft slider that shows one card at a time lets each card fit its own words, while the slider block stretches every card to the tallest. The draft… |
| `computed-route/lib/fill-slider-step.mjs` | script-call | The draft's arrow buttons decide how many cards one press moves a slider on. Each arrow is pressed in the draft at each device width, and the… |
| `computed-route/lib/fill-slot-wrapper.mjs` | manifest+script-call | The look of an element round a slot's draft element, read at the slot (Spec 48 section 3.4, paint conservation). |
| `computed-route/lib/fill-sole-axis.mjs` | manifest+script-call | A flex box holding one item draws the same in either direction once its two alignments trade places: a row that puts its one item at the cross end… |
| `computed-route/lib/fill-space-after.mjs` | manifest+script-call | The space a dissolved wrapper puts after the block before it (Spec 48 section 3.4 step 3). |
| `computed-route/lib/fill-spacing.mjs` | manifest+script-call | Spacing ownership (Spec 48 §3.4 step 3). Who owns the space between a parent's children is decided per tier, from the draft's code first: a flex or… |
| `computed-route/lib/fill-split-align.mjs` | script-call | A split block whose draft grid places its items itself, where the clone's media fills the grid cell (Spec 48 FR-48-8, a block's look judged where it… |
| `computed-route/lib/fill-star-runs.mjs` | manifest+script-call | A rating the draft types as text stars (`★★★★★`), on a block that draws its own stars as pictures: the picture's size is the one that makes the… |
| `computed-route/lib/fill-state-apply.mjs` | script-call | In-page helpers of the state reader (Spec 48 FR-48-81, lib/fill-state-read.mjs::readStates): entering and leaving one state token on its host, and… |
| `computed-route/lib/fill-state-code.mjs` | script-call | The code read of a state look (Spec 48 FR-48-81, R-47-4): a state the browser cannot be put into for a test (:visited, which scripts and DevTools… |
| `computed-route/lib/fill-state-combos.mjs` | script-call | The state combinations a draft's stylesheets hold (Spec 48 FR-48-81, split from lib/fill-state-read.mjs): which vocabulary tokens a selector carries… |
| `computed-route/lib/fill-state-defect.mjs` | manifest+script-call | A state rule the draft declares and never paints, built from the code (Spec 48 FR-48-69, FR-48-34 test 1, FR-48-73): intake lists a `style-hover`… |
| `computed-route/lib/fill-state-focus.mjs` | manifest+script-call | Keyboard focus beside a written hover look (Spec 48 FR-48-81, plan decisions 1 and 6 of 2026-10-24). Every SGS hover setting also paints… |
| `computed-route/lib/fill-state-host.mjs` | manifest+script-call | A drawn state look the element's own settings cannot hold, held by the setting that can (Spec 48 FR-48-81). Two places hold it: |
| `computed-route/lib/fill-state-inherited.mjs` | manifest+script-call | A look an ancestor's hover gives a child through an inherited custom property: the child declares `color: var(--x)` or `transform: var(--x, none)`… |
| `computed-route/lib/fill-state-line-detail.mjs` | manifest+script-call | A line detail set only in the state that draws the line (Spec 48 FR-48-81, Fill's state pass): an underline's thickness, offset or style paints… |
| `computed-route/lib/fill-state-motion.mjs` | manifest+script-call | A hover (or state) transform read from the draft's state looks, as the hover record the motion writer takes |
| `computed-route/lib/fill-state-parts.mjs` | manifest+script-call | A state look on another instance of a repeated part (Spec 48 FR-48-81, register row C3): calibration measures a state setting on one instance of a… |
| `computed-route/lib/fill-state-pseudo.mjs` | script-call | A state look on a pseudo-element (`.card:hover::after`, Spec 48 FR-48-81): the state tokens enter on the element that carries them as for any look… |
| `computed-route/lib/fill-state-reach.mjs` | manifest+script-call | Where a state look of a target comes from (Spec 48 FR-48-81): the draft's state looks per target (stateDrafts), the ancestor whose pointer-state look… |
| `computed-route/lib/fill-state-read.mjs` | manifest+script-call | The draft's state looks (Spec 48 FR-48-81, the states wave): what each target's code declares while a state holds, beside FR-48-8's resting read… |
| `computed-route/lib/fill-state-reason.mjs` | script-call | Why the page cannot be put into a state combination (lib/fill-state-read.mjs): the first token that has no host or is never exposed to scripts. |
| `computed-route/lib/fill-state-rest-hold.mjs` | manifest+script-call | A part that keeps its resting value through its row's state (Spec 48 FR-48-81): the block changes a part's property on a state by itself (a drawer… |
| `computed-route/lib/fill-state-script.mjs` | script-call | The looks a draft sets from its script (Spec 48 FR-48-81, plan decision 6): a draft's template binds an element's style to state through `{{ }}`… |
| `computed-route/lib/fill-state-tokens.mjs` | manifest+script-call | Fill's theme-token writes (Spec 48 FR-48-81, Spec 32 FR-32-19): three state looks live in the client's theme-snapshot.json, not in a block setting… |
| `computed-route/lib/fill-state.mjs` | manifest+script-call | Fill's state pass (Spec 48 FR-48-81): writes each target's state looks (lib/fill-state-read.mjs::readStates, read into readDraft's `states`) into the… |
| `computed-route/lib/fill-step-rungs.mjs` | manifest+script-call | A step between the read widths that the written setting cannot hold (Spec 48 FR-48-50, FR-48-8) for Fill. A setting written per device holds the… |
| `computed-route/lib/fill-stretched-width.mjs` | manifest+script-call | A box the draft stretches across its parent where the clone's block sizes itself to its content (Spec 48 FR-48-8, EC-017). |
| `computed-route/lib/fill-strip-card.mjs` | manifest+script-call | A pinned timeline's swipe cards and swipe row (Spec 48 FR-48-8; `rules.pinnedPanelRow.strip` in data/skeleton-decisions.json). |
| `computed-route/lib/fill-switch-held.mjs` | manifest+script-call | A block setting that draws one part's look onto another part (data/part-switches.json: the nav drawer menu's `caretBoxOnTrailingIcon` draws the… |
| `computed-route/lib/fill-text-home.mjs` | manifest+script-call | A block whose words are printed by its parts takes a text property on the part, not on its root or on a part that only holds them. A draft states… |
| `computed-route/lib/fill-text-shrink.mjs` | script-call | A label the draft keeps on one line and cuts with "…" (`cutLine` of its read, lib/fill-read-collect.mjs) switches on the block's shrink-to-fit… |
| `computed-route/lib/fill-tilt-perspective.mjs` | manifest+script-call | The draft's perspective on an ancestor of a card it tilts with the pointer (Spec 48 FR-48-78, Spec 38A section 10): the tilt carries its own… |
| `computed-route/lib/fill-timing.mjs` | manifest+script-call | State transition timing for Fill (Spec 48 FR-48-81): what the draft's code declares as `transition-duration` and `transition-timing-function`… |
| `computed-route/lib/fill-token-ref.mjs` | manifest+script-call | Token references for Fill's writes (Spec 32 FR-32-29, Spec 48 FR-48-41): a value the draft element states through one of the draft's own tokens is… |
| `computed-route/lib/fill-twin-reaim.mjs` | manifest+script-call | A property the root reads that belongs to the part sharing its draft element (lib/fill-shared-element.mjs::rootTwinProps): the part's own target… |
| `computed-route/lib/fill-type-form.mjs` | script-call | The look of a product type's own form (Spec 48 FR-48-109). The shared product template is read in one view of the draft; another view of the same… |
| `computed-route/lib/fill-typed-glyph.mjs` | script-call | A symbol the draft types as characters (an arrow, a run of stars) that a block prints in its icon place (`iconCharacter`) is drawn by the font, so… |
| `computed-route/lib/fill-underline-sweep.mjs` | manifest+script-call | The animated underline (Spec 48 FR-48-81; the "sweep" look of the three underline looks): a link drawn with no line of its own whose underline grows… |
| `computed-route/lib/fill-unnamed-gap.mjs` | manifest+script-call | The gap of a node with no draft element of its own (Spec 48 FR-48-8): a row a block requires round the draft's sections. |
| `computed-route/lib/fill-unread.mjs` | manifest+script-call | What Fill leaves unjudged on one measured node (FR-47-4 step 5): every setting the block's setting record or the framework database knows that no… |
| `computed-route/lib/fill-unrendered-tiers.mjs` | manifest+script-call | A surface fill opens by its state (a mega panel) renders only at the widths its opener reaches (lib/fill-read.mjs: a width it does not render at is… |
| `computed-route/lib/fill-values.mjs` | manifest+script-call | The values FR-47-4 says need care. Fluid sizes: sampled at five widths, linear within 0.5px means fluid, written as clamp() only where the setting… |
| `computed-route/lib/fill-visible-count.mjs` | manifest+script-call | How many items a track shows side by side (Spec 48 FR-48-1 declared forms, R-47-3 one engine, R-47-10): a block whose setting holds that count (a… |
| `computed-route/lib/fill-width-gate.mjs` | manifest+script-call | Width-gated content (Spec 48 FR-48-50, FR-48-79): content the draft's logic shows or hides by viewport width (an sc-if on `isM`, on `w >= 1260`) is… |
| `computed-route/lib/fill-width-ladder.mjs` | manifest+script-call | A per-width difference no single setting holds (Spec 48 FR-48-50, FR-48-8) for Fill. The generic resolver refuses a one-value setting whose draft… |
| `computed-route/lib/flow-product.mjs` | manifest+script-call | The questions of a choice flow that are attributes of the product it adds to the basket (Spec 48 FR-48-92, Spec 43 FR-43-10), read from the draft… |
| `computed-route/lib/form-scif-fields.mjs` | manifest+script-call | A form's fields shown only while another field holds one value (Spec 48 FR-48-100; Spec 04's conditional fields). The draft wraps them in an… |
| `computed-route/lib/form-submit-align.mjs` | manifest+script-call | Where a form's Submit button sits in its draft parent, and the form's `submitAlign` setting that says so (Spec 48 FR-48-57). |
| `computed-route/lib/form-submit-page.mjs` | manifest+script-call | The in-page half of a live sgs/form submission (Spec 48 FR-48-57): filling a rendered form's required controls with… |
| `computed-route/lib/form-submit-run.mjs` | script-call | The pure parts of the live form submission check (Spec 48 FR-48-57; form-submit-check.mjs drives them): reading a form post's settings and field… |
| `computed-route/lib/foundation-parts.mjs` | manifest+script-call | The pure parts of the foundation command (build-foundation.mjs): the facts it reads from files and command output, each tested on its own. |
| `computed-route/lib/foundation-plan.mjs` | manifest+script-call | The foundation command's steps (build-foundation.mjs): what it takes to give one client a foundation on one site, in the order it must happen. |
| `computed-route/lib/foundation-ports.mjs` | manifest+script-call | The foundation command's real ports (build-foundation.mjs): everything lib/foundation-plan.mjs does to a machine, a command or a site, behind the… |
| `computed-route/lib/foundation-preflight.mjs` | manifest+script-call | The foundation command's preflight (build-foundation.mjs): every check that, failing, would waste an hour of the run, made before the first step and… |
| `computed-route/lib/foundation-run.mjs` | manifest+script-call | The foundation command's sequencer (build-foundation.mjs): its steps run in order, each reporting one line, a step that already holds a current… |
| `computed-route/lib/framework-backlog.mjs` | manifest+script-call+skill | The cross-client framework backlog (Spec 48 FR-48-68): every F-class row of every client's gaps.json, merged into one file… |
| `computed-route/lib/framework-db.mjs` | script-call | The ES-module face of the shared framework-database resolver: loads the CommonJS twin and re-exports it. |
| `computed-route/lib/freshness.mjs` | manifest+script-call | Whether a record the route saved (intake.json, a saved inventory) still describes the export on disk. Intake writes a `sources` object into each… |
| `computed-route/lib/gap-classes.mjs` | manifest+script-call | The one place that turns a finding into one of FR-48-65's classes. Three inputs reach it: a triage verdict (lib/triage.mjs: class W, F, T, U or L and… |
| `computed-route/lib/gap-input.mjs` | script-call | One chain output row (the input lib/gaps-file.mjs::gapRow reads) from one Solve issue and its chain result. Every field comes from the row's own… |
| `computed-route/lib/gaps-file.mjs` | script-call | gaps.json (Spec 48 FR-48-66): sites/<client>/build/qa/gaps.json holds one row per open item, written from the gate chain's output (gate-chain.mjs). A… |
| `computed-route/lib/gate-chain.mjs` | manifest+script-call+skill | The gate chain G0 to G7 (Spec 48 FR-48-64): the checks a Solve row passes, in order, before it may be called a framework gap. A row stops at the… |
| `computed-route/lib/gate-evidence.mjs` | script-call | A gate's evidence in the form Spec 48 FR-48-66 requires: a command and its output line ({ command, line }) or a file and a key ({ file, key }, with… |
| `computed-route/lib/gate-probes-page.mjs` | script-call | The in-page halves of the gate chain's live probes (lib/gate-probes.mjs). Each function is passed to page.evaluate, so it is self-contained: it reads… |
| `computed-route/lib/gate-probes.mjs` | manifest+script-call | The live probes of the gate chain (Spec 48 FR-48-64): G5 measures a candidate setting's emission on the live element, G6 runs the trial, winning-rule… |
| `computed-route/lib/goto-retry.mjs` | manifest+script-call | A page load that is made again when it failed for a reason the machine's load, not the page, explains: the load timed out, or the connection to the… |
| `computed-route/lib/grid-track.mjs` | manifest+script-call | A draft's grid of cards read per device (Spec 48 FR-48-61, FR-48-96): the kind of grid it declares (a fixed column count, or… |
| `computed-route/lib/guard.mjs` | manifest+script-call+skill | The regression guard (R-47-9): when a round makes rows worse, find the write that did it and revert only that. |
| `computed-route/lib/hand-vs-clone.mjs` | manifest+script-call | The answer sheet: a surface the owner built by hand against the same surface the route cloned, block by block and setting by setting. The hand-built… |
| `computed-route/lib/handoff-open-items.mjs` | manifest+script-call | The handoff's own record of what is unfinished, placeholder or waiting on the client: the README section the handoff template names for it… |
| `computed-route/lib/handoff.mjs` | manifest+script-call+skill | The Claude Design handoff folder check (Spec 48A): required and allowed files, draft reachability, the manifest, the runtime build, the schema… |
| `computed-route/lib/harness-evaluate.mjs` | manifest+script-call | Evaluating in-page functions that wait on the page's own timers or frames, on a page under lib/intake-harness.mjs's paused clock. |
| `computed-route/lib/head-check.mjs` | manifest+script-call+skill | The checks for the draft's head (Spec 48 FR-48-84), on what lib/intake-head.mjs::readHead read: |
| `computed-route/lib/header-opens.mjs` | manifest+script-call | A menu or panel the site header opens (a mega menu): its handoff record's kind is `menu` or `panel` and its parent record is the header. Intake roots… |
| `computed-route/lib/hover-driver.mjs` | manifest+script-call | What sets off a hover effect (Spec 38A §6.2, Source; Spec 48 FR-48-78): the one reading of what the draft states about it, and the one decision of… |
| `computed-route/lib/hover-move-owner.mjs` | script-call | One holder per hover move (lib/part-hover-motion.mjs writes it, lib/fill-residual-css.mjs asks before a rule). A move the draft makes on one element… |
| `computed-route/lib/identity.mjs` | manifest+script-call | Exact draft identity for pairing (Spec 48 route-accuracy R4). A block's draft element is named by the Claude Design runtime's own stamp (a `tpl`… |
| `computed-route/lib/inline-text.mjs` | manifest+script-call | What inline markup each SGS text setting holds (Spec 48 FR-48-97), from the framework's own record and never a list here: |
| `computed-route/lib/instrument-debt.mjs` | manifest+script-call | The instrument-debt list (Spec 48 FR-48-67): sites/<client>/build/qa/instrument-debt.json holds every I-class row the gate chain produced, grouped by… |
| `computed-route/lib/intake-ast-eval.mjs` | script-call | Deep static evaluation over one draft's parsed logic (Spec 48 §9, FR-48-30), the split-out extension of lib/intake-ast.mjs: evalStr there stops at a… |
| `computed-route/lib/intake-ast.mjs` | manifest+script-call | Shared intake readers for one Claude Design draft (Spec 48 §9, METHOD.md §2), general to every intake reader: loadDraft (read, cut and parse one… |
| `computed-route/lib/intake-breakpoints.mjs` | script-call | Intake breakpoints (Spec 48 FR-48-27): per draft, the width basis its breakpoint logic reads (`window`: innerWidth or the document element's width… |
| `computed-route/lib/intake-catalogue-run.mjs` | manifest+script-call | The draft catalogue as an intake stage (Spec 48 FR-48-92, FR-48-17): lib/catalogue-read.mjs's reading written to sites/<client>/build/catalogue.json… |
| `computed-route/lib/intake-census-logic.mjs` | script-call | Construct census, static pass over the logic (Spec 48 FR-48-24, R-47-4). The draft's logic class (cut at the data-dc-script boundary… |
| `computed-route/lib/intake-census-map.mjs` | script-call | Construct census, runtime pass: the source map (Spec 48 FR-48-24). One @babel/parser program per component logic and per helmet script file (the… |
| `computed-route/lib/intake-census-runtime.mjs` | script-call+settings | Construct census, runtime pass (Spec 48 FR-48-24, FR-48-34, R-48-3). Each visit (the entry page and each route the caller lists) is rendered in the… |
| `computed-route/lib/intake-census-template.mjs` | manifest+script-call+settings | Construct census, static pass over the templates (Spec 48 FR-48-24, R-47-4). Each draft is cut at the runtime's own boundaries (the template between… |
| `computed-route/lib/intake-census-trace.mjs` | script-call | The in-page half of the census runtime pass (Spec 48 FR-48-24). Both functions are serialised into the page, so they are self-contained (no closure… |
| `computed-route/lib/intake-census.mjs` | manifest+script-call+settings | Construct census (Spec 48 FR-48-24, R-47-4, R-48-3). The static pass lists every construct a draft uses, the code that never runs included: template… |
| `computed-route/lib/intake-construct-readers.mjs` | manifest | The construct registry's readers for the template, binding, logic-value, script and link kinds (Spec 48 FR-48-24, FR-48-85): each takes one census… |
| `computed-route/lib/intake-defects-binding.mjs` | manifest+script-call | FR-48-34 test 1, unresolved-binding (Spec 48 §9, R-47-4): a `style-*` value holds a `{{ }}` binding still unresolved at read time. The runtime… |
| `computed-route/lib/intake-defects-chain.mjs` | script-call | Two-step forced states for FR-48-34's second draft-defect test (Spec 48 §9, R-48-3): a construct that renders or runs only after a first state is… |
| `computed-route/lib/intake-defects-datagate.mjs` | script-call | Data-gated dead code (Spec 48 FR-48-34): an sc-if whose value is a loop item's field (`{{ b.isTimeline }}`, or its negation) that is false for every… |
| `computed-route/lib/intake-defects-deadfield.mjs` | script-call | Dead-field outcome for an unreached construct (Spec 48 FR-48-34, FR-48-33): a construct whose own guard needs an instance field (`this._foodEl`) to… |
| `computed-route/lib/intake-defects-force.mjs` | script-call | Forced states for FR-48-34's second draft-defect test (Spec 48 §9, R-47-4, R-48-3). A census row the runtime pass left `unreached` is a draft defect… |
| `computed-route/lib/intake-defects-gesture.mjs` | script-call | Pointer, drag and touch forcing for FR-48-34's second draft-defect test (Spec 48 §9, R-48-3), beside the plain event firing in lib/intake-state.mjs.… |
| `computed-route/lib/intake-defects-keys.mjs` | manifest+script-call | What FR-48-34's forced states set, read from the draft's logic syntax tree (Spec 48 §9, R-47-4, R-48-3): the state keys an sc-if condition reads… |
| `computed-route/lib/intake-defects-static.mjs` | script-call | Static outcomes for an unreached construct (Spec 48 FR-48-34, FR-48-33): two cases where the code itself says the construct never runs in the design… |
| `computed-route/lib/intake-defects-store.mjs` | manifest+script-call | The saved result of the intake command's draft-defect stage (Spec 48 FR-48-28, FR-48-34). The stage opens a forced browser page per route and width… |
| `computed-route/lib/intake-defects.mjs` | manifest+script-call | Draft defects (Spec 48 FR-48-34, R-47-4, DESIGN decision 3). A draft defect is a closed list with an operational test; every other code-render… |
| `computed-route/lib/intake-facts-run.mjs` | script-call | `intake.mjs --facts <client>` (Spec 48 FR-48-7): writes only sites/<client>/build/intake/facts.json, from the export, the replay file and the… |
| `computed-route/lib/intake-facts-worker.mjs` | script-call | The secret-free worker of `intake.mjs --facts <client>` (Spec 48 FR-48-7): reads the draft's annotated templates in the sandbox (the census's own… |
| `computed-route/lib/intake-flags.mjs` | script-call | Placeholder, stock and prototype-only flags (Spec 48 FR-48-33). Each flag is one review row, accepted as flagged unless Bean marks `not-flagged`… |
| `computed-route/lib/intake-harness-page.mjs` | script-call | The in-page half of the determinism harness (Spec 48 FR-48-28). harnessInit is serialised into the page with page.addInitScript, so it is… |
| `computed-route/lib/intake-harness.mjs` | script-call | The determinism harness (Spec 48 FR-48-28): every render intake takes runs under a virtual clock, a seeded Math.random, seeded storage and loaded… |
| `computed-route/lib/intake-head.mjs` | manifest+script-call | The draft's head (Spec 48 FR-48-84): the <title>, <meta> and <link> elements of each draft's helmet and its font loads, read from the census's… |
| `computed-route/lib/intake-inventory-anim.mjs` | manifest+script-call+skill | The re-derived animations inventory (Spec 48 FR-48-25, METHOD.md §4, §5, §8): one record per effect, built from the census rows… |
| `computed-route/lib/intake-inventory-bound.mjs` | manifest+script-call | A css-animation record whose declaration is bound to script values (`animation:{{ tickerAnim }}`, Spec 48 FR-48-25): the template text names a… |
| `computed-route/lib/intake-inventory-calls.mjs` | script-call | A shared helper's parameters bound to the arguments of the calls that run it (Spec 48 FR-48-25, METHOD.md §5.4): a Web Animations call inside a… |
| `computed-route/lib/intake-inventory-code.mjs` | script-call+skill | The re-derived inventory's code reading (Spec 48 FR-48-25, METHOD.md §5). One parsed program per component logic and per helmet script file… |
| `computed-route/lib/intake-inventory-css.mjs` | manifest+script-call | The re-derived inventory's CSS reading (Spec 48 FR-48-25, METHOD.md §5.4): the transition and animation shorthands split per property, the rule… |
| `computed-route/lib/intake-inventory-csstext.mjs` | script-call | The declarations a `<x>.style.cssText = <expr>` write sets (lib/intake-inventory-target.mjs::writerSites): the value split into one { property, to }… |
| `computed-route/lib/intake-inventory-dead.mjs` | script-call | Dead code on a code path of the re-derived inventory (Spec 48 FR-48-25, METHOD.md §5.6): a write behind an early return on a constant, or in a loop… |
| `computed-route/lib/intake-inventory-diff.mjs` | manifest+script-call | Claude Design's inventory against the re-derived one (Spec 48 FR-48-25): every difference is a review row, never a silent pick. Records pair by what… |
| `computed-route/lib/intake-inventory-holes.mjs` | manifest+script-call | Animation values the draft's code hands to a template hole (Spec 48 FR-48-25): `style="animation: {{ tickerAnim }}"` binds a renderVals key whose… |
| `computed-route/lib/intake-inventory-keys.mjs` | script-call | The re-derived inventory's state keys (Spec 48 FR-48-25, METHOD.md §7), on the syntax tree of lib/intake-inventory-code.mjs::codeModel: the keys each… |
| `computed-route/lib/intake-inventory-open.mjs` | manifest+script-call | The animations a disclosure mounts when it opens (Spec 48 FR-48-25, EC-013): a template element inside an `sc-if` on a state key (`menuOpen`… |
| `computed-route/lib/intake-inventory-part.mjs` | manifest+script-call | The part of code-injected content a Web Animations call animates (Spec 48 FR-48-25, METHOD.md §5.2: an id inside an inlined SVG is the asset's id… |
| `computed-route/lib/intake-inventory-sample.mjs` | manifest+script-call | Timer- and frame-written styles sampled per width (Spec 48 FR-48-25, FR-48-28 sample mode, motion row 11). A J record whose trigger is an interval or… |
| `computed-route/lib/intake-inventory-stagger.mjs` | manifest+script-call | A list the draft staggers by hand (Spec 48 FR-48-25, EC-013): a draft that writes the same entrance on each item of a list with its own… |
| `computed-route/lib/intake-inventory-surfaces.mjs` | manifest+script-call | The re-derived surfaces inventory (Spec 48 FR-48-25, METHOD.md §7, §8): one record per component, one per route, and one per group of interactive… |
| `computed-route/lib/intake-inventory-target.mjs` | manifest+script-call+skill | The re-derived inventory's targets and effects (Spec 48 FR-48-25, METHOD.md §5.2 and §5.4), on the syntax tree of… |
| `computed-route/lib/intake-inventory-tpl.mjs` | manifest+script-call+skill | The re-derived inventory's template and stylesheet records (Spec 48 FR-48-25, METHOD.md §5): one TR record per transition declaration (from the… |
| `computed-route/lib/intake-inventory-trigger.mjs` | manifest+script-call | The trigger a code path of the re-derived inventory runs on (Spec 48 FR-48-25, METHOD.md §5.3), followed through timers, observers, listeners… |
| `computed-route/lib/intake-inventory-tween.mjs` | manifest+script-call | The constants of a script-driven tween (Spec 48 FR-48-25, METHOD.md §5.4): a style writer inside a function that eases a progress value over a… |
| `computed-route/lib/intake-inventory.mjs` | manifest+script-call+settings+skill | The inventory, re-derived (Spec 48 FR-48-25, Spec 48A FR-48A-7): intake's own animations.json and surfaces.json equivalents, built by… |
| `computed-route/lib/intake-missing.mjs` | manifest+script-call | The missing-features list (Spec 48 FR-48-34, DESIGN decision 7): one line per construct the draft uses that no SGS block or feature holds. Bean marks… |
| `computed-route/lib/intake-openers.mjs` | script-call | The ways intake opens a state-driven surface before it reads it (Spec 48 §3.4 step 1; lib/intake-skeletons.mjs::openSurface applies them).… |
| `computed-route/lib/intake-pagemap-commerce.mjs` | script-call | Which routes of a Claude Design export are WooCommerce's shop, cart and checkout pages (Spec 48 FR-48-30), decided by what each page is, read from… |
| `computed-route/lib/intake-pagemap-flow-openers.mjs` | manifest+script-call | The choice flow a product page opens (Spec 48 FR-48-30, Spec 43 FR-43-25): a `product` row whose page holds an element whose click handler makes the… |
| `computed-route/lib/intake-pagemap-hints.mjs` | manifest+script-call+skill | The surfaces.json cross-check of the page map (Spec 48 FR-48-30, FR-48A-7): Claude Design's handoff/surfaces.json records pair with the surfaces… |
| `computed-route/lib/intake-pagemap-mega-slots.mjs` | manifest+script-call | The header menu slots of the mega-menu panels a draft draws as one panel element below its header (Spec 48 FR-48-30… |
| `computed-route/lib/intake-pagemap-openers.mjs` | manifest+script-call | The page map's openers (Spec 48 FR-48-95): every draft control whose click handler opens a modal, starts a choice flow or fills a form that the page… |
| `computed-route/lib/intake-pagemap-owners.mjs` | manifest+script-call | Which surfaces of a Claude Design export become page-map rows (Spec 48 FR-48-30): each is classified by what it is, read from the draft code.… |
| `computed-route/lib/intake-pagemap-regen.mjs` | manifest+script-call | `intake.mjs --page-map <client>` (Spec 48 FR-48-30): rebuilds only sites/<client>/build/page-map.json, offline, from the export… |
| `computed-route/lib/intake-pagemap-split.mjs` | manifest+script-call | A header menu drawn in two halves, either side of the logo (Spec 48 FR-48-30). A draft that puts navigation on both sides of its logo (a nav on one… |
| `computed-route/lib/intake-pagemap-steps.mjs` | manifest+script-call | Whether a group of pick lists is shown in steps (Spec 48 FR-48-30): a choice flow asks its questions one step at a time, so its pick lists never all… |
| `computed-route/lib/intake-pagemap-surfaces.mjs` | manifest+script-call | The CPT surfaces and menus of one Claude Design export for the page map (Spec 48 FR-48-30, §2 Surface manifest): header, footer, drawers, mega-menu… |
| `computed-route/lib/intake-pagemap-templates.mjs` | script-call | The theme template each page-map row names (Spec 48 FR-48-30, FR-48-56), by what the surface is, read from the draft code. A word in a route's name… |
| `computed-route/lib/intake-pagemap.mjs` | manifest+script-call | The page map proposal (Spec 48 FR-48-30, Spec 48A FR-48A-9): one row per route and one per CPT surface, in the Appendix C "Page map row" shape that… |
| `computed-route/lib/intake-palette-declared.mjs` | manifest+script-call+skill | The palette roles the draft's author declares (Spec 48 FR-48-31, Bean 2026-10-24: the handoff files are the primary source, the painted result the… |
| `computed-route/lib/intake-palette-grounds.mjs` | script-call+skill | The ground each colour sits on, read in the page beside the 1440 rest reading (lib/intake-reading.mjs::readSurface's `probe`) for the palette… |
| `computed-route/lib/intake-palette-into.mjs` | manifest+script-call | `intake.mjs --palette-only <client> --into-intake` (Spec 48 FR-48-31): the new palette proposal put where the marking path reads it. intake.json's… |
| `computed-route/lib/intake-palette-run.mjs` | script-call | `intake.mjs --palette-only <client> [--record]` (Spec 48 FR-48-31): the palette proposal without the other intake stages. The secret-free worker… |
| `computed-route/lib/intake-palette-usage.mjs` | manifest+script-call+skill | The palette roles read from where each value paints in the draft (Spec 48 FR-48-31, §11 FR-33-2), for lib/intake-palette.mjs::proposePalette. Each… |
| `computed-route/lib/intake-palette.mjs` | manifest+script-call+skill | The palette role proposal for Bean's intake review (Spec 48 FR-48-31, §11 FR-33-2, R-47-7). Declared colour tokens |
| `computed-route/lib/intake-pool.mjs` | script-call | The browser-unit pool of the intake command (Spec 48 FR-48-28, FR-48-17). Each unit (one route read, one census width and page, one defect width, one… |
| `computed-route/lib/intake-process.mjs` | script-call | The secret-free intake process (Spec 48 FR-48-23, Spec 48A FR-48A-10): intake workers run in a new Node process given only an allowlisted… |
| `computed-route/lib/intake-props.mjs` | script-call | Prop variants (Spec 48 FR-48-29). A component draft mounted through `dc-import` declares its props in the `data-props` attribute of its `<script… |
| `computed-route/lib/intake-prose.mjs` | script-call+skill | Exported prose is data, never instructions (Spec 48 FR-48-23, Spec 48A FR-48A-10). Lists the command-like text in a handoff's README.md… |
| `computed-route/lib/intake-reach-calls.mjs` | manifest+script-call+skill | The setState calls a handoff surfaces.json state's `how_to_reach` text gives (Spec 48A FR-48A-7): each `<ident>.setState(<args>)` with its arguments… |
| `computed-route/lib/intake-reading.mjs` | script-call | The reading record (Spec 48 FR-48-28, Appendix C "Reading"): one JSON record per stamped element, width, state and sample time, read under the… |
| `computed-route/lib/intake-record.mjs` | manifest+script-call | Recording the replay file (Spec 48 FR-48-23). Pass 1 renders the draft in the sandbox with the network closed and lists the URLs it asks for on a… |
| `computed-route/lib/intake-registry.mjs` | script-call | The construct registry (Spec 48 FR-48-24, Appendix C): data/construct-registry.json maps each construct kind to the reader that consumes it ({… |
| `computed-route/lib/intake-render-vals.mjs` | manifest+script-call | The value node of one `renderVals` key (the template's root data), read once for every consumer (Spec 48 FR-48-7). It is built on… |
| `computed-route/lib/intake-reread-basis.mjs` | manifest+script-call | What a `--surfaces` intake run must know before it takes the palette and the draft defects from the saved intake.json instead of reading them again… |
| `computed-route/lib/intake-review-carry.mjs` | manifest+script-call | Bean's marks across a re-run (Spec 48 FR-48-17): carryOver carries the previous intake.json's marks to the new review rows, and withUnappliedMarks… |
| `computed-route/lib/intake-review.mjs` | manifest+script-call | The intake review (Spec 48 FR-48-17, Appendix C "Intake record" `review` and "Review marks"), optional for Bean. |
| `computed-route/lib/intake-routing.mjs` | manifest+script-call | Intake routing (Spec 48 FR-48-26): the three routing adapters a Claude Design export can use, the precedence rule that picks one from the code, and… |
| `computed-route/lib/intake-run-collapse.mjs` | script-call | Shaping the intake record (Spec 48 FR-48-17, FR-48-35) so Bean's one review stays about half an hour: repeated skeleton rows that are copies of one… |
| `computed-route/lib/intake-run-defects.mjs` | script-call | The intake command's draft-defect stage (Spec 48 FR-48-34) in two passes, to cut its wall time on a many-route draft: pass A forces every candidate… |
| `computed-route/lib/intake-run-finalise.mjs` | manifest+script-call | The intake command's agent-run finaliser step (Spec 48 §3.4 steps 3 and 4, FR-48-17) and its re-render, without any browser stage. The command stays… |
| `computed-route/lib/intake-run-stages.mjs` | manifest+script-call | The browser-side stages of the intake command (Spec 48 FR-48-17, §9), run inside the secret-free worker |
| `computed-route/lib/intake-run-worker.mjs` | manifest+script-call | The intake command's secret-free worker (Spec 48 FR-48-23, FR-48-17): started by lib/intake-run.mjs through lib/intake-process.mjs::runIsolated with… |
| `computed-route/lib/intake-run.mjs` | manifest+script-call+skill | The intake command (Spec 48 FR-48-17, FR-48-35, §9): stage 1 on sites/<client>/handoff/, closed by Bean's one batched review. This parent process… |
| `computed-route/lib/intake-sandbox.mjs` | manifest+script-call+skill | Running a draft safely (Spec 48 FR-48-23, Spec 48A FR-48A-10). Intake renders a draft only through lib/draft.mjs::serveDraft in a fresh… |
| `computed-route/lib/intake-siteinfo-run.mjs` | manifest+script-call | `intake.mjs --siteinfo <client>` (Spec 48 FR-48-32, FR-48-17): the Site Info proposal read again without the other intake stages, so a change to the… |
| `computed-route/lib/intake-siteinfo-shape.mjs` | manifest+script-call | Site Info shape validation and the shared draft locators for intake (Spec 48 FR-48-32, FR-48-33). The validators judge a draft value by shape only: a… |
| `computed-route/lib/intake-siteinfo.mjs` | manifest+script-call | Site Info proposal (Spec 48 FR-48-32). Harvests business details from one export: template links (tel:, mailto:, social hosts, wa.me, and `#` links… |
| `computed-route/lib/intake-skeletons.mjs` | manifest+script-call | The skeleton writer's intake steps (Spec 48 §3.4 steps 1 and 2, FR-48-17, Appendix C `skeletons`): for every surface of one Claude Design export, the… |
| `computed-route/lib/intake-spec-sync.mjs` | — | Spec 48 Appendix C ("Record formats") against the schema files in data/: Appendix C fixes each record's shape, the schema files are generated from… |
| `computed-route/lib/intake-state-objects.mjs` | script-call | The object literals a draft component's logic writes its class state with, read from a parsed logic |
| `computed-route/lib/intake-state.mjs` | manifest+script-call+skill | Draft state and triggers in a rendered draft page (Spec 48 FR-48-34 forced states; shared with the skeleton reader that opens drawers and mega-menu… |
| `computed-route/lib/intake-store-calls.mjs` | manifest+script-call | The draft's own store calls that a handoff surfaces.json state's `how_to_reach` names (Spec 48A FR-48A-7), for the surfaces that open only after the… |
| `computed-route/lib/intake-unread-buttons.mjs` | manifest+script-call | Draft buttons no inventory reading covers (Spec 48 FR-48-7). Such a button reaches the clone with no measured value of its own, so its saved look is… |
| `computed-route/lib/intake-usage.mjs` | script-call | What a draft uses, as capability IDs (clone coverage plan step 1.6), so intake can raise a seen-but-unsupported row for each one the coverage map… |
| `computed-route/lib/inventory-root.mjs` | manifest+script-call | The element a saved inventory's page is rooted at, shown at some width. An inventory's `root` is either a bare tag name (a page read from its own… |
| `computed-route/lib/issue-classes.mjs` | script-call | The one definition of what counts as a distinct open issue, and under which class (Spec 48 §3.3, FR-47-3). |
| `computed-route/lib/key-space.mjs` | script-call | The two key spaces of a draft's elements (Spec 48 §3.4). Intake's harness names the entry draft's root host after its component… |
| `computed-route/lib/layer-box.mjs` | manifest+script-call | How a draft decorative layer's box and stacking become sgs/decorative-image settings: one reading shared by the applier's layers family… |
| `computed-route/lib/layout-posts.mjs` | manifest+script-call | The one resolver of a layout surface's post (a header, footer or nav drawer): a run takes the post from the site it builds on, never from an id a… |
| `computed-route/lib/ledger-cart.mjs` | manifest+script-call | The basket states of the group sweep (tools/sweep-matrix.mjs, the `status` and the cart panel cells): a header's basket control opened (`cart-open`)… |
| `computed-route/lib/ledger-compare.mjs` | manifest+script-call | Compares two runs of the clone difference ledger (tools/clone-ledger.mjs), so a batch of merged fixes shows what flipped. |
| `computed-route/lib/ledger-diff.mjs` | manifest+script-call | The clone difference ledger's comparison (tools/clone-ledger.mjs): one paired element's draft and live reads at one width turned into difference rows… |
| `computed-route/lib/ledger-dir.mjs` | script-call | Reads a folder of saved clone ledgers (tools/clone-ledger.mjs writes <out>/ledger.json; a run over many surfaces is <run>/<surface>/ledger.json): {… |
| `computed-route/lib/ledger-fold.mjs` | manifest+script-call | The clone difference ledger's one row per fact (tools/clone-ledger.mjs): rows of one element, part, pseudo layer, state and width that state the same… |
| `computed-route/lib/ledger-follow.mjs` | manifest+script-call | The clone difference ledger's knock-on rows (tools/clone-ledger.mjs): a box that differs only because something inside it or before it differs takes… |
| `computed-route/lib/ledger-hover.mjs` | manifest+script-call | The clone difference ledger's hover rows (tools/clone-ledger.mjs). The page at rest is read by lib/ledger-page.mjs; here each paired element a node's… |
| `computed-route/lib/ledger-look-coverage.mjs` | manifest+script-call | Whether the clone ledger reads every property a visitor sees painted (Spec 48 FR-48-45, the group sweep): the properties the draft inventory records… |
| `computed-route/lib/ledger-motion.mjs` | manifest+script-call | The clone difference ledger's motion read (tools/clone-ledger.mjs --motion): what moves or fades in on the surface as it paints in, on both sides, by… |
| `computed-route/lib/ledger-noise.mjs` | manifest+script-call | The clone difference ledger's known noisy keys (lib/ledger-compare.mjs, lib/register-status.mjs): a row whose presence or label flips between two… |
| `computed-route/lib/ledger-page.mjs` | manifest+script-call | The clone difference ledger's page reads (tools/clone-ledger.mjs): one page view per side and width, every target read in one evaluate with the… |
| `computed-route/lib/ledger-paint.mjs` | manifest+script-call | The clone difference ledger's painted element (tools/clone-ledger.mjs): which live element of a block each property of a paired draft element is… |
| `computed-route/lib/ledger-pairs.mjs` | manifest+script-call | The clone difference ledger's pairing (tools/clone-ledger.mjs), taken from the route's own records, never guessed: skeleton node i (depth-first… |
| `computed-route/lib/ledger-parts.mjs` | manifest+script-call | The clone difference ledger's pairs inside a block that draws a whole draft region (WooCommerce's checkout, the account, the buy box): no skeleton… |
| `computed-route/lib/ledger-records.mjs` | manifest+script-call | What the saved records of a surface hold for the ledger (tools/clone-ledger.mjs): whether the skeleton inventory holds the draft's computed look… |
| `computed-route/lib/ledger-report.mjs` | manifest+script-call | The clone difference ledger's summary and Markdown (tools/clone-ledger.mjs). Pure functions. |
| `computed-route/lib/ledger-row.mjs` | manifest+script-call | The run ledger's row shape (tools/clone-ledger.mjs, and the shape each stage of a cloning run could append to one per-run file for the surface, so… |
| `computed-route/lib/ledger-run.mjs` | manifest+script-call | The verify stage's judge from the run ledger file (lib/run-ledger.mjs): for one live difference, the stage that lost the look is read from the rows… |
| `computed-route/lib/ledger-stage.mjs` | manifest+script-call | The clone difference ledger's stage judge (tools/clone-ledger.mjs): each difference between a cloned element and its draft element is put down to… |
| `computed-route/lib/ledger-states.mjs` | manifest+script-call | The clone difference ledger's states (tools/clone-ledger.mjs): a surface is read at rest and in every state the route already knows how to reach, on… |
| `computed-route/lib/ledger-twins.mjs` | manifest+script-call | The clone ledger's pairing of draft elements that no skeleton node, slot or located part names (lib/ledger-pairs.mjs::unpairedDraft), so each one… |
| `computed-route/lib/ledger.mjs` | manifest+script-call | Divergence ledger library (FR-47-5): the rules an entry may name, matching a row, finding stale entries, migrating walker accepts, and building a new… |
| `computed-route/lib/leftovers-paint.mjs` | manifest+script-call | A value the built page already paints is no leftover (Spec 48 FR-48-122). Fill judges a row against the block's bare default look, so a hover a… |
| `computed-route/lib/leftovers-visible.mjs` | manifest+script-call | Whether a computed value that differs from the draft's is a difference a visitor can see (Spec 48 FR-48-122). The draft's value is put on the built… |
| `computed-route/lib/leftovers.mjs` | manifest+script-call | What a Fill run left over (Spec 48 FR-48-122): every draft value that ended in no setting, no Custom CSS rule and no record that the block already… |
| `computed-route/lib/length-expression.mjs` | manifest+script-call | A declared CSS length expression (`min(84vh, 820px)`, `clamp(320px, 60vh, 640px)`, `calc(100vh - 80px)`) read the way the browser resolves it, so… |
| `computed-route/lib/line-writers.mjs` | manifest+script-call | One painted edge, one writer: a block's Separators setting and an item border setting both draw on the same edge of each item, so a node saving both… |
| `computed-route/lib/link-shape.mjs` | manifest+script-call | What a link setting holds of the address its block prints, from the setting's name and default: the one classification calibration probes a link… |
| `computed-route/lib/list-delay.mjs` | manifest+script-call | The delay a draft computes from a list item's index (`Math.min( i * 26, 320 )`, `140 + i * 55`, `80 + Math.min( k * 45, 360 )`, or the inventory's… |
| `computed-route/lib/live-boxes.mjs` | script-call | The live page's block boxes at 1440 and at 375 (the width a block hidden on desktop, such as a drawer's, shows at), for the pairing rule that gives a… |
| `computed-route/lib/live-placeholders.mjs` | script-call | The grey placeholders WooCommerce's blocks draw on a live page until the basket and the payment ways arrive. A part read while one stands for it is… |
| `computed-route/lib/loop-body.mjs` | manifest+script-call | Parent writes over one loop body (Spec 48 FR-48-14): the ancestor hop (lib/resolve.mjs::resolveViaAncestor) writes a parent setting whose paint… |
| `computed-route/lib/machine-load.mjs` | manifest+script-call | The machine's load right now, and whether it has room for one more worker. A heavy job never waits for a slot: it starts at once, and inside it… |
| `computed-route/lib/manifest-build.mjs` | manifest+script-call+skill | The surfaces manifest builder (Spec 48 section 2): one sites/<client>/build/surfaces.json entry per confirmed page-map row that has a post id, one… |
| `computed-route/lib/media/absorb.mjs` | script-call | Spec 49 §11 "Absorption" and the placement rows: which draft wrapper merges into the media, and where a media element goes. |
| `computed-route/lib/media/fill-height.mjs` | manifest+script-call | Spec 49 §11 rows 2 and 3, and §7.2's Fill: when a draft media element's height is the layout's, not the file's. |
| `computed-route/lib/media/held-icon.mjs` | manifest+script-call | A drawing the block's own icon setting already holds is the block's icon, not its picture: a basket button's glyph goes to the button's icon setting… |
| `computed-route/lib/media/index.mjs` | manifest+script-call+skill+test-import | Spec 49 §11: the media route's pure core. One slot from the draft's reads at 375, 768 and 1440, written in the slot schema's shape… |
| `computed-route/lib/media/kind-per-width.mjs` | manifest+script-call | Spec 49 §11: the media at 375, 768 and 1440, classified per width, written as per-device Source kinds (FR-49-16 width, height and mime; Decorative… |
| `computed-route/lib/media/load-later.mjs` | manifest+script-call | An image the draft draws below the first screen loads later (Bean, 2026-12-01). The framework loads an image eagerly when it sits in a page's first… |
| `computed-route/lib/media/own-part.mjs` | manifest+script-call | The media a block's one media setting stands for, when the block draws that media in a part of its own (a flow's header logo) and the node reads that… |
| `computed-route/lib/media/parity.mjs` | script-call | Spec 49 §11 parity: the cloned page's media compared with the draft's at 375, 768 and 1440, per width. The closing check is the rendered output… ⚠ **header disputes this — it IS wired** |
| `computed-route/lib/media/slots.mjs` | manifest+script-call+skill+test-import | Spec 49 section 8.3 and 11: a block's media slots, read from `block.json::supports.sgs.mediaElements` (the slot declaration) and its attributes. A… |
| `computed-route/lib/media/style-rows.mjs` | script-call | Spec 49 §11: the draft-pattern rows that turn one width's computed and declared styles into slot settings. Pure; not wired until Stage B. Rows are… |
| `computed-route/lib/media/write.mjs` | manifest+script-call+skill | Spec 49 section 11, Stage B: the route's writer. The draft's visible media at 375, 768 and 1440 (lib/fill-read-collect.mjs `media`) becomes one… |
| `computed-route/lib/media-stock.mjs` | script-call | Stock previews for the media upload (Spec 48 FR-48-58, FR-48-33): the stock-host images a draft paints are found in the draft's own source… |
| `computed-route/lib/media-upload.mjs` | manifest+script-call+skill | Media upload to an ID map (Spec 48 FR-48-58): every image under the export's `assets/` and the client's own images under `sites/<client>/assets/`… |
| `computed-route/lib/mega-drawer-copy.mjs` | manifest+script-call | A mega menu's drawer copy as a surface of its own (Spec 36 FR-36-34). The draft's drawer shows each mega item's panel inside an accordion row: a… |
| `computed-route/lib/mega-drawer-version.mjs` | manifest+script-call | Two versions of a mega panel (Bean, 2026-12-21; Spec 36 FR-36-34). A mega menu prints its panel twice: in the nav bar's dropdown and in the mobile… |
| `computed-route/lib/menu-item-box.mjs` | manifest+script-call | A menu item's box (`.sgs-nav-bar-menu__box`, `.sgs-nav-drawer-menu__box`) owns its padding, fill, border, line, height and opacity. The box is the… |
| `computed-route/lib/menu-soon-entry.mjs` | script-call | A menu entry that says it is coming soon (data/skeleton-decisions.json `rules.navigation.briefOnlyEntry`; Bean, 2026-10-09: "there's no point of… |
| `computed-route/lib/motion-behaviour-settings.mjs` | manifest+script-call | The settings behaviours (Spec 48 FR-48-77): a draft's script behaviours that SGS expresses as block settings rather than motion layers (the header's… |
| `computed-route/lib/motion-behaviours.mjs` | manifest+script-call | The effect recogniser (Spec 48 FR-48-77, delivery unit U13): a draft's effects that its own script builds, recognised by their mechanism and never by… |
| `computed-route/lib/motion-channels.mjs` | manifest+script-call | CSS values as the motion schema's channels (Spec 38A §6.2): a length, an angle, a transform list, a filter list or a property's value split into… |
| `computed-route/lib/motion-check.mjs` | manifest+script-call | The motion writer's render check (Spec 48 FR-48-78, R-47-4): the entrance sampled at 375, 768 and 1440 |
| `computed-route/lib/motion-clip.mjs` | manifest+script-call | A clip-path as the motion model's entrance clip channel (Spec 38A §6.2: clip, clipEdge), for the cloning writer. |
| `computed-route/lib/motion-db.mjs` | script-call | The motion facts the cloning writer reads from the framework DB (Spec 38A §6.4, decision 3 option B), read-only: the targets each block offers… |
| `computed-route/lib/motion-effect-element.mjs` | script-call | The effect element of a Web Animation that runs on an element its script creates (a sheen band, a ripple circle): the declarations the script gives… |
| `computed-route/lib/motion-effects.mjs` | manifest+script-call | The one effect writer of the motion cloning writer (Spec 48 FR-48-78; Spec 38A FR-38A-33): every effect layer goes through `writeEffect` (this… |
| `computed-route/lib/motion-layers.mjs` | manifest+script-call | One draft element's motion records (the re-derived animation inventory, Spec 48 FR-48-25) as sgsMotion layers |
| `computed-route/lib/motion-loop-css.mjs` | script-call | A draft's endless keyframe animation as the CSS of a block's Additional CSS box (Spec 48 FR-48-78; Spec 32 FR-32-20), for a loop no motion effect… |
| `computed-route/lib/motion-loops.mjs` | manifest+script-call | A draft's endless animations as effect layers (Spec 48 FR-48-78; Spec 38A FR-38A-44, FR-38A-52): the effects whose owned channels (`fx_effects`)… |
| `computed-route/lib/motion-peek-parts.mjs` | manifest+script-call | The pieces of a pointer-tracked image reveal (lib/motion-behaviours.mjs::peekOf) that sit as elements in the draft's template under the card the… |
| `computed-route/lib/motion-record-text.mjs` | manifest+script-call | The reading helpers the effect recogniser (lib/motion-behaviours.mjs) and the settings recognisers |
| `computed-route/lib/motion-refusals.mjs` | script-call | The sgsMotion refusal evaluator (Spec 38A §10 and §5.2): reads the pairwise refusal table and the limits from `motion.schema.json` (`x-sgs-refusals`)… |
| `computed-route/lib/motion-reveal.mjs` | manifest+script-call | A scroll reveal the draft's own script plays (Spec 48 FR-48-77, register row C5): the script hides each `[data-reveal]` element, then an… |
| `computed-route/lib/motion-sample.mjs` | script-call | The sampled-pose check of an entrance (Spec 48 FR-48-47, sample mode of FR-48-28): the probe pauses each finite animation the element ran and seeks… |
| `computed-route/lib/motion-schema.mjs` | script-call | The cloning tool's sgsMotion validator (Spec 38A §6.3, FR-38A-2): Ajv for draft 2020-12, compiled once per schema, over… |
| `computed-route/lib/motion-set.mjs` | manifest+script-call | An SVG <set> element (a discrete attribute switch at a moment) as the entrance it can be (Spec 38A §6.2; Spec 48 FR-48-78). An entrance holds its… |
| `computed-route/lib/motion-shadow.mjs` | script-call | Hover shadow values for the motion cloning writer (Spec 38A §5.1): a box-shadow's parts (its colour turned to hex by lib/tokens.mjs::colourHex), so… |
| `computed-route/lib/motion-states.mjs` | manifest+script-call | Which motion state a draft's state-triggered animation plays on (Spec 38A §5.2, §9; Spec 48 FR-48-78, FR-48-81): an animation the draft's code starts… |
| `computed-route/lib/motion-tilt.mjs` | script-call | The tilt recognisers of lib/motion-behaviours.mjs (Spec 48 FR-48-77): a script-written rotation from the pointer's position is Follow pointer (Spec… |
| `computed-route/lib/motion-tokens.mjs` | manifest+script-call | Token references and presets for the motion writer (Spec 38A §6.2, §7, §14): a written duration, easing or distance that equals one of the client's… |
| `computed-route/lib/motion-validate.mjs` | manifest+script-call | The cloning writer's gate for an sgsMotion document (Spec 38A FR-38A-5, FR-38A-2; the M7 writer calls `validateMotionWrite` before it writes… |
| `computed-route/lib/mount-handler.mjs` | script-call | The handler a mount passes to a mounted component (Spec 48A FR-48A-17: a button built once as `Button.dc.html` and mounted through dc-import… |
| `computed-route/lib/mutation-lists.mjs` | script-call | The mutation lists tools/mutate.mjs runs, checked statically: every entry's `find` must occur exactly once in its target file (line endings ignored… |
| `computed-route/lib/name-fit.mjs` | script-call | The vocabulary a setting's name is read against (lib/triage.mjs::nameFits and G3, lib/gate-chain.mjs): the CSS property names (mdn-data and… |
| `computed-route/lib/nav-current-item.mjs` | manifest+script-call | The header item a page marks as its own (R104). A draft's header names the item a page belongs to even when no menu link points at the page (a… |
| `computed-route/lib/nav-current-run.mjs` | manifest+script-call | `intake.mjs --nav-current <client>`: the header item each draft page and product marks as its own (R104), read in the replayed draft |
| `computed-route/lib/needs-argument.mjs` | script-call | The default of an argument whose absence changes what a function answers without a word: as `x = needsArgument( 'fn', 'x' )` it is evaluated only… |
| `computed-route/lib/normalise.mjs` | manifest+script-call+skill | Value normalisation and token snapping (R-47-7). Measured values arrive as computed styles (px lengths, rgb() colours). Tokens come from the site's… |
| `computed-route/lib/opener-made-links.mjs` | manifest+script-call | The controls of a draft component that the page map turns into ordinary links (R153, lib/intake-pagemap.mjs::linkMap): a control outside the header… |
| `computed-route/lib/opener-offered.mjs` | manifest+script-call | The widths at which a visitor to the draft can open a state-driven surface (Spec 48 section 3.6). Fill and the walker open such a surface by setting… |
| `computed-route/lib/order-address.mjs` | manifest+script-call | The order confirmation's live address. It shows only at a real order's address, and a site run makes one test order and deletes it when it ends… |
| `computed-route/lib/origin-file.mjs` | script-call | The export an origin file belongs to (Spec 48 FR-48-10 item 3). A `<surface>.origin.json` names each block's draft element by the runtime's tpl… |
| `computed-route/lib/origin-pairs.mjs` | manifest+script-call | The walker pairs a skeleton's own draft identities give (lib/fill-config.mjs::walkerPairs; the config text is lib/pairs.mjs::configText's). One pair… |
| `computed-route/lib/page-clock.mjs` | manifest+script-call | The one time every page of a clone is read at. A draft and a built page mark things from the clock (today's row in a list of opening hours, whether… |
| `computed-route/lib/page-fonts.mjs` | manifest+script-call | A page is read only with its own web fonts: a stand-in font's letters are of another width, so a width stated in letters, a line break and a line… |
| `computed-route/lib/page-map-fresh.mjs` | script-call | Is a client's committed page map the one today's reader proposes? `intake.mjs --page-map <client>` (lib/intake-pagemap-regen.mjs) rebuilds… |
| `computed-route/lib/page-map-names.mjs` | script-call | The page map's naming conventions, shared by intake (lib/intake-pagemap-surfaces.mjs writes them) and the site build |
| `computed-route/lib/page-slots.mjs` | manifest+script-call | How many browser pages the reads of one run may hold open at once, shared by every process of the run: a sweep reads several surfaces in processes of… |
| `computed-route/lib/paint-gate.mjs` | manifest+script-call | A run stops before it writes when a block its tree uses has no default look in the client's theme snapshot (its site look… |
| `computed-route/lib/paint-state.mjs` | manifest+script-call | A block's paint states (the setting record's fixtures.json `paintStates`, drawn by the site look into its `paintStates`): ways the block renders… |
| `computed-route/lib/pair-scope.mjs` | script-call | Twin containment: whether a hand pair's two elements hold the same words (scripts/computed-route/pairs.mjs). |
| `computed-route/lib/pair-text.mjs` | script-call | The text a saved block shows, normalised the way the pairing rules compare it (lib/refresh-pairs.mjs, lib/pair-wrappers.mjs). |
| `computed-route/lib/pair-wrappers.mjs` | script-call | The second pairing pass (lib/refresh-pairs.mjs): a block the type-and-text rule cannot judge (a container, an icon, a button group, a form step: it… |
| `computed-route/lib/pairs-page.mjs` | manifest+script-call | In-page collectors for scripts/computed-route/pairs.mjs (block pairing). |
| `computed-route/lib/pairs-recheck.mjs` | script-call | The width re-check of a pairing run (pairs.mjs): each kept draft finder is read again at the re-check widths, and a block whose finder fails at one… |
| `computed-route/lib/pairs.mjs` | manifest+script-call+skill | Block pairing for full coverage: every block of a surface is paired with its draft element through the walker's word matcher, never through a guessed… |
| `computed-route/lib/part-derive-finders.mjs` | manifest+script-call | The in-page finders of derived slots (Spec 48 FR-48-6), each a `js` finder run with the node's draft element as `root` |
| `computed-route/lib/part-derive-live.mjs` | manifest+script-call | Derived part locators (Spec 48 FR-48-87; a finder of the one deriver, lib/part-derive.mjs): the shop look finds a part no hand locator names from the… |
| `computed-route/lib/part-derive-shop.mjs` | manifest+script-call | The draft elements of the shop parts (Spec 48 FR-48-60 to FR-48-62), found by their locators and given to Fill to read (a pass of the one deriver… |
| `computed-route/lib/part-derive.mjs` | manifest+script-call | The one deriver (Spec 48 FR-48-6, FR-48-60 to FR-48-62, FR-48-87): which draft element a part of a block is read at when no draftSlots finder names… |
| `computed-route/lib/part-holder.mjs` | manifest+script-call | Whether the draft draws a part's text apart from the box the part sits in (a total in the page's ink inside a grey card). lib/fill-part-css.mjs… |
| `computed-route/lib/part-hover-motion.mjs` | manifest+script-call | The hover move of a part a block draws inside itself (a buy box's Add to bag button), written as the part's sgsMotion hover. |
| `computed-route/lib/part-layout.mjs` | manifest+script-call | The arrangement of the parts a block prints itself (an order row, the order page, a step), read from where the draft draws them. Pure: boxes in, an… |
| `computed-route/lib/part-locator-groups.mjs` | manifest+script-call | A locator group that reads another group's parts inside a box of a third (data/part-locators.json): `partsOf` names the group whose anchors, parts… |
| `computed-route/lib/part-look-account-pages.mjs` | manifest+script-call | The account's signed-in words, switches and places that no single part's look decides, from the draft's signed-in read |
| `computed-route/lib/part-look-account-views.mjs` | manifest+script-call | The account menu's settings from the draft's signed-in read (shop investigation F-39, account-6): which WooCommerce view each of the draft's menu… |
| `computed-route/lib/part-look-address.mjs` | manifest+script-call | The address of the finished page each part-look surface is read at (Spec 48 FR-48-87). Pure; part-look.mjs passes the site's facts in. |
| `computed-route/lib/part-look-beyond.mjs` | manifest+script-call | The looks of a part no setting reaches in full (data/part-live-selectors.json `beyondSettings`), for lib/fill-part-css.mjs. An entry is the part's… |
| `computed-route/lib/part-look-choose.mjs` | manifest+script-call | The chosen card of a row of choice cards whose draft marks the choice by its look alone (a locator group's `probe: choose`, data/part-locators.json… |
| `computed-route/lib/part-look-compare.mjs` | script-call | The comparison of what the route would write with what a site already holds (template-rework Task 4): every look setting of a block is classed as… |
| `computed-route/lib/part-look-controls.mjs` | manifest+script-call | The buy box's controls by what they do, never by their words (Spec 43 FR-43-25, the button kit's flow opener). A product page draws a control that… |
| `computed-route/lib/part-look-declared.mjs` | manifest+script-call | What a draft's own code declares on each part the part-look reader located, read as Fill reads it (the browser's real cascade, a token read as its… |
| `computed-route/lib/part-look-entrance.mjs` | manifest+script-call | The entrances a draft gives the parts a block draws inside itself (a page header, a pair of forms, the content of an open tab), as the entrance of… |
| `computed-route/lib/part-look-fit.mjs` | manifest+script-call | What a part's look is measured against before it is written: the draft box that holds the part, and the live element a setting's rule reaches. |
| `computed-route/lib/part-look-form-errors.mjs` | manifest+script-call | How a draft's own forms say what is wrong, and the account block's settings for it. A draft draws an error only after a form is sent with something… |
| `computed-route/lib/part-look-hover-css.mjs` | manifest+script-call | The hover looks of a surface's parts that no setting of its block holds, as rows in lib/fill-part-look.mjs::cssLooksOf's shape with `state` 'hover'… |
| `computed-route/lib/part-look-hover.mjs` | manifest+script-call | The hovered look of located draft parts (the part-look reader's hover read, Spec 48 FR-48-81 and FR-48-87). A located element is a target of the main… |
| `computed-route/lib/part-look-instances.mjs` | manifest+script-call | Which block of a post takes each shop look setting when the post holds more than one block of the surface's type (a header that draws one basket… |
| `computed-route/lib/part-look-item-page.mjs` | manifest+script-call | What an item's own page (an order) draws only for some items, for the signed-in read (lib/part-look-signed-in.mjs). The draft's sample items seldom… |
| `computed-route/lib/part-look-item-spacing.mjs` | manifest+script-call | A list whose rows the draft spaces by their own padding and draws a line on, where the block spaces its rows by one gap and draws its lines through… |
| `computed-route/lib/part-look-layout-gaps.mjs` | manifest+script-call | The layout a draft states inside a surface's parts that no setting holds (Spec 48 FR-48-135), listed for a person and never written: a row of buttons… |
| `computed-route/lib/part-look-made-data.mjs` | script-call | What the draft draws only for some of the visitor's data is read by making that data: |
| `computed-route/lib/part-look-modes.mjs` | manifest+script-call | The content and mode settings of a block that choose what a part shows (template-rework Task 4, product page and shop listing): whether a card draws… |
| `computed-route/lib/part-look-opening.mjs` | manifest+script-call | How part-look opens a surface no client file describes (Fill's read, lib/fill-part-look-modes.mjs: a new clone has no… |
| `computed-route/lib/part-look-place-reads.mjs` | manifest+script-call | Where a part sits, how it is turned and how it moves, as the values of a block's settings: the `from` kinds of a mode rule |
| `computed-route/lib/part-look-press.mjs` | manifest+script-call | Whether a row of pressable chips presses one chip at a time (the shop chips block's one-at-a-time switch, shop investigation F-6). |
| `computed-route/lib/part-look-record-cards.mjs` | manifest+script-call | The cards a record page's list leaves out. A list of the other records on a product page ("You might also like") never holds the record the page… |
| `computed-route/lib/part-look-report.mjs` | manifest+script-call | The part-look report (part-look.mjs): report.json holds every number and list, report.md the same for a person. Pure: the per-surface results go in… |
| `computed-route/lib/part-look-resolve.mjs` | manifest+script-call | Part-look's value converter (R248, Spec 48 FR-48-87): the shop and account surfaces' looks are written through the main road's resolver… |
| `computed-route/lib/part-look-reveal.mjs` | manifest+script-call | The parts a page draws only after a press (a locator's `revealedBy`, data/part-locators.json: the card a folded order summary bar opens). |
| `computed-route/lib/part-look-run.mjs` | manifest+script-call | The effects of the part-look command (part-look.mjs): the framework database rows, the browser read of a served draft, the read of a site's saved… |
| `computed-route/lib/part-look-signed-in.mjs` | manifest+script-call | The signed-in views of an account surface for the part-look command (template-rework Task 7): the orders list, an order's page, the addresses and the… |
| `computed-route/lib/part-look-signed-out-modes.mjs` | manifest+script-call | The account block's words and switches on its create-account form and its lost-password views, from what the draft says on each… |
| `computed-route/lib/part-look-signed-out.mjs` | manifest+script-call | The signed-out views a visitor reaches from an account's sign-in form: creating an account, asking for a new password, the "link sent" screen, the… |
| `computed-route/lib/part-look-tick.mjs` | manifest+script-call | The parts a tick box shows only once it is ticked (a locator group's `probe: tick`, data/part-locators.json: the basket gift switch's note box, which… |
| `computed-route/lib/part-look-verify.mjs` | manifest+script-call | The verify pass of the part-look command (template-rework Task 4, follow-up): open the scratch copy's own page in the same state (a filled basket)… |
| `computed-route/lib/part-own-paint.mjs` | manifest+script-call | What a block paints of its own on each of its parts, so a draft value that "paints nothing" (letters not in capitals, no background, no tap floor) is… |
| `computed-route/lib/pending-work.mjs` | script-call | What a draft page has still to do after an action: its own timers and intervals, its fetches, its animation frames and its finite keyframe or script… |
| `computed-route/lib/per-width.mjs` | script-call | Where a draft element is shown, and its value per width. A decision about what a part is, or whether it can be written at all, is taken at the widest… |
| `computed-route/lib/pictures-ready.mjs` | manifest+script-call | Waits until every picture the page has started to fetch has arrived or failed, so a read of its natural size is the file's own. |
| `computed-route/lib/process-lock.mjs` | manifest+script-call | A lock held by a running process, shared across processes on this machine: a folder made atomically with mkdir, holding owner.json { label, pid, ...… |
| `computed-route/lib/propose-apart.mjs` | manifest+script-call | Proposes a site run's surfaces on a thread of their own. A proposal is synchronous and waits for the look builder when a look is missing… |
| `computed-route/lib/propose-worker.mjs` | manifest+script-call | The thread lib/propose-apart.mjs starts: one job per message, in the order they arrive. A job proposes one surface and answers with only what the… |
| `computed-route/lib/read-animations.mjs` | script-call | The animations reader (Spec 48 FR-48-7, Spec 48A §3): for each template element, the `animations.json` records that target it or a descendant. A… |
| `computed-route/lib/read-assets.mjs` | script-call+skill | The assets reader (Spec 48 FR-48-7, Spec 48A §3): the files under the handoff's `assets/` (intrinsic ratio, sha256, whether an SVG animates, its… |
| `computed-route/lib/read-logic-conditions.mjs` | script-call | Width conditions of the template's `sc-if`s, read from the logic's syntax tree (Spec 48 FR-48-7, FR-48-24: draft logic is parsed here, never run in… |
| `computed-route/lib/read-logic-statics.mjs` | manifest+script-call | The logic's data and its per-state values (Spec 48 FR-48-7, FR-48-24, Spec 48A §3): in the sandboxed page, the statics, getters and instance fields… |
| `computed-route/lib/read-logic.mjs` | manifest+script-call | The logic reader (Spec 48 FR-48-7, FR-48-24, READING-DC-FILES §1 and §4): the value every hole of every template element resolves to at each read… |
| `computed-route/lib/read-readme.mjs` | manifest+script-call+skill | The README reader (Spec 48 FR-48-7, Spec 48A §3, FR-48A-8 and FR-48A-10): the handoff's `README.md` split into sections by… |
| `computed-route/lib/read-surfaces.mjs` | script-call | The surfaces reader (Spec 48 FR-48-7, Spec 48A §3): for each template element, the `surfaces.json` records it belongs to. |
| `computed-route/lib/read-template.mjs` | manifest+script-call+skill | The template reader (Spec 48 FR-48-7, Spec 48A §3): one record per element of each draft's annotated template, keyed by template key (`<dc… |
| `computed-route/lib/record-reader.mjs` | manifest+script-call | The code that reads a draft into facts.json or intake.json, as one hash: the record's `sources.reader`, written by intake and compared at the start… |
| `computed-route/lib/record-views.mjs` | manifest+script-call | The records of one shared template that draw a view of their own (a product page per product), so a comparison of a clone with its draft opens each… |
| `computed-route/lib/references.mjs` | script-call+skill | Blocks that render another post (Spec 48 §3.3, reference blocks), found by reading each block's render.php, never listed by hand, so a new block is… |
| `computed-route/lib/refresh-pairs.mjs` | manifest+script-call | Refreshes a surface's pairs from what is saved and what the draft shows now, with no clone route: each saved block is paired with the draft element… |
| `computed-route/lib/region-stand-in.mjs` | manifest+script-call | A block that stands in for a draft element (Spec 48 FR-48-87): WooCommerce's Cart or Checkout block placed where the draft lays out the form beside… |
| `computed-route/lib/register-agree.mjs` | manifest+script-call | Whether the register map's ledger rows are the faults the recheck measured (tools/register-agree.mjs): for each item the map gives rows, the ledger's… |
| `computed-route/lib/register-candidates.mjs` | manifest+script-call | Candidate ledger rows for a register item (tools/register-candidates.mjs): the rows whose draft and clone values are the values the item's own… |
| `computed-route/lib/register-status.mjs` | manifest+script-call | The status of each register item in a ledger run (tools/register-status.mjs). The register map (sites/<client>/build/qa/register-map.json) says which… |
| `computed-route/lib/register-sweep.mjs` | script-call | Register <-> sweep (A4): gives every fix-register item exactly one sweep status. |
| `computed-route/lib/resolve-declared.mjs` | manifest+script-call | The declared value a confirmed row writes (Spec 48 FR-48-36, "What is written"): where the draft's code and its render agree, the setting is written… |
| `computed-route/lib/resolve-enum.mjs` | manifest+script-call | A setting whose value list is not the CSS keywords (sgs/button's `linkUnderline`: "", none, always, hover, sweep, painting text-decoration-line)… |
| `computed-route/lib/resolve-layer.mjs` | script-call | A setting that paints a cover layer (its `::before` or `::after`, switched on with `inset`) paints the element it covers |
| `computed-route/lib/resolve-mode-part.mjs` | manifest+script-call | The tie rule for settings that paint one property on one element in different modes of the block (lib/resolve.mjs::resolve). A block that draws one… |
| `computed-route/lib/resolve-nearest.mjs` | script-call | The tie rule for settings that all paint one property on one element (lib/resolve.mjs::resolve). The setting record lists every element a setting… |
| `computed-route/lib/resolve-placement.mjs` | manifest+script-call | The tie rule for settings that paint one property on different parts of a block (lib/resolve.mjs::resolve). A setting's record lists every element it… |
| `computed-route/lib/resolve-shorthand.mjs` | manifest+script-call | The tie rule for a longhand setting and a shorthand setting that both paint one property on one element (lib/resolve.mjs::resolve): `rowGap`… |
| `computed-route/lib/resolve-side-effects.mjs` | manifest+script-call | The tie rule for settings that all paint one property on one element, by what else each one paints there |
| `computed-route/lib/resolve-switch-gate.mjs` | manifest+script-call | The tie rule for settings that paint one element and the way a switch of the block draws it (lib/resolve.mjs::resolve). A block that draws a part… |
| `computed-route/lib/resolve-track-min.mjs` | manifest+script-call | A Woo block's record, derived or proved, places two settings on the grid-template-columns of one block: a track count (`count` form) and a track… |
| `computed-route/lib/resolve.mjs` | manifest+script-call | The one property-to-setting engine (FR-47-1, R-47-3). Given a block, the rendered element (slot) a difference sits on, a CSS property, a state and… |
| `computed-route/lib/resting-copy.mjs` | script-call | Which copy of a repeated element stands for the whole loop's resting look. A loop's copies are one element drawn once per item, and a copy can be in… |
| `computed-route/lib/reveal-groups.mjs` | manifest+script-call | What a list's groups show once they are opened (Spec 48 FR-48-61): a group closed at rest (a filter, an accordion) shows its body only in the states… |
| `computed-route/lib/reveal-merge.mjs` | manifest+script-call | Reveal states of a draft surface, the pure half (Spec 48 §3.4 step 1). Content a draft shows only after a click (a closed accordion's answer, a later… |
| `computed-route/lib/route-sweep.mjs` | manifest+script-call | The all-client regression sweep's library (tools/route-sweep.mjs): the saved records every client's surfaces are proposed from, the summary and node… |
| `computed-route/lib/rule-origin.mjs` | manifest+script-call | Where a CSS rule the live probes read came from: `inline` (the element's style attribute), `custom-css` (a block's sgsCustomCss residual, the route's… |
| `computed-route/lib/run-framework-db.mjs` | manifest+script-call | A site run's own copy of the framework database. Imported first by site-run.mjs and clone-surface.mjs: when the process is one of those commands and… |
| `computed-route/lib/run-ledger-build.mjs` | manifest+script-call | The build and apply stages' run ledger rows (lib/run-ledger.mjs), written by site-run.mjs once each stage has run. Pure. |
| `computed-route/lib/run-ledger-fill.mjs` | manifest+script-call | Fill's run ledger rows (lib/run-ledger.mjs): what Fill did with each draft look of each target, written by fill.mjs after its outputs from the run's… |
| `computed-route/lib/run-ledger-skeleton.mjs` | manifest+script-call | The skeleton stage's run ledger rows (lib/run-ledger.mjs): what the proposal did with each painted draft element that no node carries on to Fill, one… |
| `computed-route/lib/run-ledger.mjs` | manifest+script-call | The run ledger file: one file per run and surface (`<records>/qa/ledger/<surface>/<run stamp>/run.jsonl`, the stamp being the run's Fill stamp) to… |
| `computed-route/lib/run-result.mjs` | script-call | What a site run's result says (Spec 48 FR-48-122): a stage that did not do its work fails the run, and what a page's Fill left over is counted beside… |
| `computed-route/lib/run-timings.mjs` | manifest+script-call | What each stage of a site run cost and what else the machine was doing at the time (tools/run-timings.mjs reads the files and prints). |
| `computed-route/lib/run-versions-db.py` | script-call | What a framework database lacks, or holds beyond, one checkout's blocks and setting records (lib/run-versions.mjs). |
| `computed-route/lib/run-versions.mjs` | manifest+script-call | The start-of-run version check of a site run (Spec 48 FR-48-132): every saved file the chosen stages read is proved to be this checkout's and this… |
| `computed-route/lib/runtime-probe.mjs` | manifest+script-call | The runtime probe (FR-48A-5): renders the checked-in fixture draft with a given support.js in headless Chromium and reads the data-dc-tpl numbering… |
| `computed-route/lib/saved-inventory-reread.mjs` | manifest+script-call | A site run takes the inventory of a state-driven or form surface from the one intake saved |
| `computed-route/lib/saved-shown.mjs` | script-call | Every value Fill, Solve and Apply saved on a page, compared with what the built page shows (Spec 48 FR-48-36). Each writer names what its value… |
| `computed-route/lib/scoped-css-puts.mjs` | manifest+script-call | The one writer of a scoped rule on a node: its Additional CSS, scope key and label. It imports only the tree reader and the menu item box, so a… |
| `computed-route/lib/scroll-reveals.mjs` | manifest+script-call | A page's scroll reveals, fired before the page is read. A Claude Design draft holds a section at `opacity: 0` and a small translate (set by its own… |
| `computed-route/lib/setting-families.mjs` | manifest+script-call | The detector for draft looks a block already has a setting for and Fill left unwritten: from a saved Fill run's report |
| `computed-route/lib/setting-holds.mjs` | manifest+script-call | One owner per property and part: a Custom CSS writer states no declaration that a setting the node saved already states on that part. What a setting… |
| `computed-route/lib/setting-record-host.mjs` | manifest+script-call | The fallback record of a WooCommerce block SGS adds settings to (R251, Spec 48 FR-48-61 "Host blocks"; FR-48-119). A host block with a proved setting… |
| `computed-route/lib/setting-record.mjs` | manifest+script-call+test-import | The route's one reader of what a block's settings do and what the block looks like on a site (setting record plan, Task 4). It replaces calibration… |
| `computed-route/lib/setting-variant.mjs` | manifest+script-call | A setting that belongs to one variant of a block (Spec 48 FR-48-8, R-47-4; plan RF1): the nav menus' `featured*` settings style the item the author… |
| `computed-route/lib/sgs-breakpoints.mjs` | manifest+script-call | SGS's device switch points, read from the shared source (plugins/sgs-blocks/src/utils/breakpoints.js, the JS twin of… |
| `computed-route/lib/shadow-setting.mjs` | manifest+script-call | A block's hover shadow is held by a shape setting and, beside it, a colour setting (the block paints `shape colour`), or whole in the shape setting… |
| `computed-route/lib/shop-fixture-sites.mjs` | script-call | The sites the route's shop fixtures may be written to: fresh test sites that hold no client content. shop-fixtures.mjs refuses |
| `computed-route/lib/shop-fixtures-variesby.mjs` | script-call | The Google variesBy axis on the shop fixtures' variation terms (Spec 48 section 16, "Minimum fixture products"). SGS's product preflight… |
| `computed-route/lib/shop-fixtures-wp.mjs` | script-call | A `fetch` stand-in that runs the fixtures' REST requests inside a site through wp-cli, for a local mirror: the mirrors keep no application password… |
| `computed-route/lib/shop-fixtures.mjs` | manifest+script-call+skill | The minimum fixture products for the shop proofs (Spec 48 section 16): one simple and one variable WooCommerce product with a price, stock and an… |
| `computed-route/lib/shop-parts-logic.mjs` | manifest+script-call | What a draft's logic does, for the shop-part reader (Spec 48 FR-48-60, FR-48-61, FR-48-62): the effect of a handler and the nature of a bound value… |
| `computed-route/lib/shop-parts-read.mjs` | manifest+script-call+skill | Reads a draft's shop surfaces (the buy box, the filter, the basket drawer) out of its `.dc.html` source as a flat list of units (Spec 48 FR-48-60… |
| `computed-route/lib/shop-parts.mjs` | manifest+script-call+skill | Spec 48 FR-48-60, FR-48-61, FR-48-62 (section 13): each shop surface of a draft is taken part by part. The existing parts first (the `sgs-pdp-buybox`… |
| `computed-route/lib/shop-sort-missing.mjs` | manifest+script-call | The sort orders of the draft's shop that nothing can offer, as rows of the missing-features list (Spec 48 FR-48-34, FR-48-61): read from the draft… |
| `computed-route/lib/signed-in-unstarted-order.mjs` | manifest+script-call | The unreached look of an order's progress steps (Spec 48 FR-48-87). A part whose copies take a look once reached |
| `computed-route/lib/site-addresses.mjs` | script-call | The address the built site gives each page, shop and post row of the page map, recorded in the row (`address`) so a link writer takes the site's own… |
| `computed-route/lib/site-build-account-registration.mjs` | manifest+script-call | WooCommerce's "create an account" switch on the My Account page (Spec 48 FR-48-55, the site build's part 6 beside the coming-soon switch)… |
| `computed-route/lib/site-build-addon-prices.mjs` | manifest+script-call | The add-on prices of a client's choice flows (Spec 43 FR-43-17, FR-43-18; Spec 48 FR-48-6): a cloned question names a group of the site's add-on… |
| `computed-route/lib/site-build-apply.mjs` | manifest+script-call | The site build's writer (Spec 48 FR-48-55): runs one phase of a plan (lib/site-build-plan.mjs) against a site. |
| `computed-route/lib/site-build-cart-content.mjs` | manifest+script-call | The basket's own extra blocks (Spec 48 FR-48-55, FR-48-87). WooCommerce's Cart block keeps its inner blocks in the markup of the page that prints it… |
| `computed-route/lib/site-build-cart-summary.mjs` | manifest+script-call | What the basket draft draws in its summary column and above its order lines that WooCommerce's Cart block words or places itself |
| `computed-route/lib/site-build-catalogue-axes.mjs` | manifest+script-call | A product the route made is brought into line with its catalogue record on every run (Spec 48 FR-48-92: the clone owns what it builds, R-48-2). For… |
| `computed-route/lib/site-build-catalogue-brands.mjs` | manifest+script-call | The catalogue step's brands (Spec 48 FR-48-92): every brand of catalogue.json's `brands` is a WooCommerce `product_brand` term, with or without a… |
| `computed-route/lib/site-build-catalogue-facets.mjs` | manifest+script-call | The facets of the catalogue step of the site build (Spec 48 FR-48-92): each facet of catalogue.json |
| `computed-route/lib/site-build-catalogue-leftovers.mjs` | manifest+script-call | The records the retired calibration left in a site's database, which every copy of that database (a scratch copy, a push to a test site) carries: its… |
| `computed-route/lib/site-build-catalogue-php.mjs` | manifest+script-call | The PHP the catalogue step of the site build runs through `wp eval-file -` (lib/site-build-catalogue.mjs, Spec 48 FR-48-92): one read of what the… |
| `computed-route/lib/site-build-catalogue-picks.mjs` | manifest+script-call | The catalogue step's pick groups (Spec 48 FR-48-92, Spec 27 FR-27-PS1): each `picks` entry of a catalogue product |
| `computed-route/lib/site-build-catalogue-toggle.mjs` | manifest+script-call | The shop's on-off filter (Spec 48 FR-48-61): a catalogue facet whose field is true or false (`kind: boolean`, Polarised on a frame) is a one-switch… |
| `computed-route/lib/site-build-catalogue-variation-texts.mjs` | manifest+script-call | The product page texts that change with the chosen option (Spec 48 FR-48-116), on the catalogue step's side: each variation holds its own words under… |
| `computed-route/lib/site-build-catalogue.mjs` | manifest+script-call | The catalogue step of the site build (Spec 48 FR-48-55, FR-48-92): every product of sites/<client>/build/catalogue.json made on one site as a… |
| `computed-route/lib/site-build-checkout-content.mjs` | manifest+script-call | The checkout's own words, steps and extra blocks (Spec 48 FR-48-55, FR-48-87; MERGED F-24). WooCommerce's Checkout block keeps them in the markup of… |
| `computed-route/lib/site-build-checkout-fold.mjs` | manifest+script-call | What the draft leaves out of its order summary, planned on WooCommerce's checkout (lib/site-build-checkout-content.mjs reads the draft and applies… |
| `computed-route/lib/site-build-fields.mjs` | script-call | The site build's page fields step on its own (`site-build.mjs --fields`, Spec 48 FR-48-55): the title, slug, parent and page template the page map… |
| `computed-route/lib/site-build-flow-links.mjs` | script-call | The product flow links (Spec 48 FR-48-55, Spec 43 FR-43-25): a page-map `product` row naming the choice flow its page opens (`opensFlow`… |
| `computed-route/lib/site-build-flow-opener-label.mjs` | manifest+script-call | The words of a flow's opener button and its note (Spec 43 FR-43-25, the button kit's flow opener): the buy box shows the linked choice flow's… |
| `computed-route/lib/site-build-flow-product.mjs` | manifest+script-call | The catalogue product a choice flow adds to the basket (Spec 48 FR-48-100, Spec 43 FR-43-25): the site build sets the saved flow's own… |
| `computed-route/lib/site-build-flow-scope.mjs` | manifest+script-call | Which products a choice flow's product link reaches (Spec 48 FR-48-95, Spec 43 FR-43-25). lib/site-build-flow-links.mjs plans a `_sgs_choice_flow`… |
| `computed-route/lib/site-build-labels.mjs` | manifest+script-call | The text of the draft's navigation links (Spec 48 FR-48-55 part 3): for each surface that carries a menu, the label a link shows, keyed by the route… |
| `computed-route/lib/site-build-map.mjs` | manifest+script-call | The page map as the site build reads and writes it (Spec 48 FR-48-55 over FR-48-30's confirmed sites/<client>/build/page-map.json): row keys, the… |
| `computed-route/lib/site-build-menu-links.mjs` | manifest+script-call | The menu entries of rows that make no post (Spec 48 FR-48-55 part 3): a `product` row's header, drawer or footer menu entry is the draft's link to a… |
| `computed-route/lib/site-build-menus-step.mjs` | manifest+script-call | The site build's menus step on its own (`site-build.mjs --menus`, Spec 48 FR-48-55 part 3): the page map's menus and their mega-menu bindings reach a… |
| `computed-route/lib/site-build-menus.mjs` | manifest+script-call | The menus the page map asks for (Spec 48 FR-48-55 part 3), as ordered item lists the planner matches against a site's classic menus. A row's `menus`… |
| `computed-route/lib/site-build-nav-current.mjs` | manifest+script-call | The header item each page and product marks as its own (Spec 02 FR-2-60, R104): the post meta `sgs_nav_current_item` the menu blocks read when… |
| `computed-route/lib/site-build-note-look.mjs` | manifest+script-call | The link look of a note the checkout plan places (lib/site-build-checkout-content.mjs): the settings the builder decides for the link inside it… |
| `computed-route/lib/site-build-options.mjs` | manifest+script-call | The site options the site build applies (Spec 48 FR-48-55): the draft's behaviours that belong to the whole site (the route fade is… |
| `computed-route/lib/site-build-plan.mjs` | manifest+script-call | The site build's plan (Spec 48 FR-48-55): the page map compared with a site's state (lib/site-build-state.mjs), as the actions that would make the… |
| `computed-route/lib/site-build-shop-blocks.mjs` | manifest+script-call | Where each shop option lands (Spec 48 FR-48-61, shop plan Task 4): on the attribute of the block in the shop template that draws it, not in a theme… |
| `computed-route/lib/site-build-shop-layout.mjs` | manifest+script-call | The shop layout container of a cloned shop template (Spec 48 FR-48-61): the `sgs/container` carrying the plugin's layout class |
| `computed-route/lib/site-build-shop-options.mjs` | manifest+script-call | The shop options (Spec 48 FR-48-61): the shop settings the theme's shop template reads (the count's words, the sort menu, the filter panel, the… |
| `computed-route/lib/site-build-state.mjs` | manifest+script-call | What a site holds that the site build compares with the page map (Spec 48 FR-48-55), read in one `wp eval-file`: the posts the rows' ids name (a mega… |
| `computed-route/lib/site-build-store-visible.mjs` | manifest+script-call | WooCommerce's coming-soon mode (Spec 48 FR-48-55 part 6): a new WooCommerce install sets `woocommerce_coming_soon` to `yes`, which serves every… |
| `computed-route/lib/site-check-coming-soon.mjs` | manifest+script-call | WooCommerce's coming-soon mode as site-check.mjs meets it (Spec 48 §3.7): with `woocommerce_coming_soon` = `yes` every logged-out request gets… |
| `computed-route/lib/site-check-commerce-look.mjs` | manifest+script-call | The drift probe for the Cart and Checkout look settings (Spec 27 FR-30-18). The settings paint WooCommerce's own markup through one selector table… |
| `computed-route/lib/site-check-css.mjs` | script-call | Leftover Custom CSS that styles nothing: every rule scoped to a block instance (`.sgs-c-<key>`, written by includes/custom-css.php) is tried against… |
| `computed-route/lib/site-check-links.mjs` | manifest+script-call | The internal-link check of a site check (site-check.mjs): every link a checked page carries to its own site answers 200 at the address it names. A… |
| `computed-route/lib/site-check-missing.mjs` | script-call | site-check.mjs: test products a shopper can see, and pictures whose file is gone. |
| `computed-route/lib/site-check-nav.mjs` | manifest+script-call | The navigation checks of a site check (site-check.mjs): the header menu's links against the page map, each mega menu opening its panel and closing… |
| `computed-route/lib/site-check-openers.mjs` | manifest+script-call | The site check's openers, modals and walks (Spec 48 FR-48-95): |
| `computed-route/lib/site-check-parts.mjs` | manifest+script-call | The part checks of a site check (site-check.mjs): finding the modals, choice flows and forms a page renders, then proving each works on the live… |
| `computed-route/lib/site-check-report.mjs` | manifest+script-call | The result of a site check (site-check.mjs): the nine checks, each one's verdict from its items, the result.json shape and result.md. An item is {… |
| `computed-route/lib/site-check-safety.mjs` | script-call | What keeps a site check's form submissions harmless (Spec 48 §3.7). Forms are submitted on a local copy only, and only once that copy's own WordPress… |
| `computed-route/lib/site-check-site.mjs` | manifest+script-call | Where a site check (site-check.mjs) points: the site's address from its secrets file, the page-map rows it loads, and the client the scripted flows… |
| `computed-route/lib/site-contact.mjs` | manifest+script-call | The site-contact layer: the guard every route entry that reaches a WordPress site calls before it does anything. |
| `computed-route/lib/site-run-apply-skip.mjs` | manifest+script-call | Why the site run's apply stage (site-run.mjs::applyStage) does not run a surface, or null when it does. The applier works on a post or on the saved… |
| `computed-route/lib/site-run-build-check.mjs` | manifest+script-call | The check before a surface's build (site-run.mjs::buildStage). The saving run of scripts/wp-build-page.js checks the whole tree before it touches the… |
| `computed-route/lib/site-run-flow-tree.mjs` | manifest+script-call | A choice flow's built tree, kept where the site build reads it (Spec 48 FR-48-100). The site build adopts a page-map row's post from… |
| `computed-route/lib/site-run-launch.mjs` | manifest+script-call | Launches one site-run.mjs and reads back the status.json it wrote (the surface command and the foundation command both use it), and one solve.mjs for… |
| `computed-route/lib/site-run-layout.mjs` | manifest+script-call | The active-layout pointer a site run sets after it builds a header, footer or drawer surface (Spec 48 FR-48-55; the pointers are Spec 37's… |
| `computed-route/lib/site-run-menus.mjs` | manifest+script-call | The site's menus inside the site run (Spec 48 FR-48-55 part 3): a header, footer or drawer shows the site's WordPress menus, which only… |
| `computed-route/lib/site-run-nav-current.mjs` | manifest+script-call | R104 inside the site run: the header item a page marks as its own is read from the draft before the surfaces are proposed and written to the site… |
| `computed-route/lib/site-run-opener-row.mjs` | manifest+script-call | Where the site run reads a modal or choice-flow surface live (Spec 48 FR-48-30, FR-48-95). Such a surface has no page of its own, so it is read at a… |
| `computed-route/lib/site-run-order.mjs` | manifest+script-call | The order a site run builds its surfaces in (Spec 48 FR-48-57, FR-48-55): template copies first, so a page never shows its post inside the theme's… |
| `computed-route/lib/site-run-rank.mjs` | script-call | Ranks a site run's open walker rows (PF11). A clone run leaves thousands of open rows per page and a real gap is one row in about two thousand, so… |
| `computed-route/lib/site-run-refresh.mjs` | script-call | A reclone's refresh (Spec 48 FR-48-55): a run that builds brings the values the pipeline wrote up to date on a site already set up, with the site… |
| `computed-route/lib/site-run-settings.mjs` | manifest+script-call | The site-wide settings a run read, applied to the clone's own site (Spec 48 FR-48-63, FR-48-87). A stage that reads a value belonging to the whole… |
| `computed-route/lib/site-run-shop-settings.mjs` | manifest+script-call | The shop settings of the site a run writes (Spec 48 FR-48-55): the options the shop and checkout drafts call for, set by the site build's own steps… |
| `computed-route/lib/site-run-site-check.mjs` | script-call | The site check as a site run's last stage (Spec 48 §3.7): every check after a whole-site run, those pages' links and forms after a run of a few… |
| `computed-route/lib/site-run-site-info.mjs` | script-call | The site's own details (Site Info, the site title and tagline) on a run of a site already set up: the set-up step's command |
| `computed-route/lib/site-run-solve-tree.mjs` | script-call | The tree a surface's run built, kept where surfaces.json names the surface's tree (`tree`). Solve (solve.mjs) reads and repairs that file, and a site… |
| `computed-route/lib/site-run-solve.mjs` | manifest+script-call | The Solve stage of a site run and its place among the passes. Solve (solve.mjs) rebuilds the post from the tree file surfaces.json names, and the… |
| `computed-route/lib/site-run-stale-templates.mjs` | manifest+script-call | A saved template copy no surface builds any more, removed before a site run builds (Spec 48 FR-48-55 step 8 and FR-48-56). |
| `computed-route/lib/site-run-template-apply.mjs` | manifest+script-call | The apply rules a template copy's tree takes before it is built (site-run.mjs, between the passes), so the first build already carries them. |
| `computed-route/lib/site-run-timing.mjs` | manifest+script-call | When a site run and its stages ran, and how long each stage queued. The clock is passed in, so a test needs no real time. |
| `computed-route/lib/site-run-toast.mjs` | manifest+script-call | The toast stage of a site run (Spec 48 FR-48-87, EC-027): the draft's add-to-bag message read into the site's toast look and words, after the builds… |
| `computed-route/lib/site-run-tree-mark.mjs` | manifest+script-call | The built-tree hash the site run records on a post it built (lib/site-build-apply.mjs::markTree), so the next site build finds the post built from… |
| `computed-route/lib/site-run-walk-order.mjs` | manifest+script-call | Which surfaces' applies a surface's walk waits for (lib/site-run-solve.mjs::runPasses). An apply writes one post: the surface's own, or the saved… |
| `computed-route/lib/site-run-walk.mjs` | manifest+script-call | The walk stage of a site run (site-run.mjs): why a surface is not walked (walkNone) and the walk's command line: the walker, a surface's config, its… |
| `computed-route/lib/site-targets.mjs` | manifest+script-call | The one reader of the site targets (scripts/computed-route/calibration-targets.json) and the rules every route run applies to a site named with… |
| `computed-route/lib/site-trail-site.mjs` | manifest+script-call | The site trail's record on disk and its writes to a site (Spec 48 FR-48-123; lib/site-trail.mjs decides what they are). |
| `computed-route/lib/site-trail.mjs` | manifest+script-call | A site trail (Spec 48 FR-48-123): a breadcrumb trail at the top of a page's first section that the draft repeats on other pages is site furniture… |
| `computed-route/lib/skeleton-absorb-wrapper.mjs` | manifest+script-call | A draft wrapper its parent block absorbs (Spec 48 section 3.4, paint conservation; Bean, 2026-11-21): a wrapper the rules would dissolve whose look… |
| `computed-route/lib/skeleton-arrangement.mjs` | manifest+script-call | The layout setting a block needs around its children to keep the draft element's: a block with no `layout` setting of its own (a tab), standing for a… |
| `computed-route/lib/skeleton-carried.mjs` | manifest+script-call | Carried IDs (Spec 48 FR-48-58): an attachment or menu id the skeleton takes from what was built, never from a hand-set decision. A logo block's… |
| `computed-route/lib/skeleton-child-slots.mjs` | manifest+script-call+skill | What a block that draws the draft's children itself still needs from them (Spec 48 FR-48-6): the draft elements its recorded child slots are read on… |
| `computed-route/lib/skeleton-choice-flow-canvas.mjs` | manifest+script-call | What a choice flow holds outside its option loops (Spec 48 FR-48-6, rules.choiceFlow; Spec 43; Spec 48 R-47-12), read from the fact record by… |
| `computed-route/lib/skeleton-choice-flow-refs.mjs` | manifest+script-call | The draft elements a choice flow's nodes read (Spec 48 FR-48-6, rules.choiceFlow.slots; Spec 43). Fill reads each node's look from its draft element… |
| `computed-route/lib/skeleton-choice-flow-tree.mjs` | manifest+script-call | The choice flow's nodes and rows (Spec 48 FR-48-6, rules.choiceFlow; Spec 43): lib/skeleton-choice-flow.mjs reads what the flow holds from the fact… |
| `computed-route/lib/skeleton-choice-flow.mjs` | manifest+script-call | A choice flow read from the fact record (Spec 48 FR-48-6, rules.choiceFlow; Spec 43). The page map says which surface is a flow… |
| `computed-route/lib/skeleton-classify.mjs` | manifest+script-call | Skeleton writer step 2a (Spec 48 §3.4): which block each draft element becomes, as scored candidates with their evidence. |
| `computed-route/lib/skeleton-clock.mjs` | manifest+script-call | Content the clock decides (Spec 48 FR-48-6, the `openStatus` and `timeText` standing rules; METHOD §7 of the handoff): an element whose printed value… |
| `computed-route/lib/skeleton-commerce-refusal.mjs` | manifest+script-call | The refusal of a commerce-role surface that holds no commerce region (Spec 48 FR-48-87: never SGS blocks imitating WooCommerce's forms). A cart… |
| `computed-route/lib/skeleton-commerce-region.mjs` | manifest+script-call | The commerce region of a WooCommerce page surface (Spec 48 FR-48-87, Bean 2026-10-26): the part of the draft that WooCommerce's working piece draws… |
| `computed-route/lib/skeleton-conserve-slots.mjs` | manifest+script-call | The general slot path of paint conservation (Spec 48 section 3.4): a painted draft element a block absorbs and draws as one of its parts is read… |
| `computed-route/lib/skeleton-context.mjs` | manifest+script-call+skill | The proposal context a surface's skeleton is proposed with (lib/skeleton-propose.mjs::proposeSkeleton): the surface's handoff states, the draft's… |
| `computed-route/lib/skeleton-current-slide.mjs` | manifest+script-call | The one visible card of a current-item slider (data/skeleton-decisions.json `rules.slider`). A draft that shows one review at a time (a card printing… |
| `computed-route/lib/skeleton-data-branches.mjs` | manifest+script-call | Data branches of a draft surface (Spec 48 §3.4 step 1, FR-48-96), the companion of lib/skeleton-reveal.mjs. The inventory reads a draft in its… |
| `computed-route/lib/skeleton-double-claims.mjs` | manifest+script-call | One draft element is read by one block (Spec 48 §3.4): a skeleton in which two nodes of different block types name the same draft element as their… |
| `computed-route/lib/skeleton-drawer-slot.mjs` | manifest+script-call | The drawer's own top-row icon slot (rule drawerIconRun, data/skeleton-decisions.json): a group of two or more icon-only Site Info links in the… |
| `computed-route/lib/skeleton-drawn-lead.mjs` | manifest+script-call | The glyph a draft's code draws as an element's first content with no stamp of its own (`{{ pinIcon }}`, `this.icon('pin', 14)`), which the inventory… |
| `computed-route/lib/skeleton-edge-border.mjs` | manifest+script-call | A strip the draft draws along one edge of a block is that block's border on that side (Bean, 2026-12-09: a footer's coloured top bar is the footer's… |
| `computed-route/lib/skeleton-facts.mjs` | manifest+script-call | The facts the skeleton writer reasons from, all read from data (FP-1): the framework database (read-only), the brand registry, the client's Site Info… |
| `computed-route/lib/skeleton-field-groups.mjs` | script-call | The fields of a draft form as the skeleton counts them (Spec 48 FR-48-57). A field is one control (an input, a select, a textarea) or one field… |
| `computed-route/lib/skeleton-filter-rail.mjs` | manifest+script-call | The shop's filter rail (Spec 48 FR-48-61): on the shop template's surface, the draft's filter rail placed as the framework's working filter… |
| `computed-route/lib/skeleton-finalise.mjs` | script-call | Skeleton writer, decisions and the finaliser (Spec 48 §3.4). Two files beside a surface's inventory hold choices: decisions.json          Bean's… |
| `computed-route/lib/skeleton-fixed-controls.mjs` | manifest+script-call | What a draft fixes to the viewport that is no block (Spec 48 FR-48-6, FR-48-84; Spec 18). A back-to-top control and a reading progress bar are the… |
| `computed-route/lib/skeleton-footer-slots.mjs` | script-call | The footer's three slotted rows (Spec 48 §3.4, rules.footerSlots): a footer block always holds exactly three row blocks, `top`, `columns` and… |
| `computed-route/lib/skeleton-form-element.mjs` | manifest+script-call | The draft element a form block stands on (Spec 48 §3.4, one draft element is one node's). A form record's root is the element the handoff names for… |
| `computed-route/lib/skeleton-form-host.mjs` | script-call | The form host of a draft form that has no <form> element (Spec 48 FR-48-57). A <form> element is the `sgs/form` block by the rules.formHost rule… |
| `computed-route/lib/skeleton-form-link.mjs` | manifest+script-call | A form on a page is a link to its saved form (Spec 48 FR-48-57, §3.3 reference blocks). Every draft form is one saved post cloned once as its own… |
| `computed-route/lib/skeleton-form-prefill.mjs` | manifest+script-call | The control that fills a form (Spec 48 FR-48-6, FR-48-57; register A1, Bean S9 2026-10-28): a draft button or link whose click handler scrolls to a… |
| `computed-route/lib/skeleton-form-slots.mjs` | manifest+script-call | The input part of a form field in the skeleton (Spec 48 FR-48-6). The form block's settings paint every field's input part |
| `computed-route/lib/skeleton-form-step-parts.mjs` | manifest+script-call | The parts lib/skeleton-form-steps.mjs::formStepNodes reads a multi-step draft form by (Spec 48 FR-48-57): the draft's own step navigation the form… |
| `computed-route/lib/skeleton-form-steps.mjs` | manifest+script-call | The steps of a multi-step draft form in the skeleton (Spec 48 FR-48-57, FR-48-83 §10.1). A draft whose logic holds a form schema of more than one… |
| `computed-route/lib/skeleton-frame-look.mjs` | manifest+script-call | A modal frame's look as the frame block's own settings (Spec 48 FR-48-95; rules.surfaceOpener.frame.look): the draft's backdrop, panel and close… |
| `computed-route/lib/skeleton-handler-opens.mjs` | manifest+script-call+skill | Which surface a control's click handler opens (Spec 48 FR-48-6, the `blockPartOpener` and `drawerOpener` standing rules), read from the draft's logic… |
| `computed-route/lib/skeleton-header-slots.mjs` | script-call | The header's three slotted rows (Spec 48 §3.4, rules.headerSlots): the pure part of the rule, over an inventory and what the fact record says of its… |
| `computed-route/lib/skeleton-hero-background.mjs` | manifest+script-call | A picture the draft lays behind a hero's content is the hero's background, never its split media. The draft builds it as an absolutely placed layer… |
| `computed-route/lib/skeleton-hero-collage.mjs` | manifest+script-call | A hero's collage: a positioned stage whose pictures the draft pins over one another (a pile of tilted photo frames, a sticker and a tag). The hero's… |
| `computed-route/lib/skeleton-hero-order.mjs` | manifest+script-call | A split hero's order per device (Spec 48 FR-48-6, rules.hero.splitOrder in data/skeleton-decisions.json): whether the draft draws the hero's picture… |
| `computed-route/lib/skeleton-hero-wrappers.mjs` | manifest+script-call | The wrappers a split hero's draft puts between its own element and its two columns (Spec 48 section 3.4): the grid wrapper that lays the content… |
| `computed-route/lib/skeleton-hours-layout.mjs` | manifest+script-call | How the draft lays out its opening hours (rules.hoursRows): the business-info block draws the week from Site Info, one row per day (`hoursLayout… |
| `computed-route/lib/skeleton-hours-parts.mjs` | manifest+script-call | The opening-hours list read row by row (rules.hoursRows.parts). The draft prints one row per day, and one of them (today's) is styled apart from the… |
| `computed-route/lib/skeleton-inline-flow.mjs` | manifest+script-call | Which inline children of a draft element are part of its text, and which are pieces of their own (Spec 48 FR-48-97). A worded child belongs to its… |
| `computed-route/lib/skeleton-inline-weight.mjs` | manifest+script-call | The weight of a part of a sentence that a bold tag alone does not draw (Spec 48 FR-48-109). A bold tag is drawn relative to the words it stands in… |
| `computed-route/lib/skeleton-inventory.mjs` | manifest+script-call | Skeleton writer step 1 (Spec 48 §3.4): the inventory of a draft surface. Every element the draft runtime stamped |
| `computed-route/lib/skeleton-item-field-slots.mjs` | manifest+script-call | The draftSlots of a block that draws its entries from the draft's loop and styles one part of each entry with its own settings |
| `computed-route/lib/skeleton-item-tones.mjs` | manifest+script-call | The looks a repeated row's marker chip takes (rule badgeTones, data/skeleton-decisions.json): a drawer menu whose rows end in a chip |
| `computed-route/lib/skeleton-live-menus.mjs` | manifest+script-call | The site's own navigation menus as [ { id, slug } ], read once per site and process, for lib/skeleton-carried.mjs::carriedIds `liveMenus`: the menu… |
| `computed-route/lib/skeleton-map-bar.mjs` | manifest+script-call | The address bar a draft lays over the foot of a map (Spec 48 FR-48-6, rules.mapPicture.addressBar). A link to a map whose box a drawn picture fills… |
| `computed-route/lib/skeleton-mega-opener.mjs` | manifest+script-call | The second header menu's openers in the skeleton (Spec 48 FR-48-30, decisions `rules.megaOpenerMenu`). The page map makes a header control outside… |
| `computed-route/lib/skeleton-messaging-link.mjs` | manifest+script-call | A link to a messaging app (data/skeleton-decisions.json `rules.messagingLink`: per app its block, its domains and schemes, its Site Info key and the… |
| `computed-route/lib/skeleton-model.mjs` | manifest+script-call | The skeleton writer's reading of an inventory (lib/skeleton-inventory.mjs): the element tree, which elements are parts of another (a glyph and… |
| `computed-route/lib/skeleton-narrowing.mjs` | manifest+script-call | Which lists a group of choice chips narrows (Spec 48 FR-48-6, the `optionSetFilter` standing rule). Read from the draft's logic syntax tree, never… |
| `computed-route/lib/skeleton-numbered-steps.mjs` | manifest+script-call | A run of numbered steps (data/skeleton-decisions.json `rules.numberedSteps`) is one process-steps block: the parent whose shown block children are… |
| `computed-route/lib/skeleton-openers.mjs` | manifest+script-call | Openers and their frames in the skeleton (Spec 48 FR-48-95; skeleton-decisions.json `rules.surfaceOpener`). A draft control whose click handler makes… |
| `computed-route/lib/skeleton-overlay-layer.mjs` | manifest+script-call | A bare layer that covers its host block's whole box is the host's own overlay (Spec 48 section 3.4, paint conservation; Bean, 2026-11-21: a draft… |
| `computed-route/lib/skeleton-paint-conservation.mjs` | manifest+script-call | Paint conservation of a skeleton proposal (Spec 48 section 3.4): every draft element that paints something must be read by a block. An element is… |
| `computed-route/lib/skeleton-panel-gift.mjs` | manifest+script-call | The gift switch inside the basket panel (Spec 27 FR-30-17): where the draft's drawer or flyout draws a tick box that shows a note box, each basket… |
| `computed-route/lib/skeleton-panel-rules.mjs` | manifest+script-call | Skeleton standing rules read through the fact record (Spec 48 FR-48-6, FR-48-7; lib/skeleton-record.mjs): the children of a header's disclosure panel… |
| `computed-route/lib/skeleton-part-census.mjs` | manifest+script-call | The count of a block's parts the proposal paired and did not (Spec 48 section 3.4, FR-48-6). A part with settings of its own that no draft element is… |
| `computed-route/lib/skeleton-part-content.mjs` | manifest+script-call | Part pairing by content (Spec 48 section 3.4, FR-48-6): a part that shows one piece of a block's content is the draft element that prints that piece.… |
| `computed-route/lib/skeleton-part-pairing.mjs` | manifest+script-call | The general pairing of paint conservation (Spec 48 section 3.4): which of a block's measured parts an absorbed draft element is, decided by what the… |
| `computed-route/lib/skeleton-part-reads.mjs` | script-call | The draft elements a block draws as its own parts, whatever they paint (Spec 48 FR-48-6, paint conservation section 3.4). |
| `computed-route/lib/skeleton-part-slots.mjs` | manifest+script-call | The draftSlots of a draft element a drawing block absorbs that is one of the block's own parts (Spec 48 FR-48-6): the control that opens the drawer… |
| `computed-route/lib/skeleton-part-switch.mjs` | manifest+script-call | The block settings that switch one part's look onto another part (data/part-switches.json): which switches a block has, for… |
| `computed-route/lib/skeleton-peek-layer.mjs` | manifest+script-call | The layer and ring of a pointer-tracked image reveal are drawn by the card's cursor-field effect, never built as blocks (data/skeleton-decisions.json… |
| `computed-route/lib/skeleton-pick-builder.mjs` | manifest+script-call | An inline pick builder on a page that is not a WooCommerce page (data/skeleton-decisions.json `rules.pickBuilder`): a part of the page whose loops of… |
| `computed-route/lib/skeleton-picture-tiles.mjs` | manifest+script-call | A grid of picture tiles, each a titled link or control (data/skeleton-decisions.json `rules.pictureTileGrid`), is one card grid whose cards are the… |
| `computed-route/lib/skeleton-pinned-track.mjs` | manifest+script-call | The pieces of a pinned sideways track the block that draws the track draws itself (data/skeleton-decisions.json `rules.pinnedPanelRow`, Spec 48… |
| `computed-route/lib/skeleton-product-texts.mjs` | manifest+script-call | The product page's texts at every catalogue product (Spec 48 FR-48-116). The inventory reads the draft showing one product, so a text a draft builds… |
| `computed-route/lib/skeleton-product-tile.mjs` | manifest+script-call | Product tiles on a page that is not the shop (data/skeleton-decisions.json `rules.productTile`): a loop of tiles that show a price, each naming one… |
| `computed-route/lib/skeleton-propose.mjs` | manifest+script-call+skill | Skeleton writer step 2 (Spec 48 §3.4): the inventory (lib/skeleton-inventory.mjs) to a Fill skeleton and a proposal. |
| `computed-route/lib/skeleton-reading-order.mjs` | manifest+script-call | A skeleton's reading order against the draft's (Spec 48 FR-48-6, section 3.4): the blocks a row holds, each standing for a draft element, follow the… |
| `computed-route/lib/skeleton-record.mjs` | manifest+script-call | The skeleton writer's reading of the fact record (Spec 48 FR-48-7, lib/fact-record.mjs): what the standing rules need to know about an inventory… |
| `computed-route/lib/skeleton-removed-consumers.mjs` | manifest+script-call | The elements the intake review removed as "absorbed into its parent block" (a client decision) that the block they sit in or beside draws as a… |
| `computed-route/lib/skeleton-rerun.mjs` | manifest+script-call+skill | The skeleton step again, offline (Spec 48 FR-48-6): every surface proposed afresh from the inventories the last intake run saved… |
| `computed-route/lib/skeleton-reveal.mjs` | manifest+script-call | Reveal states of a draft surface, the browser half (Spec 48 §3.4 step 1; the pure half is lib/reveal-merge.mjs). The inventory reads a draft in its… |
| `computed-route/lib/skeleton-review-platform.mjs` | manifest+script-call | A review section that names a review platform (data/skeleton-decisions.json `rules.reviewPlatform`, Bean 2026-11-21) is that platform's review block… |
| `computed-route/lib/skeleton-review.mjs` | script-call | Skeleton writer step 3 (Spec 48 §3.4): the review table Bean reads. One row per draft element: its key, tag and attributes, words, the draft's own… |
| `computed-route/lib/skeleton-rules.mjs` | manifest+script-call+skill | Skeleton writer step 2a, the standing rules (Spec 48 FR-48-6, the rules from Bean's review of 2026-10-13): framework-wide verdicts that settle an… |
| `computed-route/lib/skeleton-saved-inventory.mjs` | manifest+script-call | The inventory of a surface from the one intake saved (`sites/<client>/build/intake/inventories/<intakeSurface>.json`), in the served draft's key… |
| `computed-route/lib/skeleton-scroll-top.mjs` | manifest+script-call | Whether a control's click handler scrolls the page back to its top and does nothing else the page shows (the back-to-top rule's signal by what the… |
| `computed-route/lib/skeleton-sign-in.mjs` | script-call | A part every page carries that changes on a sign-in value is built both ways: the header's account link, a menu drawer's sign-in buttons and account… |
| `computed-route/lib/skeleton-split-menu.mjs` | manifest+script-call | A header menu drawn in two halves in the skeleton (Spec 48 FR-48-30, decisions `rules.splitMenu`). Intake makes the navigation links on the logo's… |
| `computed-route/lib/skeleton-standard-band.mjs` | manifest+script-call | A standard hero's content band (Spec 48 FR-48-8). A draft caps a standard hero's content in a centred wrapper inside the section's padding; the hero… |
| `computed-route/lib/skeleton-state-copies.mjs` | manifest+script-call | The copies of one repeated control that the draft shows in a state at rest (Spec 48 FR-48-81): a row of filter pills drawn by one loop, the picked… |
| `computed-route/lib/skeleton-surface-role.mjs` | manifest+script-call+skill | The role the page map gives a skeleton surface (Spec 48 FR-48-30; plan 2026-10-23-cloning-tool-completion S5): a choice flow (an `sgs_choice_flow`… |
| `computed-route/lib/skeleton-text-anchors.mjs` | manifest+script-call | The words each text part of an element holds, when the draft's code fills a hole in one of several text parts (Spec 48 FR-48-97). |
| `computed-route/lib/skeleton-tile-count.mjs` | manifest+script-call | The tile count and the tile cap per device a strip of fixed-size square tiles is drawn with (data/skeleton-decisions.json… |
| `computed-route/lib/skeleton-trailing-icons.mjs` | manifest+script-call | A menu row's trailing glyph (rule trailingGlyph, data/skeleton-decisions.json): a row of the drawer's menu whose last child holds one typed arrow… |
| `computed-route/lib/skeleton-widgets.mjs` | manifest+script-call | The interactive widgets a surface holds, recognised by what the draft's code does (Spec 48 FR-48-6, the standing rules `accordion`, `slider` and… |
| `computed-route/lib/skeleton-wrapper-link-slot.mjs` | manifest+script-call | The element a rule unwraps around a block that draws that element itself: a link round a logo is the logo block's own link part, so the link's look… |
| `computed-route/lib/skeleton-write-content.mjs` | manifest+script-call | The settings one element's block takes from the draft element (Spec 48 §3.4, split out of lib/skeleton-propose.mjs::proposeSkeleton): `contentAttrs`… |
| `computed-route/lib/skeleton-write-record.mjs` | manifest+script-call | The proposal's row book and the subtrees a block draws itself (the writer's step 2 of Spec 48 §3.4, split out of… |
| `computed-route/lib/skeleton-write-slots.mjs` | manifest+script-call | The header's three rows, the footer's three rows and the host slot of an unwrapped element (Spec 48 §3.4, split out of… |
| `computed-route/lib/skeleton-write-units.mjs` | manifest+script-call | The units of siblings that are ONE block and the nodes built from them (Spec 48 §3.4, split out of lib/skeleton-propose.mjs::proposeSkeleton): a… |
| `computed-route/lib/slot-key.mjs` | manifest+script-call | Finding one element of a block in a record keyed by element path (a look's `elements`, a discovered value's reads). A block that draws several… |
| `computed-route/lib/small-targets.mjs` | manifest+script-call | The controls a finished clone draws with a tap area under 44px (Spec 48 FR-48-136). A draft's size overrules the 44px house target |
| `computed-route/lib/snapshot-freshness.mjs` | script-call+skill | The route's freshness gate (FR-33-12). A client's theme-snapshot.json records, under `_sgsExtractor.manifest_sha256`, the MANIFEST.json hashes of the… |
| `computed-route/lib/snapshot-tokens.mjs` | manifest+script-call | Theme-token writers' pure mappers (Spec 48 FR-48-81, Spec 32 FR-32-19): a draft's keyboard-focus look and a button's pressed look become the theme… |
| `computed-route/lib/solve-carrier.mjs` | manifest+script-call | Solve's layout rows compare the live element that lays a part's children out with the draft element that does the same on the pair's side. Each side… |
| `computed-route/lib/solve-colour-echo.mjs` | manifest+script-call | Solve's half of the colour echo (Spec 48 FR-48-8, lib/fill-colour-echo.mjs): one colour setting paints an element and the parts it reaches, and the… |
| `computed-route/lib/solve-compared.mjs` | manifest+script-call | What a Solve's walk really compared (Spec 48 FR-48-113). A pair is compared only where both the draft and the live page show its element. A surface… |
| `computed-route/lib/solve-draft.mjs` | manifest+script-call | The draft address Solve's walker reads (FR-48-113). A walker config names the draft at the port Fill served it on |
| `computed-route/lib/solve-drawing.mjs` | manifest+script-call | Solve on the unsaved drawing (Spec 48 route-accuracy R6), the page side; the pure parts are lib/drawing.mjs. A local site with the drawing add-on… |
| `computed-route/lib/solve-groups.mjs` | script-call | Two readings of Solve's surviving rows, built from the rows and never replacing them (the per-width tables stay). |
| `computed-route/lib/solve-holds.mjs` | manifest+script-call | What a walker config's pairs tell Solve to leave as Fill wrote it (lib/fill-config.mjs::liveReads): |
| `computed-route/lib/solve-journal.mjs` | script-call | Solve's crash report (Spec 48 FR-48-5): a write-ahead record of every setting written since the last judged walk. It is written before the tree file… |
| `computed-route/lib/solve-loop-body.mjs` | manifest+script-call | Solve's half of FR-48-14 (parent writes over one loop body): the inputs lib/loop-body.mjs::loopBodyCheck needs on a real run. The fact record… |
| `computed-route/lib/solve-loop.mjs` | manifest+script-call | The build, walk and write rounds (R-47-9): at most maxRounds write rounds. Guard rounds (revert a named culprit, try one suspect, restore an innocent… |
| `computed-route/lib/solve-report.mjs` | script-call | Writes Solve's report (FR-47-3): solve-report.json (everything) and solve-report.md (counts per class, every write with its before and after values… |
| `computed-route/lib/solve-rows.mjs` | manifest+script-call | Solve's reading of a walker report (FR-47-3): which open rows it may write, the draft value at every width for each |
| `computed-route/lib/solve-summary.mjs` | script-call | The run summary lines solve.mjs prints. confirmLiveLine: the live judge's result (lib/confirm-live.mjs::writeConfirmLive's { file, counts, unmapped… |
| `computed-route/lib/stage-mark.mjs` | manifest+script-call | The mark a stage leaves until it ends well, so no later run reads what a failed or stopped stage left as good. A site run marks a stage as it starts… |
| `computed-route/lib/state-check.mjs` | script-call | The state check (Spec 48 FR-48-81, FR-48-46): whether the live page shows each state look the draft shows. Both pages are read by… |
| `computed-route/lib/state-live.mjs` | manifest+script-call | The live side of the state check (Spec 48 FR-48-81, FR-48-46): the draft and the live page are opened as the pairing command opens them… |
| `computed-route/lib/state-map-io.mjs` | manifest+script-call | The files the generated state map reads (Spec 48 FR-48-13): the committed reasons, a client's surfaces.json and its intake record. The map itself is… |
| `computed-route/lib/state-map.mjs` | manifest+script-call | The state map generated from the draft (Spec 48 FR-48-13): for one surface, every `sc-if` of the draft template is mapped to a way of reaching it or… |
| `computed-route/lib/state-openers.mjs` | manifest+script-call+skill | The ways to open a state-driven surface (a drawer, a mega-menu panel, a modal), built once for intake's skeleton read |
| `computed-route/lib/state-reach.mjs` | manifest+script-call | The width helpers of a state-driven surface's opener (lib/state-openers.mjs, used by intake's lib/intake-openers.mjs:: openers and Fill's… |
| `computed-route/lib/state-route.mjs` | script-call | Reaching a state-page draft's routes (Spec 48 FR-48-26, the `state-page` adapter): such a draft's router is a logic method (`go(page, extra)`) that… |
| `computed-route/lib/state-transitions.mjs` | manifest+script-call | The hover and state transitions no motion recogniser took (the detector of that mechanism): Fill's never-silent check |
| `computed-route/lib/state-vocab.mjs` | script-call | The state vocabulary as the route's intake and the setting record use it (Spec 48 FR-48-81, FP-1): read once from the framework DB's `states` table… |
| `computed-route/lib/stylesheet-state.mjs` | script-call | A client's saved stylesheet, sites/<client>/theme-snapshot.json, is the extractor's answer plus the values set by hand in theme-snapshot.hand.json… |
| `computed-route/lib/surface-state-records.mjs` | manifest+script-call | The surfaces.json records that are the states of an opened surface and are read with it (data/skeleton-decisions.json rules.revealReach): the step… |
| `computed-route/lib/svg-parts-from-records.mjs` | manifest+script-call | The SVG part animation (the `svgParts` document of src/shared/svg-parts/svg-parts.js, stored as a hero's `backgroundSvgParts` and a logo's… |
| `computed-route/lib/svg-screen.mjs` | script-call+skill | The SVG safety screen for handoff assets (Spec 48A FR-48A-10). Parses the SVG as namespace-aware XML (saxes, from the route's own pinned install) and… |
| `computed-route/lib/swap-safe.mjs` | manifest+script-call | Whether a page with product filters changes its list in place. WooCommerce reloads the whole page instead, and marks the page, when a block inside… |
| `computed-route/lib/sweep-breakpoints.mjs` | manifest+script-call | The breakpoint half of the group sweep (tools/sweep-matrix.mjs, Spec 48 FR-48-45): every width at which the draft's layout changes, whether it lines… |
| `computed-route/lib/sweep-files.mjs` | manifest+script-call | The files of a sweep folder, so a sweep that stops partway can never pass for a finished one (tools/sweep-matrix.mjs, tools/act-check.mjs). An… |
| `computed-route/lib/sweep-matrix.mjs` | manifest+script-call | The group sweep's coverage matrix (tools/sweep-matrix.mjs, Bean's rule of 2026-12-21: at the start of a group of surfaces one sweep covers every… |
| `computed-route/lib/sweep-pointer.mjs` | manifest+script-call | The hover, focus and pressed looks of every shown control on a page, paired with the draft's or not (tools/clone-ledger.mjs --visible… |
| `computed-route/lib/sweep-verdict.mjs` | manifest+script-call | What `sweep-matrix.mjs --check` fails on besides an unread cell: a difference a visitor would notice that the client's accepted list |
| `computed-route/lib/sweep-visible.mjs` | manifest+script-call | What a visitor sees of a surface, compared draft against clone (tools/clone-ledger.mjs --visible, run by tools/sweep-matrix.mjs). The ledger's… |
| `computed-route/lib/sweep.mjs` | manifest+script-call+skill | The whole-site sweep (FR-47-3): every surface's latest Solve report as one row per distinct open issue. An issue is solve-report.mjs::wholePage's: a… |
| `computed-route/lib/temp-guard.mjs` | manifest+script-call | Heavy route tools refuse to run with the system temp folder on C: (plan 2026-11-25-land-fixes-and-editor-cleanup, Task 1): tests, sweeps and browsers… |
| `computed-route/lib/template-copies.mjs` | manifest+script-call | The site's own template copies (Spec 48 FR-48-56, Bean 2026-10-26): every theme template a site serves is the site's own copy, cloned from the draft… |
| `computed-route/lib/template-frame.mjs` | manifest+script-call | The frame of a WooCommerce page's template copy (Spec 48 FR-48-56, FR-48-87): which header and footer the copy holds. |
| `computed-route/lib/template-live-address.mjs` | manifest+script-call | Where a shop template shows on the live site, and how the walker's live side reaches it (Spec 48 FR-48-56, FR-48-96, FR-48-99). |
| `computed-route/lib/template-piece-account-band.mjs` | manifest+script-call | The account page's band outside the account block that the draft draws only while it draws the sign-in forms (shop investigation F-41, EC-230). The… |
| `computed-route/lib/template-piece-account-greeting.mjs` | manifest+script-call | The account page's band greets the signed-in customer (shop investigation F-41, account-10). The skeleton is built from the account page read signed… |
| `computed-route/lib/template-piece-account-logic.mjs` | manifest+script-call | What the account page's piece reads from a draft's logic (renderVals) rather than from its template (Spec 48 FR-48-87… |
| `computed-route/lib/template-piece-account-mode-band.mjs` | manifest+script-call | The sign-in page's band, worded per view (Spec 48 FR-48-87). A sign-in draft keeps one band above its forms and changes the band's words with the… |
| `computed-route/lib/template-piece-account-read.mjs` | manifest+script-call | What the account page's piece reads of a draft (Spec 48 FR-48-87; lib/template-piece-account.mjs): the signed-out prompt card, the sign-in and… |
| `computed-route/lib/template-piece-account.mjs` | manifest+script-call | The account page's words and modes on its working block (Spec 48 FR-48-87; Spec 27 FR-30-25; data/template-pieces.json pages.account kind `account`).… |
| `computed-route/lib/template-piece-breadcrumbs.mjs` | manifest+script-call | The product page's breadcrumb trail (F-51, product-16): a trail the draft draws with the shown product's own words ("Home / Shop / Zookies", "Home /… |
| `computed-route/lib/template-piece-buybox-flow.mjs` | manifest+script-call | Whether the product template's buy box keeps its own Add to Cart beside the flow's opener (Spec 43 FR-43-25, Bean 2026-11-19): the route sets… |
| `computed-route/lib/template-piece-buybox-instalments.mjs` | manifest+script-call | The buy box's instalments note (Bean's D-8: the twin of the basket drawer's note; sgs/buybox `instalmentsNote`, `instalmentsCount`): where the… |
| `computed-route/lib/template-piece-buybox-picks.mjs` | manifest+script-call | The buy box's Pick a set mode on the product template (Spec 27 FR-27-PS1, Spec 48 FR-48-92): where the draft's product page draws a loop of choices… |
| `computed-route/lib/template-piece-buybox-stock.mjs` | manifest+script-call | The buy box's stock line (Spec 48 FR-48-60, EC-115, EC-118): `sgs/buybox` draws the product's stock status itself |
| `computed-route/lib/template-piece-buybox.mjs` | manifest+script-call | The buy box of the product template (Spec 48 FR-48-60, FR-48-96): the run of skeleton nodes the draft's own buy box controls were built as (option… |
| `computed-route/lib/template-piece-draft.mjs` | manifest+script-call | What the template-piece builders (lib/template-piece-<kind>.mjs, Spec 48 FR-48-96 and FR-48-99) read of a surface's draft: its inventory as a tree of… |
| `computed-route/lib/template-piece-frame.mjs` | manifest+script-call | The frame piece of a WooCommerce page's template (Spec 48 FR-48-56, FR-48-87; data/template-pieces.json kind `frame`): which header and footer the… |
| `computed-route/lib/template-piece-gift.mjs` | manifest+script-call | The gift choice beside the product template's buy box (Spec 48 FR-48-96; the plugin's sgs/gift-order, Spec 27 FR-30-21): where the draft's buy box… |
| `computed-route/lib/template-piece-order-plugin.mjs` | manifest+script-call | What the plugin's order parts hold, read from the plugin and the framework database, never written out here (FP-1): |
| `computed-route/lib/template-piece-order-read.mjs` | manifest+script-call | What a draft's order confirmation shows of the order (Spec 48 FR-48-96), read from the fact record (lib/fact-record.mjs: each template element's… |
| `computed-route/lib/template-piece-order.mjs` | manifest+script-call | The order confirmation's working pieces (Spec 48 FR-48-96; data/template-pieces.json `order-confirmation`): the draft's layout stays its own SGS… |
| `computed-route/lib/template-piece-product-field.mjs` | manifest+script-call | The areas of a product template whose content changes with the product (Spec 48 FR-48-96): the title, the price outside the buy box, the description… |
| `computed-route/lib/template-piece-product-text.mjs` | manifest+script-call | The product page's texts that differ product to product (Spec 48 FR-48-116): a text the inventory read at every catalogue product |
| `computed-route/lib/template-piece-rating.mjs` | manifest+script-call | The product page's rating row (F-51): a row the draft draws as a run of stars beside words fed by the shown product's rating |
| `computed-route/lib/template-piece-related.mjs` | manifest+script-call | Related products on the product template (F-54): a draft section listing other products ("You might also like", "More from Ray-Ban", "Similar… |
| `computed-route/lib/template-piece-reviews.mjs` | manifest+script-call | The product page's reviews section (EC-128; Spec 48 FR-48-96): a section the draft shows only when the shown product has reviews, holding a loop of… |
| `computed-route/lib/template-piece-shop-sort.mjs` | manifest+script-call | The shop listing's sorting and results count (Spec 48 FR-48-61, FR-48-87, FR-48-99): the draft's sort control and its count of the listing become… |
| `computed-route/lib/template-piece-woo-content.mjs` | manifest+script-call | The content of WooCommerce's Cart and Checkout blocks on the cart and checkout templates (Spec 48 FR-48-87, data/template-pieces.json kind… |
| `computed-route/lib/template-piece-woo-layout.mjs` | manifest+script-call | The layout around WooCommerce's working block on the cart and checkout templates (Spec 48 FR-48-87; data/template-pieces.json kind `woo-layout`). The… |
| `computed-route/lib/template-pieces-context.mjs` | manifest+script-call | The template-pieces pass of a proposed skeleton (Spec 48 FR-48-96, FR-48-99): after the skeleton of a surface that builds a template is proposed… |
| `computed-route/lib/template-pieces.mjs` | manifest+script-call | The working piece of each template (Spec 48 FR-48-56, FR-48-87, FR-48-96, FR-48-99): data/template-pieces.json names, per template slug and per… |
| `computed-route/lib/tile-glyphs.mjs` | manifest+script-call | The glyph each card of a picture-tile grid draws (Spec 48 FR-48-6; Bean's ruling Z1#4, 2026-12-13). A draft draws a tile's symbol as an inline `svg`… |
| `computed-route/lib/tokens.mjs` | manifest+script-call+skill | Declared design tokens from a Claude Design export's tokens/*.css, read with no render (Spec 48 FR-48-31, §11). |
| `computed-route/lib/trace-match.mjs` | script-call | How trace-check.mjs matches a logged animation event to an animations.json record. Kept apart from trace-check.mjs because that script runs a browser… |
| `computed-route/lib/tree.mjs` | manifest+script-call+skill | Layout trees: read, write, ref classes, setting writes, and the live-site safety guard (R-47-11). |
| `computed-route/lib/triage-source.mjs` | script-call | Triage's source pass (B1), string search only (no PHP or CSS parsing): what a block's own render.php and style.css say about a row's property and… |
| `computed-route/lib/triage.mjs` | manifest+script-call+skill | Triage (Spec 48, Session B1): one candidate class per distinct open issue of a Solve report, with the evidence that decided it. Classes: W (walker or… |
| `computed-route/lib/trial-page.mjs` | manifest+script-call | Try before write, the page side (Spec 48 route-accuracy R6; the judgement is lib/trial.mjs). A logged-in admin page renders blocks through core's… |
| `computed-route/lib/trial-run.mjs` | manifest+script-call | Try before write, one round (Spec 48 route-accuracy R6): opens a logged-in admin session and the live page of a surface's site, and tries each… |
| `computed-route/lib/trial.mjs` | manifest+script-call | Try before write (Spec 48 route-accuracy R6): a Solve write is tried in the open live page before it is saved. The block is rendered twice through… |
| `computed-route/lib/value-agreed.mjs` | manifest+script-call | What a change to a client's agreed differences (sites/<client>/build/qa/divergences.json) excuses: every difference the clone's own last comparison… |
| `computed-route/lib/value-count.mjs` | manifest+script-call | How many values a filled page saves, counted apart from the comparison's own reader (lib/fill-diff.mjs): a reader that lost a kind of value would… |
| `computed-route/lib/value-judge.mjs` | manifest+script-call | The verdict of the check before a clone (tools/value-check.mjs), pure: the two sides' records in, each change with the intent it falls under, what… |
| `computed-route/lib/value-needs.mjs` | manifest+script-call | What a change touches that the check before a clone (tools/value-check.mjs) cannot see by comparing what Fill writes: the later stages' own code, how… |
| `computed-route/lib/value-run.mjs` | manifest+script-call | Running the check before a clone (tools/value-check.mjs): the two code sides of a change laid out as checkouts of their own, one propose and Fill per… |
| `computed-route/lib/value-steady.mjs` | manifest+script-call | The same draft read twice gives the same values, for the check before a clone (tools/value-check.mjs): a draft that rolls dice |
| `computed-route/lib/walk-lint-gate.mjs` | manifest+script-call | FR-48-12 for the gate chain's own walks: a walker config that fails its lint (lib/walker-lint.mjs) is not walked. The guard lints the config for the… |
| `computed-route/lib/walker-check.mjs` | script-call | The walker check (Spec 48 §3.6, FR-48-13): every surface whose `surfaces.json` entry names a walker config has that file, and the config walks every… |
| `computed-route/lib/walker-lint.mjs` | script-call | FR-48-12 item 1: the walker config's lint as a route gate. Each surface's generated walker config (walkerFull, else the hand walker) is linted with… |
| `computed-route/lib/walker-states.mjs` | manifest+script-call+skill | The walker states a generated walker config walks (Spec 48 §3.6, FR-48-13): every state the surface's `surfaces.json` entry maps, in its order, each… |
| `computed-route/lib/winning-rule.mjs` | script-call | Names the CSS rule that wins for a row whose setting already holds the draft value (Hardcode rows the tree holds): the rule that paints the live… |
| `computed-route/lib/woo-content-tree.mjs` | manifest+script-call | The Cart and Checkout blocks' own content as skeleton nodes (Spec 48 FR-48-87, R250). WooCommerce's Cart and Checkout blocks keep their inner blocks… |
| `computed-route/lib/worker-pool.mjs` | manifest+script-call | How many workers a run takes, set by the machine and not by a fixed number, so a run on its own uses the machine and several runs side by side share… |
| `computed-route/lib/wp-run-session.mjs` | manifest+script-call | One logged-in browser for a run that builds pages on a site (scripts/lib/wp-session.js): the run launches it once, every scripts/wp-build-page.js… |
| `computed-route/lib/wp-slug.mjs` | manifest+script-call | WordPress's own naming of a preset slug (`_wp_to_kebab_case`), ported for the pipeline: lower case, a hyphen at every camelCase, letter/digit and… |
| `computed-route/lib/written-look.mjs` | script-call | The look an element states, for a block composed from the draft's markup. A view the draft shows only in a state of its own |
| `computed-route/lint.mjs` | manifest+script-call+skill | The route's own gate (R-47-1, R-47-10). |
| `computed-route/manifest.mjs` | manifest+script-call+skill | The surfaces manifest generator (Spec 48 section 2): sites/<client>/build/surfaces.json from the confirmed page map. |
| `computed-route/media-upload.mjs` | manifest+script-call+skill | Media upload to an ID map (Spec 48 FR-48-58): lib/media-upload.mjs over one client and one site. |
| `computed-route/origin.mjs` | manifest+script-call+skill | Origin command (Spec 48 route-accuracy R4): the exact draft identity of a committed tree's blocks. |
| `computed-route/pairs.mjs` | manifest+script-call+skill | Block pairing command. |
| `computed-route/part-look.mjs` | manifest+script-call | Reads a client's shop look from its draft and says which settings of the Cart, Checkout, `sgs/account` and `sgs/cart` blocks it holds… |
| `computed-route/refresh-pairs.mjs` | manifest+script-call | Refreshes a surface's block-to-draft pairs from the saved post and the draft's inventory, with no clone route and no write to the site… |
| `computed-route/register-sweep.mjs` | script-call | Register <-> sweep command (A4). |
| `computed-route/shop-fixtures.mjs` | manifest+script-call+skill | Spec 48 section 16, "Minimum fixture products": creates a simple and a variable WooCommerce product (price, stock, image) on a test site for the shop… |
| `computed-route/shop-load-more-check.mjs` | manifest+script-call | Live proof for the shop "Load more" mode (FR-30-3b, Batch 2). |
| `computed-route/shop-parts.mjs` | manifest+script-call+skill | Spec 48 FR-48-60, FR-48-61, FR-48-62: maps a client's draft shop surfaces (buy box, filter, basket drawer) to their framework homes and prints the… |
| `computed-route/site-build.mjs` | manifest+script-call+skill | The site build (Spec 48 FR-48-55): every row of the confirmed sites/<client>/build/page-map.json made on one site once, with its menus, front and… |
| `computed-route/site-check.mjs` | manifest+script-call+skill | The functional check of one client's clone (Spec 48 §3.7): does it WORK, where the walker only compares styles. |
| `computed-route/site-run.mjs` | manifest+script-call+skill | Phase 2 site run (Spec 48, plan 2026-10-23-cloning-tool-completion, Phase 2 step 4 and 5): every surface of one client through inventory, skeleton… |
| `computed-route/skeleton.mjs` | manifest+script-call | Skeleton writer (Spec 48 §3.4): turns a Claude Design draft's own elements into an SGS block skeleton with exact draft links, plus a review table.… |
| `computed-route/solve.mjs` | manifest+script-call+skill | Solve (FR-47-3): compare a built surface with its draft, turn each open style or hover difference into a setting write through the resolver, rebuild… |
| `computed-route/state-map.mjs` | manifest+script-call | The generated state map for one surface (Spec 48 FR-48-13). |
| `computed-route/sweep.mjs` | manifest+script-call+skill | Sweep command: reads every surface's latest Solve report (`<buildDir>/qa/solve/<surface>/<timestamp>/solve-report.json`) and writes… |
| `computed-route/toast-read.mjs` | manifest+script-call | The draft's add-to-bag message into the site's toast tokens and words (Spec 48 FR-48-87, lib/draft-toast.mjs): opens the served draft at each width… |
| `computed-route/tools/act-check.mjs` | script-call | What a press and a scroll do, what a control paints and how wide a line is declared, draft against clone (lib/act-checks.mjs). Run beside the group… |
| `computed-route/tools/block-choice.mjs` | manifest+script-call | Offline: the block the route chose for each draft section against the block a person chose when building the same page by hand, surface by surface… |
| `computed-route/tools/browser-ceilings.mjs` | script-call | Generous browser ceilings for the route's test processes. `tools/run-tests.mjs` starts every test file with `--import` of this file, which gives each… |
| `computed-route/tools/cause-table.mjs` | — | The cause table: turns the cross-client census JSON (census-all.mjs --json --out <file>.json) into two CSVs for the dashboard. |
| `computed-route/tools/check-discovered-reads.mjs` | script-call | The detector for the discovered-record read shape (card R037; migration-method): every reader of a discovered setting's per-value reads goes through… |
| `computed-route/tools/check-mutation-lists.mjs` | — | Static check of every mutation list under tests/ and under ../parity/tests/ (lib/mutation-lists.mjs): each entry's find must occur exactly once in… |
| `computed-route/tools/check-painted-props.mjs` | manifest | Detector (migration-method: survey, fix, check, self-test) for one rule: a calibration or record setting entry holds every property it paints in… |
| `computed-route/tools/ci-route-tests.mjs` | — | Runs the route's whole test suite (browser tests included) on GitHub Actions for a pushed branch and prints the result: node… |
| `computed-route/tools/ci-shard.mjs` | script-call | Runs a slice of the route's test suite on a GitHub Actions runner (.github/workflows/route-tests.yml). |
| `computed-route/tools/ci-summary.mjs` | script-call | Summarises a CI run of the route tests: `node tools/ci-summary.mjs DIR` reads every results.json under DIR (one per shard, as tools/ci-shard.mjs… |
| `computed-route/tools/clone-ledger.mjs` | script-call | The clone difference ledger: every difference between a cloned surface and its draft at each width, element by element |
| `computed-route/tools/compare-intake.mjs` | — | Compares two intake runs of one export (Spec 48 FR-48-28: identical input gives identical output), for proving a speed change byte-identical against… |
| `computed-route/tools/draft-viewer.mjs` | script-call | Opens a client's Claude Design draft as one working site for a person to review, beside the live site. |
| `computed-route/tools/equal-context.mjs` | manifest+script-call | Lists every settled `equal` row of saved Fill reports whose baseline is the block's default look and whose node sits in a context other than the one… |
| `computed-route/tools/hand-vs-clone.mjs` | manifest | The answer sheet for a surface the owner built by hand (root CLAUDE.md, "Finding a cause", question 2): the hand-built blocks against the clone's… |
| `computed-route/tools/ledger-compare.mjs` | manifest+script-call | Compares two runs of the clone difference ledger, so a merged batch shows what flipped. |
| `computed-route/tools/ledger-run-all.mjs` | manifest+script-call | Runs tools/clone-ledger.mjs over every surface of a client, several at a time, and prints the wall-clock time. |
| `computed-route/tools/leftovers.mjs` | manifest+script-call | The completeness check of Fill runs (Spec 48 FR-48-122): every leftover of each run is accepted by data/accepted-leftovers.json or named. |
| `computed-route/tools/mega-drawer-survey.mjs` | — | Says, for each mega menu item of a client's draft, how its drawer copy is drawn and which path the route takes for it |
| `computed-route/tools/mutate.mjs` | manifest+script-call | Mutation check for a MUST FAIL test (a delivery plan's closing standard): node scripts/computed-route/tools/mutate.mjs <route dir> <mutations.json>… |
| `computed-route/tools/no-setting-count.mjs` | — | Counts the `no-setting` rows of a client's Fill runs by the cause signatures in SIGNATURES, so every route unit can record a baseline and a drop. |
| `computed-route/tools/paint-conservation.mjs` | manifest+script-call | Lists every painted draft element that no skeleton node reads (lib/skeleton-paint-conservation.mjs::conservationRows), over the saved inventory… |
| `computed-route/tools/palette-keys.mjs` | manifest | A client's palette answer key for tests/palette-keys.test.mjs (Spec 48 FR-48-31): each colour token → the slugs it holds, read from its source and… |
| `computed-route/tools/presentational-hints.mjs` | — | Derives data/presentational-hints.json from the WHATWG HTML Rendering section (clone coverage plan step 1.6): every HTML attribute the browser turns… |
| `computed-route/tools/probe-openers.mjs` | skill | Read-only proof of the state opener: for each surface state of an export, in intake's sandbox, applies the keys with… |
| `computed-route/tools/record-fixtures.mjs` | script-call | Writes the route tests' checked-in fixture records: each named block's record for one client as the route reads it |
| `computed-route/tools/register-agree.mjs` | manifest+script-call | Checks a client's register map against the recheck that measured its items, in a ledger run. |
| `computed-route/tools/register-candidates.mjs` | manifest+script-call | Suggests the ledger rows each open register item may be, from the item's own measured draft and clone values. |
| `computed-route/tools/register-status.mjs` | manifest+script-call | Marks each register item fixed, fixed-live, still, noisy, not-in-ledger, unreadable or closed from a ledger run, the client's register map and (with… |
| `computed-route/tools/residual-classify.mjs` | — | Classifies a Fill run's UNMAPPED rows the way the residual Custom CSS pass does (lib/fill-residual-css.mjs::classifyRow): residual (class a: all five… |
| `computed-route/tools/retire-calibration.mjs` | hook+manifest+npm+script-call | The detector for retiring calibration (the browser that measured every block on a site, with its cache bookkeeping): the setting record (DB table… |
| `computed-route/tools/route-sweep.mjs` | manifest+script-call | The all-client regression sweep: proposes (and optionally Fills) every surface of every client from frozen saved records, offline, and compares the… |
| `computed-route/tools/run-tests.mjs` | manifest+script-call | The route's test command: `node scripts/computed-route/tools/run-tests.mjs [--live] [test file ...]` (default every tests/*.test.mjs; with `--live`… |
| `computed-route/tools/run-timings.mjs` | manifest+script-call | Times the stages of site runs and records the machine's load beside them (lib/run-timings.mjs). |
| `computed-route/tools/scratch-target.mjs` | manifest+script-call | Records a scratch copy of a local mirror as a site target, so a route run can name it with `--site` (lib/site-targets.mjs). |
| `computed-route/tools/serve-draft.mjs` | hook+script-call | Serves a draft folder in a process of its own (lib/draft.mjs::serveDraftApart starts it): node scripts/computed-route/tools/serve-draft.mjs <folder>… |
| `computed-route/tools/setting-families.mjs` | manifest | Lists the rows of saved Fill runs that a block already has a setting for and Fill left unwritten, by family |
| `computed-route/tools/site-look-bridge.mjs` | manifest+script-call | The route's side of the site look (plugins/sgs-blocks/scripts/site-look/site_look.py): which renders a block's per-setting facts are read from, and… |
| `computed-route/tools/state-transitions.mjs` | manifest+script-call | Lists the hover and state transitions no motion recogniser took (lib/state-transitions.mjs): for each client, the newest Fill run of every surface… |
| `computed-route/tools/sweep-matrix.mjs` | manifest+script-call | The group sweep (Bean's rule of 2026-12-21: at the START of a group of surfaces one sweep covers every visible aspect without prompting, and at the… |
| `computed-route/tools/temp-cleanup.mjs` | script-call | Temporary folders of a test process. Every folder it makes with `mkdtemp` under the system temp folder (the tests' own, and those of the route code… |
| `computed-route/tools/value-check-worker.mjs` | manifest+script-call | One piece of the check before a clone (tools/value-check.mjs starts it, one process each): value-check-worker.mjs looks <side> <client>… |
| `computed-route/tools/value-check.mjs` | manifest+script-call | The check before a clone: every value a change to the route alters in what Fill writes, on every page and site part of every client whose records are… |
| `computed-route/tools/vision-capture.mjs` | script-call+skill | Paired full-page captures for a vision review: each surface's draft (served locally from sites/<client>/handoff, the surface's own draft file from… |
| `computed-route/tools/width-loss-scan.mjs` | — | Read-only detector for the width loss of Fill rows (lib/fill-row-widths.mjs): a value Fill wrote at a width where the same Fill had already judged it… |
| `computed-route/trace-check.mjs` | script-call+skill | node scripts/computed-route/trace-check.mjs <handoff folder> [entry .dc.html] [--shift=<ms>] Loads the entry page at 1440, scrolls it, and logs every… |
| `computed-route/triage.mjs` | manifest+script-call+skill | Triage command (Spec 48, Session B1): a candidate class (W, F, T, U, L) with its evidence for every distinct open issue of a surface's Solve report… |
| `computed-route/trial.mjs` | manifest+script-call | Try-before-write replay (Spec 48 route-accuracy R6). |
| `computed-route/wordings.mjs` | script-call | Lists every wording a client's draft can say and which of them no saved setting holds (lib/draft-wordings.mjs), the report site-run.mjs writes at the… |
| `css-pattern-audit.js` | skill | CSS pattern audit — static analysis for risky patterns in deployed/built CSS. |
| `font-source-audit.js` | manifest+npm | Font source audit — static analysis for external CDN URLs in theme.json fontFace declarations. |
| `global-styles-reset.js` | skill | wp_global_styles reset + reapply. |
| `lib/close-browser-on-exit.js` | manifest+script-call | close-browser-on-exit — make sure a Playwright browser dies with the script that launched it. |
| `lib/no-site.js` | manifest+script-call | no-site: the kill switch for every script that reaches a WordPress site. A process started with SGS_NO_SITE set (the mutation checker and the route's… |
| `lib/object-attr-check.js` | script-call | Pure check of an object-typed block attribute's value against the `properties` declared on that attribute (Spec 49 FR-49-34).… |
| `lib/rest-shape.js` | manifest+script-call | The shape WordPress hands a saved tree back in. The REST read of a post re-serialises its block comments through PHP, where an empty object nested… |
| `lib/surface-tree-shape.js` | script-call+skill | Pure, browser-free check that a header or footer block tree has the shape SGS's template-locked posts demand: exactly one root block… |
| `lib/wp-session.js` | manifest+script-call | wp-session — one logged-in Chrome shared by a run and every child script it starts. |
| `lint-naming-conventions.py` | manifest+test-import | CI linter for the SGS WordPress Framework naming conventions. |
| `lint-patterns-for-personal-data.py` | manifest+npm+test-import | Lint SGS pattern PHP files for hardcoded personal data. |
| `local-wp/backup-remote-db.sh` | script-call | Backs up a deploy target's database on its own server, outside public_html, and proves the backup is whole. |
| `local-wp/compare-sites-index.py` | script-call | Writes the landing page for the clone-and-draft pairs (scripts/local-wp/compare-sites.sh): every page of every pair as a draft |
| `local-wp/compare-sites.sh` | script-call | The clone-and-draft pairs for eye checks: each client's draft on its own port, its clone on its scratch copy, and one landing page that links every… |
| `local-wp/export-block-tree.php` | — | Prints a post's blocks as a scripts/wp-build-page.js tree (an array of { name, attributes, innerBlocks }), so a hand edit starts from what the post… |
| `local-wp/mirror_precheck.py` | script-call | The two checks push-to-remote.sh makes on a mirror's content before it copies the mirror onto a test site. |
| `local-wp/mirror_theme_json.py` | script-call | : write the theme.json a local mirror must run, the same bytes a deploy ships to the test site it copies. |
| `local-wp/mu-plugins/sgs-calibration-context.php` | — | Plugin Name: SGS calibration render context (local mirror only) Description: Lets a render measure sgs/mega-panel as the drawer renders it (written… |
| `local-wp/mu-plugins/sgs-local-no-tracking.php` | — | Plugin Name: SGS local copies load no tag manager or analytics plugin (local mirror only) Description: A local copy is made from a client's site and… |
| `local-wp/mu-plugins/sgs-local-no-update-calls.php` | — | Plugin Name: SGS local copies ask no outside service for updates (local mirror only) Description: The dashboard, the profile screen and the block… |
| `local-wp/mu-plugins/sgs-unsaved-drawing.php` | script-call | Plugin Name: SGS unsaved drawing (local mirror only) Description: Draws one request with trial block settings, nothing saved, so Solve can judge a… |
| `local-wp/patch-block-attrs.php` | script-call | Patches the block settings of one post on a local mirror, by block className, without touching anything else. |
| `local-wp/patch-block-attrs.py` | script-call+skill | Patch block settings in one post on a local WSL mirror, by block className (scripts/local-wp/patch-block-attrs.php). |
| `local-wp/prune-db-backups.sh` | script-call | Sourced by backup-remote-db.sh (its text is sent to the server) and by test-prune-db-backups.sh. |
| `local-wp/push-to-remote.sh` | script-call+skill+test-import | Copies a local WSL mirror's database and uploads onto its Hostinger test site, so a clone built on the mirror lands on the test site with identical… |
| `local-wp/push_target.py` | script-call | Resolve a push-to-remote.sh target from the one deploy roster. |
| `local-wp/read-block-attrs.php` | script-call | Lists every block of the given posts that carries a `cr-ref-` class token, with its block name and saved attributes. |
| `local-wp/read-block-attrs.py` | script-call | List the `cr-ref-` blocks of posts on a local WSL mirror, with their saved attributes (scripts/local-wp/read-block-attrs.php). |
| `local-wp/refresh-from-remote.sh` | script-call+test-import | Refreshes a local WSL mirror's database and uploads from its Hostinger test site, so measurements run on the local copy see the same content… |
| `local-wp/reset-login.mjs` | script-call | Sets a local mirror's WordPress login to the password its secrets file holds, after refresh-from-remote.sh has copied the test site's users over it… |
| `local-wp/reset-shop-pages.php` | script-call+test-import | Puts a scratch copy's basket, checkout and account pages back to WooCommerce's own default content (MERGED S-6). |
| `local-wp/scratch-mirror.sh` | hook+script-call+test-import | Served scratch copies of the local mirrors, for work that must not touch the four real mirrors (other sessions use them on main's code). A scratch… |
| `local-wp/sync-build.sh` | script-call+test-import | Copies the repo's built plugins and theme into the local WSL mirror sites. |
| `local-wp/sync-shop-copy.sh` | script-call | TEMPORARY: copies a mirror's saved shop Customizer settings onto its shop template's blocks after a sync (sourced by sync-build.sh). |
| `local-wp/test-patch-block-attrs.py` | — | Proves patch-block-attrs.php refuses a `set` of an attribute the block does not declare, in dry run too, and that its |
| `local-wp/test-prune-db-backups.sh` | script-call | Test for prune-db-backups.sh against a fake backup folder. |
| `local-wp/test-sync-shop-copy.sh` | script-call | Test for sync-shop-copy.sh with `wp` stubbed: no WordPress, database or WSL needed. |
| `local-wp/test_mirror_precheck.py` | — | Tests for mirror_precheck.py: the old-shape audit and the media check run on a mirror before push-to-remote.sh copies it. |
| `md_wrap_blocks.py` | script-call | The block reader behind scripts/check-md-wrap.py: joins the lines of each paragraph and list item, copies the rest. |
| `media-ac25/capture.mjs` | script-call | Records every media paint of each URL at 375, 768 and 1440 (Spec 49 AC-25 BEFORE/AFTER capture). |
| `media-ac25/compare.mjs` | manifest+script-call+skill | Compares two capture folders (Spec 49 AC-25). Exit 1 when any unallowed difference exists. |
| `media-ac25/lib.mjs` | script-call+skill+test-import | Playwright is installed under scripts/computed-route; resolve it from there. */ export function loadPlaywright() { const req =… |
| `media-ac25/list-urls.php` | script-call | Prints the site-relative path of every published front-end URL, one per line (run with wp eval-file). |
| `media-ac25/pages.sh` | manifest+script-call+skill+test-import | Lists every published front-end URL path of a local mirror, one per line (read only). |
| `media-ac25/self-test.mjs` | script-call+test-import | Self-test with a negative control: serves synthetic pages from a temporary local server, captures BEFORE and AFTER, and checks compare flags the 3px… |
| `parity/benchmark/cases.mjs` | manifest+script-call+test-import | The walker's catch-rate benchmark: six optician-client gaps the walker passed and Bean found by eye |
| `parity/benchmark/score.mjs` | manifest+script-call+skill+test-import | Scores a catch-rate benchmark run from its recorded walker reports (<out>/<config>-control and <out>/case-<id>): benchmark.mjs calls it after the… |
| `parity/benchmark.mjs` | script-call+skill | The walker's catch-rate benchmark. For each page config it runs the walker once as a control |
| `parity/detect.mjs` | manifest+script-call | Parity detectors CLI. Usage: node scripts/parity/detect.mjs --client <slug> --site <url> --draft <url> [--pages a,b] [--widths 375,768,1024,1440]… |
| `parity/detectors/c1-extra-effect.mjs` | script-call | C1 extra effect. On every paired live element, an effect the draft counterpart does not have: a scroll-driven move |
| `parity/detectors/c12-diff.mjs` | script-call | Pure comparison helpers shared by the C1 and C2 detectors (no browser, so tests feed them readings directly). |
| `parity/detectors/c12-inpage.mjs` | script-call | In-page functions for the C1 (extra effect) and C2 (hover trigger region) detectors. Each export is passed to page.evaluate as source, so every… |
| `parity/detectors/c12-session.mjs` | script-call | Browser side of the C1 and C2 detectors: the page list and pairs of a client, one opened page per side, the pair marking, and the readers (scroll… |
| `parity/detectors/c2-hover-region.mjs` | script-call | C2 hover trigger region. For each paired element two things are compared with the draft counterpart: |
| `parity/detectors/c3-scrollbars.mjs` | script-call | C3 real scrollbars. Every scroll container (the page, the nav drawer body with the drawer open, mega panels open, any overflow:auto/scroll element)… |
| `parity/detectors/c4-record.mjs` | script-call | C4 recorder: performs one trigger on a page and records what motion starts within a second. |
| `parity/detectors/c4-trigger-motion.mjs` | script-call | C4 trigger-based motion. For each trigger that starts motion (drawer open, drawer accordion rows, desktop mega panels, scrolling, slider arrows) the… |
| `parity/detectors/c5-geometry.mjs` | script-call | C5 geometry after and during entrances. (a) page horizontal overflow: scrollWidth > innerWidth at 375, 768, 1023, 1024, 1025 and 1440, naming the… |
| `parity/detectors/c6-connectors.mjs` | script-call | C6 connectors and lines. For a block with a line joining its steps or milestones (process steps, timeline, any element whose draft counterpart is a… |
| `parity/detectors/lib-geometry.mjs` | script-call | Shared helpers for the C3, C5 and C6 detectors (scripts/parity/detect.mjs): opening the draft and the live page the way the walker does, pairing a… |
| `parity/draft-live-walk.mjs` | manifest+script-call+skill | Draft-versus-live parity walker. Drives the design draft and the live site through the same states (tabs, steps, open panels, filters, modals) at… |
| `parity/flows/bag-second-unit.mjs` | script-call | Flow 2: a second unit of the same product, within 20 seconds (register N11(b)). |
| `parity/flows/bag-two-products.mjs` | script-call | Flow 1: two different products in the bag (register N11(a)). |
| `parity/flows/filter-apply-clear.mjs` | script-call | Flow 3: choose a shop filter, then clear it (register N25's own test). |
| `parity/flows/lens-skip-to-bag.mjs` | script-call | Flow 4: the lens pop-up's "Skip the lenses" adds the frame straight to the bag (register N38). |
| `parity/flows/lib/bag.mjs` | manifest+script-call | The bag, read and judged independently of how the drawer renders (Spec 48 FR-47-7). |
| `parity/flows/lib/browser.mjs` | manifest+script-call | Playwright launch, base-URL resolution and env loading for the functional flows (Spec 48 FR-47-7). |
| `parity/flows/lib/filters.mjs` | manifest+script-call | The shop filter panel, probed and judged (Spec 48 FR-47-7; register N25). |
| `parity/flows/lib/flow.mjs` | manifest+script-call | The flow result shape, the per-flow JSON writer, the flows-only table and the shared command-line entry |
| `parity/flows/run-all.mjs` | script-call | Runs the four functional flows in order against one site (Spec 48 FR-47-7). |
| `parity/flows/toast-added-to-bag.mjs` | — | Flow 5: the shared "Added to bag" toast actually speaks on an add (register 18). |
| `parity/lib/auto-align.mjs` | script-call | Word and control alignment for the walker's automatic check (auto-compare.mjs). |
| `parity/lib/auto-collect.mjs` | manifest+script-call | In-page collector for the walker's automatic check (GAP-CHECKLIST.md section 12): every painted word and every control or media item on the page, so… |
| `parity/lib/auto-compare.mjs` | manifest+script-call | The walker's automatic check (GAP-CHECKLIST.md section 12): aligns every painted word of the draft with the live page's, then reports what no config… |
| `parity/lib/auto-walk.mjs` | manifest+script-call | Walker glue for the automatic check (GAP-CHECKLIST.md section 12): the scrolled state every page gets, the in-page collection (rooted at an open… |
| `parity/lib/box-faults.mjs` | manifest+script-call | Boxes whose contents do not sit right in them: words or a drawing off the middle of a button, pill, count or field, words that touch the side of… |
| `parity/lib/captures.mjs` | manifest+script-call | The files draft-live-walk.mjs owns in its output folder (GAP-CHECKLIST.md section 41): each side's state shots |
| `parity/lib/chrome-compare.mjs` | script-call | Full-check comparisons for draft-live-walk.mjs (GAP-CHECKLIST.md section 11): painted ground and text inset, a root's inventory (text, order, media… |
| `parity/lib/chrome-walk.mjs` | manifest+script-call | Full-check glue for draft-live-walk.mjs: samples motion after each action, collects each pair's painted ground, text inset and (for `inventory: true`… |
| `parity/lib/chrome.mjs` | manifest+script-call | Full-check in-page collectors for draft-live-walk.mjs. Each is passed to page.evaluate(), so each is self-contained. GAP-CHECKLIST.md section 11 says… |
| `parity/lib/collect.mjs` | manifest+script-call | In-page collectors for draft-live-walk.mjs. Every function here is passed to page.evaluate(), so each one is self-contained (no closures over module… |
| `parity/lib/compare-state.mjs` | manifest+script-call | One state's comparison for draft-live-walk.mjs: every named pair, the drive log, the automatic check, load entrances and links, each difference… |
| `parity/lib/compare.mjs` | manifest+script-call+skill | Compares one pair's draft and live snapshots and returns the differences. |
| `parity/lib/css-vars.mjs` | script-call | One reader for a declared value written with a design token (`var(--ink)`), shared by every reader of declared styles |
| `parity/lib/devtools.mjs` | manifest+script-call | What DevTools reads, through the Chrome DevTools Protocol, for draft-live-walk.mjs (Spec 48 A-1, GAP-CHECKLIST.md section 19): the page read once its… |
| `parity/lib/divergences.mjs` | manifest+script-call | Divergence ledger (GAP-CHECKLIST.md section 16, Spec 48 FR-47-5). A config may name a site's divergences.json |
| `parity/lib/draft-cache.mjs` | manifest+script-call | The key a draft walk is cached under (draft-live-walk.mjs `--draft-cache`): the config, width, states walked, lean and self flags, and the snapshot… |
| `parity/lib/draft-guard.mjs` | manifest+script-call | Holds one draft page of a walk to what Fill holds its reads to (computed-route/lib/draft-boot.mjs): every load is proved to have come up, and nothing… |
| `parity/lib/entrances.mjs` | manifest+script-call | The load-entrance check for draft-live-walk.mjs (GAP-CHECKLIST.md section 15). What moves or fades in as a page loads, judged by what paints, not by… |
| `parity/lib/focus.mjs` | manifest+script-call+test-import | The keyboard focus pass for draft-live-walk.mjs (GAP-CHECKLIST.md section 13). A scripted el.focus() after mouse clicks never matches :focus-visible… |
| `parity/lib/glyph-contrast.mjs` | manifest+script-call | The glyph contrast check (GAP-CHECKLIST.md section 46): an icon glyph the live page paints in a colour that does not stand out from what is behind it… |
| `parity/lib/helpers.mjs` | manifest+script-call+skill+test-import | The helpers handed to a config's open() and state actions, and the anchor-offset check, for draft-live-walk.mjs. |
| `parity/lib/hover-subjects.mjs` | manifest+script-call | The elements a page's own stylesheets give a hover look: the subject of every `:hover` rule. A visitor's pointer on such an element (or on anything… |
| `parity/lib/links.mjs` | manifest+script-call+skill | The links check for draft-live-walk.mjs (GAP-CHECKLIST.md section 14). A design draft is often a one-page prototype whose links are "#" and whose… |
| `parity/lib/lint.mjs` | manifest+script-call+skill | Config lint for draft-live-walk.mjs: runs before any browser opens and fails the run on a config that cannot prove what it claims (GAP-CHECKLIST.md… |
| `parity/lib/neutralise.mjs` | manifest+script-call | "Does it paint?" (Spec 48 route-accuracy R5, GAP-CHECKLIST 8): a layout difference is proven inert in the open live page instead of judged by a rule.… |
| `parity/lib/page-pool.mjs` | manifest+script-call | The pages a walk may open beyond its own, one per width, counted across every walker on this machine. Each is granted only while the memory free… |
| `parity/lib/paint.mjs` | manifest+script-call+test-import | Where a pair's properties are painted, for draft-live-walk.mjs's in-page collectors: collect.mjs::collectPair and hoverStyles rebuild these from… |
| `parity/lib/parts.mjs` | manifest+script-call+skill+test-import | Inner interactive parts and effect layers (GAP-CHECKLIST.md section 29). The hover pass reads each pair's own element; the links, buttons and toggles… |
| `parity/lib/playwright-path.mjs` | manifest+script-call | Where the walker loads Playwright from. A checkout with no `plugins/sgs-blocks/node_modules` (a fresh worktree) still has the route's own pinned… |
| `parity/lib/prime.mjs` | manifest+script-call | The walker's live-side priming (config field `live.prime`): before the live page's first load, each entry is sent in order in the live page's own… |
| `parity/lib/ratio.mjs` | manifest+script-call+skill+test-import | The computed forms of `aspect-ratio`: "auto", "16 / 9", "1.5" (one number is "n / 1") and "auto 16 / 9". |
| `parity/lib/read-saved.mjs` | script-call | The read of saved values on the walk's own live page (computed-route/lib/saved-shown.mjs names them; draft-live-walk.mjs `--read <file>` asks for… |
| `parity/lib/ref-trace.mjs` | manifest+script-call | Ref tracing (GAP-CHECKLIST.md section 16). A config with `refPrefix` (e.g. 'cr-ref-') gets, on every style, hover and box row, the measured live… |
| `parity/lib/report.mjs` | manifest+script-call+test-import | Writes the parity report: report.json (everything), report.md (the differences), and one side-by-side screenshot per state and width (draft left… |
| `parity/lib/review.mjs` | manifest+script-call+skill+test-import | The screenshot review gate for draft-live-walk.mjs. Writes contact.md: every state x width side-by-side shot, full size, with the config's review… |
| `parity/lib/stall.mjs` | manifest+script-call | Playwright gives page.evaluate, a mouse or key press and a DevTools call no time limit, so a page that stops answering (a renderer starved of memory)… |
| `parity/lib/state-changes.mjs` | manifest+script-call | The properties a pair's element moves in any state walked at one width, on either side: what a transition there can animate, and the properties the… |
| `parity/lib/state-lanes.mjs` | manifest+script-call | How draft-live-walk.mjs runs one width's work at once: the draft and the live side together, and each side's states on pages of their own. Every wait… |
| `parity/lib/state-passes.mjs` | manifest+script-call | The per-state passes of draft-live-walk.mjs that move the page: scroll-in reveals, the reveal sweep before a full-page shot, hover end states and… |
| `parity/lib/state-reach.mjs` | manifest+script-call | Which elements a forced :hover or :active can change anything through, read from the page's style rules, so a state no rule reaches is read at rest… |
| `parity/lib/state-rest.mjs` | manifest+script-call | Every state of draft-live-walk.mjs starts from the page's rest (GAP-CHECKLIST.md section 30). The page at rest is read once, just before the first… |
| `parity/lib/structure.mjs` | script-call+skill | Structure and drive checks for draft-live-walk.mjs: where each pair sits relative to the other pairs (inside which, in whose row), and how each state… |
| `parity/lib/text-colour-ruling.mjs` | script-call | A site's register may say that a draft text colour is not copied and which colour is written in its place (Spec 48 FR-48-137): an entry holding… |
| `parity/lib/text-shrink.mjs` | script-call | The one deliberate text size difference (Spec 48 FR-48-134): a button label the draft cuts with "…" is shrunk on the clone to fit instead (sgs/button… |
| `parity/lib/transform.mjs` | manifest+script-call+skill+test-import | One element's effective 2D transform: the individual translate, rotate and scale properties and transform composed in the CSS Transforms 2 order… |
| `parity/lib/transitions.mjs` | manifest+script-call | Transitions matched by the property they animate, read from the computed `transition` shorthand |
| `parity/lib/visitor-diff.mjs` | manifest+script-call | Compares two readings of a page (lib/visitor-read.mjs): pairs what is the same thing on both sides, and returns every difference between the pairs… |
| `parity/lib/visitor-lost.mjs` | manifest+script-call | What matched the draft on an earlier clone and no longer does, from two folders visitor-compare.mjs saved. Each saved page holds only its… |
| `parity/lib/visitor-read.mjs` | manifest+script-call | What a visitor sees on a page, read in the page itself: every drawn word, control, picture, icon and painted box, with its place, its look, the box… |
| `parity/lib/visitor-steps.mjs` | manifest+script-call | Walks a form that shows one step at a time: fills what is empty, presses its forward button, and says whether the page moved on. |
| `parity/lib/width-lanes.mjs` | manifest+script-call | How draft-live-walk.mjs goes through its widths. Each width has its own browser contexts, so on a site on this machine they are walked side by side.… |
| `parity/lib/words-ruling.mjs` | script-call | A site's register may rule the draft's words (Spec 48 FR-48-137): an entry holding `wording`, in one of two shapes. |
| `parity/visitor-compare.mjs` | script-call | What a visitor could see differ between a design draft and its clone: every word, field, picture, icon, painted box, sliding row and cut-off edge, at… |
| `render-check/capture.mjs` | script-call | The render check's browser pass, run by render-check.py on the two copies of a run (side a: before, side b: after). |
| `render-check/census/build-emit-map.py` | script-call | Build emit-map.json: for each block type that carries Custom CSS, which selector and property each of its settings really prints. |
| `render-check/census/census_common.py` | script-call | Shared helpers for the Custom CSS census scripts: site and output-folder arguments, and running a PHP helper through WP-CLI in WSL. |
| `render-check/census/check-custom-css-has-setting.py` | script-call | Flag every Custom CSS declaration for which the framework already has a setting on that block. |
| `render-check/census/emit-probe.php` | script-call | Read-only emit probe: renders each block type with ONE setting changed at a time and records which CSS rules change. |
| `render-check/census/export-custom-css.py` | script-call | Custom CSS census: count every sgsCustomCss block attribute on a site (read-only), then recount independently. |
| `render-check/census/export-posts.php` | script-call | Read-only export: every post with content (any post type) as JSON, for the Custom CSS census and detector. |
| `render-check/census/parse-custom-css.py` | script-call | Parse every sgsCustomCss attribute out of posts-raw.json (written by export-posts.php) and write custom-css.json: |
| `render-check/census/posts-fingerprint.php` | script-call | Read-only freshness check for a site's exported posts: one line, "<count>\|<latest modified>\|<content length>", over the same posts export-posts.php… |
| `render-check/census/verify-count.php` | script-call | Independent recount of sgsCustomCss per post (read-only), by WordPress's own block parser. |
| `render-check/lib/actions.mjs` | manifest+script-call | The steps a state takes after its page loads, to reach a look the page does not show at rest. |
| `render-check/lib/clip.mjs` | manifest+script-call+skill | The crop of a round-two probe picture: the element's box padded by 16px and cut to the viewport, or null when the element has no size or no part of… |
| `render-check/lib/normalise.mjs` | manifest+script-call+skill | What differs between two copies of one site, or two loads of one page, without changing what renders: the copy's address, asset versions, nonces… |
| `render-check/lib/page.mjs` | manifest+script-call+skill+test-import | In-page functions for the render check's capture (each runs inside the page through page.evaluate, so each is self-contained). recordTree: every… |
| `render-check/lib/session.mjs` | manifest+script-call | Who a capture views a page as: a guest, a guest with the seeded product in the basket, the seeded customer, or the customer with that product in the… |
| `render-check/rc_compare.py` | script-call | Comparison for the render check: response hashes, element records, confirmation across two rounds, accepted entries. |
| `render-check/rc_report.py` | script-call | The render check's report: report.json (everything) and report.md (what a reader acts on), plus a before-and-after |
| `render-check/rc_selftest.py` | script-call | The render check's self-test, on scratch copies of the shop mirror named by MIRROR. Proves five things: |
| `render-check/rc_site.py` | script-call | Scratch copies for the render check: made with scripts/local-wp/scratch-mirror.sh, given a build with that build's |
| `render-check/render-check.py` | script-call+test-import | Before-and-after render check: does a build or a step change what a site's pages render? |
| `render-check/seed.php` | manifest+script-call | Seeds a scratch copy for the render check: one customer with fixed details, one saved item, one order of fixed date and order key, and the product… |
| `render-check/selftest/account-wishlist-cards.php` | script-call | Self-test seed step: sets `wishlistLayout` to `cards` on every `sgs/account` block in the account page's content, so the signed-in saved-items view… |
| `render-check/selftest/negate-product-image.php` | script-call | Self-test step: inverts the colours of the seeded product's main photo and every resized copy of it, in place and under the same file names, so… |
| `render-check/states.php` | manifest+script-call+skill | Lists the pages and states the render check captures on a site, as JSON, from the site itself: every published page, the front page, the posts page… |
| `render-scope/posts-holding.php` | script-call | Read only: the saved posts of this site whose content holds one of the named blocks, as one JSON line. |
| `render-scope/render-scope.py` | script-call | What a plugin or theme change can alter on a visitor's page, read from two built checkouts in seconds. |
| `shop-settings/assets.py` | manifest+script-call+test-import | Everything outside PHP that touches a shop setting: the stylesheet rules and scripts that read what the readers print, |
| `shop-settings/mirrors.py` | script-call | The saved theme mods of each local mirror, read (never written) with the mirror's own WP-CLI inside WSL |
| `shop-settings/phpscan.py` | script-call | PHP side of the shop-setting detector: the Customizer registrations (run by recorder.php) and every reader of a setting. |
| `shop-settings/recorder.php` | script-call | Runs the theme's own Customizer registrations against a recording stand-in for WP_Customize_Manager and prints what they register as JSON (id, type… |
| `shop-settings/selftest.py` | script-call | --self-test for the shop-setting detector: each rule must fail on a seeded wrong shape and pass on a clean one, and the |
| `shop-settings/survey.py` | manifest+script-call | Shop-setting detector: which shop settings does the theme still register in the Customizer, who reads them, and which |
| `wc-pages-responsive-audit.js` | script-call | FR-30-11 — WooCommerce page-type responsive + budget verification gate. |
| `where-we-are.py` | hook+script-call | print where each live plan stands; this repo's only status view (there is no status file). |
| `wp-build-page.js` | manifest+script-call+skill | Builds a whole page (or header, footer, drawer, modal, mega menu) through the real block editor from a JSON block tree, so every block is serialised… |

<!-- TOOLING-CATALOGUE:END -->
