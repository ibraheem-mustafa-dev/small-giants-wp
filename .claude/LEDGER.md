---
doc_type: ledger
project: small-giants-wp
last_updated: 2026-12-01
---

# small-giants-wp: LEDGER (the one living status)

Current status only. Parked work lives in the spec (or plan) of its area, never here.

## Summary for Bean

- **The one active track is general cloning (Front H, Spec 48).** SGS and MIC run as placeholder sites until their clones (your call of 2026-11-28, before the MIC gala); their clones follow once Mama's clone faults are fixed and you have signed them off by eye.
- **Next:** plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 10 "Left": the Eye Care and Indus reclones now running (your order of 2026-12-01: reclone both first, collect every client's clone differences into one register, then diagnose root causes, rather than fixing Mama's one fault at a time); then Task 35 for Mama's open faults and a third Mama's reclone.
- **The rest of the WordPress framework is frozen** (your decision, 2026-11-12): security updates and client fixes only. The web engine is a separate project (`C:\Users\Bean\Projects\small-giants-engine`, its own LEDGER).
- **Live sites:** Mama's Munches is a live shop (`mamasmunches.com`); Indus and Eye Care are signed off; the new SGS website is live on its own domain and the MIC placeholder at the root of `mic-test`. Each site's open items sit in its own brief (`sites/<client>/CLAUDE.md`).
- **Need you:** nothing for the clone work now. For the new SGS website (plan `plans/2026-11-28-sgs-redesign-swap.md`): confirm the test message reached the Formspree owner's inbox, and submit the sitemap in Search Console.

## Blockers

- Every gated deploy (`eye-care-test` included) stops at 5 of 27 full-tier gates that fail on `main`, none in a file the 2026-12-01 sessions touched: `setting-record-changed-proof`, `wiring-fingerprint-tests`, `audit-block-file-consistency`, `run-motion-gates`, `inspector-scan-run` (Task 10 "Left" lists them; the `sgs/post-grid` arrow attributes look like one cause behind three).

## Front H: general cloning

Governing spec: `specs/48-CLONING-SYSTEM.md`.

**State (2026-12-01):** every Task 33, 35 and 36 fix is reviewed and merged on `main` and pushed; no fix branch is open. The second Mama's reclone (`local-mediatest-rc-mm`, port 8131, worktree `E:/sgs-tmp/wt-rehearsal` at `637bf642f`, keep it) passed all 24 surfaces; Bean's eye check found seven named faults fixed and left the gifts step numbers, the Build your Zookie section (the skeleton still links a stale choice flow) and a list of new faults open (Task 35). Bean's direction: reclone Eye Care and Indus before fixing more of Mama's. Both reclones run in the background from worktree `E:/sgs-tmp/wt-reclone2` (log `E:/sgs-tmp/tmp-review/rc-ec-in.log`, heavy slot `reclone-ec-in`; Eye Care on `local-mediatest-rc-ec` port 8133, Indus on `local-mediatest-rc-in` port 8132). `indus-test` is protected like `eye-care-test` (Bean, 2026-12-01): Indus clones stay on the local copy. The `eye-care-test` redeploy is not done (backup taken, sweeps dry-run, blocked by the gates above); the `eye-care-clone-test` deploy waits for the Eye Care reclone. Task 37 (site speed): B is built but unproven (rerun Shop on current code); A (smaller font files) starts after the reclones. Plan `plans/2026-11-25-land-fixes-and-editor-cleanup.md`: resume at Task 10 "Left", then Task 35 "Left", then Task 37 A. Heavy jobs queue through `scripts/computed-route/tools/heavy-slot.mjs run`.

## Live sites

- **What each runs** (`ssh hd "cat ~/.sgs-deploy-marker-<target>.json"`, read 2026-11-28): sandybrown, indus-test and mamas-test (the live shop) `86d78be19` (2026-11-27); eye-care-test and eye-care-clone-test `cf6ca94e5` (2026-11-22); sgs-test and mic-test never deployed. `main` is ahead of both in plugin code; before a site's next deploy run `scripts/render-scope/render-scope.py` against the build it runs. The live shop's deploys stay paused until the plan is complete; `eye-care-clone-test` deploys with no DB backup and no dry run (Bean, 2026-12-01).

## Known failing tests

- **PHP:** none: 5,506 pass on `main` (14 skipped). The suite runs in the full gate tier as six parts (`php-suite-1` to `-6`, plan Task 33), so a red PHP test blocks a gated deploy.
- **Jest:** about 11 suites fail on `main`, among them `configurator-schema-compat` and `cursor-field-reveal-open`.
- **Python:** `plugins/sgs-blocks/scripts/db-consistency/tests/test_f6_consistency.py::TestCheck5VariantReseed` (4 tests whose fixtures predate the `slot_value` column).
- **Route:** the font-wait test (`MUST FAIL (b): the font wait reads a late font loaded`) depends on timing; `tests/resolve-nearest.test.mjs` failed once in a 207-file parallel run and passes alone. `scripts/computed-route/tests/lint.test.mjs` fails 2 tests in a worktree without `plugins/sgs-blocks/node_modules` (`dev-setup.md`).
