---
doc_type: ledger
project: small-giants-wp
last_updated: 2026-12-01
---

# small-giants-wp: LEDGER (the one living status)

Current status only. Parked work lives in the spec (or plan) of its area, never here.

## Summary for Bean

- **The one active track is general cloning (Front H, Spec 48).** SGS and MIC run as placeholder sites until their clones (your call of 2026-11-28, before the MIC gala); their clones follow once Mama's clone faults are fixed and you have signed them off by eye.
- **Next:** plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 35: the second Mama's reclone on the scratch copy and your eye check of its side-by-sides; then the Eye Care deploys in Task 10 (you approved the Instagram icon gradient on 2026-12-01; the `eye-care-clone-test` deploy stopped at the old-settings audit and is waiting for your answer: reclone Eye Care onto it first, recommended, or skip the audit).
- **The rest of the WordPress framework is frozen** (your decision, 2026-11-12): security updates and client fixes only. The web engine is a separate project (`C:\Users\Bean\Projects\small-giants-engine`, its own LEDGER).
- **Live sites:** Mama's Munches is a live shop (`mamasmunches.com`); Indus and Eye Care are signed off; the new SGS website is live on its own domain and the MIC placeholder at the root of `mic-test`. Each site's open items sit in its own brief (`sites/<client>/CLAUDE.md`).
- **Need you:** one answer for Eye Care's proof-site deploy (above, not blocking Mama's). For the new SGS website (plan `plans/2026-11-28-sgs-redesign-swap.md`): confirm the test message reached the Formspree owner's inbox, and submit the sitemap in Search Console.

## Blockers

- None.

## Front H: general cloning

Governing spec: `specs/48-CLONING-SYSTEM.md`.

**State (2026-12-01):** every Task 33, 35 and 36 fix is reviewed and merged on `main` and pushed; no fix branch is open. The second Mama's reclone runs on the scratch copy `local-mediatest-rc-mm` (port 8131) from worktree `E:/sgs-tmp/wt-rehearsal` (detached at `637bf642f`; it holds the run outputs, keep it; log `E:/sgs-tmp/tmp-review/rc5.log`): foundation, shop, product and gifts passed, the home and the other surfaces were still running at handoff. The `eye-care-clone-test` deploy aborted at the oldshape audit (297 old-shape values in 7 posts from an older clone, nothing uploaded); it waits on an Eye Care reclone or Bean's word to skip the audit (Task 10 "Left"). Task 37 (site speed): B is built (the clone writes Load later for a picture two screens down); A (smaller font files) starts after the reclone and Bean's eye check. Plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md`: resume at Task 35 "Left", then Task 10 "Left", then Task 37 A. Heavy jobs queue through `scripts/computed-route/tools/heavy-slot.mjs run`.

## Live sites

- **What each runs** (`ssh hd "cat ~/.sgs-deploy-marker-<target>.json"`, read 2026-11-28): sandybrown, indus-test and mamas-test (the live shop) `86d78be19` (2026-11-27); eye-care-test and eye-care-clone-test `cf6ca94e5` (2026-11-22); sgs-test and mic-test never deployed. `main` is ahead of both in plugin code; before a site's next deploy run `scripts/render-scope/render-scope.py` against the build it runs. The live shop's deploys stay paused until the plan is complete; `eye-care-clone-test` deploys with no DB backup and no dry run (Bean, 2026-12-01).

## Known failing tests

- **PHP:** none: 5,506 pass on `main` (14 skipped). The suite runs in the full gate tier as six parts (`php-suite-1` to `-6`, plan Task 33), so a red PHP test blocks a gated deploy.
- **Jest:** about 11 suites fail on `main`, among them `configurator-schema-compat` and `cursor-field-reveal-open`.
- **Python:** `plugins/sgs-blocks/scripts/db-consistency/tests/test_f6_consistency.py::TestCheck5VariantReseed` (4 tests whose fixtures predate the `slot_value` column).
- **Route:** the font-wait test (`MUST FAIL (b): the font wait reads a late font loaded`) depends on timing; `tests/resolve-nearest.test.mjs` failed once in a 207-file parallel run and passes alone. `scripts/computed-route/tests/lint.test.mjs` fails 2 tests in a worktree without `plugins/sgs-blocks/node_modules` (`dev-setup.md`).
