# Handoff brief, 6 December 2026 (after the 5 December handoff `d10a8a777`)

Written for the handoff worker, who has no access to the session. The 5 December handoff already reconciled everything up to `d10a8a777`; this brief covers only what came after. Everything below is verified.

## Tasks and outcomes

1. **Settings tracks plan closed.** `8cdf17511` archived it (`.claude/plans/archive/2026-12-05-settings-tracks-finish.md`, status done) after the B: drive backups were retaken on `B:\sgs-backups\2026-12-05\`: `user-claude`, `project-secrets`, `project-claude-backups`, `site-build-backups`, `clone-fault-registers` and a fresh `wsl-ubuntu.tar` (11.5 GB, the local mirrors). One file is in no copy: `C:\Users\Bean\.claude\skills\invoice-sgs\invoice-state.json` refuses reads from this account. Outcome achieved.
2. **The `wt-reclone2` worktree is gone; its outputs are kept.** `git-tidy.py` removed `E:/sgs-tmp/wt-reclone2` (its commits are on `main`). Bean said no one asked to keep the worktree itself. Its uncommitted files are the 1 December Eye Care and Indus reclone outputs, now in `B:\sgs-backups\2026-12-05\reclone-outputs-2026-12-01\` (the patch, `removed-refs.txt` with its commit, and `untracked\`); `da0882a16` and `a60a8c411` point the LEDGER and `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md` there. Outcome achieved.
3. **The E: folders the docs cite are copied to B:.** The wipe script `B:\sgs-backups\wipe-120gb-drive.ps1` targets only G: (the 120 GB WD Green SSD). E: ("Game Development", 232 GB) is not wiped, but may not move to the new PC, and the B: backups did not cover it. So the seven `E:/sgs-tmp` folders that live docs cite were copied (about 34 GB, 384,000 files, none failed) to `B:\sgs-backups\2026-12-05\e-sgs-tmp\`: `tmp-review` (holds `reconcile/rewind-triage-all.json`, the triage of the 54 lost fixes the LEDGER's next step uses), `wt-rehearsal` (Mama's reclone outputs), `general-cloning`, `render-check`, `mamas-register`, `look-store`, `ci-runs`. No commit yet: the LEDGER should say where the copy is, so a session on the new PC finds these if E: did not come along. Outcome achieved.
4. **Two shop plan open items closed** (`63f9e20e9`, then reviewed and fixed in `3402bbc29`):
   - `scripts/shop-settings/owners.json` is marked a frozen Task 1 planning record; the built owners are `plugins/sgs-blocks/includes/woocommerce/shop-settings/settings.json`, which already names `sgs/filter-switch` and the Filter button's `sgs/button`. Not a gap.
   - `sites/eye-care-ward-end/build/apply_shop_settings.py` saves the theme mods and, on a site whose plugin has `wp sgs shop-settings-migrate`, copies them onto the blocks with the deploy's safety steps (database export, dry run shown in full, a stop before any template write when a value is refused or already on a block, the copy, a second dry run that must find nothing left; `--user` option). Checked offline with stubbed ssh in six cases; never run against `eye-care-test`.
   - The shop plan's open list now holds two items: the seeded render check of the new Filter button block on a `local-sandybrown` scratch copy (needed before sandybrown's first deploy with the shop code; about 30 minutes), and Eye Care's clone trees lacking the `sgs-shop-layout` wrapper (a cloning-pipeline change, done with the next Eye Care clone rerun).
5. **Code review** (medium) of `63f9e20e9`: three important findings on the Eye Care script (a rerun would silently drop changed values, refusals hidden, no backup or dry run before writing templates on the presented site) and two nits (hard-coded admin user, a stale sentence in `owners.json`); all five fixed in `3402bbc29`.

## Commits since the last handoff

`8cdf17511 da0882a16 a60a8c411 63f9e20e9 3402bbc29` (all pushed; HEAD `3402bbc29` on `main`).

## State

- Branch `main`, clean apart from other sessions' files (`reports/phase4-*.txt`, untracked files: never commit them; Bean's three register files under `.claude/reports/2026-12-01-clone-faults/` stay untracked and unedited).
- Tests: `python scripts/shop-settings/survey.py --self-test` 26 of 26, `--check` 0 findings. No other code changed.
- Deploys: none this session; nothing deployed since. Unchanged from the LEDGER.
- `git-tidy.py --apply` ran once (after `8cdf17511`): it removed `wt-reclone2` and 26 old scratch items, and kept `E:/sgs-tmp/wt-rehearsal` (over 500 MB of untracked files) and the branch `feature/mamas-handoff-trial` (one commit not on `main`, another session's trial; leave it).

## Docs known to need a look

- `.claude/LEDGER.md`: one line on the B: copies for the new PC (`B:\sgs-backups\2026-12-05\`: the six parts, `reclone-outputs-2026-12-01`, `e-sgs-tmp`), next to the settings tracks line or the PC rebuild note; check the shop line names the two remaining open items correctly.
- The shop plan's open list (already updated in `63f9e20e9`; confirm it matches item 4 above).
- Anything the impact script lists for the five commits.
