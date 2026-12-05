# Handoff brief, 5 December 2026 (settings tracks close and shop settings onto blocks)

Written for the handoff worker: you have no access to the session. Everything below is verified unless marked otherwise.

## Tasks and intended outcomes

1. **Shop plan** (`.claude/plans/2026-12-04-shop-settings-to-blocks.md`): move every shop setting from the Customizer onto the shop template's blocks (Bean's option A, 4 December: WordPress hides the Customizer for block themes). Tasks 1 to 5 are done and merged on `main`. Outcome achieved for the code; each site still has to take its first deploy with the new code, which runs the copy itself (see "Deploy state"). The plan stays `active` because of its open items under Task 4 (listed below); do NOT archive it.
2. **Settings plan** (`.claude/plans/2026-12-05-settings-tracks-finish.md`): Tasks 1 to 4 done (Task 4's status line was added in `dfee41aed`). Task 5 is this close: `/handoff`, then the B: drive backups, which the main session takes after your commit. Once your commit lands, every task but the backups is done: set the plan's Task 5 status to "done except the B: drive backups, taken by the main session after the handoff commit", and leave the plan `active` (the main session archives it after the backups).
3. **Setting-record check fixes** (owned by `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md`): (a) an element a front-end script creates now counts toward a block's shared-stylesheet reach only when that script can reach the block (`cfa757728`; records re-stamped `5034506fb`; README `e1bb5b070`): trimming one script went from re-checking 63 blocks to 15; (b) `check.py --self-test` plants and catches all four faults again (`08fc6c690`). The self-test break dates from 25 November (already listed then in that plan's known problems), not from 4 December. That plan's known-problems line no longer lists the self-test; confirm it says so.
4. **Code review of the shop merge** (medium, range `1322acccf..bd22f4a14`): 7 findings, each checked against the code:
   - Fixed `cc47f49c2`: a `--blocks-only` deploy while shop theme mods wait is now refused (the copy would delete them while the site's old theme still reads them); a `[DEPLOYED-BUT-STALE]` deploy no longer runs the copy against a tree that is not its payload and prints the hand-run steps (`COPY_STALE`). The deploy step's PHP self-test case had been failing since the template-run move (no `parse_blocks` stand-in); fixed in the same commit.
   - Fixed `4752194be`: the copy (`migrate.php::sgs_shop_migrate_place_button`) finds a raw-HTML Filter button or `sgs-shop-layout` container at a template's top level.
   - Fixed `58db66fa3`: the clone (`site-build-shop-blocks.mjs::placeShopSettings`) writes a setting onto every block of its owner type, as the copy does (each filter group's list or chips print their own look); no setting the clone decides today is owned by a repeating block, so no clone output changes.
   - No change, reasons: the command writes WooCommerce's category and tag templates, which the pre-upload check does not see, but those show the shop template's content, so the check can only refuse more, never less, and writing them is needed or category pages would lose the settings; the clone writes an explicit `false` for an off switch where the copy writes nothing (same render; the clone's tests assert the explicit decision so `read.php` reads it back); a "top" one-switch filter now sits at the top of the filter list rather than above the panel heading (the plan's stated placement; the only site with the switch, Eye Care, uses "bottom" and its render check was identical).

## This session's commits on `main` (oldest first)

`9b1a4bd1b 70dbdf3cf 466808074 8ec32de18 53d12e0fe 8db976c4e 25eaa244c 4e1b2d69c e5a78e7f0 535b40140 80acb4699 3e1a9e713 6cd559fab 61b10805a df7e7a2d5 cfa757728 5034506fb e1bb5b070 a2a4b386d 7a93cf6b3 4e6fcb980 6b72b3a70 08fc6c690 08c80c53f 5d6f74433 4e6714919 4ba4c43a4 a3a0101f7 bd22f4a14 cc47f49c2 4752194be 58db66fa3 dfee41aed`

`a3a0101f7` is shop Task 5 (Spec 27 and Spec 48 wording, `theme/sgs-theme/CLAUDE.md` line on where shop settings live, comments in `fill-width-gate.mjs` and `site-build-shop-options.mjs`). `bd22f4a14` is generated report line numbers and seed history.

## State

- Branch `main`, HEAD `dfee41aed` (pushed). Branches `feature/shop-migrate`, `feature/shop-clone-blocks`, `feature/shop-migrate-deploy`, `fix/shop-migrate-templates` and an old merged `fix/s-shop` are deleted locally and on GitHub; worktrees `E:/sgs-tmp/wt-shop-3`, `wt-shop-3b`, `wt-shop-4`, `wt-shop-deploy` and `E:/sgs-tmp/tmp-shop4` removed.
- Tests on the merged tree: build with 296 fast gates passes; the PHP suite 6155 tests, failures only the three already in LEDGER "Known failing tests" (`ContainerWrapperTest::test_base_margin_is_important_and_base_padding_is_not`, `GoogleReviewsButtonLiftTest::test_the_stylesheet_default_reads_the_site_wide_button_preset`, `GoogleReviewsLogoAlwaysShownTest::test_default_colours_are_googles_not_the_themes`); 323 site-build route tests pass; after the review fixes `ShopSettingsMigrateTest` 22 of 22, `site-build-shop-blocks.test.mjs` 16 and `site-build-shop-options.test.mjs` 12 pass, `tools/mutate.mjs` 44 of 44 killed; `python scripts/shop-settings/survey.py --check` 0 findings; the deploy step's own self-test is clean.
- **New known failure to add to LEDGER "Known failing tests":** `python plugins/sgs-blocks/scripts/build-deploy.py --self-test` fails three checks about the `sgs-test` and `mic-test` targets (added 27 November in `e822317fc`): `sites/small-giants-studio/theme-snapshot.json` and `sites/mic/theme-snapshot.json` do not exist, and the self-test's target list lacks the two. Not caused by this session.
- **Deploy state:** nothing was deployed this session (Bean's rule for this session). No site runs the shop code. Each shop site's first deploy with it (`sandybrown`, `eye-care-clone-test`, `mamas-test` the live shop, and `eye-care-test` only when Bean names it) runs `shop-settings-precheck` (planner check; on the live shop a database backup first) and `shop-settings-copy` itself; deploy the theme and plugin together while a site holds shop settings. Before each, run `render-scope.py`, and on the live shop check basket, checkout and account before and after. The LEDGER's shop line already says most of this; make sure it names the both-together rule.
- Uncommitted by this session: none. `reports/phase4-*.txt` and the untracked files in `git status` belong to other sessions; never commit them. Bean's three register files under `.claude/reports/2026-12-01-clone-faults/` stay untracked and unedited.

## Shop plan open items (already in the plan under Task 4; keep, do not tick)

1. Run the seeded `sgs/button` setting-record check on a `local-sandybrown` scratch copy.
2. Eye Care clone trees lack the `sgs-shop-layout` wrapper, so no Filter button block is placed there.
3. `owners.json`'s boolean (one-switch) owner entry.
4. Eye Care's `sites/eye-care-ward-end/build/apply_shop_settings.py` still writes theme mods.

## Docs already known to need a look

- `.claude/LEDGER.md`: the settings front (shop line, the "Before each site's next deploy" line) to current truth; add the new known failure above.
- The settings plan (Task 5 status as in task 2 above).
- `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md`: the two setting-record fixes in its status if it tracks them.
- Anything the impact script lists for the commits above.
