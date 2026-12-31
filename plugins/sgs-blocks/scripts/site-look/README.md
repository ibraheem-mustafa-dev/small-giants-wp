# site-look: what each SGS block looks like by default on one site

The cloning route needs two things about a block: where each of its settings paints, and what the block looks like by default on the client's site. The first is the setting record (`../setting-record/`, in the framework database). The second is the site look, built here offline from the block's code and the site's theme snapshot. It gives the route each block's default paint with no site and no browser; calibration's browser measurement of it is retired (setting-record plan, Task 4; Bean 2026-11-23).

## Use

```
python site_look.py --snapshot sites/<client>/theme-snapshot.json --site <site> --out DIR --blocks sgs/button,sgs/cart [--woocommerce]
python site_look.py --snapshot ... --site <site> --out DIR --all [--jobs N]     N blocks at once; default a quarter of the logical CPUs, at least 2
python site_look.py ... --check-parts      the completeness check: every part of the block's own that the record places is drawn by a render, or listed in unreachable-parts.json
python -m pytest tests                     each mechanism has a test that fails with SITE_LOOK_MUTATE=<mechanism>
```

`--defaults-at 767,768` prints `{block: elements}` of each block's default look read at those screen widths and writes no look (`--out` and `--site` are not needed). Fill asks it for a width the look does not keep, just below a step of the draft's (`scripts/computed-route/lib/fill-below-step.mjs`).

## When a look is built again

A look is built again only when something it can depend on changes. Most of that is known before a build and hashed into the look's key (`site_look.py::look_key`, `look_inputs.py`):

| What the key holds | So this edit builds again |
|---|---|
| The folders of the blocks the look draws (`look_inputs.py::blocks_drawn`): its own, the children, parents and paint states of its fixture, and `sgs/container`, the section every block without fixture parents is drawn in. Scripts and notes are left out, as no render reads them | a block's `render.php` or `block.json`: that block's look and every look that draws it |
| The stylesheets the builder loads (`sheet_sources`): those of the blocks drawn and of the blocks its children belong in (block.json `parent`, `ancestor`). A block that is not on the page loads no stylesheet there, whatever classes its rules name | a block's `style.css`: the same looks, and those whose children belong in that block |
| What every render shares (`shared_hash`): `includes/`, `src/shared`, `src/blocks/extensions`, `assets/`, `schemas/`, `templates/`, the offline runner, every file that registers a `render_block` filter, which blocks exist, and the stylesheets of `src/shared` and `assets/css` | a shared include or stylesheet: every look |
| The theme's stylesheets, `theme.json` and `functions.php`, and the client's snapshot | every look (the snapshot: that client's) |
| The block's fixture entry and stand-in files, the entries of its setting record (not its stamp) and, for a WooCommerce block, its captured stylesheet (`host-css/<block>.css`) | that block's look |
| The route's plan of renders (`plan_text`), under the client's snapshot and under the theme's own. It is all a look takes from the framework database and the route's code, so it stands in the key for both, and the look is built from the very text its key holds | a reseed or a route edit: the blocks whose plan it changes |
| The builder (`builder_hash`, `reach_hash`): its Python modules, found by reading their `import` statements and the `.py` names they load (`py_modules`), the build's stylesheet rewriters, the theme's overlay script, the PHP, Node and Sass versions, and the switches in force | every look |

The rest is known only from a build. A render can read a file in a block folder outside those above (a block type its PHP looks up, a block its content renders); the record renderer reports each with the md5 PHP took of it, the look keeps them as `outside`, and a kept look is taken only while each still has that content (`outside_current`). A failed render reports no file, so a look with one is taken only while no block folder changes.

Two guards keep a look from being wrongly taken as current: the build stops when it loads a stylesheet the key leaves out (`check_sheets`), and a look whose inputs changed while it was built is kept under no key and stays out of the store (`site_look.py::unchanged`). Switches: `look-scope`, `look-outside`, `mid-build`.

One process checks every block asked for (`still_due`), with all the plans read in one Node process, and only the looks that are due go to the workers. A cold look renders through the record's runner (renders cached under `SGS_SETTING_RECORD_CACHE`).

## A state setting's look

`settingFacts[*].look` holds what the block changes by itself in a setting's state: a value is kept only where a rule that tests the state paints it, on the element, on an element above it that it takes the value from or through a custom property (`site_look.py::StatePaint`; switch `state-paint`). Two values are no look of the block's and are left out: a border, outline or decoration colour that only follows the text colour, and letters made transparent to show a gradient clipped to them. A rule that prints the resting value again is kept, because the draft's resting value can differ from it; a value the element only carries (a link's weight, hovered or not) is not the block's change, and Fill would hold it off (`fill-state.mjs::holdDefaults`).

## The shared look store

| Setting | Effect |
|---|---|
| `SGS_LOOK_STORE` unset | looks are kept in and read from `E:/sgs-tmp/look-store/<site>/<block>.<key>.json`, shared by every checkout on the machine |
| `SGS_LOOK_STORE=<folder>` | the same, in that folder |
| `SGS_LOOK_STORE=` (empty) | no store: every look is built in the checkout, as before |

`kept_look` looks in the checkout's own file first (`current`), then in the store (`current (store)`: the file is copied to the checkout, no build); otherwise `write_block` builds and writes the store copy by a temp name and a rename, so two processes building one key at once leave one whole file. A store file that does not parse, names another block or key, or whose `outside` files have changed, is ignored and replaced. A look whose text names the checkout's folder (a PHP error message can) is not stored. A block's store files unused for 14 days are removed when its next look is stored. The route needs no change: `lib/setting-record.mjs::prepareLooks` and `siteLook` start the builder with the caller's environment, and `current (store)` counts as done.

## Facts every client shares

The value forms a setting takes (`settingFacts[*].forms`, 57% of a look's renders) and the content facts (`text`, `presence`, `link`) come out the same for every client, so `write_block` reads them once a code version and puts them in each client's look:

| Step | What happens |
|---|---|
| Shared reading | `shared_facts` reads them under the theme's own `theme.json` (`neutral_snapshot`: no client tokens, no custom CSS) and keeps them in `<out>/_shared/<block>[.woocommerce].json` and the store's `_shared/<block>.<key>.json`, keyed by `shared_key` (the look's key without the snapshot; the `--woocommerce` flag stays in it) |
| Client reading | `build_block(..., parts=CLIENT_PARTS, shared=...)` reads everything else (default paint, paint states, `discovered`, state looks, and the `slug` value form, whose marker is the client's own palette colour: `CLIENT_FORMS`) under the client's CSS and puts the shared facts in place (`with_forms`, `with_content`), in the order one whole reading gives |
| Read whole instead | the client's custom CSS has a rule whose required classes are all on a page the shared facts were read from (`custom_css_reaches`; a rule needing no class, or a palette `has-` class, counts as reaching), a render behind the shared facts failed, or `--per-client-facts` is given |

Proof: every block's look for Mama's, Indus and Eye Care, built with and without `--per-client-facts` at the same commit, is identical as canonical JSON (`tests/test_shared_facts.py` holds the assembly order, the key and the guard). Switches: `shared-facts` (read whole always), `shared-guard`, `shared-errors`.

A block with many settings reads many pages (a page is one render under one held state): `sgs/nav-bar-menu` has 873 marked renders (the lengths of the `discover`, `content`, `forms` and `states` lists printed by `node scripts/computed-route/tools/site-look-bridge.mjs plan sgs/nav-bar-menu sites/<client>/theme-snapshot.json`) and builds in about ten minutes warm and under 1 GB (`python site_look.py --snapshot sites/mamas-munches-redesign/theme-snapshot.json --site mamas-munches-redesign --out DIR --blocks sgs/nav-bar-menu --jobs 1 --woocommerce`, run time and the peak resident memory of the process tree sampled with psutil). The Reader (`site_look.py::Reader.page`) keeps the `PAGE_KEEP` most recently used pages and every reading, so memory does not grow with the page count. The route's `lib/setting-record.mjs::prepareLooks` builds a block again, alone with one worker, only when the builder's failure looks like running out of room (a killed worker, `MemoryError`, nothing printed for the block); any other failure is final, and a block that failed stays failed for the process, with the builder's own words as its reason.

Pages of one markup share their selections (`cascade.py::SelectMemo`, `::Cascade.memo`): a page is one render under one held state, and much of a page's build is selecting every rule against its markup: `cascade.py::select` tries only the elements a selector's classes, id, tag and combinators allow (`cascade.py::PageIndex`), and `::compiled_selector` parses each selector once. A held state (hover, focus, active, a condition) parses the same render again, so the cascade (the look builder and the record check alike) reuses an answer for a page whose markup serialises byte for byte the same (md5 of the serialisation), keeping `SELECT_KEEP` markups a block; only the selectors the held state changes are selected again. The matches, their order and the error count are the plain `Cascade`'s (`tests/test_select_memo.py`). Switch: `select-memo`.

## How a block's look is read

1. Each variant's default render and each paint state (the setting record's plan and fixtures, `../setting-record/fixtures.json`) is rendered by the record's runner (`render.py`), from the fixture's `attributes` alone: the plain block a new node renders. The `checkAttributes` the record check adds to test a part (a shown label, a background image) never reach the look, since a part the draft's element lacks makes the route refuse that element as the block's part (`scripts/computed-route/lib/fill-part-pairing.mjs::rootIsPart`). Switch: `plain-fixture` (and `fixture-key` for the key).
2. The render is drawn as a page draws it: inside a section (an `sgs/container`, the way a page draws every block; straight inside the post content the theme's constrained layout would cap its width). An `sgs/container` is drawn inside one too, as every section of a cloned page sits inside the page's root container, so its default is a nested section's: the snapshot's section padding (Spec 32 FR-32-15) skips a nested section. The block's root is the first element of its own `wp-block-sgs-<name>` class that is not the section's root (`SECTION_ROOT_ATTR` marks it). A block whose fixture names parents is drawn inside them instead (`proof.py::Pages`). What `wp_footer` printed is moved to the end of `<body>` and the theme's overlay-scroll script applied (`settle`).
3. The site's CSS is what WordPress prints for the site: WordPress's own button defaults (`CORE_STYLES`, from its `theme.json`: no border, inherited type), the theme's `theme.json` and the snapshot, each merged over the one before, turned into global styles (presets, the element styles for buttons, links and headings, core block styles), the colour roles, the theme's front-end sheets, the type scale, and the snapshot's own custom CSS (`site_css`). A snapshot sets far more than token values, so only the whole ranking gives a part's look. A WooCommerce block (the cart, the checkout, the shop's filters) is WooCommerce's markup, so WooCommerce's own rules come first, from `host-css/<block>.css` (`host_css`). `capture_host_css.py --site local-mediatest-<name>` writes those files from a scratch copy, keeping the rules the captured markup can match; run it with `../setting-record/browser/capture_host.py` after a WooCommerce upgrade. A WooCommerce block with no capture stops the build, and `capture_host_css.py --check` lists any. Switches: `host-css`, `core-styles`.
4. The record's cascade reader (`computed.py::Page`) computes every element at 375, 768 and 1440 px. Element paths are the route's (`element_path`, ported from `scripts/parity/lib/ref-trace.mjs::elementPath`); the block's root is the element its wrapper attributes print on (`wp-block-sgs-<name>`).

## What a file holds

The keys `scripts/computed-route/lib/cache.mjs::loadCalibration` hands the route's readers, which keep the shape calibration gave them:

| Key | What |
|---|---|
| `elements[path][width][property]` | The default look, inherited properties left out (an inherited value the element sets itself is `_own:<property>`), with `_tag`, `_fs`, `_parentDisplay`, `_position`; `::before`, `::after` and `::placeholder` where drawn; `@controls`, `@companion`, `@scrim` for a panel the block opens outside its root, a piece it prints elsewhere and its scrim |
| `pathClasses[path]`, `pathAttrs[path]` | Each element's classes, and the attributes it carries that a rule of the site's CSS tests (`site_look.py::tested_attrs`: the names in the stylesheets' attribute selectors, read with every declaration block emptied so a value such as a named grid line is never one, `class` and `style` aside; an element with none is left out): the item the fixture saves open carries `{open: ''}`, the current link `{aria-current: 'page'}`. The route's accordion pairing reads which fixture child is open from it (`scripts/computed-route/lib/skeleton-child-slots.mjs::unitSlots`). Switch: `path-attrs` |
| `paintStates[name]` | `{when, elements, pathClasses}` for each paint state of the record's fixture (`pathClasses` as above, for the state's own elements: a part only the state draws, such as the icon's text glyph, gets its path from it). A state whose fixture names `partsOnly` (a list of part classes) keeps only the elements the default look lacks that carry one of those classes, and everything inside them (`parts_only_paint`), and adds `partsOnly: true`: the form's note beside the buttons, step counter and saved notice, which a partner setting switches on. The setting record places those parts' settings there and Fill lays them into every node's paint (`scripts/computed-route/lib/paint-state.mjs::calibrationForNode`) |
| `conditionalParts[path]` | `{tag, classes, parent, siblings, firstJob, setting}` for each element path a page the look reads (every marker page that gives `discovered`, `text`, `link` and `presence`) draws and the default look lacks: a part a setting switches on. `parent` and `siblings` are paths; `firstJob` is the first page (in job order) that draws it and `setting` the setting that page changes. The route offers these to a draft element only after the default parts fit nothing (`scripts/computed-route/lib/skeleton-part-pairing.mjs::pairAbsorbed`). Switch: `conditional-parts` |
| `outside[file]` | The md5 of each file the look's renders read in a block folder its key does not hold ("When a look is built again") |
| `undrawnParts[part]` | The settings of each of the block's own parts (`sgs-<block>__<part>`) the record places that no render the look read draws. `--check-parts` fails one that is not in `unreachable-parts.json` (`{ "sgs/<block>": { "<part class>": "why no offline render draws it" } }`), and one listed that a render now draws |
| `discovered[setting][property]` | `{slots, values: {value: {width: computed}}}`: what each value of a setting whose values are not CSS keywords paints |
| `text`, `link`, `presence` | Where a text or link setting lands, and which parts a value shows or hides |
| `settingFacts[setting].enumReads[value][longhand][width]`, `.enumStateReads[state][value]...` | What each value of a choice setting paints on its placement elements, at rest and with each state its placements name held (hover, focus, then the others sorted: active, current, open, checked, an `.is-` class), for the settings the route's `lib/enum-read-plan.mjs` picks (a value that is no CSS value of its property, or another setting placing the same property on the same part); a state reads only the route's state-look longhands (`site_look.py::enum_reads`, `::enum_states`). Switches: `enum-reads`, `enum-extra-states` |

The renders behind `discovered`, `text`, `link` and `presence` are planned, and their readings folded, by the pure functions the route kept from calibration (`lib/calibrate*.mjs`), through `scripts/computed-route/tools/site-look-bridge.mjs`; the fold is ported here for speed and held equal to the route's by `tests/test_site_look.py::test_fold_matches_the_route`.

## Not read offline

- Values a front-end script computes at load from derived state (`sgs/form`'s active step: `state.isStepActive`).
- Sizes that need layout (an `auto` width): the cascade's own value is kept; the route compares sizes as declared.
- Content a site supplies that the fixture's stand-ins lack (an email address in the site options leaves `sgs/business-info`'s email layout empty).

`props.json` is the route's `lib/calibrate-props.mjs` property lists, kept here so a build needs no Node; `tests/test_site_look.py::test_property_lists_match_the_route` fails when they part.
