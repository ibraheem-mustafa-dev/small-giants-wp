---
doc_type: plan
status: active
created: 2026-12-05
---

# Finish the settings tracks: border proof, review, hover batch, shop settings

**Goal and why:** Bean, 5 December: the settings work of 4 December (borders per side and device with hover, shop settings onto blocks, hover on colour rows) must finish fast and without surprises, so each task below is scoped now with the shared piece it reuses, the script that does any repeated edit, the only tests it runs, and its smallest plausible time. It sequences work whose detail lives in `plans/2026-12-04-border-settings-responsive.md` (Task 5) and `plans/2026-12-04-shop-settings-to-blocks.md` (Tasks 2 to 5); those plans keep the requirements, this one keeps the order and the method. It runs on the new PC (Bean is building it on an AM5 board); nothing here is deployed.

**Starting state:** the border plan's Task 4 is merged on `main` in `32608d2a5` and read in a browser (see that plan's status); branch `feature/shop-admin-switch` (pushed) holds the SGS > Shop settings admin page and the new `sgs/filter-switch` block, built and tested, waiting for a re-seed and the merge (report `E:/sgs-tmp/border-sdd/shop-2a-report.md` if E: moved with the build; otherwise read the branch's commits).

**How every task runs (Bean, 5 December):**
- Each agent brief carries a "Reuse first" section (the hook `.claude/hooks/agent-reuse-brief.py` refuses one without it): search `.claude/catalogues/helpers.md` and `tooling.md` for the part or job (never read whole), and `python plugins/sgs-blocks/scripts/what-paints.py` for a paint question; the agent's report lists the shared piece each change used. The task text below already names the piece, so the agent starts from it.
- A repeated edit (the same change in more than 3 files) is one script, kept in `plugins/sgs-blocks/scripts/` with a `--self-test` and a catalogue row, never an agent editing file by file.
- Agents run only the tests their change touches; one full PHP and Jest run happens per merge. The `setting-record-changed` gate took 47 of 49 minutes of the fast tier on the old PC: run `setting-record/check.py sgs/<block>` per touched block while working.
- Tasks 2, 3 and 4 run in parallel once Task 1 is done; Task 5 runs alongside them.

## Task 0: New PC ready (Bean, then about 20 minutes)

Restore `C:/Users/Bean/Projects/small-giants-wp/.claude/secrets/`, `C:/Users/Bean/.claude/` and the local mirrors (the WSL Ubuntu distro: `wsl --import` of the export taken before the rebuild), clone or copy the repo, then `npm ci` in `plugins/sgs-blocks` and `scripts/computed-route`, `php <composer.phar> install` in `plugins/sgs-blocks`, `/sgs-update`. Proof: `npm run build` (on a machine with more memory the `--serial`/`SGS_BUILD_WORKERS=3` limits may be lifted: measure once), the PHP suite (known failing: LEDGER), and `local-sandybrown` opens.

## Task 1: Merge the shop slice and prove the border work (about 1 hour)

1. Merge `feature/shop-admin-switch` into `main` (it predates the border merge: resolve, then `/sgs-update` so `sgs/filter-switch` is seeded); gates `db-consistency-run`, `dbschema-capture_seed_data`, `check-wiring-fingerprint` clear with the re-seed (its report). Decisions taken on Bean's word (5 December): the switch block has no stylesheet of its own (the theme's `.sgs-shop-filters__bool-filter*` rules style it, and shop Task 3 keeps them), and a placed switch starts enabled.
2. Border plan Task 5: `python scripts/render-scope/render-scope.py --before <checkout at the merge-base of fix/border-2> --after <main> --mirrors local-mamas,local-indus,local-eye-care`; then `render-check.py` once, on the mirror carrying most changed pages, `--only` the states render-scope names. Every difference must be one the border plan lists (the one-side gradient ring fix, unset sides printing 0, the hover-only gradient, a row-layout brand strip painting a set tile border, per-device radius on the radius-only groups, the grid-item border on a zero-specificity rule); list them in Spec 02 and the LEDGER deploy note. One of them needs Bean's word: the media atoms' gradient border lost its hover fade (it now uses the shared ring); if render-scope finds a saved media gradient border on any site, put the fade back through the shared ring's transition (recommended) or accept the change, otherwise accept it.
3. Docs the border plan's Task 5 names (Spec 02, Spec 35, `.claude/rules/colour-emission.md`, `.claude/catalogues/helpers.md` via its generator, `reports/2026-12-01-clone-faults/designs.md` Design 3 ring fix built), then archive the border plan.
4. Delete `fix/border-2`, `-3`, `-4`, `-4b`, `-4c` and `feature/shop-admin-switch` locally and on GitHub, and their worktrees (`dir /S /AL` first: never remove a worktree holding a junction), then `python ~/.claude/scripts/git-tidy.py --apply --quiet`.

## Task 2: One code review, one fixer (about 1 hour; parallel with 3 and 4)

`/code-review` (medium) over the settings merges of 4 December, `6df6bd782`, `b0fe27b81`, the border merge and the shop slice merge; every finding to one fixer agent (Bean's choice). Its brief's Reuse first: the shared assembler `sgs_border_element_decls`, `SgsBorderControl`, the states painters `sgs_text_states_css`/`sgs_fill_states_css`/`sgs_border_states_css`. Tests: the touched blocks' PHP and Jest tests only.

## Task 3: Hover on the 17 colour rows (about 45 minutes; parallel)

The candidates are listed by `python plugins/sgs-blocks/scripts/survey-colour-row-hover.py --survey` (17 rows in 10 blocks: business-info, choice-flow, form, google-reviews, icon-list, multi-button, nav-drawer, nav-drawer-menu and others; its report: `E:/sgs-tmp/settings-sdd/report-cart-flow.md`). The worked example to copy is the choice-flow info toggle: a `...Hover` attribute beside the base, the row's `hover` props in the block's colour rows, the paint through `sgs_text_states_css` / `sgs_fill_states_css` (touch-guarded hover and focus-visible), an unset block printing exactly today's CSS. Confirm each candidate is stateful from its CSS first (the detector lists candidates); a candidate with no hover look is dropped with its reason. One script adds the attributes and the manifest `states.hover.attrMap` entries (reuse `plugins/sgs-blocks/scripts/border-settings/map_hover.py`, which does the manifest half); render and panel edits by hand only where the block paints outside the states painters. Then register the detector's `--check` in `gates.json`. Tests: one PHP render test per block family (unset unchanged, set paints on hover), the setting records of the touched blocks.

## Task 4: Shop settings onto the blocks (about 2 hours; parallel)

Shop plan Tasks 2 to 5, in that plan's order, one agent per task, with these reuse decisions made now:
- **Settings (shop Task 2):** one SGS block extension on the commerce-look pattern (`src/blocks/extensions/commerce-look/`, `includes/woocommerce/commerce-look/`, its roster entry and the generated attribute files `includes/extension-attributes*.generated.php` written by the roster generator), giving each owner block its settings with the standard per-device controls and printing through the shared collector. No new control and no new printer: the census `reports/migrations/shop-settings-census.json` names each setting's control. The Filter button settings go on `sgs/button` through its existing button kit, not new attributes where the kit already has them.
- **Copy and removal (shop Task 3):** `wp sgs shop-settings-migrate` built on the existing `wp sgs` sweep command pattern (`.claude/wp-sgs-cli.md`); it also copies `sgs_shop_hide_zero_decimals` from the theme mod into the option and places `sgs/filter-switch` from the six `sgs_shop_filter_boolean_*` settings, then deletes those registrations and readers (plan lines already added). Proof on scratch mirrors (`scripts/local-wp/scratch-mirror.sh`) with render-check `--only` the shop pages.
- **Clone (shop Task 4) and docs (shop Task 5):** as the shop plan says.

Detector: `python scripts/shop-settings/survey.py --check` reaches 0 at the end of shop Task 3.

## Task 5: Close (about 15 minutes)

`/handoff`: LEDGER, the two plans archived when done, Spec 27 and Spec 48 rows, the deploy note for each site (render-scope list, the live shop's backup and basket, checkout and account checks).
