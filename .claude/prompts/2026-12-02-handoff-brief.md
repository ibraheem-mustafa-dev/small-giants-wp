# Handoff brief, session of 2026-12-01 to 2026-12-02 (for the doc worker)

Branch `main`, HEAD `504be105c`, pushed and in sync with `origin/main`. The previous handoff's last commit was `1f70f042f`; this session's commits are everything after it. Work only on the docs; do not push (the main session reviews your commit first). Delete this brief in your commit.

## What the session was for

Bean's order (2026-12-01): reclone Eye Care and Indus before fixing more of Mama's, collect every client's clone differences into one register, then fix root causes from the whole list. Mid-session Bean corrected the method (memory `beans-register-is-the-main-measure-mine-catches-extras`): Bean writes his own register from the clone-and-draft pairs, his list is the main measure, my automated lists only reconcile (extras, root causes of his items, false alarms), and nothing is fixed until his register is in and the solution designs for it are approved. Bean also parked the `eye-care-clone-test` copy and deploy ("you're only concern is getting the cloning pipeline working").

## Tasks and outcomes

| Task | Outcome |
|---|---|
| Eye Care and Indus reclones | Done. Eye Care 28 surfaces on `local-mediatest-rc-ec` (8133), Indus on `local-mediatest-rc-in` (8132), worktree `E:/sgs-tmp/wt-reclone2` (detached `7ba09eb12` plus two files copied from main). One failed step remains and is a real fault: Eye Care `mega-menu-lenses` apply ("Execution context was destroyed", its opener is a real link). Mama's outputs in `E:/sgs-tmp/wt-rehearsal` (detached `637bf642f`, with the route files and setting records copied from main as of `4f727cfa0`, not a clean checkout) |
| Full pre-deploy tier | Done: `build-deploy.py --target eye-care-test --gate-only` passed 26 of 26 (780 s), recorded for that commit. No deploy |
| Setting record | Done: `check.py --changed --restamp` (about 110 min, `b811a13d3`, trust-bar record rewritten), browser pass for the 18 stale blocks (`cba27b2e4`, measured on `b811a13d3`). The build's `setting-record-changed` (`--no-proof`) now takes 32 s |
| Task 37 B ("Load later") | Proven on Mama's Shop: the gift banner image is `loading="lazy"`. It needed two fixes (the draft paints the banner as a box's CSS background, which the rule never measured) |
| Gap/fault register | Reframed (above). Bean is writing three registers: `.claude/reports/2026-12-01-clone-faults/register mamas.md`, `register eye care.md`, `register indus.md` (untracked, Bean's own files, still being written; Indus is empty, Eye Care's sign-in section is empty). Do not commit or edit them |
| Task 37 A (fonts), `eye-care-clone-test` copy and deploy, third Mama's reclone | Not started / parked |

## Commits this session

- `77a285027` fix(skeleton): `lib/fill-skeleton.mjs::dropRefusedLayers` (called from `lib/skeleton-propose.mjs`) takes off a proposed pseudo-layer slot that Fill's validator refuses; it stopped Indus's header Fill. Test `tests/skeleton-leading-dot.test.mjs`, 20 of 20 mutations killed, 1,447 related tests pass.
- `6dc861fc0` and `4f727cfa0` fix(route load-later): `lib/fill-media.mjs::backgroundSlotOf` (used by `pictureRects`) reads a picture painted as a box's own background, and treats a box listed as both the block and its picture part as one picture. Tests `tests/media-load-later.test.mjs`, 14 of 14 mutations killed, 617 related tests pass.
- `b811a13d3`, `cba27b2e4` setting records re-stamped / browser verdicts applied.
- `804c48279`, `48cfb9684`, `8c07deb2b`, `504be105c` docs and `scripts/local-wp/compare-sites.sh` + `compare-sites-index.py` (draft servers in WSL for the three clone-and-draft pairs, landing page `http://localhost:5399/`, folder `E:\sgs-tmp\compare-sites`), review nit fixes.
- `/code-review medium 1f70f042f..HEAD` on the code ran: 4 nits, all in `compare-sites` and fixed in `504be105c`. The route fixes themselves were not independently reviewed beyond their tests.

## Findings (including where no file changed)

- The clones were checked against the drafts only for page bodies (Eye Care 7 pages, Indus 14, Mama's the 3 of last time). Bean's registers cover header, nav drawer, cart drawer, mega menus, basket, checkout, sign-in/account too, which the side-by-sides did not compare.
- Screenshots earlier in the session showed false blanks (lazy images, scroll-in sections, fixed bars); `E:/sgs-tmp/tmp-review/pairs-clients.mjs` now loads and decodes every picture, scrolls slowly, shoots from where the scroll ended and puts fixed/sticky bars in flow. Sheets: `E:/sgs-tmp/tmp-review/pairs-ec/` and `pairs-in/` (63).
- Cause reports (first reading, to reconcile with Bean's registers): `.claude/reports/2026-12-01-clone-faults/diag-visible-faults.md` (Mama's), `diag-ec-faults.md`, `diag-indus-faults.md` (ends with the three-client mechanism table), `diag-dropped-rows.md`; first-reading register `register.md` (its fix order is NOT approved). Dropped values: `E:/sgs-tmp/tmp-review/gap-classify.py <out.md> <client>=<checkout> ...` (all three: at most 2,292 of 22,935 rows are visible; Indus 1,301, Eye Care 597, Mama's 394). The "absorbed" ledger list (12,712 rows) is a lookup only, searched when a visible difference points at it (Bean).
- Verified live: Indus `/apply/` shows "This form isn't available right now" (saved forms carry `formIsLinked: true`; `form/render.php` clears it only for a top-level form); Indus "1962" stored in the counter's `prefix` (`trees/page/about.json`); `lib/apply-chrome-data.mjs::loadClientData` never loads `hero-svg-parts.json`.
- Gift card custom amount £10 to £100 on the live shop is Bean's own ruling (2026-11-17), not a fault; the card price "£10 – £100" versus the draft's "from £15" is an open wording choice Bean has not answered (recommended "from £10").
- Eye Care clone's scratch copy carries test products inherited from `local-eye-care` ("CR calibration product", "Fixture simple product", "Fixture variable product", brands "CR calibration brand"); `push-to-remote.sh` would copy them. Not a clone fault; matters only if the parked `eye-care-clone-test` copy is taken up. That deploy's old-shape audit also stops on 297 old-shape values in older clone content.
- Route bugs found, not fixed (go into the plan): parallel Fill jobs can give two divergence-ledger entries the same id (`lib/ledger.mjs::addEntries` appends ids chosen from an earlier read; stopped Indus's Shan page once); Eye Care's `mega-menu-lenses` apply crashes because its opener is a link; `fill-ledger` "build dropped" compares blocks by position (1,539 false rows on a page under a shared shell: `lib/run-ledger-build.mjs`, `filledByRef`); the time-of-day greeting option is read as a block's list (243 rows).
- Setting-record items found, not fixed: `check.py --changed` (proof run) reports one false finding on `sgs/site-header` (`sgsConditionDays` painting `animation-name`; the keyframe name carries an md5 of all the block's settings in `src/blocks/site-header/render.php`, so the checker must ignore the instance hash in values); `browser/prove_script_parts.py` defaults `--records-dir` to a deleted scratch folder (the pass used `check.py <blocks> --write-dir`). The no-proof gate is unaffected.
- WSL never idles out (`C:\Users\Bean\.wslconfig`: `vmIdleTimeout=-1`, `instanceIdleTimeout=-1`); the draft servers started by `compare-sites.sh` run in their own sessions inside WSL and log to `/tmp/sgs-compare-<port>.log` (a log pipe closing with the launcher made every file request fail). After a PC restart run `bash scripts/local-wp/compare-sites.sh start` once.
- Two heavy jobs may run at once when the machine is quiet (memory `two-heavy-jobs-at-once-is-the-machine-limit`, updated); `heavy-slot` has two slots.
- The scratch copy `local-mediatest-setrec` (browser pass) was dropped.

## State

- Deployed: no deploy this session. `eye-care-test` runs `224611814` (redeployed 2026-12-01 morning, before this session's commits). Everything else as in `LEDGER.md` "Live sites".
- Build and tests: setting-record `check.py --changed --no-proof` exit 0 in 32 s; route suites touched pass (1,447 and 617 tests); full gate tier passed on `b811a13d3`'s tree.
- Uncommitted, left deliberately: Bean's three register files (his, in progress); the pre-existing modified files (`.claude/reports/serverside-render-disabled-audit.json`, `plugins/sgs-blocks/scripts/consistency/attr-role-map.json`, `plugins/sgs-blocks/scripts/dbschema/seed-history.json`, `reports/phase4-*.txt`) and untracked backups/archives from earlier sessions.
- Running right now: the seven addresses of the compare pairs (draft servers 5390, 5391, 5392, landing page 5399 in WSL; clones 8131 Mama's, 8132 Indus, 8133 Eye Care).

## Docs you should already expect to change

- `.claude/LEDGER.md` Front H state and "Next": Bean's registers are in progress at the three paths above; my first-reading register is for reconciling; nothing is fixed until his register is in and designs are approved.
- `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 10 "Left" (already edited today; check it names Bean's three registers as the main measure and carries the route bugs found above), Task 35 "Left" (Bean's Mama's register supersedes the nine-fault list as the measure; keep the proven causes), Task 37 B (proven, both fixes), the open items for setting record and the parked `eye-care-clone-test` step.
- `scripts/local-wp/README.md`: the new `compare-sites.sh` and `compare-sites-index.py`.
- `.claude/catalogues/tooling.md` / `helpers.md` regenerate for the new scripts and `dropRefusedLayers`, `backgroundSlotOf`.
- Spec 48: where it says what the load-later rule reads (FR near fill-media / load-later), and the skeleton validator's pseudo-layer rule (R-47-10); the setting-record FR-48-93 text if it still says the re-stamp is open.
- Memory is already updated (`beans-register-is-the-main-measure-mine-catches-extras`, `two-heavy-jobs-at-once-is-the-machine-limit`); do not touch it.
