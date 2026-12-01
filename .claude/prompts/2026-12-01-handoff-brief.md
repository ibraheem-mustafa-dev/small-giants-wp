# Handoff brief, 2026-12-01 (third session of the day), for the doc worker

Repo `C:\Users\Bean\Projects\small-giants-wp`, branch `main`, HEAD `1ef765d24`, pushed (in sync with `origin/main`). Previous handoff ended at `fc362f708`. Governing plan: `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md` (Task 10 "Left", Task 35, Task 37); governing spec: `.claude/specs/48-CLONING-SYSTEM.md`; LEDGER Front H.

## Tasks and intended outcomes

1. Redeploy `eye-care-test` (Bean asked for it first). Outcome achieved: live, runs `224611814` (marker read 10:40), verify/payload/block checksums passed, home 200, no script errors, Instagram gradient on footer (375, 1440) and drawer (375). Bean confirmed the icon by eye. Run with `--skip-gate-full` on Bean's word ("skip all the other checks and runs and just deploy"), so the full tier and PHP suite did not run. Content sweeps applied: cart trigger (`sgs_header` 199, accept-conflicts) and account merge (page 9); spacing, ticker and button dry runs found 0. Not checked after the deploy: signed-in account menu, basket, checkout.
2. Fix the five failing full-tier gates. Four fixed at their cause; the fifth (setting-record proof) left the deploy by Bean's decision. The full tier has NOT been run since: not proven to pass.
3. Move the slow setting-record check out of deploys and make it check only what changed (Bean: "Move it", then "Go on the hour long fix work"). Code shipped and reviewed; the outcome "re-checks only what changed" is not yet proven on the real library, because the one-off re-stamp run has not happened.
4. Reclone Eye Care and Indus on local scratch copies. Not finished (state below).
5. Not started: the cross-client gap register (only Mama's data grouped so far), Task 37 A, the `eye-care-clone-test` deploy.

## Commits (all on main, pushed)

- `89c1e2cb2` kit wiring reads every editor file a block reaches (`scripts/wiring-fingerprint/kit_wiring.py`), so shared-component mounts count (post-grid, trustpilot-reviews).
- `17f69ea74` counter editor: Spacing and Border panels on the Styles tab.
- `da4cfa621` inspector rule 29 knows `ResponsiveOverride` hides a repeated label; rule 03 counts either/or branches once and `SgsResetPanel` as a ToolsPanel.
- `224611814` trust bar: text-only and image-badge label spans also carry `sgs-trust-bar__label`, so motion set on Badge text reaches them; motion render-path fixture prints the separator in every style.
- `191206f16` `setting-record-changed-proof` removed from `gates.json`; clone preflight gains a `setting-record` warn line (`scripts/computed-route/lib/foundation-preflight.mjs`, `foundation-ports.mjs::recordStaleness`); deploy-architecture and dev-setup updated.
- `b1d33caeb` docs: eye-care-test redeployed, gate fixes, reclones restarted.
- `e65baf717` targeted re-check: shared stylesheet stamped by reaching rules (`stamp.py::sheet_reach`), passes remembered in `~/.cache/sgs-setting-record/passes`, browser verdict hash covers only loaded shared files (new `setting-record/loaded.py`).
- `1ef765d24` fixes from a medium code review of `fc362f708..e65baf717` (6 important, 2 nit; all fixed) plus one older fault found while fixing: every shared `index.js` runtime (carousel, cart-live) was never in a browser verdict's hash.

## Review, tests, QC

- Code review run on `fc362f708..e65baf717`; it found nothing in the trust bar, counter, inspector or kit-wiring changes. `1ef765d24` (the review fixes) has not itself been reviewed.
- Tests at HEAD: setting-record pytest 419 passed (needs `SGS_NODE_PATH` pointing at `plugins/sgs-blocks/node_modules` when TEMP is outside the repo, else one Sass test and `check.py --self-test` fail); preflight tests 12 passed, 13 of 13 mutations killed; wiring-fingerprint tests 156 passed; jest for rule 29 passes; inspector-scan `--check` exits 0.
- Not tested live: the counter editor's regrouped panels (no editor opened), the trust bar's text-only label motion on a real page. The heavy slot was held by the reclones.
- Known pre-existing, not fixed: inspector-scan rules 18 and 21 fail their own `--self-test` (no gate runs them); `setting-record/check.py --self-test` cannot plant its `rename-selector` fault ("no hover record entry rests on a style.css rule whose selector is unique and has one :hover"); its clean write and check pass.

## Setting record: what is left (serves task 3)

- One-off run after the reclones, through the heavy queue: `python plugins/sgs-blocks/scripts/setting-record/check.py --changed --restamp` (about 70 minutes; the 103 records' stamps predate two `assets/css/extensions.css` changes of 2026-11-27 and the checker's own code changed today), then commit the records.
- `trust-bar.json` has one outdated entry (`badgeStyle` on `sgs-trust-bar__label` font-weight, no longer painted now every style carries the class): rewrite with `check.py sgs/trust-bar --write plugins/sgs-blocks/scripts/data/setting-records/trust-bar.json`.
- All 18 browser verdicts are stale; the browser pass (about 40 minutes on a scratch copy of local-mamas) re-measures them. Script ready: `E:/sgs-tmp/tmp-review/browser-pass.sh` (started once, stopped for the deploy). Earlier re-measures changed no verdict.
- Limits worth stating: about 74 to 90 shared files still count for every block's browser verdict (effects the site enqueues itself); 44 of 77 shared stylesheet selectors can reach any block; the fast gate `setting-record-changed` still costs about 5 of a build's 6 minutes until the re-stamp run.
- Not fixed, same kind of waste: `site-look/site_look.py::_key` includes a hash of all plugin code, so any code change rebuilds every site look (about 11 minutes in a foundation run, longer inside an intake record).
- The clone preflight only warns; Bean may later want it to run the check.

## Reclones (task 4), state at 10:40

- Indus: `rc-ec-in2.sh` still running (background shell of the main session), log `E:/sgs-tmp/tmp-review/rc-ec-in2.log`, heavy slot `reclone-ec-in`; intake recording since 10:13, then foundation and run on `local-mediatest-rc-in` (port 8132).
- Eye Care: intake recording saved; foundation failed at site-build because the scratch copy (made from the Eye Care mirror) held a drawer (post 528) and shop templates edited after an earlier site build. Fix applied: `scratch-mirror.sh strip` and `reset-shop-pages` on `local-mediatest-rc-ec` (port 8133), `_sgs_site_build_content` meta deleted from pages 6,104,107,109,111,113, and the foundation state file renamed to `.before-strip.json`. `local-mediatest-rc-in` was stripped too before its foundation reached site-build (it has no WooCommerce, so reset-shop-pages does not apply).
- Eye Care rerun is queued: `E:/sgs-tmp/tmp-review/rc-ec-after.sh` waits for `== done` in the Indus log, then runs `rc-ec-run.sh` through the heavy queue; log `E:/sgs-tmp/tmp-review/rc-ec-run.log` (empty until it starts).
- Both run from worktree `E:/sgs-tmp/wt-reclone2` (detached at `7ba09eb12`, with `main`'s `calibration-targets.json` copied over it; keep it, it holds the outputs). Mama's outputs: `E:/sgs-tmp/wt-rehearsal`.

## Gap register (not started beyond Mama's)

`E:/sgs-tmp/tmp-review/gap-register.py <out.md> <client>=<checkout> ...` groups each client's latest Fill `unmapped.json` rows by mechanism; run so far on Mama's only: 3,468 rows in 52 mechanisms (`E:/sgs-tmp/tmp-review/gap-register.md`).

## Also decided or learned

- A side agent noted, and Bean forwarded: run the full pre-deploy tier once after the reclones, with no deploy attached (about 10 minutes without the removed proof), so a surprise appears while nothing waits on it. Command: `python plugins/sgs-blocks/scripts/build-deploy.py --target eye-care-test --gate-only` through the heavy queue.
- Eye Care deploy items in plan Task 10 that were not done before it: account menu check, carousel and wishlist look, the `sgs/text` preset query was done earlier the same day.
- A memory file about deploy order was already saved by the main session; do not add another.

## Files

Uncommitted and not this session's (leave): `.claude/reports/serverside-render-disabled-audit.json`, `plugins/sgs-blocks/scripts/consistency/attr-role-map.json`, `plugins/sgs-blocks/scripts/dbschema/seed-history.json`, `reports/phase4-*.txt` (gate-run outputs modified before this session) and the untracked `sites/`, backups and archive files. `.claude/prompts/2026-12-01-doc-impact.md` is a leftover impact file from the previous handoff: overwrite it, then remove it with this brief. Leave `.claude/prompts/2026-11-23-seo-panel.md` alone.

## Docs already known to need changes

- Plan Task 10 "Left" and Task 35: the state above (deploy done; gate and record-check items; Eye Care reclone fix and queue; full tier unrun).
- `.claude/LEDGER.md` Front H and Summary: same, and the next step.
- `.claude/dev-setup.md`: if it does not already say so, that a scratch copy made from a mirror may need `strip` before its foundation (edited posts/templates stop site-build), and the `SGS_NODE_PATH` need for setting-record tests.
- Do NOT delete background-run scratch files under `E:/sgs-tmp/tmp-review` or the two worktrees: the reclones are running.
