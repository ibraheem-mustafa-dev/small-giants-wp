---
doc_type: dev-setup
project: small-giants-wp
title: SGS WordPress Framework — Developer Setup & Operations
---

# SGS WordPress Framework — Dev Setup

⛔ **More than 3 blocks/files/call sites? The first deliverable is the DETECTOR, not the edit — `.claude/skills/migration-method/SKILL.md`.** Measured: a census-driven pass moves the corrections out of the tree and into the detector, where one commit fixes hundreds of sites. Figures + derivation live in ONE place — do not copy them here.

## Contents

- [Project structure](#project-structure)
- [Build process](#build-process)
- [sgs-framework.db — the unversioned local dev DB](#sgs-frameworkdb--the-unversioned-local-dev-db)
- [Creating a new block, shared components and extensions](#creating-a-new-block-shared-components-and-extensions)
- [Adding per-client theming](#adding-per-client-theming)
- [Render helpers](#render-helpers)
- [Deployment process](#deployment-process)
- [Local WordPress mirrors (WSL)](#local-wordpress-mirrors-wsl)
- [WP-CLI](#wp-cli)
- [Environment and tools](#environment-and-tools)
- [Generated catalogues](#generated-catalogues)
- [Known Gotchas](#known-gotchas)

---

## Project structure

```
small-giants-wp/
├── theme/sgs-theme/
│   ├── theme.json       # design tokens (framework default)
│   ├── style.css        # theme header only
│   ├── functions.php, inc/   # enqueues, preload hooks, helpers
│   ├── styles/          # stays empty: client snapshots live at sites/<client>/theme-snapshot.json (known exception: mamas-munches.css)
│   ├── templates/, parts/, patterns/
│   └── assets/          # css/, js/, fonts/
├── plugins/sgs-blocks/
│   ├── sgs-blocks.php   # entry point
│   ├── includes/        # class-sgs-blocks.php (block auto-discovery), CLI commands, forms/, migrations/, helpers-*.php, hover-effects/
│   ├── src/             # blocks/ (+ extensions/), components/, header-behaviours/, shared/, utils/
│   ├── build/           # compiled output (gitignored; build-deploy.py ships it)
│   ├── assets/          # frontend CSS/JS for extensions, media atoms, effects
│   └── scripts/         # block build, deploy, gate and database tooling (build-deploy.py, run-gates.py, gates.json, sgs-update-v2.py, inspector-scan/)
├── plugins/             # also sgs-booking, client-notes, accessibility, configurator
├── scripts/             # cloning and live-site tooling: computed-route/ (Spec 48), parity/, wp-build-page.js, local-wp/, repo-wide lints
├── sites/               # per-client content, mockups, theme-snapshot.json
└── .claude/             # specs, ledger, plans, reports, catalogues; hooks/ holds the Claude-session and commit guards wired in settings.json
```

**Which `scripts/` folder?** Three places hold scripts, each for one job. `plugins/sgs-blocks/scripts/` builds, gates and deploys the blocks plugin and seeds the framework database. Root `scripts/` clones a client draft into a site and checks it against the live page (`computed-route/` imports nothing from the plugin's scripts, rule R-47-1), plus lints that span the whole repo. `.claude/hooks/` holds only the guards the Claude harness and git run automatically. A new script goes where its job sits.

Each block lives in `src/blocks/{block-name}/` (file layout: `plugins/sgs-blocks/CLAUDE.md` "Block Pattern"). Dynamic blocks (the majority) use `render.php` and return `null` from `save.js`.

---

## Build process

All block JavaScript and CSS is compiled using `@wordpress/scripts`. Build from the `sgs-blocks` directory.

```powershell
cd plugins/sgs-blocks

# Install dependencies (first time only)
npm install

# Production build (required before deployment)
npm run build

# A failed build leaves no build/ (prebuild cleans it first).

# Development watch (rebuilds on file change)
npm run start
```

The build uses `--experimental-modules` to support `viewScriptModule` (the Interactivity API) and `--webpack-copy-php` to copy PHP render files into the `build/` directory.

A `prebuild` / `prestart` hook runs `scripts/generate-icons.js` automatically. This generates `includes/lucide-icons.php` from the `lucide-static` package — a flat PHP array of 1,900+ SVG icons. Do not edit `lucide-icons.php` directly.

`prebuild` runs the generators (roster, icons, extension attributes, SVG allowlist, media attributes and stylesheet, motion-fx generators) as a fail-fast chain, then `python scripts/run-gates.py --tier fast`. The runner executes the fast-tier gates side by side (`run-gates.py` sets the count from the CPUs; longest `budget_ms` first), collects every failure, and prints one consolidated report in roster order, so one build shows every defect; on a clean tree the fast tier takes about 69s and the full tier about 132s (measured 2026-10-17, against 206s and 345s serial). The gate roster is `plugins/sgs-blocks/scripts/gates.json` (one record per gate: `id`, `cmd`, `tier`, `budget_ms`, `order`). Heavyweight gates sit in the `full` tier, which `build-deploy.py` runs before it ships (`npm run gate:full`; `--skip-gate-full` disables that tier for a deploy). The commit-time chain is small: the per-machine `.git/hooks/pre-commit` runs gitleaks, then `.githooks/sgs-gates.sh` (an empty slot), then `.githooks/pre-commit` (the extension-attribute drift check only). No visual-diff gate runs at commit, so a clean commit is never gate evidence; the gates run at build.

Gate commands (from `plugins/sgs-blocks`): `npm run gate:list` (the roster), `gate:fast`, `gate:full`, `gate:all`, `gate:wired` (asserts the deploy script runs the full tier), `gate:selftest`; run the full tier once per commit with `python plugins/sgs-blocks/scripts/build-deploy.py --gate-only --blocks-only` (a hand-run `gate:full` records nothing the deploy can reuse; see `.claude/deploy-architecture.md`, Deploy cache). The git hooks run that for each new tip of `main` in the background, so a deploy usually finds the pass waiting (install the two wrappers once per machine: `.githooks/README.md`; `python plugins/sgs-blocks/scripts/background_check.py status`); `python scripts/run-gates.py --time` re-measures every gate serially and rewrites the budgets that order the parallel schedule (rerun it after adding gates). `run-motion-gates.py` runs every `check-motion-*.py`, `migrate-motion-*.py` and `migrate-easing-*.js` it finds by filename, so a new script with one of those names is a live full-tier gate on its first commit: baseline it in `scripts/data/motion-gate-allowlist.json` if it must stay red until a sweep.

Two of the gates, as examples of what the roster covers: `check-empty-inspector-containers.js` (an inspector container rendered with no children — a client-visible dead control that `check-dead-controls.js`, which checks the opposite direction, cannot see) and `check-wrapper-capability-preconditions.js` (`gridItems` requires `layout`; a `supports.sgs.gridAreas` declaration must have a live reader). Per-gate rationale and `--self-test` shapes are in each script's own header; the tooling catalogue below lists them. **Never trust a doc's claim that a gate runs — read `scripts/gates.json`, or run `npm run gate:wired`.**

**Dated migration pattern (mandatory):** any new `property_suffixes` row or other DB seed data MUST live in a dated `migrations/YYYY-MM-DD-<descriptor>.py` under `plugins/sgs-blocks/scripts/migrations/` beside the existing siblings — never a module-load side-effect. Reference tables (`roles`, `slots`, `property_suffixes`, `modifier_suffixes`, `html_tag_to_core_block`, `property_equivalents`, `states`) are seeded by `plugins/sgs-blocks/scripts/dbschema/seed_reference_data.py`. Example: `plugins/sgs-blocks/scripts/migrations/2026-06-26-testimonial-media-role-selector.py`.

**Output:** `build/blocks/{block-name}/` contains the compiled files; `build/motion-defs/index.js` is the one editor script handle `sgs-motion-defs` that carries the motion schema extract for every block bundle (registered by `plugins/sgs-blocks/includes/motion/motion-defs-script.php`). `build/` is gitignored: `npm run build` produces it locally and `build-deploy.py` ships it — Node.js is not available on the Hostinger host.

---

## sgs-framework.db — the unversioned local dev DB

**Path:** `~/.claude/skills/sgs-wp-engine/sgs-framework.db` (one file, one path; no links). **Deliberately NOT committed to git**: it is a local SQLite knowledge base (block schema, `fx_effects`, `block_attributes`, `slots`, `roles` and so on; root `CLAUDE.md` "DB first"), too large and fast-moving to version. Counts: query with `/sgs-db`.

**A clean clone still builds.** The Spec 38 motion-fx generators (`seed-motion-fx-registry.py`, `generate-fx-effects-php.py`, `generate-fx-qualifying-blocks.py`) produce four committed build inputs. `run-motion-fx-generators.js` (wired into `prebuild`/`prestart`) skips the chain cleanly when the DB is absent, and when it is present regenerates in memory and fails the build, naming the stale file, on any drift from the committed files. Both generators fail loudly if a query returns zero rows: an empty `fx_effects` table is a misconfiguration, never "nothing to generate". Never create a `sgs-framework.db` at `scripts/sgs-framework.db` or `scripts/data/sgs-framework.db`, and never point `DB_PATH` at a copy inside the repo.

**Restoring/regenerating the DB (owner only):** the DB is not published or backed up anywhere else in this repo — if it is ever lost, it has to be rebuilt from the `/sgs-update` pipeline against the live block roster (`python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py stats` confirms whether it's present and healthy). This is a last-resort, hours-not-minutes recovery path — treat the DB as irreplaceable in day-to-day work (back it up before any destructive experiment).


### What each column means

Row counts and value vocabularies change on every reseed, so they are not written here: query them with `/sgs-db` (or `python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py`). What a column MEANS cannot be derived from the data, so it is written below. A column absent from this list has no verified meaning yet.

Fossil columns (written, read by nothing operational; do not classify on them): `block_attributes.equivalent_implementations`; `fx_effects.reduced_motion`, `editor_story`, `created_at`; `design_tokens.css_var`, `description`. Surrogate `id` columns are never read.

Three 0-byte `sgs-framework.db` stubs exist on disk (repo root, `plugins/sgs-blocks/scripts/`, `~/.claude/`). Opening one returns zero rows, which looks like a clean answer; use the path at the top of this section.

**`block_attributes`**

- `role`: What KIND of thing the attribute is — the single best attribute classifier here. A gate (db-consistency/check_orphan_roles.py) fails the build if a value has no `roles` row, so it cannot rot quietly.
- `css_property`: The CSS longhand(s) this attribute writes. WARNING: a NULL means TWO different things — for a painting role it is a real gap; for `text-content`/`content`/`boolean-visibility` it is correct by design (100% NULL, they do not paint). Condition on `role` before reading a NULL as a defect.
- `css_element`: Which sub-element inside the block it paints. Must be paired with `css_layer` — matching on element alone mis-routes. One typography family's resting settings carry one part name (`behavioural-analyser/extract-signatures.py::_one_part_per_family`; gate `check-typography-family-has-part.py`).
- `css_state`: Pseudo-state the value applies to. Exact where present; the only state marker.
- `css_layer`: Which layer of the 3-layer wrapper model (OUTER / CONTENT / GRID / GRID_AREA) the attribute belongs to.
- `css_tier`: Responsive tier. Deliberately SPARSE — responsive siblings intentionally carry NULL and only anomalies keep a value. Do NOT treat these NULLs as gaps; 'fixing' them breaks the base-row lookups that treat NULL as the base tier.
- `box_family`: Merged box-object family. Narrow but authoritative — the DB-first replacement for name-regex box detection. No box_family means provably not a box attribute.
- `inspector_control_type`: The editor control the client actually sees. Cross-tab against `attr_type` to find controls whose shape cannot hold their setting.
- `emit_shape` and `emit_shape_proof`: how a content attribute is carried, and which test proved it. Shapes: `nested` (the block itself carries it as an element: its own render, a helper it calls with `$attributes`, a template it owns, or its saved markup); `repeater` (an array the block's own render reads, one item per element; the proof ends `:items=object|string|untyped`; declared item fields are in `array_item_schema`); `child` (the content lives in a child block the block declares in its inner-blocks template or `allowedBlocks`; the attribute only names that child's slot); `parent-rendered` (a declared parent block reads it off this block); `context` (handed to child blocks through `providesContext`); `script-rendered` (the block's front-end script prints it); `output-only` (a shared include emits it outside the block's markup, such as a canonical URL); `editor-only` (`block.json` says it is never rendered); `unresolved` (NO test found a reader: a leftover attribute or an unwired control, so it needs repair). NULL = not a content attribute. `+child-candidate` in a proof means the name is also a child slot, so both readings hold. Derived by `lib/emit_shape.py` (the tests, their order and what each proves are in its docstring), cleared and reseeded on every `sgs-update` run; read the proof beside the shape.
- `meaning`: the attribute's `sgs.meaning` from its `block.json` (what the setting does, what triggers it, and its parameters with units), stored as sorted-key JSON so the computed route can pick an effect setting by meaning; NULL when the attribute declares none. Seeded by `sgs-update-v2.py::_populate_setting_meanings`, cleared and reseeded on every `sgs-update` run; `plugins/sgs-blocks/scripts/check-setting-meanings.py --check` holds every setting `scripts/computed-route/data/effect-settings.json` lists to a complete meaning (Spec 02 FR-2-12).
- `owns_css`: the CSS properties a setting draws that the DB records no `css_property` for (an icon list's `markerType` draws `list-style` through the block's own markup), from the attribute's `sgs.ownsCss` in its `block.json` (a list of property names; a shorthand owns its longhands), stored as a sorted JSON array; NULL when the attribute declares none. Seeded by `sgs-update-v2.py::_populate_owned_css`, cleared and reseeded on every `sgs-update` run. The computed route reads it (`scripts/computed-route/lib/fill-residual-owned.mjs::ownedBySetting`) so a Custom CSS rule never cancels a setting already drawing that property (Spec 48 FR-48-109), and refuses a DB seeded before the column existed. Test: `python -m pytest plugins/sgs-blocks/scripts/tests/test_owned_css_seed.py`.
- `derived_selector`: A NAMED TRAP. Reads like a CSS emit target; is a synthetic per-attribute identifier. colour-codemod/survey.js measured 58% autofixable off it and the figure was wrong — ZERO of its values exist as classes in the tree. Never classify on it.

**`roles`**

- `classification`: Collapses the role vocabulary into a content-vs-styling fork — the cheapest reliable predicate for 'does this carry text the client edits, or does it paint'.

**`blocks`**

- `status`: Constant — every row is `built`. Filtered on as a gate predicate, so it filters nothing today.
- `variant_attr`: Names the attribute that selects the block's variant (FR-31-20). Pairs with the variant_slots table.
- `tier`: Recognition tier — how the walker identifies this thing in a draft.

**`block_capabilities`**

- `kind`: THE LOAD-BEARING SPLIT. `functional` = real block behaviour; `discovery` = search keywords from the block title. Without it the table looks like hundreds of behavioural facts when only a few dozen are.

**`block_composition`**

- `container_kind`: The pattern selector, read by the db-consistency tier-composition checks. NULL means never-written, NOT not-container-bearing — the writer (sync-container-wrapping-blocks.py --apply, which sets the value in `scripts/data/block-composition.json` and seeds the table from it) only ever SETS and has no statement clearing back to NULL, so a block that stops qualifying keeps its old value permanently. An earlier version of this cell claimed it disagrees with render.php in 14 of 58 blocks — that used the predicate content-kind-must-not-call-the-wrapper, but an earlier change says content-kind MAY render block-private. A permission read as an obligation; the figure was wrong.
- `composition_role`: The block's structural shape. See the container_kind warning — the two columns disagree.
- `wraps_block`: NOT A MEASUREMENT. The value sgs/container is a hardcoded string literal in the writer (sync-container-wrapping-blocks.py::apply_to_seed_file), asserted for every roster member regardless of truth — 14 of the 38 make no real SGS_Container_Wrapper call, so the column is false for ~37% of its rows. Any query that counts or ranks `wraps_block` values asks a self-fulfilling question about a constant. Same trap shape as blocks.status and derived_selector. Verified 2026-08-24.

**`property_suffixes`**

- `kind_override`: Parse-type escape hatch (D99). Seeded by `dbschema/seed_reference_data.py`.

**`slots`**

- `standalone_block`: The block a recognised BEM slot resolves to. Its NULLs are a KNOWN GAP, not a fossil — those slots exist as recognition vocabulary with no block to resolve to yet.

**`fx_effects`**

- Rows: one per effect, declared in `plugins/sgs-blocks/scripts/seed_motion_fx_data.py::FX_EFFECTS` and written by `seed-motion-fx-registry.py`, the table's only writer; a reseed deletes any row that list no longer declares (a renamed or removed effect).
- `tier`: The Spec 38 four-tier motion doctrine: V vanilla / G GSAP / H helper / W WebGL substrate.
- `owns_scroll_transform`: Marks effects that claim the scroll transform — the mutual-exclusion axis for combining effects on one element.
- `requires`: What an effect needs from a block (text/svg/svg-subtree/section/item-set/track/surface/image/none). LIVE — generate-fx-qualifying-blocks.py matches it against each block's provision. The value none is real, meaning any block qualifies — NOT a null-substitute. The svg vs svg-subtree split exists because under-specifying here once offered MorphSVG on blocks carrying only a background SVG.
- `scope`: Gates which effects are considered at all — generate-fx-qualifying-blocks.py filters scope IN (block, element). A live reader, not a label.
- `in_picker`: Whether the Motion panel's effect picker offers the effect: `plugins/sgs-blocks/src/blocks/extensions/motion/effect-options.js` reads it from the generated `generated-fx-effect-meta.json`, and `scripts/db-consistency/check_motion_fx_reseed.py` holds the seeded rows to the registry.
- `triggers`: Comma-joined string split at read time (generate-fx-effects-php.py), not a join table — one stray comma silently changes behaviour.
- `effect`: Primary key and the effect's public identity — the value that appears in `data-sgs-fx`. Closed vocabulary chosen by hand to match Spec 38 §11.2; every consumer keys off it (generate-fx-effects-php.py, generate-fx-qualifying-blocks.py).
- `owned_properties` / `panels`: JSON written by `seed-motion-fx-registry.py` from the motion schema (`x-sgs-effects`, `x-sgs-channels`, `x-sgs-writes`): the channels, custom properties and paint slots an effect owns, and the panels it appears in. Read by the paint-slot and refusal checks and the editor (through `generated-fx-effect-meta.json`). Empty for the site-level effects the schema does not list.

**`variant_slots`**

- `unique_slot`: The slot ONLY this variant has — the discriminator, computed by set-difference against the block's other variants.

**`array_item_schema`**

- `role`: A SEPARATE 3-VALUE VOCABULARY — icon-slug / text-content / url-href, plus NULL. NEVER join it to block_attributes.role (34 values); they are unrelated despite the shared column name. DECLARED from block.json items.properties.<field>.role, never name-parsed (FR-31-2.1a). NULL means no role was declared, and a consumer must not infer one from the field name.
- `field_order`: STRUCTURAL and implicit — it is the block.json key order of items.properties, captured by enumerate() at sgs-update-v2.py, not anything an author declares. Any tool that sorts or reformats block.json keys would silently change this order with no error.
- Item fields of an array setting with no `items.properties`: the seeder takes the keys of the default value's items, then the keys render.php reads from each item in a `foreach` over the attribute (`plugins/sgs-blocks/scripts/dbschema/block_source.py`, PHP read with `block-source-php.php`). Nothing is added to block.json.

**`block_attributes.enum_values`** and **`block_source_gaps`**

- `enum_values` is block.json's `enum` when it declares one; otherwise the allowed values the block's own source states: the option lists of its SelectControl, RadioControl and ToggleGroupControl (`block-source-choices.js`, parsed as code and followed through constants, barrels and shared components) and its PHP allow-lists (`block-source-php.php`, including helpers such as `sgs_list_marker_types`; the default is added to a PHP list). A list built at run time, or PHP allow-lists that disagree, is never guessed: it is a row in `block_source_gaps` (`block_slug`, `attr_name`, `kind`, `reason`), as is every select or toggle setting no readable list states. A setting a free text or unit field also writes (TextControl, TextareaControl, UnitControl, InputControl, read through ResponsiveOverride's own value or a shared component) has no closed list even beside a select of presets: its js options are dropped, only a PHP allow-list closes it, and it is a `free-entry` row in `block_source_gaps` (`block-source-choices.js` `free`, `block_source.py::free_entry`; the hero's `gridTemplateColumns`, the post grid's `dateFormat`). A per-breakpoint object stores the choices of one tier; on a size property those are presets beside a free length, which the resolver does not enforce (`lib/resolve.mjs::tierEnumDef`).

**`design_tokens`**

- `token_type`: Chosen by the WRITER code branch, never read from the source JSON. Both writers (sgs-update-v2.py and dbschema/enrich-db.py) must write shadows as `shadow`; the CHECK constraint has that member. Note shadow-sm/md/lg are dead slugs absent from theme.json, while shadow-glow is live and was merely mistyped.
- `slug`: Primary key. DECLARED from theme.json for framework tokens; for shadows and font sizes it is the source slug PLUS a hand-added type prefix (enrich-db.py). That prefix is load-bearing — outer_box.py matches on `slug LIKE 'shadow-%'`, so the naming convention IS part of the read contract.

**`block_identity_facts`**

One row per (`block_slug`, `fact`, `value`, `source`): whether the block can show that fact, for the skeleton writer's elimination matcher (Spec 48 F1), which rules a block out only where every row for the fact and value says `no`; a missing row is `unknown`. `sgs-update-v2.py` stage 14 (`scripts/lib/block_identity_facts.py::seed`) replaces both sources on every run: `source` `code` rows from the code read, `source` `live` rows from its data file (same commit) (`block_identity_facts.py::live_rows`). The drift gate `block_identity_facts.py --check` (full tier) re-derives the code rows and the live rows and compares them with the DB; `--self-test` (fast tier) plants fixtures, the live import included.

- `state`: `yes` (a source the block's output comes from prints or settles it, cited in `evidence`), `no` (proven absent: no source prints it and none holds an untraced dynamic site, an outside-repo call or a filter that may apply and can print it; `evidence` lists what was searched), `unknown` (anything less; `evidence` names the first reason and how many more).
- `renders-tag`, `renders-role`, `renders-aria`: each HTML or SVG element, WAI-ARIA 1.2 role, or WAI-ARIA 1.2 state or property the block can print, followed through its render.php and partials, every repo helper, method and callback they reach, its save.js and view script with their repo imports (static and dynamic, a bundler comment before a dynamic import's specifier included), every `render_block` filter that applies to it (by the block name, `supports.sgs` key, effect or attribute its callback checks), the motion effect modules it qualifies for, and every block it renders inside itself. A tag is read wherever markup opens it (a quoted string, raw HTML before inline PHP, literals joined by concatenation, a sprintf or heredoc); a role or ARIA attribute wherever it is written (in markup, as an array key including `$args['role'] = 'dialog'` on a wrapper attribute array, `set_attribute` / `setAttribute` / `toggleAttribute`, an element property, a JS `role:` key); a diagnostic message (`_doing_it_wrong`, `console.warn`) is not markup. A dynamic tag or role counts as resolved only through an allowlist, a block.json enum, a repo function's returns or the caller's literal (`'tag' => 'details'`; in JS a parameter whose every call passes a literal, or a destructured default plus what a repo caller passes); an attribute named by a variable is settled by the literal keys of the array it loops over, and is unknown when the names come from a parsed document. Content a setting, post field or function argument holds, printed through `wp_kses_post`, `wp_kses_data`, `wp_kses` (its allowlist read from a literal, a variable, `array_merge`, a repo function's return or a core context), `nl2br` or `wpautop`, can print every tag and ARIA attribute the allowlist lets through (`yes`); an allowlist that accepts `role` leaves roles unknown, and one that cannot be settled leaves every value unknown. WordPress core markup functions (`identity_sources.py::CORE_MARKUP_CALLS`) and the kses `post` / `data` allowlists are read from pinned core source into `plugins/sgs-blocks/scripts/data/core-markup-facts.json` (`identity_pinned.py --refresh-core <wordpress root>`, which records the core version and each file's sha256; a function whose output stays dynamic or runtime content is recorded unknown). npm packages a view script imports are read from `plugins/sgs-blocks/node_modules` only when the installed version equals the one `package-lock.json` pins (so the drift gate needs `npm ci`); an absent or unpinned package stays unknown. A block that prints its inner blocks (its editor offers InnerBlocks or its save keeps them, and its render reads `$content` or `$block->inner_blocks`) can show every fact the blocks it allows inside can show, followed level by level until nothing changes (`identity_markup.py::fold_children`), with the child named in the evidence (`inner block sgs/heading: ...`): the allowed blocks are `block_composition.accepts_allowed_blocks` (else block.json `allowedBlocks`); a block that accepts any block takes its editor template's children as `yes` and leaves every other value `unknown`, never `no`; a core or WooCommerce child leaves its values unknown. WooCommerce markup and a nested core or WooCommerce block make the block's unproven values `unknown`; core's wrapper attributes make only `aria-label` unknown. Reach is path-insensitive, so `yes` means a code path can print it, not that every instance does.
- `open-state` (`exactly-one`, `none-or-one`, `any`, `none`): exactly-one for a tab pattern whose script selects one of many; none-or-one and any for a disclosure set (`<details>` or `aria-expanded`) whose script closes the others unless a boolean setting handed to it (`data-allow-multiple`) is on; none when the block prints no disclosure or tab; unknown otherwise.
- `self-moving` (`timer`, `controls`, `scroll`, `none`): a view script that moves a track (`.scrollTo` / `.scrollBy` unless its options name only `top`, which scrolls a panel; `.scrollIntoView` only when its options name `inline`, the gallery and post-grid carousel arrows, since one naming only `block` brings a form or a list option into view; `scrollLeft =`; a transform; or an offset custom property that some stylesheet or render declaration consumes in `transform`, `translate`, a left / right / inline inset or an inline-start margin, read by `scripts/lib/identity_editor.py::StyleIndex`, so a header offset under `top` or a stagger under `animation-delay` is no track) from `setInterval`, a click or key handler, or a page scroll listener, or a qualifying motion effect whose `fx_effects.requires` is a track (scroll triggers are scroll, an Inertia drag is controls, the rest timer); `none` is yes only when the other three are no.
- `platform`: one value per brand in `includes/data/brand-registry.json` that carries a colour, plus one per `sgs/<brand>-reviews` block whose brand the registry lacks (`brand-registry.mjs::paletteBrands`); yes when one of the brand's names (`brandNames`) is a word of the block name.
- `context` (`header`, `footer`, `drawer`, `form`, `commerce:<role>`, `any`): an unrestricted block (no block.json `parent` / `ancestor`) may sit anywhere; a restricted one only where its allowed parents may, plus the context a parent's last name word gives (`site-header`, `site-footer`, `nav-drawer`, `form`), so `any` is no. The commerce roles are the keys of `scripts/computed-route/data/skeleton-decisions.json` `rules.commerceRegion.roles`.
- `accepts-kind`: `<attr or array.field>=icon:<kind>` per icon field, and `*=icon:<kind>` for the block as a whole. The kinds are the `icon-<kind>` roles; a field with role `icon-<kind>` holds that kind, an `icon` / `icon-slug` field holds the kinds its block's `enum-mode` source setting lists and is unknown for the rest. Every `<IconPicker>` the block's editor code mounts (its folder's scripts and the repo modules they import, `scripts/lib/identity_editor.py::icon_pickers`) adds the setting it writes, which holds each kind the picker offers (its `sources` list, else every non-opt-in source of `components/IconPicker/icon-data.js::ICON_SOURCES`); a role's one-kind `no` stands only where no picker offers the kind, and a picked setting with no icon role is unknown for the kinds its picker does not offer. `*=icon:<kind>` is `no` only when no setting holds an icon role and the editor mounts no IconPicker. The picker's `brand` and `custom` (pasted SVG) sources have no `icon-<kind>` role, so no kind value names them.
- `live` rows (step A2b): the `renders-tag`, `renders-role` and `renders-aria` values the code read leaves `unknown` (WooCommerce output, WordPress core image output and wrapper attributes, GSAP motion modules, nested core blocks) that the live-facts reader (in git history since the 2026-11-02 route rewind, `eb1678372`; not in the running route) saw on a local mirror page, rendered logged out at 375, 768 and 1440. Always `yes`, and only beside a code `unknown`: a value never seen stays unknown, because no page set proves every variant of a block rendered, so the live read writes no `no`. A value seen inside an instance counts for the block unless it sits under the root of any block saved on the site (a child block, or content pulled from another post such as a mega-menu panel, carries its own rows) or is a value some classless static block, or literal markup saved inside a dynamic block's content, prints on the site (a paragraph, a template's hand-written HTML); theme scripts are refused while the page loads, since a theme script rewriting an instance is not the block's output: wider than needed, so a value may be missed, never wrongly claimed. `evidence` names the mirror, page, width and selector. A live `yes` beside a code `no` is a gate A conflict: listed in the file's `conflicts` and printed by stage 14, never imported. Refresh: `node scripts/computed-route/tools/block-live-facts.mjs --write` (mirrors running, one browser), then stage 14; `--check` reads again and reports yes values gained or lost.

**`block_selectors`**

- `selector`: A PASSIVE MIRROR of each block.json own selectors key. WordPress reads block.json directly at register_block_type and never consults this table, so editing a row changes nothing at runtime. Its single reader is generate-block-reference.py, a docs generator. Its only writer is sgs-update-v2.py.

**`setting_placements`**, **`block_part_order`** and **`setting_record_blocks`**

The setting record: one data file per block in `plugins/sgs-blocks/scripts/data/setting-records/<block>.json`, seeded by `dbschema/seed_reference_data.py::_seed_setting_records` (the migration `migrations/2026-11-22-setting-record-tables.py` creates the tables). The seeder validates every file first and refuses a bad one (a `kind` outside the two below, a `block` that is not `sgs/<file name>`, an entry carrying a `runner`, a repeated entry key), then replaces every block's rows in all three tables in one transaction and deletes the rows of a block with no file. A missing or empty folder leaves the tables untouched. Only `plugins/sgs-blocks/scripts/setting-record/` writes the files.

- `setting_placements.block_slug`, `setting`: the block and the attribute (setting) that paints.
- `setting_placements.part`: the block part the setting paints, `ROOT` for the block's own outer element, otherwise a BEM element class of the block (listed in `block_part_order`).
- `setting_placements.props`: JSON list of the CSS longhands the setting writes on that part.
- `setting_placements.state`: the pseudo-state the placement applies to (`hover`, `focus`, `open` and so on), or `''` for none. Never NULL, because it is part of the table's unique key; the seeder stores a data file's null state as `''`.
- `setting_placements.tiers`: JSON list of the media conditions the placement applies under (for example `["@media(max-width:767.98px)"]`); `[]` is the base tier.
- `setting_placements.kind`: `value` when the property takes the setting's value; `switched-on` when moving the setting off its default turns the declaration on with a value of its own (`scripts/setting-record/README.md`, record schema); NULL when the file gives none.
- `setting_placements.unproved`: why the entry is blind (the check could not prove it); its `kind` is then only a reading, and a reader that acts on `kind` treats the entry as unproved unless `accepted` is set. NULL when the entry is proved.
- `setting_placements.accepted`: set on an unproven entry whose shape (setting, element role, properties, state, media) is proved on another block and removed on none (`scripts/setting-record/accept.py`, Bean 2026-11-22; measured 0.39% wrong on the first library run): the blocks that prove it. A reader may act on its `kind`. NULL otherwise.
- `setting_placements.selector`: the CSS selector the placement was read from, as a note for people: nothing matches on it.
- `setting_placements.setting_values`: JSON list of the setting values that produce this entry; NULL when the entry holds for any value.
- `setting_placements.symbolic`: JSON object the record writer attaches to an entry (schema version 2); the writer's README defines its keys; NULL when the entry has none.
- `block_part_order.position`: the part's 0-based place in the block's render order, which is the order of the record file's `parts`.
- `block_part_order.part`: the part's BEM element class (the entries' `part` values; `ROOT` is not listed here).
- `block_part_order.tag`: the HTML tag the part prints; NULL when the record does not say.
- `block_part_order.parent_part`: the part that contains it; NULL for a part directly in the block's root or when the record does not say.
- `block_part_order.built_by`: `php` (the block's `render.php` prints it) or `script` (a view script builds it); NULL when the record does not say.
- `setting_record_blocks.block_slug`: the block, the primary key; one row per data file.
- `setting_record_blocks.schema_version`: the data file's `schemaVersion` (1 or 2).
- `setting_record_blocks.stamp`: JSON object the record writer stamped the file with; NULL when absent.
- `setting_record_blocks.tested_no_paint`: JSON list of the settings whose renders changed no CSS, class, attribute or style anywhere; NULL when the file has no such list.
- `setting_record_blocks.replaces_block`: the record's `accounted.replacesBlock`: the settings that remove the block or swap it for other markup (such as a visibility condition), so no placement is read from them (a list as JSON, a string as written); NULL when absent.
- `setting_record_blocks.unvalued`: the record's `accounted.unvalued`: settings left untested, each with a reason (a list as JSON, a string as written); NULL when absent.
- `setting_record_blocks.part_not_named`: the record's `accounted.partNotNamed`: placements whose part the selector reader cannot name, kept out of the entries (a list as JSON, a string as written); NULL when absent.
- `setting_record_blocks.record_json`: the whole data file as written, it includes `proofCache` (per entry key: the proof's outcome and the fingerprint of what it read, so a rewrite re-proves only entries whose inputs moved), which has no column of its own; a field added to the file later reaches readers without a schema change; read the file's own fields from here, not from the columns above, when a column does not exist yet.

**`motion_presets`**

- `family`: Groups a preset with its Subtle, Standard and Bold intensity rows; the Intensity picker reads `family = ? AND kind = 'intensity'`. Rows of one family share panel, effect, trigger and target (enforced by `validate-motion-presets.mjs` before the seeder writes).
- `kind`: `preset` stamps a layer's Standard values, `intensity` carries only the intensity-flagged fields of the motion schema, `keyframe` holds the eight presets of the retired `animation_tokens` table. A CHECK constraint ties `intensity` to `kind = 'intensity'` and refuses "dramatic".
- `values_json` / `devices_json`: sgsMotion values (token references `token:<family>.<key>`), the same shape a layer stores; the renderer reads stamped values on the block, never this table.
- `position`: The file order of `plugins/sgs-blocks/scripts/data/motion-presets.json`, which is the picker's display order. The file is the source; the table is reseeded from it.

---

## Creating a new block, shared components and extensions

See `plugins/sgs-blocks/CLAUDE.md` (Creating a New Block; Shared Components and Extensions).

---

## Adding per-client theming

Per-client colour/typography snapshots live at `sites/<client>/theme-snapshot.json` and are deployed via `plugins/sgs-blocks/scripts/push-theme-snapshot.py`. Do NOT add per-client `.json` files to `theme/sgs-theme/styles/` — it stays empty (known exception: `mamas-munches.css`).

If the client needs CSS that cannot be expressed via tokens, add it to the client's `theme-snapshot.json` under `styles.css` OR to `sites/<client>/theme-overrides.css`. Never add client-specific CSS to `style.css`.

---

## Render helpers

### Printing media from a block

A block never prints its own `<img>`. It declares a slot in `block.json::supports.sgs.mediaElements` (prefix, kinds, context content, background, item or layer), generates the slot's attributes, and prints it from `render.php`:

```bash
cd plugins/sgs-blocks && node scripts/generate-media-attributes.mjs --block <slug>   # writes the slot's attributes into block.json
```

```php
$media = SGS_Media_Element::render( array( 'prefix' => 'split', 'kinds' => array( 'image', 'video', 'svg' ), 'context' => 'content' ), $attributes, $context );
echo $media['html'];   // pass $media['css'] to the CSS collector; an empty source returns empty html
```

The renderer chooses `<img>` with `srcset`, `<picture>` or one `<video>` with `<source media>` per device kind, reserves the file's width and height, sets `loading` and `fetchpriority` through `SGS_Media_Priority::resolve`, and prints a background slot as `.sgs-bg-media` and `.sgs-bg-overlay` (`includes/media/render-background.php`). The base CSS is `assets/css/media-base.css`. Spec 49 is the contract; `plugins/sgs-blocks/CLAUDE.md` "Media" lists the editor components and gates.

To try saved content on a branch build without touching the four real mirrors, use a scratch mirror (`scripts/local-wp/README.md`). From PowerShell, or Git Bash with `MSYS_NO_PATHCONV=1`:

```bash
wsl -d Ubuntu -u root -- bash /mnt/e/<worktree>/scripts/local-wp/scratch-mirror.sh create local-sandybrown local-mediatest-<name> <port>
wsl -d Ubuntu -u root -- bash /mnt/e/<worktree>/scripts/local-wp/sync-build.sh local-mediatest-<name>
python plugins/sgs-blocks/scripts/migrate-media-system/cli.py fix --mirror mediatest-<name> --apply     # backs up first, prints the restore command
python plugins/sgs-blocks/scripts/migrate-media-system/cli.py check --mirror mediatest-<name> --active on  # exit 1 while any old attribute remains
python plugins/sgs-blocks/scripts/migrate-media-system/cli.py restore --mirror mediatest-<name> --backup <file>
```

`sync-build.sh` packs the checkout it runs from, so sync from a clean worktree under `E:\sgs-tmp`, not from the shared checkout: from the shared checkout it took 16 minutes (about 450 MB of other gitignored files), from a clean worktree under a minute. It packs only what the checkout holds (tracked files, untracked files not ignored, and the gitignored `build/`, `vendor/` and theme `styles/`). It leaves a scratch copy's plugin folder at mode 700, which Windows cannot read, so a route command that reads it from Windows fails: set the folder to the mirror's 777 after a sync (`build-foundation.mjs` does not do this yet).

To find which pages a plugin or theme change can alter, run `python scripts/render-scope/render-scope.py --before <checkout> --after <checkout> --mirrors local-mamas,local-indus,local-eye-care` first (seconds; `scripts/render-scope/README.md`). To prove a build or step changes nothing a site renders, run `python scripts/render-check/render-check.py --from <mirror> --before <checkout> --after <checkout>` (`scripts/render-check/README.md`): it makes and drops its own scratch copies. It takes about half an hour a site, so run it only when the change's risk and reach warrant it (Bean, 2026-11-19): shared code, the theme, a changed default, or anything on the live shop's basket, checkout or account; its pixel pass can differ where no element, box or computed style does, so read those diffs first.

Before landing any change under `scripts/computed-route` that reaches how a surface is proposed or filled (`lib/skeleton-*`, `lib/fill-*`, `lib/resolve*`, a rule, a data file the propose reads), run the all-client sweep against the baseline of the commit you branched from: `node scripts/computed-route/tools/route-sweep.mjs --records E:\sgs-tmp\general-cloning\records --out <dir> --baseline <baseline dir>`. It proposes every surface of all three clients offline from saved records (about 15 minutes at most; no site, no live clone) and exits 1 when any surface gains a real route fault or a real-fault line the baseline did not have (lines about ids only a live run can make, such as a menu item or logo attachment, are counted apart as hand-overs and never fail), so a fix proved on one client cannot quietly break another. Changed nodes are listed for you to judge. A change to how drafts are read (`lib/intake*`, `lib/skeleton-inventory*`, `intake*.mjs`) adds `--reread` (about 13 minutes a client: it re-reads each committed draft with intake first). `--fill default` adds one offline Fill per client. Details in `scripts/computed-route/README.md` (`tools/route-sweep.mjs`).

---

## Deployment process

**Deploy targets** (the `TARGETS` dict in `plugins/sgs-blocks/scripts/deploy_common.py`, which `build-deploy.py` imports):

| Target | Site | Purpose |
|---|---|---|
| `sandybrown` (default) | `https://sandybrown-nightingale-600381.hostingersite.com` | The canary — pipeline canary (Mama's Munches) and framework verification. WP 7.2 |
| `indus-test` | `https://lavender-dinosaur-183533.hostingersite.com` | Indus Foods' client-approved site (client `indus-foods`), a fresh WordPress since 2026-10-10. Kind `reference` and `protected` since 2026-12-01 (Bean), kept like `eye-care-test`: `push-to-remote.sh` refuses it, no route run writes to it, and Indus's clones are built and checked on a local copy only. A code deploy still works when it is named with `--target indus-test`. Its test pages "Sample Page" (2), "CR calibration" (15) and "Motion writer proof" (60) were deleted on 2026-11-19 (database backup first: `~/backups/db/lavender-dinosaur-183533.hostingersite.com-20261119-175353-before-test-page-removal.sql.gz` on the server). `scripts/computed-route/calibration-targets.json` still names the deleted page 15 as `indus-test`'s and `local-indus`'s `postId`, so nothing may rely on that page, and a refresh of `local-indus` from `indus-test` removes the three pages from the mirror |
| `eye-care-clone-test` | `https://mintcream-lyrebird-224487.hostingersite.com` | Eye Care Birmingham's clone target (client `eye-care-ward-end`), built on its mirror `local-eye-care`. Opt-in: `--target eye-care-clone-test`. A proof site: it deploys with no DB backup and no dry run (Bean, 2026-12-01) |
| `sgs-test` | `https://lightgreen-whale-237337.hostingersite.com` | Small Giants Studio's own site's clone target (client `small-giants-studio`), a fresh WordPress since 2026-11-27 (7.2 since 2026-12-11), built on its mirror `local-sgs`. Opt-in: `--target sgs-test` |
| `mic-test` | `https://palegreen-goose-450620.hostingersite.com` | MIC's clone target (client `mic`; its draft has a shop), a fresh WordPress since 2026-11-27 (7.2 since 2026-12-11), built on its mirror `local-mic`. Opt-in: `--target mic-test` |
| `eye-care-test` | `https://darkcyan-grouse-898606.hostingersite.com` | Eye Care Birmingham's hand-built read-only reference (darkcyan): never a clone target, and no clone step or push writes to it. Opt-in: `--target eye-care-test` |
| `mamas-test` | `https://mamasmunches.com` | Mama's Munches LIVE shop since 2026-11-18 (client `mamas-munches-redesign`, kind `live`). Built as the redesign's test site; its real files are in `domains/mamasmunches.com/public_html` (moved there 2026-12-10 so hPanel's File Manager shows them), `domains/lightsalmon-tarsier-683012.hostingersite.com/public_html` is a link to it, and the test address redirects to the domain. Opt-in: `--target mamas-test`. Never a `push-to-remote.sh` target |

**When a test site may be deleted (Bean, 2026-11-23).** A client's test hosting entry is deleted only when its main site is live and the cloning pipeline is complete. `lightsalmon-tarsier-683012` (a link to the live shop's folder) and `mamasmunches.com` are Mama's live shop and are never deleted. `sgs-test` (`lightgreen-whale-237337`) and `mic-test` (`palegreen-goose-450620`) run fresh WordPress 7.1.5 (2026-11-27), with no SGS theme or plugin until their first `build-deploy.py`; their mirrors are `local-sgs` (`localhost:8085`) and `local-mic` (`localhost:8086`).

**Why each client has its own site.** The active header, footer, drawer and theme-snapshot pointers are single global options per WordPress site (`sgs_active_header_cpt_id`, `sgs_active_footer_cpt_id`, `sgs_active_drawer_cpt_id`, and the theme snapshot). Two clients cannot hold different active layouts on one site: activating an Indus header on the canary would replace the Mama's Munches header sitewide. Indus Foods therefore builds on its own site. A client's test site exists only to receive its clone (plus its recorded accepted differences), so the clone owns every site-wide setting it builds there (Bean 2026-10-27): the site build points each active header, footer and drawer at the clone's post whichever post it named before (Spec 48 R-48-2, FR-48-55 step 7). `eye-care-test` (darkcyan) and `indus-test` are the exceptions: read-only references the clone never writes. Another client target is one `TARGETS` entry with `explicit_opt_in_required: True` (enforced in code).

**Client drafts (the reference a build is compared with):** a draft comes out of Claude Design through its built-in "Handoff to Claude Code" skill and its design-system skill, run by pasting the standard prompt `.claude/claude-design-handoff/PROMPT.txt` after uploading that folder's `CLAUDE.md` (runtime traps, rules and the expected file map) and `handoff-schema/` into the project once. The result is one `design_handoff_<project>/` folder (Spec 48A: drafts, `support.js`, `assets/`, `tokens/`, README, `animations.json`, `surfaces.json`, `READING-DC-FILES.md`, `handoff-schema/`, `MANIFEST.json`); never the zip or standalone download, which carry no README. It is copied unchanged to `sites/<client>/handoff/` and must pass `node scripts/computed-route/handoff-check.mjs <folder>` before use. The route has its own pinned packages: run `npm ci` in `scripts/computed-route` (from PowerShell) once per checkout or worktree before any route command. Stage 1 intake is `node scripts/computed-route/intake.mjs <client> --record` (the first run records the fonts, stock images and runtime scripts into the gitignored `sites/<client>/build/intake/replay/<manifest hash>.har`; later runs drop `--record` and use no network; Indus takes about 97 minutes of machine time) and writes `sites/<client>/build/intake/intake.json`, `review.md`, `sites/<client>/build/page-map.json` and the gitignored fact record `sites/<client>/build/intake/facts.json` (each draft element's template, logic and surface facts, Spec 48 FR-48-7; `node scripts/computed-route/intake.mjs --facts <client>` regenerates only it, in seconds); a skeleton rule change is checked against every client's frozen proposals with `node scripts/computed-route/freeze.mjs diff-all <stamp>` (`snapshot <client>` freezes them); `--finalise`, `--apply-picks`, `--render` and `--apply-review` follow (Spec 48 FR-48-17). Once the page map is confirmed, `node scripts/computed-route/site-build.mjs <client> --site <site>` prints the plan for the client's test site and `--apply` creates every page-map row there once, with its menus, front and posts page, permalinks and active header, drawer and footer, writing each post id back into the page map (Spec 48 FR-48-55; take a `mysqldump` backup first). Its partial steps `--catalogue` (the draft catalogue as WooCommerce products), `--flow-links`, `--menus` and `--store-visible` are listed on the `site-build.mjs` row of `scripts/computed-route/README.md`. Each Claude Design draft is a folder of `.dc.html` pages served locally by `scripts/computed-route/lib/draft.mjs::serveDraft`. `node scripts/computed-route/fill.mjs --serve <folder> --draft-index <entry>` serves it until Ctrl-C on a new port each run, and a surface on another page of the draft is `<served url>/<Page>.dc.html`. Fill takes the folder as `--draft-dir <folder> --draft-index <entry>` (or the served page as `--draft-url`); `skeleton.mjs inventory` and `check-refs.mjs` read `surfaces.json[surface].draftUrl`, and the walker reads `SGS_DRAFT_URL`, so point both at the served page. A Claude Design draft loads React and Babel from unpkg.com (`support.js`), so Fill needs `--allow-external` or it renders nothing.

| Client | Draft folder | Entry |
|---|---|---|
| Indus Foods | `sites/indus-foods/handoff/` | `Indus Foods Website v2.dc.html` |
| Mama's Munches redesign | `sites/mamas-munches-redesign/handoff/` | `Home.dc.html` (one file per page, linked by file name) |
| Eye Care Birmingham | `sites/eye-care-ward-end/handoff/` | `Eye Care Birmingham.dc.html` |

`sites/mamas-munches/` is the canary's folder (its live catalogue and trees); the redesign lives only in `sites/mamas-munches-redesign/`.

**SSH** (all targets share the one Hostinger account): `ssh -i ~/.ssh/id_ed25519 -p 65002 u945238940@141.136.39.73` (alias: `ssh hd`)

### Project credentials (discoverable — every session can use these directly, without asking Bean)

Gitignored; never committed.

A site's file and key are its entry's `envFile` and `envKey` in `scripts/computed-route/calibration-targets.json` (and the gitignored `calibration-targets.local.json`), so a file name never has to match a site or deploy-target name (`mamas-test` reads `live-mamas.env`, keys `WP_*_MAMAS`); a name with no entry, such as a scratch copy, uses `.claude/secrets/<name>.env` and the name upper-cased without punctuation as the key. Tools read them through `scripts/computed-route/lib/site-targets.mjs::secretsOf` (route Node), `plugins/sgs-blocks/scripts/lib/site-secrets.mjs` (plugin Node probes) or `plugins/sgs-blocks/scripts/lib/site_secrets.py` (Python; shell scripts call its command line, `python plugins/sgs-blocks/scripts/lib/site_secrets.py <site>`, which prints the file name and key, never a value). `python scripts/check-secrets-lookup.py --check` refuses a secrets path or key built from a site name anywhere else.

| Path | What | Keys / loader |
|---|---|---|
| `.claude/secrets/sandybrown.env` | Canary (sandybrown-nightingale-600381.hostingersite.com) logins — ALWAYS available | `WP_USER_SANDYBROWN` + `WP_PWD_SANDYBROWN` (browser/admin login); `WP_APP_PWD_SANDYBROWN` (REST + WC Store-API Basic auth); `WP_URL_SANDYBROWN`. Use for Playwright editor login + REST verification: `grep KEY .claude/secrets/sandybrown.env` |
| `.claude/secrets/indus-test.env` | Indus test site (lavender-dinosaur-183533.hostingersite.com) logins | `WP_USER_INDUSTEST` + `WP_PWD_INDUSTEST` (browser/admin login); `WP_APP_PWD_INDUSTEST` (REST Basic auth); `WP_URL_INDUSTEST` |
| `.claude/secrets/live-mamas.env` | Mama's Munches live shop (mamasmunches.com; deploy target `mamas-test`) logins | `WP_USER_MAMAS` + `WP_PWD_MAMAS` (browser/admin login); `WP_APP_PWD_MAMAS` (REST Basic auth); `WP_URL_MAMAS` |
| `.claude/secrets/eye-care-clone-test.env` | Eye Care clone target (mintcream-lyrebird-224487.hostingersite.com) logins | `WP_USER_EYECARECLONETEST` + `WP_PWD_EYECARECLONETEST` (browser/admin login); `WP_APP_PWD_EYECARECLONETEST` (REST Basic auth); `WP_URL_EYECARECLONETEST` |
| `.claude/secrets/sgs-test.env` | Small Giants Studio clone target (lightgreen-whale-237337.hostingersite.com) logins | `WP_USER_SGSTEST` + `WP_PWD_SGSTEST` (browser/admin login); `WP_APP_PWD_SGSTEST` (REST Basic auth); `WP_URL_SGSTEST` |
| `.claude/secrets/mic-test.env` | MIC clone target (palegreen-goose-450620.hostingersite.com) logins | `WP_USER_MICTEST` + `WP_PWD_MICTEST` (browser/admin login); `WP_APP_PWD_MICTEST` (REST Basic auth); `WP_URL_MICTEST` |
| `.claude/secrets/eye-care-test.env` | Eye Care read-only reference site (darkcyan-grouse-898606.hostingersite.com) logins; read-only, never written by the clone | `WP_USER_EYECARETEST` + `WP_PWD_EYECARETEST` (browser/admin login); `WP_APP_PWD_EYECARETEST` (REST Basic auth); `WP_URL_EYECARETEST`; `WP_PAGE_ID_EYECARETEST`; `HOSTINGER_USERNAME` |
| `.claude/secrets/local-eye-care.env` | Local WSL mirror of `eye-care-clone-test` (`localhost:8081`) | `WP_URL_LOCALEYECARE`, `WP_USER_LOCALEYECARE`, `WP_PWD_LOCALEYECARE` |
| `.claude/secrets/local-sandybrown.env` | Local WSL mirror of the canary (`localhost:8082`) | `WP_URL_LOCALSANDYBROWN`, `WP_USER_LOCALSANDYBROWN`, `WP_PWD_LOCALSANDYBROWN` |
| `.claude/secrets/local-indus.env` | Local WSL mirror of the Indus test site (`localhost:8083`) | `WP_URL_LOCALINDUS`, `WP_USER_LOCALINDUS`, `WP_PWD_LOCALINDUS` |
| `.claude/secrets/local-mamas.env` | Local WSL mirror of the Mama's test site (`localhost:8084`) | `WP_URL_LOCALMAMAS`, `WP_USER_LOCALMAMAS`, `WP_PWD_LOCALMAMAS` |
| `.claude/secrets/local-sgs.env` | Local WSL mirror of `sgs-test` (`localhost:8085`) | `WP_URL_LOCALSGS`, `WP_USER_LOCALSGS`, `WP_PWD_LOCALSGS` |
| `.claude/secrets/local-mic.env` | Local WSL mirror of `mic-test` (`localhost:8086`) | `WP_URL_LOCALMIC`, `WP_USER_LOCALMIC`, `WP_PWD_LOCALMIC` |

> **LiteSpeed:** LiteSpeed Cache is active on sandybrown and mamas-test (check any other target with `wp plugin list --status=active | grep -i litespeed`). `build-deploy.py` purges three cache layers after a deploy — OPcache (compiled PHP) through an HTTPS probe, because the CLI pool has its own OPcache, the LiteSpeed page cache (rendered HTML) through wp-cli, and the theme pattern cache (a pattern file added by a deploy registers only after it clears); clearing one does nothing for the others. For a manual purge after a CSS/render change run `wp litespeed-purge all`, reset OPcache (snippet below), and clear the Hostinger CDN (`hosting_clearWebsiteCacheV1`). sandybrown's bot challenge answers the deploy's HTTPS probes with a 403 "Just a moment" page, so the OPcache purge and the post-deploy GET report ERROR while the files are live: verify by checksum over SSH and run `wp litespeed-purge all` by hand; a CSS-only change needs no OPcache reset. The same edge (response header `Server: hcdn`) answers headless browsers and curl with that 403 for 45+ minutes after a burst of traffic, on every site of the account; a headed browser passes. Run the route's host tools with `SGS_HEADED=1` then (Solve, `scripts/computed-route/pairs.mjs`, `scripts/wp-build-page.js`, `sites/eye-care-ward-end/build/qa/independent-check.mjs`); they hide scrollbars, as the walker does, so the layout width matches the viewport.

### Adding a block attribute? Reseed FIRST, then commit the classifier, then deploy

**Order matters, and getting it wrong costs a full build-and-deploy cycle**.

A media slot's attributes are never hand-written: declare the slot in `supports.sgs.mediaElements` and run `node plugins/sgs-blocks/scripts/generate-media-attributes.mjs --block <slug>`, then reseed as below. A built-in button's look attributes are never hand-written either: declare it in `supports.sgs.builtinButtons` (`prefix`, `part`, `label`, optional `groups`; the set per group is `plugins/sgs-blocks/src/components/button-kit/registry.json`) and run `node plugins/sgs-blocks/scripts/generate-button-attributes.mjs --block <slug>`, then reseed. The same run writes the `button-preset` role onto the preset choices that predate the kit.

1. **Reseed before building.** `check-wiring-fingerprint` fails the build when an attribute is declared in a committed `block.json` but absent from the framework DB. Run `/sgs-update` first; the gate's own message says so.
2. **Commit the regenerated `css-property-classifications.json` before deploying.** The reseed regenerates it, and `build-deploy.py` builds from an isolated worktree **at HEAD** — so an uncommitted classifier means the deploy's build sees each new attribute carrying a `css_property` in the DB with nothing declaring it in the derived layer. The F6 check #8 Reseed-Survival gate (`db-consistency/run.py`, the `css_property_reseed` check; #9 is the `fx_effects` twin, which the same sequence applies to) then fails them as rogue seeds that would vanish on the next reseed, and the suite has **no baseline by design**. A local `npm run build` passes at this point while the deploy's build fails, because only the deploy builds at HEAD.
3. **Then run `python plugins/sgs-blocks/scripts/dbschema/seed_reference_data.py`, and only then deploy.** Run it from the shared checkout, or from a worktree carrying the copied packages (below, "Reseeding from a clean worktree"): it validates the motion presets with an ES-module script that imports `ajv`, a bare worktree has no `node_modules`, and ES modules ignore `NODE_PATH`. First check `git status --short -- plugins/sgs-blocks/scripts/data/motion-presets.json plugins/sgs-blocks/scripts/dbschema/` is empty, so it reads HEAD's data. After a normal reseed run the reference seed again; `dbschema/check_value_identity.py` (a build gate) holds the load-bearing rows and fails the deploy's build, so nothing is uploaded, when one has drifted.

Both gates are correct; the sequence is the thing to remember. The same at-HEAD isolation is why an uncommitted fix cannot ship even though the deploy prints `[DONE]` with every gate green.

### Reseeding from a clean worktree

A reseed of the shared DB runs `python plugins/sgs-blocks/scripts/sgs-update-v2.py` from a detached worktree at the commit being reseeded (`git worktree add --detach /c/tmp/sgswt-<timestamp> HEAD`, on its own line, then `git -C <wt> log -1`). Copy, never link, three sets of packages into it first: `scripts/computed-route/node_modules/{ajv,fast-deep-equal,fast-uri,json-schema-traverse,require-from-string}` (the motion-preset validator), and `plugins/sgs-blocks/node_modules/known-css-properties` and `mdn-data`. Without `known-css-properties` the reseed still exits 0 but strips the route from every vendor-prefixed setting (all `*TextStroke*` rows), because `behavioural-analyser/helper_maps.py` reads its list of real properties. Copy the regenerated tracked files back and commit them whole. Prove a seeder change by reseeding a copy of the shared DB (`sgs-update-v2.py --db <copy>` runs the whole pipeline and leaves the shared DB unchanged) and diffing every `block_attributes` row against the shared one.

After a reseed, `python plugins/sgs-blocks/scripts/regenerate-generated-files.py` runs every generator of a committed file in dependency order (`--reseed` runs the block-source generators, the reseed, then the rest; `--current local-<name>` also re-stamps the setting records, builds the plugin and copies it to that local site, which is everything a clone run's version check asks for; `--list` shows the order). A full reseed also runs stage 1 a second time by itself when an attribute gained a `css_property` but no role.

`sgs-update-v2.py` applies the reference tables both before and after its first stage, so a new property suffix in `plugins/sgs-blocks/scripts/data/property-suffixes.json` gives a new attribute its role on the first run; check the result with `check-element-manifest-conformance` (unclassified 0). A reseed does not replay migrations (only `--rebuild` does), so a migration that adds a table or column (each is idempotent) runs against the shared DB first, from the same worktree: `python plugins/sgs-blocks/scripts/migrations/<file>.py`. Run `sgs-update-v2.py` and `dbschema/seed_reference_data.py` in one command; if `origin/main` moves between them, the seed refuses (the tree guard below), so move the worktree to `origin/main` (`git -C <wt> checkout --detach origin/main` after a fetch) and run the seed alone. After a schema change, `dbschema/check_schema_drift.py --check` fails until `schema.sql` is regenerated from the live DDL with `--regenerate` and committed.

### A reseed refuses to run from a stale checkout

The framework DB is one file shared by every session, so `sgs-update-v2.py` and `dbschema/seed_reference_data.py` (run as scripts) exit 2 before writing it when the checkout they run from is behind `origin/main`: `git merge-base --is-ancestor origin/main HEAD` fails (`dbschema/tree_guard.py::enforce`). The cause it prevents: stage 1 of an old tree runs `CREATE TABLE IF NOT EXISTS` for every table that tree knew (`sgs-update-v2.py::_index_sgs_block_files`), so a reseed from an old worktree puts tables the current tree has retired back into the shared DB, and `check_schema_drift.py --check` then fails with `live-has-not-in-schema`.

- The main checkout (equal to or ahead of `origin/main`) and a fresh worktree at `origin/main` pass. The check reads the LOCAL `origin/main` ref and never uses the network, so run `git fetch` first when you want it current.
- The refusal names the stale commit and the fix: `git pull --rebase` in the main checkout, or `git worktree add <dir> origin/main`.
- A missing `origin/main` ref, a non-repository directory or an unavailable `git` prints a warning and carries on, because none of them proves staleness.
- `--allow-stale-tree` (on both scripts) overrides the refusal for deliberate use. `--dry-run` and a `--db` that is not the shared DB are not guarded by this tree check.
- Tests: `python -m pytest plugins/sgs-blocks/scripts/tests/test_tree_guard.py`.

### A branch older than the shared DB is not failed for the DB's lead

The shared DB follows `origin/main`, so a branch cut before its last reseed sees rows for blocks, attributes and settings its tree has never had. The gates that compare the tree with the DB (`db-consistency-run`, `check-wiring-fingerprint`, `check-styled-part-has-setting` (parts and unmapped passes), `survey-length-control-scale`, `block-identity-facts-check`, `inspector-scan-run` and the roster freshness check in `consistency/build-roster.py`) ask `lib/db_ahead.py::branch_scope` (Node: `lib/db-ahead.js`) which differences are the branch's. When the tree does not contain `origin/main` (the same test as the reseed guard above), a difference on a block the branch has not changed since its merge-base is set aside and the gate prints one line, `the framework DB is ahead of this branch (N commit(s) of origin/main are not in it): K ... set aside`. No rebase is needed to get a verdict on the branch's own work.

- A difference on a block the branch changed still fails in full, so a branch that added an attribute without a reseed fails as before.
- A tree that contains `origin/main` is held to everything, exactly as on main. So is a branch that changed a file the seeder reads (`db_ahead.py::GLOBAL_PREFIXES`: the seeder, `dbschema/`, `lib/`, the roster and classifier folders, `src/components/`, `src/shared/`, `src/blocks/extensions/`), because that can move every block's rows; rebase onto `origin/main` and reseed a private copy for those.
- The check reads the LOCAL `origin/main` ref and never uses the network, so `git fetch` first when the line looks wrong.
- Tests: `python plugins/sgs-blocks/scripts/lib/db_ahead.py --self-test` (gate `db-ahead-self-test`).

### Reseeding on a private copy, its timing, and the identity proof

`sgs-update-v2.py --db <copy>` runs the whole pipeline on a copy of the framework DB and never writes the shared one. Every script the reseed runs asks `plugins/sgs-blocks/scripts/lib/framework_db.py::framework_db_path()` (JavaScript: `lib/framework-db.js::frameworkDbPath`) for its database: `$SGS_FRAMEWORK_DB` when set, else the shared DB. `check-framework-db-resolver.py --check` (a `gates.json` gate) fails any live script under `plugins/sgs-blocks/scripts/` or `scripts/` (dated migrations, tests and fixtures excluded) that builds the shared database path, a skill folder or the `db data` folder by hand under a hard-coded `~/.claude` or `~/.agents` root, even when it also reads `$SGS_FRAMEWORK_DB`, and `_guard_children_for_db_override` skips only a script that names the database without reading the variable, so a `--db` run skips none. A script asks `lib/framework_db.py` (`framework_db_path`, `skill_dir`, `skills_root`, `shared_csv_dir`, `skill_scripts_dir`) or its JavaScript twin (`frameworkDbPath`, `skillDir`) for every such path, so a skills-folder move is a one-file change. `scripts/dbschema/sandbox.py` models both home spellings on purpose, inside a fake home.

- **Timing.** Every run prints a per-stage table after the stages, and `Stage 1 sub-step timings` after Stage 1. Measured 2026-12-23 on a `--db` copy with 6 to 40% machine load: 45 to 53s for a whole run after one block changed, of which Stage 1 is 35 to 41s and every other stage 2s or less; 2s when nothing changed. Stage 1's largest steps are canonical assignment, block indexing and the css-property classifier; all of them analyse the whole tree, so none shrinks by re-deriving only changed blocks, and nothing records which block a read served.
- **A run with nothing changed is skipped** (`lib/reseed_inputs.py`). A complete run writes `<database>.reseed-inputs.json` beside the database: hashes of every file under `plugins/`, `theme/` and `scripts/computed-route/data` (`node_modules` and `build` aside; the package locks stand for them), the site theme snapshots, the reports and CSV exports a run writes, the database file and its write-ahead log, the Python, Node, PHP and Python package versions, the `SGS_`, `NODE_`, `PYTHON`, `PHP` and `GITHUB_` environment variables (value hashes only) and the run's arguments. The next whole run compares all of them, prints what it compared and, when they are equal and Stage 2's 24 hour cache still holds, runs only the Stage 8 drift gate. Otherwise it names what differs and runs everything. `--force` (or `--refresh-upstream`) runs everything; `--stage`, `--dry-run` and `--rebuild` never skip. No record is written by a run during which a file it does not write changed. **A new input outside those folders is not seen until it is added to `reseed_inputs.ROOTS` or `FILES`.** Tests: `scripts/tests/test_reseed_skip.py`.
- **Stage 2** skips the ten-source upstream scrape when `schema_metadata.last_full_refresh_ts` is under 24 hours old and `wp_version_indexed` equals the requested version; `--refresh-upstream` or `--stage 2` forces the scrape.
- **Stage 1, second round (2026-11-04).** Stage 1 also starts the three content-role detectors at its top (`fingerprint_content_roles.py --write-detectors`) and hands their findings to `assign-canonical.py` through the file `$SGS_CONTENT_ROLE_DETECTORS_JSON` (a bad or missing file there is a fault; an early run that fails leaves `assign-canonical.py` to run them itself), remembers each PHP file's text and scan verdict for the run (`_scan_once`, `_php_text_once`: 100 blocks caused 6,577 scans because each re-scanned the shared `includes/*.php` files; the loop went from 31.4s to 5.6s), and reads the block JS and PHP sources side by side (`BlockSource.read`). Side by side against the old code under the same load: Stage 1 260s to 171s, identity proof IDENTICAL, planted difference caught. Nothing is cached across runs: the readers analyse the whole tree, so a whole-tree hash only hits when no block changed. Tests: `scripts/tests/test_stage1_early_detectors_and_memo.py`.
- **Stage 1** starts the component-adoption scan (a Node process that only reads files) at its top and hands the result to `seed-component-adoption.py --scan-json` at the tail, so its minutes overlap the other steps (it was the second-largest step); the three content-role detectors inside canonical assignment run side by side. Side by side against the old code under the same load: Stage 1 328s to 230s, whole run 533s to 438s, identity proof IDENTICAL. The css-property classifier cannot start earlier: it reads `block_attributes.role`, which canonical assignment writes.
- **Stage 1, third round (2026-11-05).** Canonical assignment resolves a block's icon-source family once (`detector6_native_support_and_style_emission.py::_icon_source_family`) and Stage 1 first reads every file under `src/` and `includes/` with 16 threads (`sgs-update-v2.py::_prewarm_source_files`: a first read costs milliseconds of latency, 18.2s serial and 3.1s threaded for 1,759 files on a fresh checkout). Canonical assignment on one copy: 60s to 8.5s. Under the same heavy load, old against new: Stage 1 269s to 168s, identity proof IDENTICAL. Tests: `scripts/tests/test_stage1_icon_memo_and_prewarm.py`.
- **Stage 14's code read starts before Stage 1** of a whole run, in a process of its own (`lib/identity_early.py`), and Stage 14 then only writes `block_identity_facts`. Its result is used only when the database inputs Stage 14 loads equal the ones it was given, no file it opened was written while it ran, and no source file has changed since the run began; otherwise Stage 14 prints why and reads the code itself. Stage 11 waits for it before rewriting files it opens. Tests: `scripts/tests/test_stage14_early_derivation.py`.
- **Stage 12** regenerates `consistency/attr-role-map.json` and `consistency/roster.json` and audits nothing: every audit of the tree is a blocking `gates.json` gate (`tests/test_reseed_scanners_are_gated.py`).
- **Identity proof.** A speed-up to the reseed must leave everything it writes unchanged. `python plugins/sgs-blocks/scripts/verify-reseed-identity.py --baseline <worktree with the old code> --candidate <worktree with the new code>` seeds a copy of the shared DB with each (side by side) and compares every table row by row (ignoring time-of-writing columns and `schema_metadata.last_*`), the repository files each run changed, and the Stage 12/13 summary lines; exit 0 means identical. The run also takes the shared DB's sha256 before and after and fails if it changed (a reseed given a copy must never write the shared file; a peer's publish shows here too, so repeat after `publish-framework-db.py status`). `--plant-difference` is the negative control (a changed cell and a changed file must both be reported); `--stage 12 --shared-readonly` proves the stage that writes no database row on the shared DB without `--db` and reports inconclusive if the DB changed during the run; `--self-test` runs the comparison's own fixtures.
- **Stage 1 and 12, 2026-12-17 round.** Measured in CPU seconds, because the machine was shared and wall time swung threefold. The component-adoption scan (`scan-component-adoption.js`) went from 125 CPU seconds (173s wall) to 8 (14s) with byte-identical output: it stripped every edit source's comments and rebuilt every file's name patterns once per file and source pair and per closure pass, and now does each once. It had also exited 2 since 27 November on two name clashes (the button kit's and the carousel dots' `colour-rows.js`; `helpers-shadow-bleed.php` as both a render helper and an injector), so the seeder rescanned, hit its 300s limit and left the `components` table at 964 rows; a clash now takes its folder as a prefix (`button-kit/colour-rows`) or its family as a suffix (`helpers-shadow-bleed:injector`), and the table holds 1,100 rows. Content-role detector 1 (`detector1_render_escaping.php`) went from 165s to 28s wall: its call-site parameter pattern was one alternation over every function name in the tree, over PCRE's compiled-size limit on this PHP build, so each of 42,315 statements failed the same compile and no call site ever bound a parameter (its Limitation B seed never fired). The pattern is now any identifier followed by a bracket, looked up in the name map, and a failed match throws; the self-test's check 10 binds a helper among 8,000 names and is red on the old pattern. The scan now records 1,360 rows instead of 1,188 (160 distinct rows added, none removed, all on attributes detector 1 already covered), and a full reseed of a copy of the shared DB changes no table row because of them. `kit_wiring.py` (run by the inspector scan, the block-file-consistency audit and the dead-controls check) went from 16.8 to 8.9 CPU seconds (`wf_button_kit.py` read each editor file and rebuilt each block's wrapper prefixes once per attribute: 3,700 times a run) with an identical answer (md5 1813a933), `inspector-scan/run.js` from 101 to 70 CPU seconds (rule 27 resolved the whole component map once per block; `core/components.js::resolveComponentFiles` now reads each file once per version of it, keyed on path, modified time and size), and `audit-block-file-consistency.py` from 62 to 38 CPU seconds with identical output (md5 e8fc8f43). The inspector scan lists the contested-attribute findings of rule 41 in a different order from run to run (the sets are equal). Rule 21's `kit_wiring.py` and rule 34's dead-controls dump now start together before the scan parses any source (an optional `prefetch` hook on a rule module, awaited in `run.js`): the main thread was blocked 78.6s in three synchronous child calls on one loaded run and 0.2s in one after, with the findings equal as sets (126). A child whose output a later step reads never degrades to a warning: `_run_child` stops the reseed (exit 1, `RESEED FAILED: <child> ... Left stale: <file or table>`) on a timeout, a failure to start or a non-zero exit. It covers the Stage 1 seeders (css-property classifier, inspector-control-type, component adoption, motion-fx registry, the per-block variant-values extractor), the in-process motion-fields seed (an exception rolls it back and stops the run), the generators of Stages 6 and 11, Stage 12's `build-roster.py` and the `--rebuild` seeders (every one is tried first, then the run stops). A stage that returns an error stops the run too (`_stage_failure`; Stages 2 and 8, which depend on the network and the live site, may fail). The limit is `SEEDER_CHILD_TIMEOUT_S`, 300s (the classifier ran out at the old 60s on a loaded run and the sub-step after it read the previous `css-property-classifications.json`); `SGS_SEEDER_CHILD_TIMEOUT_S` shortens it to prove the stop (`tests/test_seeder_fail_closed.py`). Left as warnings by design: Stage 8's live-site check, Stage 10's roster report and the seed-history recorder, none of which a later step reads. Proof of the whole reseed: `verify-reseed-identity.py` between a worktree at origin/main and this branch (17 December: baseline 1,048s, candidate 469s on the same machine; the only table that differs is `components`, 964 rows against 1,100, because the old scan failed and left the table stale). A fresh worktree needs `npm ci` in `plugins/sgs-blocks` and in `scripts/computed-route` (the motion preset validator imports `ajv` from there), and a copy of the shared `plugins/sgs-blocks/vendor/` for any gate run.
- **A `--db` run must never reach the shared DB.** Stage 9's prune works on the one database the run opened (the `--db` copy, or the shared file when no copy is named); there is no second path to prune. Prove a run's isolation by the shared file's sha256 before and after.
- **Publish only what main declares.** A publish from a branch whose new attributes are not yet on `origin/main` puts rows in the shared DB that every other session's tree lacks, so their `db-consistency-run` reports rogue seeds until the code lands (2026-11-05: two commerce commits bypassed that gate for form-review rows published 40 minutes before the form-review commit reached main). Push the code first, or publish and push in the same few minutes and tell the other sessions.
- **Where a `--db` run's CSV export goes.** The Stage 13 export of a `--db` run goes to `<copy name> db data/` beside the copy; the shared `db data/` folder is `lib/framework_db.py::shared_csv_dir`.
- **One command: `python plugins/sgs-blocks/scripts/ship.py --target <site>`.** It runs the flow below end to end and skips what is not needed: it reseeds a private copy only when a `block.json` or a seeder changed since the last commit that regenerated `consistency/attr-role-map.json` (`--reseed yes|no` overrides), then makes ONE `build-deploy.py` pass (build, both gate tiers, upload; `--editor-check` adds the editor check on the target's `editor_mirror` from `deploy_common.TARGETS`, off by default), which records the gate pass `publish` needs, then publishes the copy (reseeded runs only) and pushes. It refuses uncommitted tracked files under `plugins/` or `theme/` and a HEAD behind `origin/main`. `--plan` prints the steps; `--no-push` stops before the push; `--takeover` passes through. Message the other sessions before it runs (their commits reject the push). Tests: `python plugins/sgs-blocks/scripts/tests/test_ship.py`.
- **`ship.py` and the gate cache.** A reseed no longer triggers the next one (`dbschema/seed-history.json` is excluded from the reseed check, `824c812cc`), so a repeat ship of the same tree hits the deploy gate cache. `ship.py` has no way to pass `--skip-gate-full`; for a plugin-only deploy run `python plugins/sgs-blocks/scripts/build-deploy.py --target <site> --blocks-only --skip-gate-full` (the fast gate tier still runs).
- **Publishing a private reseed.** Sessions reseed and gate on their own copy and publish it in a short locked step, so they no longer queue behind one long shared reseed. The one order: (1) `python plugins/sgs-blocks/scripts/publish-framework-db.py begin --copy <copy>` snapshots the shared DB (0.4s) and records its sha256; (2) `python plugins/sgs-blocks/scripts/sgs-update-v2.py --db <copy>`; (3) `publish-framework-db.py regenerate --copy <copy> --restore-first` rebuilds `consistency/attr-role-map.json`, `consistency/roster.json` and `dbschema/seed-history.json` from the copy (`--restore-first` checks them out from HEAD first; without `--copy` they are rebuilt from the shared DB with `SGS_FRAMEWORK_DB` unset); (4) commit those three files and the reseed's own `behavioural-analyser/css-property-classifications.json`, rebasing onto `origin/main` first if it moved, because a rebase after gating changes the tree; (5) `SGS_FRAMEWORK_DB=<copy> python plugins/sgs-blocks/scripts/build-deploy.py --gate-only --blocks-only [--editor-check local-<site>]` runs the editor check here, once; (6) `publish --copy <copy>` refuses unless a `gate:full` pass is on record for HEAD's tree and the copy's sha256 and no tracked file differs from HEAD (the refusal prints the step 5 command), then takes `<shared>.publish.lock`, replaces the shared DB only if it still has the sha256 from `begin` (exit 3 means another session published first: `begin` and reseed again), refuses a copy that fails `PRAGMA integrity_check` or lacks `block_attributes`, refuses while the shared DB has a non-empty `-wal` or `-journal`, refuses while another process has the shared database open ("REFUSED: the shared DB is open in another process": retry every few seconds; it went through on the fifth try on 2026-11-17, and never chain the fast-forward of `main` after a publish without checking that it succeeded, because `main` then runs ahead of the shared database), and carries the pass to the key for the published sha256 (the published DB is a SQLite backup of the gated copy, identical content); (7) push, then deploy with `build-deploy.py` without `--editor-check`: it restores the cached build and skips the build and `gate:full`. Every publish is appended to `<shared>.publish.log` (JSON lines: user, tree, sha before and after); `begin`, `publish` and `status` compare the shared DB's sha256 with the last one the log knows and, on a difference, log the write once with the file's modification time and print "written outside publish-framework-db.py", so an unexplained overwrite can be matched to the minute against other sessions' reseeds and deploys (`python plugins/sgs-blocks/scripts/publish-framework-db.py status` shows the last five entries). Before a publish, every session runs the fast gate tier on its attribute changes before landing them, and holds attribute commits while a reseed is being published: another session's attribute landing without the fast tier turns the publish's `gate:full` red (it did on 2026-11-22). Publish checks only `plugins/` and `theme/` for uncommitted changes (the pass is keyed on HEAD's tree and uncommitted files are never pushed), so it can run from a worktree or from the shared checkout that carries other sessions' edits; rebase before gating. If carrying the pass fails after the shared DB was replaced, publish still exits 0 and prints a warning (the deploy rebuilds, or re-run the gate command). Tests: `python -m pytest plugins/sgs-blocks/scripts/tests/test_publish_framework_db.py`.

### Removing or renaming a block attribute? Stage 1 does not delete

Stage 1 of `sgs-update-v2.py` inserts the new rows and leaves the old ones in the DB, so `check-wiring-fingerprint` then flags each old name (L2, L3, L4) as a declared attribute no control writes. Run **`--stage 9`** (prune orphans) from the same clean detached worktree at `origin/main` after the stage-1 reseed; it deletes exactly the attribute rows no `block.json` declares . A name the same block's media element injects (`mediaElements` prefix plus `Size`, `Fit` and the like) must not be reused with another type: inspector-scan rule 38 fails it. A rename also trips the deploy's `oldshape-audit` while any stored post still carries the old name, and the live site's current schema rejects the new name, so the template cannot be rebuilt first: deploy with `--skip-oldshape-audit` (a test site only, naming the reason), then rebuild the tree at once.

**Prove a deploy by the host's marker, never by an exit code.** `ssh … cat ~/.sgs-deploy-marker-<target>.json` must name your commit. A deploy piped through `tail` reports `tail`'s exit code, and one run ended with exit 0 after only packaging; the marker was unchanged. Run it with output to a log file and read `[DONE]` and the `[payload-verify]` line.

### What each site runs

`ssh hd "cat ~/.sgs-deploy-marker-<target>.json"` names the commit each target runs; read it, never a copied hash. Every SGS site runs WordPress 7.2. `sgs-test` and `mic-test` have never been deployed. `eye-care-clone-test` deploys with no database backup and no dry run (Bean, 2026-12-01). The live shop's debug mode is off. The new SGS website is live on its own domain (a static site, `.claude/plans/2026-11-28-sgs-redesign-swap.md`) and MIC's placeholder sits at the root of `mic-test`. After a site's folder moves, LiteSpeed's own purge leaves pages cached before the move: clear them with a raw `X-LiteSpeed-Purge: *`.

### Full deployment (ALL targets) — always via `build-deploy.py`

> **⛔ Use the script. Never hand-roll a tar/scp deploy.** A raw deploy has no dirty-file gate, no post-deploy check, and no rollback copy: an unfinished uncommitted edit reaches the live site and the deploy still reports success. `build-deploy.py` carries three defences: a scoped dirty gate, a fail-closed post-deploy smoke test, and a `.bak` rotation for one-command rollback.

> **Take turns on a DB reseed, and on deploys to the same target.** Each deploy run uploads and unpacks under its own name in the shared SSH home (`sgs-deploy-<pid>-<time>.tar` and folder), so deploys to different targets can run at once. Two deploys to the SAME target still race on that site's live-folder swap and `.bak` rotation. The build gates read the shared framework DB, so a deploy during another session's stage-1 reseed fails its DB gates. A clone run (`site-run.mjs`, `clone-surface.mjs`) is not held by a reseed: it reads its own copy of the framework DB taken at start (`scripts/computed-route/lib/run-framework-db.mjs::useRunCopy`), so a reseed neither waits for it nor changes it. Message the other active sessions before a reseed or a same-target deploy; nothing is replaced when either abort happens.

```bash
# Canary (default — sandybrown)
python plugins/sgs-blocks/scripts/build-deploy.py

# Indus Foods test site
python plugins/sgs-blocks/scripts/build-deploy.py --target indus-test

# Several sites from one build and gate:full, deployed at the same time
python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown,eye-care-clone-test
python plugins/sgs-blocks/scripts/build-deploy.py --target all
```

**Several sites at once.** `--target` takes a comma list or `all`; naming a target there is its opt-in. The run checks every site's client `theme.json`, builds and runs `gate:full` once, then starts one child deploy per site from the same worktree (`deploy_multi.py`), all at the same time. Each child runs its site's own steps and writes `sgs-deploy-<target>-<pid>-<time>.log` in the temp folder; the parent prints one result line per site and fails if any site did not reach `[DONE]`. The build and gates are the bulk of a single-site deploy, so two or five sites take about one deploy's time.

**A commit that already passed is not rebuilt.** After `gate:full` passes, `deploy_cache.py` stores the pass record, `build/` and every file the build left new or changed under the deploy roots in `~/.cache/sgs-deploy/<key>/`, keyed on the commit's tree hash plus the framework DB's sha256 (the full gates read the theme, `sites/`, specs, plans and the DB, so nothing narrower is safe; a commit that changes only a document still changes the tree hash, so a documentation commit between the gate and the deploy makes the deploy re-run the full tier: deploy the gated commit, then commit documents). A later isolated deploy of the same commit with the same DB restores them and skips both steps, logging when the gates passed; a `--theme-only` deploy whose gates are cached skips the build entirely. Shared-checkout runs (`--no-isolate`, `--allow-dirty`, `--payload`) never use the cache; `--no-cache` forces a fresh build and gate run. The newest 5 entries are kept.

**Packaging takes turns machine-wide.** Packaging swaps the shared `vendor/` autoloader to its no-dev form and back, so two deploys packaging at once could ship the dev autoloader. It runs under the lock file `sgs-deploy-package.lock` in the temp folder; a waiting deploy logs `[package-lock]`. Packaging takes seconds.

**Where the code lives.** `build-deploy.py` is the command (its flags, `main()`, the build-and-gate step and `step_gate_full`, which `run-gates.py --assert-wired` checks for). The steps are importable sibling modules: `deploy_common.py` (TARGETS, paths, run ID, tar and dirty-gate rules, logging, SSH and composer helpers), `deploy_guards.py` (dirty gate, theme.json payload and guard, ownership marker, stored-content audit, isolation decision), `deploy_ship.py` (build, packaging, upload, remote extract, isolated worktree), `deploy_verify.py` (purge and every post-deploy check), `deploy_selftest.py` (`--self-test`), `deploy_timing.py` (per-stage seconds), `deploy_qa_tier.py` (smoke or full motion QA), plus `deploy_cache.py` and `deploy_multi.py`. A script that needs TARGETS or the SSH helpers imports `deploy_common`. The full map (stage order, mechanisms, how to add a stage, flag, target, gate or probe) is `.claude/deploy-architecture.md`.

**Every deploy prints its own timings.** Each stage logs `[time] <stage> <seconds>s`, a slowest-first table precedes `[DONE]`, and each real deploy appends one JSON line to `~/.sgs-deploy-timings.jsonl`. A canary deploy was 1333s before the 2026-10-17 speed-ups (gates 551s, live motion QA 735s); read the latest table rather than a remembered figure.

**Motion QA is opt-in and runs for sandybrown only.** A deploy runs no live motion probes unless asked (`--motion-qa-tier none` is the default). Ask with `--motion-qa-tier full` (or `smoke`, or `auto`, which picks full when there is no recorded full pass in `~/.sgs-motion-qa-full.json`, the last one is over 24 hours old, or a file matching `plugins/sgs-blocks/scripts/motion-qa/full-tier-paths.json` changed since it, uncommitted `--payload` files included), and do so before any release that touches motion, shared effects or the theme tokens; `npm run qa:motion` runs the same probes by hand. `qa:motion` probes the canary's fixture pages, so a deploy to another target logs `[motion-qa] SKIPPED` rather than reporting the canary's result as its own; the log line `[motion-qa] tier ...` says which set ran and why. Never raise `--motion-qa-parallel` above 1 against the canary: four at a time made probes fail and the host's CDN answered 403 to everything for about seven minutes (2026-10-17).

The script runs the pre-deploy `gate:full` tier, builds (from an isolated `git worktree` of `HEAD` by default, so a concurrent session's build or uncommitted files cannot collide with the deploy; the worktree links `plugins/sgs-blocks/node_modules` and `scripts/computed-route/node_modules`, and builds a real `plugins/sgs-blocks/vendor` holding its own copy of `composer/` and `autoload.php` with each package folder linked, so the deploy's composer writes never reach the shared checkout; `scripts/computed-route/node_modules` is linked because the prebuild's `validate-motion-presets.mjs` needs ajv 8; `--no-isolate` opts out), reads the payload into memory, lists the live plugin and theme folders over SSH and uploads only what the site lacks (one gzipped package of changed files plus a delete list, or the whole payload when the listing is unusable; `--full-upload` forces the whole payload) over sftp (a dropped connection resumes from the bytes the host already holds, checked by size; `scp` cannot resume), builds the new tree in a staging copy on the host and checks every file's sha256 and the whole tree before rotating the previous copy to `<dir>.bak`, lists the live tree again, cleans up, purges all three cache layers, runs any pending SGS framework migrations (`wp sgs migrations run` as the site's first administrator; reported, never fatal), then **GETs the site and fails the run if it is broken**. Deploy a framework change to the canary first. **Size guard:** a payload over `TARBALL_MAX_MB` (55 MB of files) is refused; the log's last line then says only `payload-failed (exit 2)` and the size message with the largest folders is a few lines above it, so read the size first and never raise the ceiling to pass. How the partial upload works: `.claude/deploy-architecture.md` "Partial upload". **From a git worktree:** run `composer install` in its `plugins/sgs-blocks` first, or `gate:full`'s PHPStan gates (`check-render-undefined-vars` and its self-test) fail closed; deploy from a worktree only when the shared checkout's HEAD is not your commit.

**A theme deploy ships the target's client `theme.json`.** Each `TARGETS` entry names its `client` (`sites/<client>/`, or `None` for the framework default). A theme deploy uploads that client's `theme-snapshot.json` as `themes/sgs-theme/theme.json`, using the same bytes `push-theme-snapshot.py` writes (`push-theme-snapshot.py::deploy_theme_json_bytes`). The disk layer lives inside the theme directory, and the deploy swaps that whole directory. It aborts with `[ABORTED] client-theme-json-unavailable` when the client's snapshot is missing or invalid (never falling back to the framework file), and with `[ABORTED] theme-json-guard` when the live `theme.json` is an uncommitted snapshot someone pushed (commit it, or pass `--takeover` to replace it deliberately). The snapshot is swapped into the staging copy before any live directory moves, and afterwards the live `theme.json` md5 must equal the payload or you get `[DEPLOYED-BUT-THEME-SETTINGS-LOST]` (`--skip-verify` does not skip this).

The deploy never touches `wp_global_styles` (the database user layer). `--self-test` cases 8-16 prove all of this against a temp repo and server, including a negative control that reproduces the old loss.

**The flags exist — know what you're giving up before using them:**

| Flag | What you lose |
|---|---|
| `--allow-dirty` | The dirty-file gate. Only use when you have READ the listed paths and know each one is safe. |
| `--skip-verify` | The only check that catches a deploy which breaks the site. |
| `--skip-gate-full` | The heavyweight pre-deploy gate tier (the fast tier still runs); Bean's explicit choice only. |
| `--skip-oldshape-audit` | The only check that catches a deploy whose schemas strand or delete stored content. |
| `--skip-purge` | Cache purge — the deploy lands, but warm caches keep serving the previous version. |

**When the old-shape audit refuses** (an attribute changed from a single value to a per-device object, e.g. gallery `layout`, every `textAlign`/`alignItems`/`*TextAlign` since FW-F): sweep the target's stored content, then deploy straight after. `python plugins/sgs-blocks/scripts/find-scalar-tier-attrs.py --rules > rules.json` derives the conversions from `block.json`; back up the database (mysqldump as `scripts/local-wp/push-to-remote.sh` does); copy `plugins/sgs-blocks/scripts/migrate-scalar-tier-live.php` and `rules.json` to the server home (the scripts folder is not in the deploy payload); `wp eval-file ~/migrate-scalar-tier-live.php dry-run ~/rules.json`, then `apply ~/rules.json ~/undo.json` (text-level, every other byte kept; it re-counts and errors if anything old-shape remains). The audit knows two rule types: a scalar where a per-device object is expected (`textAlign` and the families in `scalar-tier-families.json`) and a string where a per-device box needs `top|right|bottom|left` (`box-string`, `scripts/data/box-string-rules.json`, e.g. `sgs/container.padding` saved as `{"desktop":"40px"}`); `find-scalar-tier-attrs.py --write` converts what is certain and lists the rest in `sites/<client>/build/box-string-refused.json`, and the live sweep reads the distinct values first (`dry-run rules.json values.json`, then `find-scalar-tier-attrs.py --rules --box-values values.json > rules.json`). The box-string rule refuses (`BOX_STRING_ENFORCED` in `scalar_tier_rules.py` is True since every target and mirror swept to zero on 2026-11-23); `SGS_BOX_STRING_RULE=report` or `build-deploy.py --box-string-report-only` downgrades one run to report-only. A finding whose fix ships in the deploy payload's own migration commands (`wp sgs icon-list-gap-migrate`, `panel-hint-migrate`) may be accepted for that one deploy in `plugins/sgs-blocks/scripts/oldshape-audit-baseline.json`: run the command straight after the upload, confirm a read-only audit shows 0 high findings, and remove the entries in the next commit (wave 15, `4db1590c6` and `4df9569d3`). `--skip-oldshape-audit` is only for a test site whose stored content the mirror push right after replaces with already-swept content.

**When the old-shape audit refuses a `reserved-name`** (a setting saved under a name WordPress owns on every block, such as `sgs/nav-drawer`'s old `anchor`, now `panelPosition`): back up the database, copy `plugins/sgs-blocks/scripts/migrate-nav-drawer-panel-position.php` to the server home, run it with `self-test`, `dry-run`, then `apply ~/undo.json`, and deploy straight after (between the two a side drawer opens full screen). A local mirror needs the same sweep in the same step as its `sync-build.sh`, which runs no audit.

**A deploy and a push that block each other** (seen on `mamas-test` on 2026-11-17). The old-shape audit reads the hosted site's stored content and refuses mis-shaped settings the mirror has already fixed (a string `maxWidthAlign` on `sgs/text`, a number `rotation` on `sgs/decorative-image`), while `push-to-remote.sh` refuses to copy the fixed content because the mirror's build is newer than the hosted one. Neither can go first. The way out: fix the content on the mirror, check each audit finding is old content the deployed schema already ignores, run the deploy once with `--skip-oldshape-audit` naming that reason, and push the mirror straight after. Never use it for anything but a test site whose content the push is about to replace.

**The shop settings copy** (TEMPORARY, Bean 5 December). A build that ships `wp sgs shop-settings-migrate` copies each shop site's saved shop theme mods onto its shop template's blocks inside the deploy: `shop-settings-precheck` before the upload (a refusal stops the deploy with nothing uploaded; on the live shop it also takes `backup-remote-db.sh <target> shop-settings-copy` first) and `shop-settings-copy` after the files land. While a site still holds shop settings to copy, deploy the theme and the plugin together: a `--blocks-only` deploy is refused, and so is a `--theme-only` one to a site whose plugin lacks the command. If a deploy ends `[DEPLOYED-NEEDS-SHOP-COPY]` the code is live and the shop shows default settings: fix what the lines list and run the printed commands by hand; never re-run the deploy. The steps and their removal: `.claude/deploy-architecture.md`. Local mirrors do the same in `scripts/local-wp/sync-build.sh` (`scripts/local-wp/README.md`).

**The media-guard variant** (seen on `mamas-test` on 2026-11-18): a helper saved alignment settings in the wrong shape, the deploy stopped at the old-shape audit and then, after that was cleared, at the media guard, which reads revisions as well as current content. `python plugins/sgs-blocks/scripts/migrate-media-system/cli.py fix --mirror mamas --apply` (the tool's name for the Mama's mirror is `mamas`, not `local-mamas`) and `cli.py fix --remote mamas-test --apply` rewrite the shapes on each side and clear it; check first with `cli.py check --mirror mamas --active on`.

**Other flags (safe, not loss-of-safety):** `--payload <path>` (repeatable) deploys named uncommitted files without the blanket `--allow-dirty`; `--verify-url`, `--audit-scoped-page`, `--self-test`, `--theme-only`, `--blocks-only`, `--skip-build`, `--no-cache` exist for narrower workflows — read the script's `--help` for current usage.

**`--dry-run`** prints the commands each step would run and executes none of them: every deploy step passes `args.dry_run` to `run()`, which returns without executing. It also skips the dirty-tree gate, so a dry run cannot warn you about uncommitted files the next real deploy would carry.

**Ownership check (load-bearing, not optional):** a target is a shared checkout. `build-deploy.py` checks whether the deploy would overwrite live work not in your HEAD's ancestry and **refuses if so** — this is correct behaviour, not a bug. `--takeover` overrides it; only use when you've confirmed with whoever else is working on the target that it's safe to overwrite their state.

**Rollback (if a deploy breaks the site):**

```bash
# <host> is the target's host from TARGETS (e.g. sandybrown-nightingale-600381.hostingersite.com)
ssh hd 'WP=domains/<host>/public_html/wp-content && \
  mv $WP/plugins/sgs-blocks $WP/plugins/.sgs-blocks.broken && \
  mv $WP/plugins/.sgs-blocks.bak $WP/plugins/sgs-blocks'
# then reset OPcache (below) — .sgs-blocks.bak is the copy from the PREVIOUS deploy (dot-prefixed so the Plugins screen never lists it)
```

OPcache reset (CLI and web are separate pools):

```bash
ssh -p 65002 u945238940@141.136.39.73 "echo '<?php opcache_reset(); echo \"ok\";' > ~/domains/<host>/public_html/op-reset-tmp.php" && \
  curl -s https://<host>/op-reset-tmp.php && \
  ssh -p 65002 u945238940@141.136.39.73 "rm ~/domains/<host>/public_html/op-reset-tmp.php"
```

### Single-file patch: do not

A bare `scp` of one file reaches a live site with no dirty check, no smoke test and no `.bak`. Use `build-deploy.py` (`--blocks-only` / `--theme-only` to narrow scope). Hand-placing a file is for emergency rollback only: back it up first (`ssh hd 'cp $WP/path/file $WP/path/file.bak'`), then confirm the site returns 200.

### Per-client theme snapshot deploy

`push-theme-snapshot.py` defaults `--target-domain` to the sandybrown canary, so **name the domain explicitly for any other site**:

```bash
# Canary (default domain)
python plugins/sgs-blocks/scripts/push-theme-snapshot.py --client mamas-munches --target u945238940@141.136.39.73

# Indus test site
python plugins/sgs-blocks/scripts/push-theme-snapshot.py --client indus-foods --target u945238940@141.136.39.73 \
  --target-domain lavender-dinosaur-183533.hostingersite.com

# Mama's Munches redesign test site
python plugins/sgs-blocks/scripts/push-theme-snapshot.py --client mamas-munches-redesign --target u945238940@141.136.39.73 \
  --target-domain mamasmunches.com

# Eye Care clone target
python plugins/sgs-blocks/scripts/push-theme-snapshot.py --client eye-care-ward-end --target u945238940@141.136.39.73 \
  --target-domain mintcream-lyrebird-224487.hostingersite.com

# --no-push (alias --dry-run) prints the diff without pushing
```

**Commit the snapshot you push.** The next theme deploy re-ships the target's **committed** snapshot. If you push an uncommitted one, that deploy aborts (`theme-json-guard`) rather than silently reverting it.

### Container roster — container-wrapping blocks

`plugins/sgs-blocks/scripts/sync-container-wrapping-blocks.py` detects which blocks wrap children via InnerBlocks (the "wraps children" model, a validated structural signal) and, with `--apply`, writes `wraps_block` + `container_kind` for those blocks into `scripts/data/block-composition.json` (the one source of those columns) and then seeds `block_composition` from it, so the next reseed keeps them. A dry run prints the roster and `[VALIDATION PASS]`/`[VALIDATION FAIL]`.

```bash
python plugins/sgs-blocks/scripts/sync-container-wrapping-blocks.py
# --apply to write detected wraps_block + container_kind values into scripts/data/block-composition.json and seed block_composition from it
```

**Roster size is DB-authoritative — query `/sgs-db`, do not cache a count.** Re-run via `/sgs-update` Stage (auto) or manually whenever block.json `supports.sgs.containerKind` changes.

### Running the deploy from PowerShell

`build-deploy.py` is cross-platform and builds, gates, verifies and purges itself; run it from the project root. Node/npm must run via PowerShell on this machine (the nvm shim is broken in Git Bash): `cd plugins/sgs-blocks ; npm run build`.

### What NOT to deploy

`node_modules/`, `src/`, `package*.json` and `.gitignore` are not needed on the server; `theme/sgs-theme/styles/*.json` stays empty (client snapshots live at `sites/<client>/theme-snapshot.json`).

### Going live on a client domain

The pass criteria are `.claude/specs/go-live-checklist.md`; this is how to do the search, analytics and running steps (its Section 7). Run every write on the live domain as an administrator script over SSH, dry run first, after a database backup.

1. **Back up.** `bash scripts/local-wp/backup-remote-db.sh <target> <label>` writes a verified dump to `~/backups/db/` on the server. It keeps the newest 12 unlabelled dumps per host and never prunes a labelled one, so label the dump you must keep.
2. **Slim SEO.** Install and activate it, then set its features and each main page's description with a script shaped like `sites/mamas-munches-redesign/build/seo/slim-live.php` (copy it into the client's folder and rewrite the descriptions): `ssh hd "cd <site path> && wp --user=1 eval-file - dry" < slim-live.php`, read the output, then run it without `dry`. It turns on only meta title, meta description, meta robots, Open Graph, Twitter cards, canonical URL, rel links and image alt; schema, sitemaps, breadcrumbs, redirection and feed stay off because the framework prints those itself (`a9c651ad9` taught the framework to recognise Slim SEO). Write descriptions without prices, pack sizes or dates: the client changes those.
3. **Flush the rewrite rules.** `wp rewrite flush`, then `curl -sI https://<domain>/wp-sitemap.xml` must answer 200. Activating Slim SEO without this left the core sitemap 404 for an hour.
4. **Search Console.** Add a domain property (a DNS TXT record), submit `/wp-sitemap.xml`, and run URL Inspection's live test on the home page and a product page. This is the only trustworthy crawler check on Hostinger: a request that claims to be Googlebot or Bingbot from an ordinary connection gets 403, and GPTBot gets 429, while the real crawlers get in.
5. **Redirects.** Install the Redirection plugin and add one 301 per address of the previous site; check each with `curl -sI`.
6. **Site Kit.** Install it as the client's dashboard and connect Search Console and Analytics. Where Tag Manager already carries the Analytics tag, switch off Site Kit's "Place Google Analytics code", or Analytics counts every page twice.
7. **Payment plugin updates.** Hostinger's hPanel auto-updates plugins on its own schedule, separately from WordPress's per-plugin setting (it updated the Stripe plugin and Tag Manager on Mama's Munches' launch day). Auto-updates stay on for every plugin, payment plugins included (Bean, 2026-11-19: a manual update would be forgotten). Record the gateway plugin's version at launch, and after any gateway update check basket, checkout and the card form.
8. **Return and shipping facts.** In Settings > SGS shop policies (`includes/class-shop-policy-settings.php`) set the returns policy, country and, for a finite window, the days (option `sgs_configurator_returns`), tick "Publish the delivery methods and prices set in WooCommerce" (`sgs_shipping_from_woocommerce`; check the preview list against the client's Terms page: it lists the prices for a product with no shipping class, then each shipping class whose prices differ, and a product in such a class is published with that class's own prices, so no extra setting is needed) and fill the preparation and delivery days (`sgs_shipping_delivery_time`) from the Terms page; show Bean two plain-English lines to confirm with the client before saving. `sgs_configurator_shipping` (shape in `includes/class-product-offer-policy.php::Product_Offer_Policy`) stays as a WP-CLI override that wins over WooCommerce's settings. A product with no approved WooCommerce reviews prints no rating; a third-party rating is never used.
9. **Site icon.** Set one in Settings > General, and check the home page prints a `rel="icon"` link (on Hostinger `/favicon.ico` can stay a static 404 whatever WordPress holds).
10. **Merchant Center.** Verify and claim the domain in Google Merchant Center and turn free listings on, with the same return and shipping facts as step 8; then run Google's Rich Results Test on one product address.
11. **Cloudflare and HTTPS.** Where the domain runs through Cloudflare, keep Bot Fight Mode and "Block AI bots" off (they refuse real crawlers too), and turn HSTS on (six months, no preload).

---

## Local WordPress mirrors (WSL)

`http://localhost:8081` (Eye Care, a copy of `eye-care-clone-test`), `http://localhost:8082` (Sandybrown), `http://localhost:8083` (Indus, of `indus-test`, the only place Indus clones are built), `http://localhost:8084` (Mama's, of `mamas-test`), `http://localhost:8085` (Small Giants Studio, of `sgs-test`) and `http://localhost:8086` (MIC, of `mic-test`) are WSL copies of six Hostinger sites (database and `wp-content`, WordPress 7.1.x), for browser-heavy runs Hostinger's edge would challenge. Browser-heavy route runs (Solve, the walker, render checks) go on a mirror, never on a Hostinger test site (a browser-heavy run on indus-test once lost 18 blocks to host overload). A client's surfaces are also built and walked on its mirror and copied to the test site with `scripts/computed-route/content-sync.mjs` (Spec 48 FR-48-55 Status): Hostinger's edge answers 403 to every request from this PC for about 20 minutes after a burst of editor loads. The route targets them as `local-eye-care` / `local-sandybrown` / `local-indus` / `local-mamas` / `local-sgs` / `local-mic` (a mirror shares its test site's IDs and records through `mirrorOf` in `scripts/computed-route/calibration-targets.json`); one run opens one browser and logs in once (`scripts/lib/wp-session.js`). Start, sync and safety details: `scripts/local-wp/README.md`. Before measuring, refresh a mirror from its test site (`bash scripts/local-wp/refresh-from-remote.sh local-eye-care eye-care-clone-test`, from Git Bash; `local-eye-care` mirrors `eye-care-clone-test`, the Eye Care re-clone site; a refresh copies the test site's users, so then set the mirror's login with `node scripts/local-wp/reset-login.mjs local-<client>` before building; a hand-run `wp user update --user_pass` with the env file's quoted password keeps the quotes) and sync the build (`scripts/local-wp/sync-build.sh`, which also installs the theme.json a deploy ships to that test site, the client snapshot, so paint measured on the mirror carries the snapshot's paint key; build first, because the sync ships `plugins/sgs-blocks/build/` as it is, and a stale build fatals every mirror page; `sync-build.sh` copies from the checkout that holds the script, so a worktree's own copy syncs that worktree's build, and the main checkout's build must first be refreshed from the deploy cache, see `scripts/local-wp/README.md`). Solve runs on a mirror with `solve.mjs --site local-eye-care` (about 40 seconds a walk, no edge challenge); run page surfaces one at a time, because parallel block-editor builds on the mirror time out. A clone is built on the mirror and copied to its test site with `bash scripts/local-wp/push-to-remote.sh <local-site> <remote-target> [--dry-run]` (the reverse of `refresh-from-remote.sh`: it backs up the test site's database on the server, imports the mirror's database and uploads so post, menu and media ids carry over, rewrites the URLs and verifies `siteurl`; only a site of kind `test` in `deploy_common.py::TARGETS` is accepted, so the canary and the reference sites `eye-care-test` and `indus-test` are refused; a user only the mirror has is locked with a random password and no application passwords, every login session is cleared, and uploads are unpacked and checked in a temporary folder on the server before an additive copy; see `scripts/local-wp/README.md`). After the site run, `node scripts/computed-route/site-check.mjs <client> --site <mirror>` checks that the clone works, which the walker cannot see: page loads, header and draft-file links, mega menus, the drawer at 375 and 768, modals and choice flows, form submissions, scripted flows, WooCommerce pages and coming-soon mode (Spec 48 FR-48-48).

**Disk and runs (Bean, 2026-11-01: nothing the cloning route writes goes to C:).** The WSL disk holding the mirrors is `A:\wsl\Ubuntu\ext4.vhdx` on the NVMe drive (moved with `wsl --manage Ubuntu --move`, 82 s for its 35 GB, 2026-12-24): warm page loads take 0.3 to 0.4 s. The scratch folder is `A:\sgs-tmp`; `E:\sgs-tmp` is a link to it, so old paths keep working. Start Node scripts from the `A:` path: through the link a script's own address and the address it was started by differ, and a "was I run directly?" check then answers no. Never put it on a hard drive: on B: (a hard drive) a cold load took 30 to 60 s. Run intake, Fill and site runs with `TMP` and `TEMP` set to a folder under `A:\sgs-tmp` (lock files, browser profiles and run logs go there; never B:, a slow hard drive, Bean 2026-11-01). The route's cache folder (calibration's slot maps, default paints and locks are retired; build trees and the logged-in browser profiles stay) lives at `A:\sgs-route-cache`: the route reads it as `scripts/computed-route/cache`, a gitignored directory junction to that folder (`mklink /J`, 2026-11-02; the route as rewound to 2026-10-28 has no cache-path setting of its own, so the junction is what keeps it off C:). Never link or junction the folder: a forced worktree removal deletes through links.

**Heavy jobs (sessions share one machine, 32 logical cores and 62 GB; Bean, 2026-12-09: push it to its limit).** A heavy job (an offline Fill or sweep, a whole-surface propose, a browser or Playwright run, a render check, the census, a plugin build, a multi-block record check) starts at once and runs beside any other: there is no queue, no slot, no wait for another session's build or run and no memory check before a start. Inside a run the number of workers follows the machine (`lib/worker-pool.mjs`): a site run starts three and doubles them while the processor has room (under 95% busy, 2 GB of memory free), up to every logical processor (32 on this PC); a sweep or look build takes up to 32. `--jobs N` and `SGS_LOOK_JOBS` set an exact number. `setting-record/check.py` over more than one block checks a quarter of the cores' worth of blocks at once and gives each the rest of the cores as render workers, so every core has a render; `SGS_SETTING_RECORD_JOBS` and `SGS_SETTING_RECORD_WORKERS` set the two. Python tools take their default count from `plugins/sgs-blocks/scripts/lib/machine_cores.py` (`run-gates.py`, `run-motion-gates.py` and `run-php-suite-shard.py --each-alone` one per logical CPU, `render-check.py` and `site_look.py` a share of them). One build at a time on a site stays a lock (`lib/build-turn.mjs`, through `lib/process-lock.mjs`), because two saves at once can lose a step of the plugin's shared stylesheet counter. Stop a process only by its own id (note the PID when you start it): `.claude/hooks/process-kill-guard.py`, run by `commit-gates.py` on every Bash and PowerShell command, refuses a stop by name or command line (a clean-up on 9 December stopped every site run's draft server that way). Route tools refuse to start with the system temp folder on C: (`lib/temp-guard.mjs`): set `TEMP` and `TMP` to a folder under `E:\sgs-tmp` first (on 2026-11-24 parallel workers' tests and browsers filled C: through the system temp and crashed the PC).

**Route tests on GitHub Actions.** The whole route suite runs on GitHub's machines, beside anything you run locally: push the branch to origin, then `node scripts/computed-route/tools/ci-route-tests.mjs <branch>` finds or starts the `route-tests` run for the branch's head commit, waits, downloads the shards' output to `E:/sgs-tmp/ci-runs/<run id>` and prints pass or fail per file (the workflow is `.github/workflows/route-tests.yml`; details in `scripts/computed-route/README.md` "Tests on GitHub Actions"). The repo is public, so the run uses no secrets, only the read-only `GITHUB_TOKEN`, no repository variables and no network access to any site; nothing from `.claude/secrets` is in the checkout. The framework database is rebuilt in CI from repo code. Use it for the whole-suite proof.

**Route tests in a fresh worktree.** Run `npm ci` in `scripts/computed-route` and in `plugins/sgs-blocks` (`--ignore-scripts` is enough): `scripts/wp-build-page.js` and the parity walker load Playwright from the plugin's `node_modules`, so without it 4 tests fail with `Cannot find module 'playwright'`. The setting-record Python tests (`plugins/sgs-blocks/scripts/setting-record/tests`), run with `TEMP` outside the checkout, also need `SGS_NODE_PATH` set to a checkout's `plugins/sgs-blocks/node_modules`, or one Sass test and `check.py --self-test` fail. The suite needs no `scripts/computed-route/cache` folder (it reads checked-in records). Run it with `node tools/run-tests.mjs [test files]` from `scripts/computed-route` (also `npm test` there): it sets `SGS_NO_SITE=1`, the kill switch at the site-contact layer (`scripts/lib/no-site.js`, `scripts/computed-route/lib/site-contact.mjs`), so no test or mutation run can log in to, run wp-cli on or build on a site. A test never spawns a route command: a guard is tested by calling its function (on 2026-11-19 a mutation run that deleted a guard let a spawned command write to `eye-care-test`). The gitignored `sites/<client>/build/intake/facts.json`, `intake/inventories/` and `intake/replay/` must be copied in too: a site run stops without them, and a skeleton proposal made without them has no fact record and says so only in a log line ("readers use no fact record"). The three draft servers the route reads (Mama's on port 5390, Indus 5392, Eye Care 5393) each run `python -m http.server <port> --bind 127.0.0.1` from the main checkout's `sites/<client>/handoff`; a machine restart stops all three, so start them again before an inventory, intake or fill run. Run the suite WITHOUT `SGS_SECRETS_ROOT` in the environment: with it `tests/media-upload.test.mjs` (18 tests) and `tests/site-build-shop.test.mjs` fail, because they expect their own fixture secrets root (route commands still need it). Launch a long route command (a site run, a render check) through the Bash tool's `run_in_background`, never detached with a trailing `&` inside a tool call: the process dies when the call ends and nothing says so (a helper's run died three minutes in on 2026-11-19 and the helper waited an hour).

**Clone-and-draft pairs for eye checks.** `bash scripts/local-wp/compare-sites.sh start` (also `status`, `stop`) serves each client's draft on its own port inside WSL (Mama's 5390, Eye Care 5391, Indus 5392) beside its clone's scratch copy (`local-mediatest-rc-mm` 8131, `local-mediatest-rc-ec` 8133, `local-mediatest-rc-in` 8132) and writes a landing page, `http://localhost:5399/` (`E:\sgs-tmp\compare-sites`), that links every page of every pair. The pairs, ports and pages are `sites/compare-pairs.json` (add a pair there, never in the script). WSL never idles out (`.wslconfig`), so the servers outlive the Claude Code session that started them; after a PC restart run `start` once. Run it from Git Bash; do not `wsl --shutdown`.

**Cloning onto a scratch copy (the safe way to try a clone).** Make the copy (`scratch-mirror.sh create`, above, run from a worktree under `E:\sgs-tmp`: a scratch run refuses to start in the main checkout). It also gives the copy its own application password and registers it with `node scripts/computed-route/tools/scratch-target.mjs add local-mediatest-<name> --source <mirror> --url http://localhost:<port>`, which records it in that worktree's gitignored `scripts/computed-route/calibration-targets.local.json`. To prove the foundation from blank, `scratch-mirror.sh strip local-mediatest-<name>` takes the copy back to no header, footer, drawers, snapshot, menus, fonts or business details (it refuses any other site), and `scratch-mirror.sh reset-shop-pages local-mediatest-<name>` puts its basket, checkout and account pages back to WooCommerce's default content (same refusal). A copy made from a mirror that an earlier site build ran on needs both before its foundation, or `site-build` stops on content edited since that build (seen 2026-12-01: a drawer and the shop templates). Neither command clears the site build's `_sgs_site_build_content` record on other pages, so where `site-build` still stops, delete that post meta by hand and rename the foundation's state file so its steps run again. Two commands then do the work with no hand step (Spec 48 FR-48-113). `node scripts/computed-route/build-foundation.mjs <client> --site local-mediatest-<name>` builds the site's foundation: preflight, handoff check, intake, review, tokens, plugin build and sync, Site Info, media, the draft's product catalogue, site build, manifest, the site looks built offline from the snapshot, then the header, footer and nav drawer; it prints one line per step, skips a step whose result is current (so rerun it after a failure) and with `--plan` prints what it would do and runs nothing. `node scripts/computed-route/clone-surface.mjs <client> --surface <key,...> --site local-mediatest-<name>` clones surfaces through every stage and passes only when each ran. The lower-level command is `node scripts/computed-route/site-run.mjs <client> --site local-mediatest-<name> --only <surface,...> --no-copies`, which runs those surfaces reading and writing only that copy (set `SGS_SECRETS_ROOT` to the main checkout, since a worktree has no `.claude/secrets/`). `--no-copies` adds no template copy to an `--only` run; `--strict` exits non-zero when any stage did not run or a block choice has a problem (without it a problem is reported and the page goes on). A site marked `protected` in `calibration-targets.json` (`eye-care-test`, `indus-test`, `mamas-test`) refuses every writing run. A run stops, naming the blocks and why each has no look, when a block in the surface's tree has no default look for the client (`scripts/computed-route/lib/paint-gate.mjs::assertPaints`; the look is built by `plugins/sgs-blocks/scripts/site-look/site_look.py`).

**Setting record and site looks (Spec 48 FR-48-93).** A block's setting record is compared with its code by the build gate (`check.py --changed --no-proof`); the full proof (`python plugins/sgs-blocks/scripts/setting-record/check.py --changed --restamp`) runs by hand before a clone when the clone's preflight warns the records are out of date, never in a deploy, and a client's site looks are rebuilt by `site_look.py` only for the blocks whose key moved (the foundation command's `looks` step runs it with `--all`); neither opens a browser.

⚠️ **`curl http://localhost:8081/` times out even when the site is fine.** The WSL port proxy binds 8081, 8082 and 8083 on **IPv6 loopback only** (`netstat -ano` shows `[::1]:8081`), and curl resolves `localhost` to IPv4 first. `curl -6 localhost:8081` returns 200, and Chrome and Playwright try IPv6 anyway, so browser-driven runs are unaffected. SearXNG's `:8888` is bound on IPv4, which is why that one answers plain curl — same machine, same proxy, different address family. **Check reachability with `curl -6` or a real browser.**

⚠️ **Do not run `wsl --shutdown` to "fix" the mirrors, and do not assume they are stopped.** SearXNG runs in that same WSL instance on port 8888 and `search.py` and the `/search` skill depend on it. Before believing they are down, check `systemctl is-active apache2 mariadb` and `ss -ltnp` inside WSL: the services can be running and listening while plain curl reports the ports unreachable, so the "start after a reboot" command would report success and change nothing.

---

## WP-CLI

The `wp sgs` namespace is the developer and pipeline command surface for SGS sites: Site Info, template-part seeding and reset, conditional header/footer rules, migrations, the CPT-backed header / footer / drawer lifecycle (`wp sgs header|footer|drawer set-active | clear-active | list | seed-starter`), `wp sgs audit-colour-tokens` and `wp sgs media measure-tone` (photo brightness for section tone). It runs on the server over SSH (`ssh hd`), and write commands need `--user=<id>`. Full reference: `.claude/wp-sgs-cli.md`.

---

## Environment and tools

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | v24.16.0 | Build tooling only — not on the server |
| @wordpress/scripts | 30.x | Handles webpack, eslint, format |
| typescript | 5.4.5 (pinned in `plugins/sgs-blocks/package.json`) | `@typescript-eslint` 6.21 loads only against TypeScript 5.4; an unpinned install resolves 7.x and every `npx eslint` fails at plugin load |
| WordPress | 7.1 | Block theme, no classic editor |
| PHP | 8.0+ | |
| Shell | PowerShell (dev) / Bash (SSH) | Use `;` not `&&` to chain PowerShell commands |
| Playwright | v1.58.2 | Globally installed on dev machine, Chromium ready |

### Linting and formatting

```powershell
cd plugins/sgs-blocks

# Lint JavaScript
npm run lint:js

# Lint CSS
npm run lint:css

# Auto-format
npm run format

# PHP lint (WordPress Coding Standards, through the repo ruleset phpcs.xml that the editor and the
# post-edit lint hook also use)
phpcs --standard=phpcs.xml plugins/sgs-blocks/includes/

# Naming conventions
python scripts/lint-naming-conventions.py
```

### PHP IDE stubs

Project uses `php-stubs/wordpress-stubs` v7.1.0 and `php-stubs/woocommerce-stubs` v11.1.2 (versions in `composer.lock`) for Intelephense IDE support. Installed to `vendor/` (gitignored). `composer.json` + `composer.lock` are committed.

```powershell
composer install  # installs stubs to vendor/ (dev-only, never deploy vendor/)
```

### Git workflow

See root `CLAUDE.md` "Git". Deployment is `python plugins/sgs-blocks/scripts/build-deploy.py` (see Deployment process); it is the only sanctioned path for every target.

### Site email: FluentSMTP over the client's own mailbox

Every email a site sends goes through `wp_mail()`, and FluentSMTP (free) routes `wp_mail()` over the client's mailbox by SMTP. Set a site up, or re-check it, with:

```bash
python plugins/sgs-blocks/scripts/provision-site-mail.py --target <target> --smtp-user <mailbox> --secret-key <KEY> \
    [--from-email <address>] [--from-name <name>] [--alert-email <address>] [--test-to <address>]
python plugins/sgs-blocks/scripts/provision-site-mail.py --target <target> --check   # exit 1 when unconfigured
```

It installs FluentSMTP, writes `FLUENTMAIL_SMTP_USERNAME` / `FLUENTMAIL_SMTP_PASSWORD` into `wp-config.php` (the password goes over SSH stdin; the connection's `key_store` is `wp_config`, so the database holds no password), saves the connection through FluentSMTP's own `Settings::store()` (`smtp.hostinger.com:465`, `ssl`, forced From), turns email logging on, and leaves FluentSMTP's daily sending digest (sent and failed counts; its only email alert) off unless `--digest` is given (Bean, 2026-11-23: it is off on every site). The From address, name and (with `--digest`) digest recipient default to the Site Info email and the site title; override all three on a test site that holds a real client's details. A mailbox alias cannot sign in: log in as the mailbox and send From the alias. The secrets file defaults to `.claude/secrets/ai-agent-credentials-and-info/email.env`; when a key is defined twice, the last definition wins.

mamas-test (the live Mama's Munches shop): From and login `zainab@mamasmunches.com`, password key `SMTP_PASS_MAMAS` in `.claude/secrets/ai-agent-credentials-and-info/email.env` (pass it with `--secret-file`), digest off, test redirect off.

sandybrown and eye-care-test: From `admin@smallgiantsstudio.co.uk` (alias; eye-care-test's From name is "Eye Care Birmingham"), login `ibraheem@smallgiantsstudio.co.uk`, key `SMTP_PASS_SGS`, digest off. eye-care-test sent nothing through PHP mail until 2026-11-12 (its Hostinger temporary domain has no SPF, DKIM or DMARC and its parent publishes `v=spf1 -all`), so provision FluentSMTP on every new test site; at Eye Care's launch switch it to Eye Care's own mailbox. From a worktree the default secrets file is absent: pass `--secret-file <main checkout>/.claude/secrets/ai-agent-credentials-and-info/email.env`. Sent mail is listed in WP Admin > Settings > FluentSMTP > Email Logs (table `{prefix}fsmpt_email_logs`).

The clone targets `eye-care-clone-test`, `sgs-test` and `mic-test` use the same login, key and From address with the test redirect on (`--redirect-all-to ibraheem@smallgiantsstudio.co.uk`), so a clone's form or shop email reaches Bean and never a client. `mic-test` switches to MIC's own mailbox when MIC has one, and `sgs-test` keeps the Small Giants Studio mailbox at launch.


Two per-site email settings are off or empty until a site sets them. WooCommerce > Settings > Emails > "Use the site's styles in emails" (`sgs_email_site_styles`, `yes` or `no`, default `no`) puts the site's fonts, button, colours and lines in every email; a site can refine them under `settings.custom.email` in `theme-snapshot.json` (Spec 04 FR-4-16). Each customer email's own settings screen has an "Introduction" box (`sgs_introduction`) that replaces its opening sentences (FR-4-17). Preview either in WooCommerce > Settings > Emails > the email's Preview.

### N8N: optional automation events, never the email path

Emails go through `wp_mail()` and FluentSMTP (§Site email above). A site that sets `sgs_n8n_webhook_url` also POSTs events there for automations (CRM rows, Slack): form submissions (`Form_Processor::send_webhook`), `sgs_wishlist_alert` and `sgs_back_in_stock` (`Sgs_Webhook::send`). The URL's path is a secret; read it with `wp option get sgs_n8n_webhook_url`, never commit it.

The workflow "SGS site events" (id `AJzRBARFn8AqQlkg`, `https://n8n.smallgiantsstudio.cloud`) is an **inactive backup**, because the shop alerts go out as WooCommerce emails and none must go out twice. It emails the two shop events over the `Hostinger SMTP - admin@ibraheemmustafa.com` credential for sites listed in `SITES` in `plugins/sgs-blocks/scripts/n8n/site-events-build-emails.js`. To use it again, activate it (`POST /api/v1/workflows/AJzRBARFn8AqQlkg/activate`) and switch the matching WooCommerce emails off so shoppers are not emailed twice. The repo code stays pushable:

```bash
python plugins/sgs-blocks/scripts/n8n/push-site-events.py           # push the repo code to the live node
python plugins/sgs-blocks/scripts/n8n/push-site-events.py --check   # exit 1 if the live code has drifted
```

The API key is `N8N_API_KEY` in `.claude/secrets/ai-agent-credentials-and-info/api-keys.env`. Check what the engine really holds (`GET /api/v1/workflows`, `/executions?workflowId=…`) rather than trusting this section.

### SGS DB queries (quick reference)

```bash
python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py stats          # Framework health
python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py block sgs/hero  # Block details
python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py match "pricing" # Find best block
python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py context indus-foods # Load client
```

### DB schema notes

Row counts drift — query `/sgs-db` (or the column meanings above) rather than trusting a number in prose.

- **`blocks.tier`** — TEXT column, CHECK constraint `IN ('block', 'class-section', 'pattern')`. Populated by `/sgs-update` Stage 1 from each block's `supports.sgs.is_section_root` flag in `block.json`. Operator-set per block, not algorithmically inferred.
- **`block_composition`** — the container roster has `wraps_block` + `container_kind` populated (values `section|layout|content`).
- **`slots`** — composite PK on `(slot_name, scope)`; element-scope and section-scope rows. Role is derived from `property_suffixes`, not stored on the slot row.
- **`roles`** — the base roles. `INSERT OR REPLACE` from `_ROLE_CLASSIFICATION_MAP`.
- **`html_tag_to_core_block`** — seeded by `dbschema/seed_reference_data.py` from `plugins/sgs-blocks/scripts/data/atomic-tag-map.json`; the source of the atomic-tag map (no hardcoded dict).

### canonical_slot assignment

`plugins/sgs-blocks/scripts/behavioural-analyser/assign-canonical.py` reads the `slots` + `roles` schema and backfills `canonical_slot`, `role` and `derived_selector`. Re-run it after every slot-vocabulary addition **through Stage 1**, from a clean detached-HEAD worktree, never on its own:

```bash
python plugins/sgs-blocks/scripts/sgs-update-v2.py --stage 1
```

Stage 1 runs it as a tail step and then applies `scripts/attr-classification-overrides.json` (sub-step C) as the final writer. Run alone after a reseed, it overwrites those corrections. A timeout (900s cap) or a non-zero exit stops the reseed with exit 1 (`sgs-update-v2.py::_run_canonical_assignment`): it seeds `boolean-visibility`, so a run that skips it would leave boolean attrs on fallback roles while looking successful.

- **It writes the one physical `sgs-framework.db`.** The framework DB has one path (`lib/framework_db.py::framework_db_path`), so a single write reaches it.
- **It is the deterministic mechanism for content-area `canonical_slot` tagging.** `plugins/sgs-blocks/scripts/behavioural-analyser/assign-canonical.py` runs automatically as `/sgs-update` Stage 1; with the `content` element-slot row and the `Width`/`Padding`→`layout` `property_suffixes` rows in place, it tags the content-area attrs (`contentWidth`/`contentPadding*`/`contentMaxWidth*`) `content`/`layout` deterministically — no manual seed step.

---

## Generated catalogues

Generated files live in `.claude/catalogues/`; grep them BEFORE building or hand-doing anything.

- `.claude/catalogues/tooling.md`: every gate, audit and codemod, and the script directories (`generate-tooling-catalogue.py`).
- `.claude/catalogues/helpers.md`: PHP helper functions and JS editor components/atoms (`generate-helper-catalogue.py`).
- Database counts: query live with `/sgs-db`; the column meanings are under "sgs-framework.db" above.

---

## Known Gotchas

| Gotcha | Detail |
|--------|--------|
| **SCP `-r` creates nested directories** | `scp -r theme/sgs-theme remote:path/sgs-theme` creates `sgs-theme/sgs-theme/`. One of several reasons never to hand-roll a deploy — use `build-deploy.py`. |
| **Hostinger caches CSS aggressively** | A theme stylesheet's URL version is the file's modified time (`theme/sgs-theme/functions.php::asset_version`), so editing and deploying a theme CSS file busts the cache on its own and no `style.css` `Version:` bump is needed; the deploy also purges the LiteSpeed page cache. `style.css` `Version:` is the fallback version, not a cache lever. |
| **Page cache (LiteSpeed Cache plugin)** | Runs on sandybrown and mamas-test with page caching only: every CSS, JS, HTML, image and lazy-load optimisation stays off, because SGS owns delivery (Spec 32 FR-32-32) and image loading (Spec 49). Public and front-page cache lifetime is 36,000 s (10 hours), under WordPress's 12-hour minimum nonce life, because the sign-in page's WooCommerce login and register nonces sit in cached HTML. It caches basket, checkout and account pages for no one, and a visitor with items in the basket gets a fresh page (checked 2026-11-19 with `E:\sgs-tmp\cc-plan\probe\cache-basket.mjs`). SGS purges it on every CSS epoch bump (`class-sgs-css-registry.php::sgs_css_bump_epoch`). Hostinger's panel server cache stays off: its docs promise no shop-page exclusions. Rollback: deactivate the plugin. |
| **Static-asset cache rule (live Mama's only)** | `mamasmunches.com` runs through its own Cloudflare zone (not Hostinger's CDN, which hPanel shows off for that domain; purge with the zone's API token in `.claude/secrets/ai-agent-credentials-and-info/credentials.yaml`, `cloudflare.api_token`). The block `# BEGIN SGS long cache for static assets` in that site's root `.htaccess` lives only on the server, not in git: versioned CSS and JS get one year, images and fonts under `wp-content` and `wp-includes` 30 days, and any reply with status 400 or above gets `Cache-Control: no-store`. That last line is required: LiteSpeed's `Header set ... env=` also stamps error replies, and Cloudflare then kept occasional origin 403s on four images for 30 days each (found 2026-12-14; the trigger of those 403s is unknown, no request shape reproduced it). LiteSpeed ignores a combined `expr=reqenv(...) && %{REQUEST_STATUS} ...` condition, so the no-store line is separate. Backup of the file before that line: `domains/mamasmunches.com/.htaccess.bak-2026-12-14-cache-errors`. Copy the block, with the no-store line, to any other site that gets a long cache rule. |
| **`--webpack-copy-php` flag** | Build script copies `render.php` to `build/` automatically. Dynamic blocks won't render without this. |
| **`--experimental-modules` flag** | Required in build/start scripts for `viewScriptModule` in block.json. |
| **`curl` the canary with `-L`** | Pages 301-redirect; without `-L` the body is empty and a block that rendered looks as if it did not. |
| **Deprecations NOT used** | The plugin carries no `deprecated.js` and block version bumps are forbidden pre-production. On a schema change, rebuild / re-clone the content, or use the Site Editor's "Attempt Block Recovery". Do NOT author a deprecation. |
| **SSH remote variable expansion** | Use single quotes for outer string when running `ssh hd '...'` so `$WP` expands on server. Double quotes expand locally. |
| **Never delete the live directory before the new copy is in place** | `rm -rf $WP/plugins/sgs-blocks` before the extract succeeds leaves the site with no plugin if anything fails in between. `build-deploy.py` rotates the previous copy to `<dir>.bak` and moves the new one in. Never hand-roll this. |
| **Tar `--exclude='src'` breaks vendor** | Too broad — strips `vendor/*/src/` subdirectories. `build-deploy.py` already carries the correct excludes. |
| **WP-CLI inline PHP escaping** | `wp eval '...'` breaks on shell special chars. Reliable fallback: write to `/tmp/script.php` with `cat << 'PHPEOF'`, scp to server, `wp eval-file ~/script.php`, then `rm`. |
| **WP-CLI reads standard input** | `wp option patch` inside `ssh host bash -s < script` swallows the rest of the script: use `wp eval-file`, or add `</dev/null`. |
| **`parse_blocks()` is shallow** | Only returns top-level blocks. Finding nested blocks requires a recursive function walking `$b['innerBlocks']`. |
| **Hostinger error logs** | Live at `~/.logs/error_log_<domain>`, not `wp-content/debug.log` (often stale). |
| **WP_DEBUG_DISPLAY contamination** | `WP_DEBUG_DISPLAY=true` injects PHP Notice banners that shift every section vertically, inflating pixel-diff 15-40pts. Set false on staging. |

PLANTED
