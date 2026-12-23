---
doc_type: plan
status: active
created: 2026-12-04
---

# Shop settings move from the Customizer onto the shop template's blocks

## Where it stands

- **2026-12-23.** Built, merged and deployed: the shop settings sit on the shop template's blocks, the theme registers and reads none from the Customizer, and each site's first deploy copied its saved values across (sandybrown, eye-care-test, indus-test and the live shop; `eye-care-clone-test` has not had it).
- **Next step:** the three open checks below, at the shop page group.
- **Needed from Bean:** nothing.

## Goal

Bean, 4 December (option A): WordPress hides the Customizer for block themes, so every shop setting lives on the block in the shop template that draws it, edited in the Site Editor with the standard per-device controls. Where each setting lives: Spec 27, Spec 48 and `theme/sgs-theme/CLAUDE.md`; the copy command `wp sgs shop-settings-migrate`: `.claude/wp-sgs-cli.md`.

## Open

- The `sgs/button` that replaces the theme's raw Filter button has been compared by structure only. Do a seeded run on a `local-sandybrown` scratch copy: `render-check.py --step` running the copy command, the shop state at 375, 768 and 1440.
- The site build puts a cloned shop's filter column and product list in an `sgs-shop-layout` container (`scripts/computed-route/lib/site-build-shop-layout.mjs`, Spec 48 FR-48-61), with the Filter button ahead of it or of the sort menu; no clone run has shown it on a site. Check Eye Care's shop at 375, 768 and 1440 in its next clone run (one Filter button, the list beside the column, the cards' ground and corners). Use a fresh inventory: the committed one's element numbers are stale, so the draft's own Filter button stays beside the placed one.
- A template built by hand or changed by the copy command can show two Filter buttons: with the button's place set to the toolbar and the sort menu above the `sgs-shop-layout` container, `theme/sgs-theme/inc/shop-filters-first-paint.php::place_shop_filters_toggle_in_toolbar` prints its own button before the `sgs/button` renders. The clone avoids it by placing its button ahead of the sort menu; `migrate.php::sgs_shop_migrate_place_button` does not yet.
- Remove the temporary copy steps (Bean, 5 December) once every target that runs the shop (`sandybrown`, `eye-care-test`, `eye-care-clone-test`, `mamas-test`) and the mirrors `local-sandybrown`, `local-eye-care` and `local-mamas` have run them and reported nothing to move: `plugins/sgs-blocks/scripts/deploy_shop_migrate.py` (its docstring lists the places, `scripts/local-wp/sync-shop-copy.sh` among them).

## Parked (not built): a live editor preview of the shop grid and drawer settings

The settings print on the front end only; the Site Editor canvas does not redraw the product grid's columns, gap or drawer look. Trigger: a client or Bean edits the shop layout in the Site Editor and needs to see it there. Built by giving `src/blocks/extensions/shop-settings/` an editor style through the printer the front end uses.
