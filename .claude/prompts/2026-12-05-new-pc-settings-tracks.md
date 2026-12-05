# Next session (new PC): finish the settings tracks

Paste everything below the line into a fresh session on the new PC.

---

**Context.** We are on Bean's new PC (AM5 build). On the old PC, 5 December, the border settings upgrade (every border setting per side and per device, a Hover colour on every border, nine styles) was merged on `main` in `32608d2a5`, built with every fast gate passing and read in a browser on the local canary copy `local-sandybrown`. The first part of the shop settings move (the SGS > Shop settings admin page and the new `sgs/filter-switch` block) is built and tested on branch `feature/shop-admin-switch`, pushed, not merged. Everything left is scoped task by task, with the shared pieces each task reuses, in one plan; Bean's rule for this work (5 December) is no surprises and no time burnt rebuilding what exists. Nothing here is deployed.

**Read first:** `C:/Users/Bean/Projects/small-giants-wp/.claude/plans/2026-12-05-settings-tracks-finish.md` (the order, method and reuse for every task), then the LEDGER's "Summary for Bean" and "Known failing tests".

**Tasks, in order** (the plan holds each task's detail, tests and time):
1. **Task 0, new PC ready** (about 20 minutes): restore `.claude/secrets/` and `C:/Users/Bean/.claude/` from `B:/sgs-backups/2026-12-05/`, import the local mirrors (`wsl --import Ubuntu <folder> B:/sgs-backups/2026-12-05/wsl-ubuntu.tar`), `npm ci` and composer install, `/sgs-update`, then `npm run build` (measure once whether the `--serial` and `SGS_BUILD_WORKERS=3` limits are still needed), the PHP suite, and `http://localhost:8082` opens.
2. **Task 1** (about 1 hour): merge `feature/shop-admin-switch` and re-seed; border plan Task 5 (render-scope, then render-check once, `--only` the states it names); the border docs; delete the border and shop branches and worktrees, then git-tidy. Put the media gradient border question to Bean only if render-scope finds a site using one.
3. **Tasks 2, 3 and 4 in parallel** once Task 1 is merged: one `/code-review` (medium) with one fixer; hover on the 17 colour rows through one script; shop plan Tasks 2 to 5 on the commerce-look extension pattern.
4. **Task 5**: `/handoff`.

**Guardrails.**
- Never deploy; never write to `indus-test`, `eye-care-test`, `mamas-test` (the live shop) or `mic-test`.
- No Solve, `part-look --write` or `shop-look` run on the three clones until each clone's database is backed up on the new PC.
- Every agent brief carries a "Reuse first" section (the hook `.claude/hooks/agent-reuse-brief.py` refuses one without it): agents search `.claude/catalogues/helpers.md` and `tooling.md` for their part or job, never read them whole.
- A repeated edit in more than 3 files is one script with a `--self-test`, never an agent editing file by file.
- Agents run only the tests their change touches; run `setting-record/check.py sgs/<block>` per touched block, never the whole 47-minute gate while working.
- Commit with explicit paths and `git branch --show-current` in the same command; never any git stash.
- Worktrees: copy `node_modules` and `vendor`, never junction them.
- Heavy runs go through `node scripts/computed-route/tools/heavy-slot.mjs run <label> -- "<cmd>"`.
- Composer is `php C:/Users/Bean/AppData/Roaming/Composer/latest.phar` unless it is on the new PC's PATH.
