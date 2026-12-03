---
doc_type: ledger
project: small-giants-wp
last_updated: 2026-12-02
---

# small-giants-wp: LEDGER (the one living status)

Current status only. Parked work lives in the spec (or plan) of its area, never here.

## Summary for Bean

- **The one active track is general cloning (Front H, Spec 48).** SGS and MIC run as placeholder sites until their clones (your call of 2026-11-28, before the MIC gala); their clones follow once Mama's clone faults are fixed and you have signed them off by eye.
- **Next (your steers of 3 December):** cloning first; the checker is optional and parked. (1) Run the pipeline's own repair loop (Solve) on the three clones as they stand, after a database backup of each, so the true end state is known and nothing the pipeline already handles is fixed twice. (2) Bring back the tests of the 54 lost fixes that match a cause and run them on today's code: a pass drops the commit, a fail is rebuilt with the old commit as the guide (measured: 52 of the 54 no longer fit as they are, 52 carry their own test, `E:/sgs-tmp/tmp-review/reconcile/rewind-triage-all.json`). (3) Build the clear-cut fixes without waiting: the 15 causes that need no sign-off (162 items) and what you have approved. (4) Reclone from blank and read your registers again. Every fix names the Spec 48 requirement it restores, what the handoff already states, and the database query by property and part that shows no setting already does it. Your three fault registers (431 items, plus 22 lens-flow differences) are reconciled into 23 causes, each with a written design (`reports/2026-12-01-clone-faults/designs.md`, `designs-technical.md`, `reconciliation.md`, `reconciliation-summary.md`; plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 10). Design 0 (the item-numbered score, the stop list, the approved settings list) is parked; its shop-page reset already exists (`scripts/local-wp/scratch-mirror.sh reset-shop-pages`) and was not run on the Mama's copy. The accepted-differences lists of all three clients are reset to empty (your word, 3 December: those rulings were for making the three sites, which are made); what was on each is recorded in `sites/<client>/build/qa/divergences-record-2026-12-03.md`. `python plugins/sgs-blocks/scripts/what-paints.py` answers what can paint a property on a part of a block.
- **The rest of the WordPress framework is frozen** (your decision, 2026-11-12): security updates and client fixes only. The web engine is a separate project (`C:\Users\Bean\Projects\small-giants-engine`, its own LEDGER).
- **Live sites:** Mama's Munches is a live shop (`mamasmunches.com`); Indus and Eye Care are signed off; the new SGS website is live on its own domain and the MIC placeholder at the root of `mic-test`. Each site's open items sit in its own brief (`sites/<client>/CLAUDE.md`).
- **Need you:** for the clone work, the reshaped clear-cut fixes (sent 3 December: one rule per family, a per-item setting check for the layout items), and the 14 new settings still waiting (after the paint command's check: EC-007 is covered by `triggerStyleMobile` on `sgs/cart`, EC-092's icon size by `closeIconSize` on `sgs/nav-drawer`, and MM-143 probably by the site's `choiceControls` token; the other eleven are not in the settings table). The PC is being rebuilt on an AM5 board first, so Solve runs on the new build. One question is open from the browser read: MM-009 (the account icon clicks everywhere; did you mean it lands on a page with nothing to do?). The Baby Shower gift card price wording is settled: "from £10" (your approval, 3 December). For the new SGS website (plan `plans/2026-11-28-sgs-redesign-swap.md`): confirm the test message reached the Formspree owner's inbox, and submit the sitemap in Search Console.

## Blockers

- None.

## Front H: general cloning

Governing spec: `specs/48-CLONING-SYSTEM.md`.

**State (2026-12-03):** every fix is on `main` and pushed (route code head `4f727cfa0`, tooling head `504be105c`); no fix branch is open. Mama's second reclone passed all 24 surfaces with faults open (Task 35). The Eye Care and Indus reclones are done (worktree `E:/sgs-tmp/wt-reclone2`; Mama's outputs in `E:/sgs-tmp/wt-rehearsal`; keep both); Indus clones stay on the local copy because `indus-test` is protected like `eye-care-test`. The full gate tier passed (26 of 26), the setting record is re-stamped with its browser pass, and Task 37 B ("Load later") is proven; Task 37 A is not started. The `eye-care-clone-test` copy and deploy are parked (Bean). Bean's fault registers (`.claude/reports/2026-12-01-clone-faults/register mamas.md`, `register eye care.md`, `register indus.md`: his files, untracked) are reconciled against root causes (`reports/2026-12-01-clone-faults/reconciliation.md`; working files in `E:/sgs-tmp/tmp-review/reconcile/`, `NOTES.md` first), and nothing is fixed until he approves the designs. The clone-and-draft pairs run locally (`bash scripts/local-wp/compare-sites.sh start`, `http://localhost:5399/`). `eye-care-test` runs `224611814` (account menu, basket and checkout not checked there). Resume at Task 10 "Left", then Task 35 "Left". Heavy jobs queue through `scripts/computed-route/tools/heavy-slot.mjs run`; two may run at once when the machine is quiet.

## Live sites

- **What each runs** (`ssh hd "cat ~/.sgs-deploy-marker-<target>.json"`, read 2026-11-28): sandybrown, indus-test and mamas-test (the live shop) `86d78be19` (2026-11-27); eye-care-test `224611814` (2026-12-01); eye-care-clone-test `cf6ca94e5` (2026-11-22); sgs-test and mic-test never deployed. `main` is ahead of both in plugin code; before a site's next deploy run `scripts/render-scope/render-scope.py` against the build it runs. The live shop's deploys stay paused until the plan is complete; `eye-care-clone-test` deploys with no DB backup and no dry run (Bean, 2026-12-01).

## Known failing tests

- **PHP:** none: 5,506 pass on `main` (14 skipped). The suite runs in the full gate tier as six parts (`php-suite-1` to `-6`, plan Task 33), so a red PHP test blocks a gated deploy.
- **Jest:** about 11 suites fail on `main`, among them `configurator-schema-compat` and `cursor-field-reveal-open`.
- **Python:** `plugins/sgs-blocks/scripts/db-consistency/tests/test_f6_consistency.py::TestCheck5VariantReseed` (4 tests whose fixtures predate the `slot_value` column).
- **Route:** the font-wait test (`MUST FAIL (b): the font wait reads a late font loaded`) depends on timing; `tests/resolve-nearest.test.mjs` failed once in a 207-file parallel run and passes alone. `scripts/computed-route/tests/lint.test.mjs` fails 2 tests in a worktree without `plugins/sgs-blocks/node_modules` (`dev-setup.md`).
