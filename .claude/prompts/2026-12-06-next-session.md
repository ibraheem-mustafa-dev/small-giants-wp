# Next session (written 6 December 2026)

Paste everything below the line into a fresh session. This file is single-use: delete it (`git rm`) in the session it starts.

---

Context: SGS WordPress framework (`C:/Users/Bean/Projects/small-giants-wp`). The settings tracks are finished and on `main`: borders per side and device with hover, hover colours on the colour rows, and the shop settings moved from the Customizer onto the shop template's blocks. Nothing has been deployed since. A site's first deploy with the shop code runs the copy of its saved shop settings itself (`plugins/sgs-blocks/scripts/deploy_shop_migrate.py`). The one active track is general cloning (LEDGER Front H, Spec 48). Bean's rebuilt PC (AM5, 7 December) runs on the same C: and E: drives, so the checkout, secrets, `E:/sgs-tmp` and the local mirrors are in place. The 1 December Eye Care and Indus reclone outputs are in `B:\sgs-backups\2026-12-05\reclone-outputs-2026-12-01`.

Read first: `.claude/LEDGER.md` ("Summary for Bean" and "Known failing tests"); `.claude/plans/2026-12-04-shop-settings-to-blocks.md` (the open list under Task 4).

Tasks, in order:
1. **New PC check** (about 10 minutes). Nothing needs restoring: confirm the toolchain works on the new hardware. Done when `npm run build` in `plugins/sgs-blocks` passes (from PowerShell), the PHP suite fails only the three known tests, and `local-sandybrown` (http://localhost:8082) opens.
2. **Check the new Filter button on a real page** (about 30 minutes; before sandybrown's first deploy with the shop code). The shop copy swaps the theme's raw-HTML Filter button for an `sgs/button` block. It has been proven by structure only, because no mirror's template holds the raw button. Make a `local-sandybrown` scratch copy (`scripts/local-wp/scratch-mirror.sh`) and run `render-check.py --step` with the copy command (`wp sgs shop-settings-migrate`). Compare the shop state at 375, 768 and 1440. Done when the button's look and place match before and after, or each difference is fixed or put to Bean.
3. **Cloning: Solve on the three clones** (LEDGER "Next" step 1). Take a database backup of each clone site first (`bash scripts/local-wp/backup-remote-db.sh <target> <label>`), then run Solve as the LEDGER says. Done when each clone's end state is recorded. Eye Care's clone trees lack the `sgs-shop-layout` wrapper (the shop plan's second open item): fix that in the pipeline in this pass, so the clone gets its Filter button block.
4. **Cloning: the 54 lost fixes** (LEDGER "Next" step 2). Use `E:/sgs-tmp/tmp-review/reconcile/rewind-triage-all.json`. Bring back each fix's test and run it on today's code: a pass drops the commit; a fail is rebuilt with the old commit as the guide.

Guardrails:
- Never deploy unless Bean names the target. Deploy theme and plugin together while a site still holds shop settings (`--blocks-only` is refused then). Run `render-scope.py` before each site's deploy. On the live shop (`mamas-test`), check basket, checkout and account before and after.
- Never write to `indus-test`, `eye-care-test` or `mamas-test` outside a named deploy, and never run `sites/eye-care-ward-end/build/apply_shop_settings.py` without Bean.
- Commit with explicit paths and `git branch --show-current` in the same command; never any `git stash`.
- Heavy runs go through `node scripts/computed-route/tools/heavy-slot.mjs run <label> -- "<cmd>"`.
- The API credit worker is out of credit: subagents run on the Agent tool.
