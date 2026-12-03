---
doc_type: ledger
project: small-giants-wp
last_updated: 2026-12-02
---

# small-giants-wp: LEDGER (the one living status)

Current status only. Parked work lives in the spec (or plan) of its area, never here.

## Summary for Bean

- **The one active track is general cloning (Front H, Spec 48).** SGS and MIC run as placeholder sites until their clones (your call of 2026-11-28, before the MIC gala); their clones follow once Mama's clone faults are fixed and you have signed them off by eye.
- **Next:** your approval of the fix designs. Your three fault registers (431 items, plus 22 lens-flow differences) are reconciled: 428 have a root cause, every one proven (the last 19 by a browser read on 3 December), in 23 causes, and each cause has a written design, checked twice, with every proposed new setting audited against the database, block code, theme and finished site (`reports/2026-12-01-clone-faults/designs.md`: what produces the fault, the solution, why it is the widest fix, the check that stops it returning, and your calls at the top; the builder's part is `designs-technical.md`, the items and proof `reconciliation.md`, the one page `reconciliation-summary.md`; plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 10 "Left"). Then fixes design by design, then a from-blank reclone of all three with the comparison switched on. Settled with you on 3 December (15 new settings now, not 17): the footer heading above a link list goes back to its own block, the Indus side panels link through their button, and the Indus heritage row stays a timeline, with the timeline block gaining the hover switch the steps block has and the room that stops a hovered circle being cut off. Mama's clone's basket and checkout were not built from blank (they hold the finished site's hand-written styling), so those 17 items are measured again on the from-blank reclone.
- **The rest of the WordPress framework is frozen** (your decision, 2026-11-12): security updates and client fixes only. The web engine is a separate project (`C:\Users\Bean\Projects\small-giants-engine`, its own LEDGER).
- **Live sites:** Mama's Munches is a live shop (`mamasmunches.com`); Indus and Eye Care are signed off; the new SGS website is live on its own domain and the MIC placeholder at the root of `mic-test`. Each site's open items sit in its own brief (`sites/<client>/CLAUDE.md`).
- **Need you:** for the clone work, read `reports/2026-12-01-clone-faults/designs.md` and say which design numbers you approve or send back ("approve all" accepts the recommendation on each of your calls); nothing is fixed before that. One question is open from the browser read: MM-009 (the account icon clicks everywhere; did you mean it lands on a page with nothing to do?). The Baby Shower gift card price wording is settled: "from £10" (your approval, 3 December). For the new SGS website (plan `plans/2026-11-28-sgs-redesign-swap.md`): confirm the test message reached the Formspree owner's inbox, and submit the sitemap in Search Console.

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
