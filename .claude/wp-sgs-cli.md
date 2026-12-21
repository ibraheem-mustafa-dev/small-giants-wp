# `wp sgs` CLI reference

The `wp sgs` namespace is the developer and automation command surface for SGS sites. It runs on the server over SSH (`ssh hd`). Clients never use WP-CLI. Every command delegates to the same PHP helper classes the admin screens use; the command classes hold no business logic. Verified against the source on 2026-10-09.

## Registration

All groups register only when `WP_CLI` is defined, so they cost nothing on a frontend request.

| Group | Registered in | Class | Commands |
|---|---|---|---|
| `sgs` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Cli_Commands` (`plugins/sgs-blocks/includes/class-sgs-cli-commands.php`) | `site-info`, `seed-template-parts`, `reset-template-parts`, `header-rules`, `footer-rules`, `migrations`, `seeding-arm` |
| `sgs header`, `sgs footer`, `sgs drawer` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Header_Footer_Cli_Commands` (`plugins/sgs-blocks/includes/class-sgs-header-footer-cli-commands.php`; the `seed-starter` body is `Sgs_Starter_Cli_Seeder` in `plugins/sgs-blocks/includes/class-sgs-starter-cli-seeder.php`) | `set-active`, `clear-active`, `list`, `seed-starter` |
| `sgs audit-colour-tokens` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Colour_Audit_Cli_Commands` (`plugins/sgs-blocks/includes/class-sgs-colour-audit-cli-commands.php`) | the command itself |
| `sgs media` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Media_Cli_Commands` (`plugins/sgs-blocks/includes/class-sgs-media-cli-commands.php`) | `measure-tone`, `modernise` |
| `sgs addon-prices` | `plugins/sgs-blocks/includes/addon-price-list/load.php` | `Addon_Price_List_CLI` (`plugins/sgs-blocks/includes/addon-price-list/class-addon-price-list-cli.php`) | `seed` |
| `sgs google-fonts` | `plugins/sgs-blocks/includes/class-font-collection.php` | `Google_Fonts_Cli` (`plugins/sgs-blocks/includes/class-google-fonts-cli.php`) | `sync`, `status` |
| `sgs shop-settings-migrate` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Shop_Settings_Migrate_Command` (`plugins/sgs-blocks/includes/class-sgs-shop-settings-migrate-command.php`) | the command itself |
| `sgs panel-hint-migrate` | `plugins/sgs-blocks/sgs-blocks.php` | `Sgs_Panel_Hint_Migrate_Command` (`plugins/sgs-blocks/includes/class-sgs-panel-hint-migrate-command.php`) | the command itself |

List the live registrations with `git grep -n "WP_CLI::add_command" -- plugins theme`.

## Capability gate

Every write command in the `Sgs_Cli_Commands` and `Sgs_Header_Footer_Cli_Commands` classes calls `current_user_can( 'edit_theme_options' )`. WP-CLI runs anonymous unless you pass `--user=<id>`, so those commands error without it (`--user=1` for the admin). Read-only commands need no capability: `site-info get`, `header-rules list`, `footer-rules list`, `migrations status`, `header|footer|drawer list`, `audit-colour-tokens`. `media measure-tone`, `addon-prices seed` and `google-fonts sync|status` carry no capability check of their own; run them only over SSH. `Sgs_Site_Info::set_internal()` bypasses the gate for trusted internal callers (migrations, cron); the gate for `site-info set` sits in the command.

## Command reference

### `wp sgs site-info`

The Site Info store is the `sgs_site_info` option (`plugins/sgs-blocks/includes/class-sgs-site-info.php`).

| Command | Capability | Behaviour |
|---|---|---|
| `site-info get <key>` | none | Prints the value; a missing key prints an empty string and exits 0. |
| `site-info set <key> <value> --user=<id>` | `edit_theme_options` | Writes one value; a reserved or invalid key is rejected with a warning. |
| `site-info update <json-file> --user=<id>` | `edit_theme_options` | Merges a JSON object from a file; unknown keys are skipped with a warning, existing keys overwritten. Errors: `File not readable`, `File does not contain a valid JSON object`. |
| `site-info reset --user=<id>` | `edit_theme_options` | Empties the store. Irreversible, no prompt. |

### `wp sgs seed-template-parts [--variation=<slug>] [--force] --user=<id>`

Needs `edit_theme_options` and an armed seeding guard (`seeding-arm`). Resolves the header and footer pattern slugs for a client snapshot (`Sgs_Template_Part_Seeder::resolve_pattern_slugs()`; the manifest's `settings.custom.sgs.headerPattern` and `footerPattern`, falling back to `sgs/framework-header-default` and `sgs/framework-footer-default`) and reports each pattern it finds. With no `--variation` it resolves the active one from `wp_global_styles`. It writes no template-part post: to create a header or footer layout from a pattern use `wp sgs header|footer|drawer seed-starter`. Errors: `Seeding is not armed`, `No active client snapshot found`, `Pattern '...' not registered`.

### `wp sgs reset-template-parts [--header] [--footer] --user=<id>`

`edit_theme_options`. Resets the header and/or footer template parts through `Sgs_Template_Part_Resetter::reset()`; neither flag resets both. Error: `Reset failed` (check the PHP error log).

### `wp sgs header-rules` and `wp sgs footer-rules`: `list | add <json> | remove <rule-id>`

Conditional header and footer rules (`Sgs_Header_Rules`, `Sgs_Footer_Rules`). `list` is read-only and prints JSON. `add` and `remove` need `edit_theme_options`. `add` takes a JSON object with at least `pattern_slug` (and optionally `priority`); `remove` takes a rule id such as `rule_abc12345`. The immutable default rule cannot be removed.

```bash
wp sgs header-rules add '{"pattern_slug":"sgs/framework-header-default","priority":5}' --user=1
wp sgs footer-rules remove rule_xyz99999 --user=1
```

### `wp sgs seeding-arm --user=<id>`

`edit_theme_options`. Arms the seeding safety guard immediately (`Sgs_Safety_Guard::arm( 0 )`), which lets `seed-template-parts` run without waiting for the upgrade cooldown.

### `wp sgs migrations status` and `migrations run [--target=<slug>] --user=<id>`

`status` is read-only: installed version, completed and pending migrations (the file names under `plugins/sgs-blocks/includes/migrations/`). `run` needs `edit_theme_options`, runs all pending migrations or up to the `--target` slug, and skips any already run. A migration exception surfaces as the command error.

### `wp sgs header|footer|drawer <set-active | clear-active | list | seed-starter>`

One class registered three times, each instance bound to an area:

| Area | Post type | Active-pointer option |
|---|---|---|
| `header` | `sgs_header` | `sgs_active_header_cpt_id` |
| `footer` | `sgs_footer` | `sgs_active_footer_cpt_id` |
| `drawer` | `sgs_drawer` | `sgs_active_drawer_cpt_id` |

Each pointer is one global site option: exactly one header, one footer and one drawer is active per site. Reads and writes go through `Sgs_Active_Layout` (`plugins/sgs-blocks/includes/class-sgs-active-layout.php`), never the options directly.

- `set-active <post-id>`: `edit_theme_options`. `Sgs_Active_Layout::set_active()` rejects a missing post, a post of the wrong type and an unpublished post.
- `clear-active`: `edit_theme_options`. Clears the pointer so the framework default serves; the old post is untouched and can be re-activated.
- `list [--format=<table|csv|json|yaml|count>]`: read-only. Every layout post of the area's type in any status, with columns `ID`, `Title`, `Status`, `Active`. `Active` reads the raw stored pointer, so a trashed layout still shows as active, which shows why it stopped rendering.
- `seed-starter <pattern-slug>`: `edit_theme_options`. Creates a **draft** post of the area's type from a registered block pattern and does not activate it (publish, then `set-active`). The pattern must be registered in the CLI context; theme patterns carrying `Post Types: sgs_header|sgs_footer|sgs_drawer` register automatically.
- `seed-starter --all`: `edit_theme_options`, no slug (the two are mutually exclusive). Creates every framework look of the area that has no post yet, as **published** posts that are not made active, and prints `Created N ... skipped M`. Each post carries the private meta `_sgs_starter_slug`; a look is skipped when any post of the type, trash included, already carries its slug, so re-running never duplicates a look or overwrites an edited copy. The blank `sgs/<area>-scratch` starter and the area's default pattern are never seeded as looks. Only areas in `Sgs_Starter_Library_Seeder::LIBRARY_AREAS` (`plugins/sgs-blocks/includes/class-sgs-starter-library-seeder.php`) have a library, and `--all` on another area errors. The same seeding runs on plugin activation and from a versioned migration.

Errors: `Usage: wp sgs <area> set-active <post-id>`, `Pattern '<slug>' is not registered in this CLI context` (wrong slug or the theme is not active), and the `set_active()` error text.

### `wp sgs audit-colour-tokens [--post_type=<types>]`

Read-only discovery of orphaned colour-token slugs: a colour attribute whose stored slug is no longer in the live palette (for example after a Site Editor palette entry is renamed or deleted). `sgs_colour_value()` falls back to `currentColor` so an orphan never renders invisible, but nothing else surfaces the drift; run this after a palette edit. It reads the live palette from `wp_get_global_settings( [ 'color', 'palette' ] )`, parses each post's blocks recursively and checks the attributes in `Sgs_Colour_Audit_Cli_Commands::COLOUR_ATTRIBUTES_BY_BLOCK` (a generated snapshot of the `block_attributes` table; the class docblock holds the regeneration query). `--post_type` is a comma-separated list (default `post,page`); statuses scanned are `publish`, `draft`, `pending`, `future`, `private`. Output is a table of `post_id`, `title`, `edit_url`, `block_slug`, `attr_name`, `slug`, or `Success: No orphaned colour-token slugs found.`

### `wp sgs media measure-tone [--force]`

Backfills `_sgs_top_tone` (`dark` or `light`) on image attachments: the mean luminance of the top 20% of each image, measured on a small downscaled copy by `plugins/sgs-blocks/includes/media-top-tone.php` (new uploads get the same measure from its `wp_generate_attachment_metadata` filter). `sgs_surface_tone()` reads it so a photo section tells a see-through header and the shadow logic whether it reads light or dark. Without `--force`, attachments that already carry the meta are skipped. An unreadable file or a server with no image library counts as failed. It changes the tone class, and so the shadows, of existing photo sections, so run it on a client site only when asked.

### `wp sgs media modernise [--batch=<n>] [--after=<id>] [--repair] [--dry-run]`

Regenerates the resized copies of existing JPEG and PNG attachments as AVIF (quality 60) or WebP (quality 82), through `plugins/sgs-blocks/includes/media/class-sgs-media-formats.php` (Spec 49 FR-49-42). Old resized files stay on disk (the `--skip-delete` behaviour of `wp media regenerate`), so saved URLs that name one still resolve. It runs on one thread (`MAGICK_THREAD_LIMIT=1`), `--batch` attachments at a time (default 10), in ID order; the closing line prints the `--after=<id>` to resume from. Attachments whose resized copies are already AVIF or WebP are skipped. `--dry-run` lists what it would regenerate and writes nothing. `--repair` selects only attachments with a 0-byte or missing resized copy, or a registered size absent from their metadata (a failed AVIF save on a busy host), deletes the 0-byte files and regenerates just those sizes (`Sgs_Media_Modernise::repair`); with `--dry-run` it lists each attachment with its empty files and size names. It refuses to run when `sgs_media_modern_formats` is switched off or the server writes neither AVIF nor WebP. The attachment's main file, the `-scaled` copy and `original_image` are never touched: only resized sub-sizes convert. Run it over SSH, a batch at a time, on a client site only when asked.

### `wp sgs addon-prices seed <file.json>`

Replaces the site-wide add-on price list from a JSON file, through the same normaliser the settings page uses (`sgs_addon_price_list_normalise()`), so a seed file cannot bypass the admin form's sanitisation. Two shapes: a bare list of groups `[ { "key", "label", "options": [ { "key", "label", "short", "price" } ] } ]` (an option's `short` falls back to its `label`), or an object `{ "groups": [...], "summary": { "leadWithAddons", "leadWithoutAddons", "attributeLabels", "sizeBand" } }` that also seeds the cart line summary wording. Errors: `File not readable`, `Invalid JSON`.

### `wp sgs google-fonts sync | status`

`sync` downloads every `google: true` font family in the active `theme.json` that has no local face, now instead of waiting for cron; it errors if the `sgs_google_fonts_self_host` filter has turned self-hosting off, and reports each family or its failure. `status` lists installed and failed self-hosted families.

### `wp sgs motion-migrate [--dry-run | --apply [--allow-flagged] | --rollback=<file> | --list-families] [--post=<id>] [--post_type=<types>]`

Moves stored old motion attributes onto the block's `sgsMotion` document (Spec 38A FR-38A-32), through the mappers in `plugins/sgs-blocks/includes/motion/migrate/mappers/` (one file per family, `class-sgs-motion-map-<family>.php`; `--list-families` lists them). `--dry-run` is the default and writes nothing: it prints each post's per-block change and every flag (a value the schema sanitiser dropped, or a stored value that overrides a mapped one). `--apply` backs every post up first to a randomly named JSON file outside the web root, skips flagged posts unless `--allow-flagged` and posts open in the editor, replaces only the migrated block comments' attribute JSON, writes through `$wpdb->update` plus `clean_post_cache` (never `wp_update_post`, so a product is never re-saved into draft), reads each write back and compares published counts per post type. `--rollback=<file>` restores a backup. Post types are every registered type minus `deploy_common.py::NON_BLOCK_POST_TYPES`. The read-only census of what remains is `python plugins/sgs-blocks/scripts/migrate-motion/migrate_motion.py --survey --target <site>`.

### `wp sgs band-padding-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Folds a stored `contentBandPadding` and `contentBandMargin` into `padding` and `margin` in every post's block comments (`plugins/sgs-blocks/includes/class-sgs-band-padding-migrate-command.php`, fold in `class-sgs-band-padding-folder.php`): a block that declares `contentWidth` has one padding control, which paints its content band. The fold is per device and per side and keeps the look: before it, both painted (the block's padding outside the band, the band's inside), so each folded side is the two added together, each read as its tier paints it (an unset tier takes the nearest larger tier's value); a zero or absent side adds nothing, and where both hold a length the side becomes `calc(<padding> + <band>)` and the command prints a BOTH SET line. A post whose block comments do not line up with its parsed blocks is left as it is and named in a `Skipped post` warning. Revisions, trashed posts and auto-drafts are not swept: restoring an old revision brings `contentBandPadding` back, so re-run the command after a restore. `--dry-run` is the default and writes nothing. `--apply` and `--rollback` work as in `motion-migrate` (backup outside the web root, `$wpdb->update`, read-back, published counts per post type, posts open in the editor skipped). A `contentBandMargin` folds by where it painted. The band is a block-flow child of the block's outer element: a top or bottom band margin stays inside that element when the element holds it in (a border on that side, or a minimum height, which makes the element a flex box) and is added to `padding` as above; otherwise it collapsed through the element and merged with the block's own margin on that side, so that side of `margin` becomes the larger of the two (`max(<margin>, <band>)` when both are lengths). Each folded side is printed with where it went. A zero left or right band margin is dropped with a `BAND MARGIN … dropped` warning (it moved the band only where the band is narrower than the block: check those). A non-zero left or right side overrides the band's auto centring, so that block's band margin is left as stored with a `BAND MARGIN` warning, counted in the summary, for a person to place. Only the attribute JSON of the folded block comments changes.

### `wp sgs panel-hint-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Moves a saved `sgs/timeline` `panelHint` string onto the per-device object the setting now is: `"Scroll to explore"` becomes `{"desktop":"Scroll to explore"}` (`plugins/sgs-blocks/includes/class-sgs-panel-hint-migrate-command.php`, rewrite in `class-sgs-panel-hint-folder.php`; a blank string drops the key; a value that is not text is left as stored and named in a warning). Only the attribute JSON of the changed `sgs/timeline` comments is replaced; every other byte of the post stays. ⛔ The block's render carries no fallback for the old string (FP-14), so this MUST run with the plugin update on every site that saved a string hint (a pinned timeline prints no hint until it has). It is idempotent: a hint already per device is left alone. Same safety as `band-padding-migrate`: `--dry-run` is the default and prints each post's change, `--apply` skips posts open in the editor, backs every changed post up to a file outside the web root, writes through `$wpdb->update` and `clean_post_cache`, reads each write back and compares published counts per post type, and `--rollback=<file>` restores a backup.

### `wp sgs close-standard-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Moves the stored close-button settings of `sgs/cart` and of the shop filters onto the standard close names (`closeIconSize`, `closeIconStrokeWidth`, `closeSize`; `sgsShopCloseIconStrokeWidth`) in every post's block comments; the old-to-new table is `Sgs_Close_Standard_Folder::RENAMES` (`plugins/sgs-blocks/includes/class-sgs-close-standard-migrate-command.php`, fold in `class-sgs-close-standard-folder.php`; Spec 02 FR-2-57). A cart tap area stored per device folds to one length: the desktop value (else the first device that holds one), and every dropped device is printed. A filter stroke stored as a bare number (`3`, `1.5`) becomes the same number in `px`, so the painted line is unchanged. A block holding both an old and the new name keeps the new one and drops the old. Skipping, `--dry-run`, `--apply` and `--rollback` work as in `band-padding-migrate`.

### `wp sgs icon-list-gap-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Moves the `sgs/icon-list` row gap onto the shared gap control (`plugins/sgs-blocks/includes/class-sgs-icon-list-gap-migrate-command.php`, fold in `class-sgs-icon-list-gap-folder.php`): the scalar `gap` becomes `{"desktop": <gap>}`, and each stored `rowGap` device folds into that device's `gap` as a `"<row> <column>"` pair (a spacing preset slug in a pair becomes `var(--wp--preset--spacing--N)`); a block holding both shapes keeps the new `gap` and drops `rowGap`. Same options and safeguards as `close-standard-migrate`.

### `wp sgs mega-panel-drawer-type-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Moves the retired drawer type settings of `sgs/mega-panel` onto its typography group names in every post's block comments, in every post type that holds blocks (pages, posts, template parts, navigation, mega panel posts; `plugins/sgs-blocks/includes/class-sgs-mega-panel-drawer-type-migrate-command.php`, fold in `class-sgs-mega-panel-drawer-type-folder.php`; Spec 02, TypographyControls standard). The old-to-new table is `plugins/sgs-blocks/includes/data/mega-panel-drawer-type-map.json`, the same file `plugins/sgs-blocks/scripts/migrate-mega-panel-drawer-type.py` reads for source files: `drawerLinkNumSize`, `drawerLinkLabelSize`, `drawerLinkDescSize`, `drawerCardTagSize`, `drawerCardTitleSize` and `drawerCardLinkSize` become `<group>FontSize` (a number) with `<group>FontSizeUnit`; `drawerLinkNumWeight` becomes `drawerLinkNumFontWeight`; `drawerCardTagLetterSpacing` and `drawerCardTitleLineHeight` keep their name and become a number with a `Unit` partner. A bare number is a pixel length. A value that is not a number with a unit (`calc()`, `clamp()`, `var()`, a keyword) is left as stored and printed. A block holding both an old and the new name keeps the new one. A second run changes nothing. Same options and safeguards as `close-standard-migrate` (dry run by default, backup outside the web root, editor-lock skip, read-back check). Test: `tests/php/MegaPanelDrawerTypeFoldTest.php`.

### `wp sgs counter-number-type-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Moves `sgs/counter`'s saved native font size and line height onto the number type group in every post's block comments, in every post type that holds blocks (`plugins/sgs-blocks/includes/class-sgs-counter-number-type-migrate-command.php`, fold in `class-sgs-counter-number-type-folder.php`; Spec 02, Counter). The rules are `plugins/sgs-blocks/includes/data/counter-number-type-map.json`, the same file `plugins/sgs-blocks/scripts/migrate-counter-number-type.py` reads for source files: `style.typography.fontSize` (or the `fontSize` size slug) becomes `numberFontSize` `{desktop: ...}` (a length in px, em or rem as a number with `numberFontSizeUnit`, a bare number as pixels, a `var:preset|font-size|<slug>` reference or a slug as the slug, a `clamp()`, `calc()`, `min()`, `max()`, `var()` or other length as the string), and `style.typography.lineHeight` becomes `numberLineHeight` `{desktop: ...}` (unitless, or with `numberLineHeightUnit` em, rem or px). A value already set in the group wins and the native one is dropped and printed. A value the group cannot hold (a keyword, a percentage) is left as stored and printed. The emptied `style.typography` and `style` are removed. A second run changes nothing. Same options and safeguards as `close-standard-migrate` (dry run by default, backup outside the web root, editor-lock skip, read-back check). Tests: `tests/php/CounterNumberTypeFoldTest.php`, `tests/php/run-counter-number-type-command-standalone.php` (dry run, `--apply`, second run and rollback on a fixture post). Not yet run on any site: it runs on the finished Indus site in the release that ships it.

### `wp sgs form-submit-migrate [--dry-run | --apply | --rollback=<file>] [--post=<id>] [--post_type=<types>]`

Turns the `sgs/button` with `isSubmit` inside an `sgs/form` into the form's own Submit settings and removes the button block (`plugins/sgs-blocks/includes/class-sgs-form-submit-migrate-command.php`, mapping in `class-sgs-form-submit-folder.php`; Spec 04, Submit button and layout; Spec 48 FR-48-57). It sweeps every post type that holds blocks: pages and posts, `sgs_form` posts and template parts. The first `isSubmit` button of each form (at any depth, not inside a form nested in it) is read once: `label` becomes `submitLabel`, `sendingLabel` stays `sendingLabel`, `inheritStyle` becomes `submitStyle` (a preset name; `link` and `custom` have no form equivalent), the colour, gradient, border, radius, shadow, typography and text settings take their `submit*` names (`colourText` to `submitColour`, `colourBackground` to `submitBackground`, `fontSize` to `submitFontSize`, and so on; the table is `Sgs_Form_Submit_Folder::SAME_SHAPE`), `icon` and `iconSvg` become `navIcon` and `navIconSvg`, `iconColour`, `iconBackground` and `iconShapeSize` become `submitIconColour`, `submitIconBackground` and `submitIconShapeSize` (the icon's colour, the circle behind it and its per-device diameter, stored as they are), `iconPosition` `before` becomes `submitIconPosition` (`after` is the form's default and moves nothing; `only`, an icon with no label, has no form equivalent and is reported), the desktop `padding` box becomes `submitPadding`, the desktop `minHeight`, `iconSize` and `iconGap` become the form's one `submitMinHeight`, `navIconSize` and `navIconGap`, a full-width device becomes `nextButtonFill`, in a form with no steps the button's place becomes `submitAlign` (`start` for a button that fits its text, the default; `end` or `center` for an auto side margin; nothing for a full-width button), its top margin becomes `actionsTopMargin` and the row's own `actionsTopPadding` is set to 0 (the button had no row space of its own; a form that states one keeps it), the button's `sgsFocusRests` becomes the form's `sgsFocusRests`, a button with `builtInHoverLift` off takes no hover movement from its preset (a zero lift cancels the default preset's lift), the button's `root` motion (a hover lift, a ripple) becomes the form's `submit-button` motion target (`sgsMotion.elements.submit-button`), a minimum height of `auto` or 0 moves nothing, and a stored letter spacing keeps its unit (the form's default is `em`, the button's `px`). Where the button stated no padding, border, radius, font, line height, minimum height, icon size or gap, or colour, the converted submit still carries the look the button's own stylesheet painted: `Sgs_Button_Effective_Look` (`plugins/sgs-blocks/includes/class-sgs-button-effective-look.php`) reads the shipped `sgs/button` and `sgs/form` stylesheets and `block.json` defaults (the built files on a server, the source files in a checkout), resolves every `var(--token, fallback)` against the site's own global settings (theme.json `custom` and font sizes, so the site's `buttonPresets` tokens count), and writes the button's value onto the matching `submit*` or `navIcon*` setting wherever the form's own default differs (each shown in the dry run as `default ... -> setting`); a button that fits its text, in a form with no steps, also turns the form's narrow-container stretch off (`stretchButtonsNarrow`). A look that cannot be carried is printed as `LOOK NOT CARRIED`: a button with no minimum height (the form keeps its 44px floor), a named preset the stylesheet does not hold, and a preset hover transform that is more than a lift, a scale and a rotation in that order, or that rotates (the form's Submit hover carries a lift and a scale only). The preset's hover lift and scale the form does not already give (it gives the default preset's lift) become the `submit-button` motion target's hover movement (`sgsMotion.elements.submit-button.hover.state.values`: `translateX`, `translateY`, `scale`), unless the button's own motion states that value; the preset's `shadow` and `hover-shadow` become `submitShadow` and `submitShadowHover` where the button stated none. A value another device holds that differs from the desktop one, and every other stored button setting (`url`, `anchor`, `className`, `margin`, `sgsFocusRests`, `builtInHoverLift`, the icon's hover twins (`iconColourHover`, `iconBackgroundHover`), the button's icon motion and the rest), has no home on the form and is printed as a `NO HOME ON THE FORM` warning with its value; a form value the button replaces is printed as `REPLACED`. A second `isSubmit` button of one form, and a button that holds inner content, stay as button blocks and are reported. A submit button outside any form is not touched. Only the form's opening comment attributes change and the button comment goes; every other byte of the post stays. Run it once per site with the plugin update that adds `navIconSvg`, check the dry run's report first (a `url` or `anchor` on the button is dropped), and it is idempotent. Same safeguards as `close-standard-migrate`: `--dry-run` is the default, `--apply` skips posts open in the editor, backs every changed post up outside the web root, writes through `$wpdb->update`, reads each write back and compares published counts, and `--rollback=<file>` restores a backup.

### `wp sgs shop-settings-migrate [--dry-run]`

The one-time copy of a site's saved shop Customizer values onto the shop template's blocks (shop plan Task 3; `plugins/sgs-blocks/includes/class-sgs-shop-settings-migrate-command.php`, logic in `includes/woocommerce/shop-settings/migrate.php`, table `includes/woocommerce/shop-settings/settings.json`: each row's `ids` say which Customizer id becomes which attribute and `copy` holds the ranges, the "theme's own look" values, the shop templates and the layout containers). It reads the active theme's saved theme mods, writes each onto its owner block in every shop listing template the site renders (`archive-product`, `product-search-results`, `taxonomy-product_*`: the saved copy, or a new saved copy of the theme's file as the Site Editor makes on first save), then deletes the theme mods it moved. Needs `--user=<admin id>` (the write path checks `edit_theme_options`); `--dry-run` prints and writes nothing.

- Lengths become `"24px"` strings in tier objects, a gap becomes the `"row column"` pair per device with each blank side resolved the way the stylesheet did (tablet from desktop, phone from the phone gap, then the stylesheet's own 24px, 40px and 16px), the sort menu's `option|Label` lines become rows, and a setting that was on by default becomes a hide switch written only when it was off.
- The grid settings (`woocommerce/product-template`) go only into a template that holds the `sgs-shop-layout` wrapper, because the theme's grid rules reached only inside it; every other owner block gets the value in every shop template that holds it. The three layout settings (`sgs_shop_filters_width`, `sgs_shop_layout_gap`, `sgs_shop_filter_sticky_gap`) go on the existing `gridTemplateColumns`, `gap` and `pinGap` of the `sgs-shop-layout` and `sgs-shop-filters` containers. A block that already holds the attribute keeps it.
- `sgs_shop_hide_zero_decimals` becomes the site option of the same name (kept when the option is already on).
- The one-switch filter: when `sgs_shop_filter_boolean_enabled` was on with a term (and an attribute, for an attribute switch), an `sgs/filter-switch` is placed as the first or last child of `woocommerce/product-filters` by `sgs_shop_filter_boolean_position`; a switch that was off gets no block.
- The Filter button: in a template that carries the theme's filter panel (the text `sgs-shop-filters`), an `sgs/button` with the class `sgs-shop-filters__toggle` replaces the theme's raw-HTML button, or goes before the `sgs-shop-layout` wrapper, carrying the saved button settings. A template without the panel (a clone's own layout) gets neither the button nor the switch, because the theme never drew them there.
- Refused (the theme mod is kept and named in a warning, exit 1 after everything else moved): a number outside the control's range, text where a number belongs, a choice the block does not offer, a colour that is not a hex, a drawer breakpoint that is not a whole number of px from 320 to 1920, a value whose owner block is in no shop template, a switch whose template has the panel but no filter block. Ignored (reported, mod deleted): a blank, a value equal to the theme's own look, a number the theme painted nothing for.

## Cheatsheet

```bash
# Site Info
wp sgs site-info get <key>
wp sgs site-info set <key> <value> --user=1
wp sgs site-info update /tmp/data.json --user=1
wp sgs site-info reset --user=1

# Template parts
wp sgs seeding-arm --user=1
wp sgs seed-template-parts [--variation=<slug>] [--force] --user=1
wp sgs reset-template-parts [--header] [--footer] --user=1

# Header / footer / drawer lifecycle
wp sgs header|footer|drawer list [--format=json]
wp sgs header|footer|drawer seed-starter <pattern-slug> --user=1
wp sgs drawer seed-starter --all --user=1
wp sgs header|footer|drawer set-active <post-id> --user=1
wp sgs header|footer|drawer clear-active --user=1

# Conditional rules
wp sgs header-rules list | add '<json>' --user=1 | remove <rule-id> --user=1
wp sgs footer-rules list | add '<json>' --user=1 | remove <rule-id> --user=1

# Migrations
wp sgs migrations status
wp sgs migrations run [--target=<slug>] --user=1

# Diagnostics and data
wp sgs audit-colour-tokens [--post_type=<types>]
wp sgs media measure-tone [--force]
wp sgs media modernise [--batch=<n>] [--after=<id>] [--repair] [--dry-run]
wp sgs addon-prices seed <file.json>
wp sgs google-fonts sync
wp sgs google-fonts status
wp sgs shop-settings-migrate [--dry-run] --user=1
```

## Related

- Per-client branding is deployed with `plugins/sgs-blocks/scripts/push-theme-snapshot.py` (Spec 32 §13.2), not with `wp sgs`.
- Framework facts are read with `python ~/.claude/skills/sgs-wp-engine/scripts/sgs-db.py` (`/sgs-db`).
- Build and deploy are `.claude/dev-setup.md` and `plugins/sgs-blocks/scripts/build-deploy.py`.
- Functional requirements for these commands: Spec 37 FR-37-30 (header, footer and drawer lifecycle), FR-37-7 and FR-37-8 (seeding), FR-37-20 (conditional rules), FR-37-25 (reset); Spec 43 FR-43-17 (add-on price seed).
- The `wp-wpcli-and-ops` skill documents WP-CLI work in this project.
