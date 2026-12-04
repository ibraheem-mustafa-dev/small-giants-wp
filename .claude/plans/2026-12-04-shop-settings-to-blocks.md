---
doc_type: plan
status: active
created: 2026-12-04
---

# Shop settings move from the Customizer onto the shop template's blocks

**Goal and why:** Bean, 4 December (option A). WordPress hides the Customizer for block themes and expects a site to be set up in the Site Editor; the SGS theme still registers its shop settings in the Customizer (11 files under `theme/sgs-theme/inc/` hooking `customize_register`: filter looks, chosen filters, control looks, layout and grid, the drawer breakpoint, the drawer close button and more). The framework rule is that every customisable property has a block-editor inspector control with the standard controls. So every shop setting moves onto the block in the shop template that draws it (`woocommerce/product-collection` and its product template for the grid, `woocommerce/product-filters` for the drawer and filter looks, others as the survey finds), edited in the Site Editor with the standard per-device controls (responsive objects, the shared unit, colour, border, typography and spacing controls).

**Rules:** each site's saved values are copied across once, so no site changes how it looks; the live shop gets a database backup first (`bash scripts/local-wp/backup-remote-db.sh mamas-test <label>`) and its basket, checkout and account are checked before and after, at its next deploy only (its deploys stay paused until Bean says). No legacy fallback is left in the renderer (FP-14): the copy runs, then the theme mod readers and Customizer registrations are deleted in the same release. Nothing is deployed by this plan. Same working rules as `plans/2026-12-04-border-settings-responsive.md` ("How it runs").

**Status:** Task 1 done on `main` (`bbc8daf38`: `scripts/shop-settings/survey.py`, 67 settings, `--check` red by design, `--self-test` 26 checks); Task 2 is next, after the border plan's Task 4 branches merge (some border part B edits touch commerce extension code; owners settled below); the nine settings of 4 December (including the Customizer form of the shop grid per device and the filter close size, which this plan replaces) are merged on `main`, so Wave 1 can begin.

**Done when:** the theme registers no shop setting in the Customizer; each setting is a block setting with an inspector control in the Site Editor; the copy command moves a site's saved values and reports what it moved; the clone writes the settings onto the template's blocks; a mirror of each shop site renders its shop pages unchanged after the copy (render-check on `local-mamas` and `local-eye-care`).

**Owners settled (Bean, 4 December, after Task 1's census `reports/migrations/shop-settings-census.json`):** the Filter button (look, place, count, floating phone trigger) becomes an `sgs/button` in the shop layout and owns those settings; the drawer settings (breakpoint snapped to a tier, heading, close glyph, button words, capitals) go on `woocommerce/product-filters`; the sort and load-more settings that change the main query are read by the query hooks from the shop template's `woocommerce/product-collection` attributes; the smaller choices keep today's behaviour. The one-switch filter (`sgs_shop_filter_boolean_*`, six settings) becomes a new SGS block in the filter tree beside `sgs/filter-search`: its attributes are the settings, its place in the tree replaces `sgs_shop_filter_boolean_position`, and it renders the existing markup and script (`inc/shop-filters-first-paint.php::shop_filters_boolean_markup`, `sgs-shop-filters-extras.js`); Bean chose a block now because other shops may want an "only X" switch. `sgs_shop_hide_zero_decimals` moves to a new SGS → Shop settings admin page (under `Sgs_Admin_Menu::MENU_SLUG`), and the existing "Shop wording" and "Add-on prices" pages move from the WooCommerce menu to the SGS menu beside it (their saved options unchanged), so every SGS shop admin page is in one place.

## Wave 1

### Task 1: The shop-setting detector and the owner of each setting

Build `scripts/shop-settings/survey.py` (`.claude/skills/migration-method/SKILL.md` step 2): every Customizer setting the theme registers (id, type, default, sanitiser), every reader of it (PHP, JS via localised data, CSS custom properties it prints), the element it paints and the block in `theme/sgs-theme/templates/*product*.html` and template parts that draws that element (the proposed owner), every clone writer and reader (`scripts/computed-route/data/shop-options.json`, `lib/site-build-shop-options*`), and the saved values on each local mirror (`local-mamas`, `local-eye-care`, `local-indus`, `local-sandybrown`: `wp theme mod list`). `--check` fails while any shop setting is registered in the Customizer; `--self-test` proves it. Report the table of setting, owner block, proposed attribute name and control, and every setting with no clear owner block (those come back to the controller before Task 2). <!-- dangling-ok: built by this task -->

## Wave 2

### Task 2: The settings on the blocks

An SGS block extension (follow the commerce-look extension's pattern: `src/blocks/extensions/`, `includes/woocommerce/commerce-look/`, its roster entry and generated attribute files) gives each owner block its settings with the standard controls and per-device responsive objects, printed through the shared collector as scoped CSS (no inline style), unset printing nothing. The theme's CSS that read a theme mod reads the block's printed custom property instead. Tests first (PHP and the shop browser tests in `theme/sgs-theme/tests/`), unset output byte-identical to today's default output.

### Task 3: The one-time copy and the removal

A `wp sgs shop-settings-migrate [--dry-run]` command (`.claude/wp-sgs-cli.md`): for each shop template a site renders (the saved `wp_template` post if the site customised it, else a new saved copy of the theme's file, as the Site Editor does on first save), write each saved theme mod into its owner block's attributes, then delete the theme mod; it prints what it moved and refuses a value it cannot place. The same command copies a site's saved `sgs_shop_hide_zero_decimals` theme mod into the site option of the same name (the one SGS > Shop settings reads, built in Task 2A; its Customizer registration and theme mod reader are already deleted, so nothing is deployed before this task and no site loses the value), then deletes the theme mod. For the one-switch filter, the same command places an `sgs/filter-switch` block (built in Task 2A) into each site's shop template from the saved `sgs_shop_filter_boolean_*` values: `enabled`, `source`, `attribute`, `term` and `label` become its attributes, and `sgs_shop_filter_boolean_position` becomes its place in the filter tree (top: the panel's first child; bottom: its last), with no site that had the switch off getting the block; the theme's Customizer-driven switch (`shop_filters_boolean_markup`, `get_shop_filter_boolean_config`, `sgs-shop-filters-extras.js`'s `buildBooleanFilterToggle`, the six settings and their readers) stays untouched until that release and is deleted in it. In the same task, delete the Customizer registrations and theme mod readers. Prove it on scratch copies of `local-mamas` and `local-eye-care` (`scripts/local-wp/scratch-mirror.sh`): render-check before and after shows no difference on the shop pages.

### Task 4: The clone writes the block settings

The shop options step (`data/shop-options.json`, `lib/site-build-shop-options*`) writes each value onto the owner block in the template instead of a theme mod, keeping every reader built so far (the grid columns, minimum and gap per device, the drawer breakpoint snapped to a tier). Route tests and mutations; README and Spec 48 rows.

## Wave 3

### Task 5: Docs and the deploy note

Spec 27 (shop and filter requirements), Spec 48 (shop options), `.claude/wp-sgs-cli.md`, `theme/sgs-theme/CLAUDE.md`, LEDGER: each site's next deploy runs the copy command after its backup, with render-scope and the shop checks.
