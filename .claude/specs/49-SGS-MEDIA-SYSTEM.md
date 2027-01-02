---
doc_type: spec
spec_id: 49
spec_version: "1.3"
title: SGS Media System
project: small-giants-wp
status: approved
authors: Bean, Claude
session_date: 2026-11-09
last_verified: 2026-11-12
status_history:
  - 2026-11-09: v0.1, first full draft
  - 2026-11-09: v0.2, rewritten after five independent reviews and live proofs
  - 2026-11-09: v0.3, Bean's answers: sizing is independent settings with no modes, circle is a shape, duotone and Lottie left out, videos play on phones, no CSS budget target; awaiting Bean's approval
  - 2026-11-09: v0.4, CSS sizing research applied; awaiting Bean's approval
  - 2026-11-09: v0.5, block, file, control and motion research merged, scope cut to the goal, parallax driver changed after the smoothness study; awaiting Bean's approval
  - 2026-11-10: v0.6, QC sweep fact-checked and applied; Bean's decisions: a different kind per device on every slot that allows two or more kinds, the white logo filter and the logo switch width kept, the fixed background kept as Pinned (Parallax at full strength leaves gaps), the 28 untested effects run (T12), Effects filtered by the kind on each device, existing atoms and shared files edited live behind unchanged-output checks; Bean's above-the-fold loading rule; appendices A to C
  - 2026-11-10: v0.6 approved by Bean; build starts with the brief's Tasks 2 to 7
  - 2026-11-10: v0.7, the proofs' results applied (PS-1, PS-2, PS-5, PS-7, PS-10)
  - 2026-11-10: v0.8, Stage B setup's findings applied: narrowed atoms on two slots, the decorative image's context, three slot prefixes, saved content and the hand-resolved items in §13
  - 2026-11-11: v0.9, Stage B built on the integration branch (every block in `scripts/data/media-adoption.json` adopted, saved content migrated, the gradient border, the Fit default and the helper's Ratio crop, device-kind scoping of effects): the corrections the packages reported are applied, each FR carries its built status, the appendices state the end state, and Bean's 2026-11-11 regression-scope ruling is recorded
  - 2026-11-12: v1.0, Stage B released: merged to `main` (`c5f3b36cd`), the framework DB published, the integration branch deleted, saved content migrated on sandybrown, mamas-test, indus-test, eye-care-test and the four local mirrors, all four sites deployed; AC-25's before and after comparison drove three fixes (the fill floor from a parent's min-height, §7.2; the hero's phone crop and desktop split width pins, §13)
  - 2026-11-25: v1.2, an image slot's picker offers Trim empty edges where the host has ImageMagick (FR-49-43)
  - 2026-12-13: v1.3, the `empty-state` atom: an empty content slot can draw the shared no-photo tile (`EmptyState`, `EmptyLabel`; off by default)
references:
  - .claude/specs/02-SGS-BLOCKS.md
  - .claude/specs/32-COMPONENT-STYLING-TOKEN-CONTRACT.md
  - .claude/specs/35-BLOCK-INSPECTOR-UX-STANDARD.md
  - .claude/specs/35A-BLOCK-INSPECTOR-UX-ENFORCEMENT-AND-BUILD-REFERENCE.md
  - .claude/specs/36-SGS-NAVIGATION-SYSTEM.md
  - .claude/specs/38A-SGS-MOTION-MODEL.md
  - .claude/specs/48-CLONING-SYSTEM.md
absorbs: null
absorbed_by: null
lock_reason: null
---

# Spec 49: SGS Media System

> **One-liner:** one data model, one renderer, one set of controls and one effects route for every image, video, embed, SVG and background in SGS, so anyone can make media look right quickly and any draft maps to exactly one set of settings.

## 0. Problem statement

Parallax and focal point did not behave. Checking the editor showed why: the media system is several generations of partial work. `sgs/media` has four unreconciled control layers. A per-device background silently stops being an element. Focal point has several data shapes. Height, ratio and rounded shape have repeatedly defeated the cloner and the agents styling pages by hand. Controls appear when they do nothing, and one corrupts another value: typing a tablet minimum height overwrites desktop.

This spec replaces the system's data model, renderer and controls so it never needs re-investigating. The existing media atoms and shared files are extended in place; other old parts are reused only where scrutiny passed them (§6.9).

## 1. Who this is for

| Reader | What they get |
|---|---|
| Client or Bean in the editor | Plain-English controls that appear only when they do something and show which device owns each value |
| Claude Code agent styling by hand | One obvious setting per visual result |
| The cloner | One machine-readable contract; every draft pattern has one target |
| Build agents | Exact contracts and ownership, so packages run in parallel |
| Visitors | One file downloaded per device, correct priority, no layout shift |

## 2. Goals and non-goals

The goal limits the scope: unlock what SGS should already do, so it can clone anything Claude Design produces and clients find the controls obvious, easy and impressive. Prefer the simplest design that meets that.

Goals: G1 one model for all media. G2 no setting is visible while inert. G3 editor and front end match. G4 every draft CSS pattern has one target. G5 a real element and a working motion target in every state. G6 best-in-class controls: per-device focal point, art direction, masks, visible inheritance. G7 migration leaves no legacy reader.

Non-goals: image editing or generation; replacing the WordPress media library; hotspots; a new lightbox (the gallery's existing lightbox stays); saved style presets across slots; multi-layer stacked backgrounds; drag-and-drop upload; duotone; Lottie as a media kind (the Lottie effect in the motion system is untouched); CSS size targets (delivery follows §6.7 and no limit is set or gated here); new image formats (WordPress's generated sizes are used); a typed Sizes override or image-size dropdown (sizes are derived); a per-device border width (Bean-locked off). `core/image`, `core/cover`, and WooCommerce's own product images stay on WordPress's logic.

## 3. Hard constraints

| Constraint | Source | Fixed |
|---|---|---|
| Media-first: settings belong to the media; no box or frame concept in the editor | Bean 2026-11-09 | Yes |
| No PHP or editor inline `style`; per-instance CSS through the shared collector into the one cached external stylesheet. JS-written custom-property values at runtime are allowed | Spec 32 FR-32-11; §15 | Yes |
| No legacy render fallbacks or `deprecated.js`; one batch migration | FP-14 | Yes |
| Every customisable property has an inspector control | CLAUDE.md | Yes |
| DB-first; a setting prints a real CSS property and is claimed | FP-1, FP-8 | Yes |
| A border that differs by device goes through the shared `TierBorderControl` (Spec 35 §14), never a slot's own per-device border | Bean (the earlier "off" ruling overturned; recorded 2026-11-21) | Yes |
| No client names in code | CLAUDE.md | Yes |
| A draft's values and font sizes are copied exactly | Bean 2026-11-09 | Yes |
| Existing atoms and shared files are used and extended from the start, each change behind an unchanged-output check; new parts stay unadopted until one scripted release switches every block | Bean 2026-11-09, clarified 2026-11-10 | Yes |

Bean's ruling: no CSS size target for this work, and no gate or number is added for it.

Amendments this spec makes to others, in WP-1's commit: Spec 32 FR-32-4 (media slots emit real properties in the collector); Spec 35 D5 (per-device media sources use the responsive value object, each device carrying its own kind, file and, when its file differs, alt); Spec 35 §12 (the reworked `ResponsiveOverride`); Spec 35 option-count bands (visual chip grids for ratio, fit and mask); Spec 35 A5 (`PanelBody` here, because the rule table removes the need for `ToolsPanel`).

## 4. Glossary

- **Slot:** one place that shows media, declared by a block (§8.3).
- **Prefix:** the attribute name start for a slot: `background` on backgrounds, `logo` on a logo, `photo` on a team member. `sgs/media`'s one slot has no prefix: its attributes are `source`, `alt`, `decorative`, `fit`, `focal`, `ratio` and so on.
- **Device:** desktop, tablet or mobile, from `SGS_Breakpoints`.
- **Responsive value:** an object `{desktop?, tablet?, mobile?}`. A missing key, `''` or null inherits, through `resolveTier` and `sgs_resolve_tier`, the only inheritance mechanism (Spec 35).
- **Kind:** image, video, embed, svg, none. A post-driven card's Source is the post's featured image, which the block resolves into an ordinary image Source before the renderer sees it. **Resolved kind:** the one at a device after inheritance. **Allowed kinds:** the kinds a slot accepts (§8.3); each device's kind is one of them.
- **Context:** content, background, item or layer.
- **Media element:** the `<img>`, `<video>`, `<iframe>` or `<svg>`.
- **Surface:** the helper if printed, otherwise the media element.
- **Helper:** `.sgs-media-box`, printed only under §7.3. Never named in the editor.
- **Layout box:** the outermost printed element: `<figure>`, else `<a>`, else the surface.
- **Crops:** the box shape differs from the file's shape at a device, which can be from Ratio, Height, Width, or any minimum or maximum. It is what Fit and Focal act on.
- **Lead image:** the single image taking high fetch priority (§7.7).

## 5. Functional requirements

Tests are in §12; FR-to-test mapping is in §16.

### Data

- **FR-49-1** All slots MUST use §8's attributes with the slot's prefix (none on `sgs/media`), committed in `block.json` by `generate-media-attributes.mjs` from the atom registry. Gates and the seeder keep reading `block.json`; a drift gate fails when generated output differs. Test: AC-1. Status: built: `scripts/generate-media-attributes.mjs --check` compares every committed block.json with the registry, and `scripts/tests/test-media-attr-parity.mjs` holds the generated names equal across PHP and JS. A slot that names `"element"` (with an optional `elementSelector` and `elementLabel`) has its adopted settings written into that element's `attrMap` (and `states.hover.attrMap`) by the same generator, so the settings pair to a part of the block (`sgs/buybox` slot `main` to `main-photo-frame`, `sgs/order-items` slot `thumb` to `thumb-image`); a hand-written entry naming an attribute the block does not declare is dropped. A slot that names an `element` (and `elementSelector` where the block declares no such part) also has its adopted settings written into that part's `attrMap`, so the cloning route can pair a draft element with them; a setting another part already maps stays there.
- **FR-49-2** All media per-device values MUST use the responsive value object. Flat `xTablet`/`xMobile` media attributes MUST NOT exist. This is media-only; other blocks keep their current shapes. Test: AC-2. Status: built: the AC-2 scan in `scripts/check-media-contract.py` covers every adopted block.
- **FR-49-3** Decorative MUST be one value per slot. Alt is one value per slot, and a device whose file differs MAY carry its own alt inside its Source, inheriting upward like the file. Test: AC-2. Status: built: same scan; a device's own alt lives inside its `Source` (`includes/media/render-sources.php::sgs_media_normalise_source`).
- **FR-49-4** Focal point MUST be `{x,y}` in 0 to 1, on every element. Test: AC-2. Status: built: same scan; `includes/media/atoms/focal-point.php` and `src/components/media/atoms/focal-point.js` read `{x,y}` only, and the migration converts every older form.
- **FR-49-5** Sizing MUST be independent settings that all work together (Ratio, Width, Height, and minimum and maximum width and height), resolved by §7.2, with no mode attribute or mode control. Test: AC-3. Status: built: `includes/media/atoms/sizing.php::sgs_media_atom_sizing_emit` and `src/components/media/sizing-model.js`; `tests/fixtures/media/sizing-cases.json` runs through `scripts/tests/test-media-emitter-parity.mjs`, and `scripts/tests/test-media-base-css.mjs` measures the base rules in Chromium, Firefox and WebKit.
- **FR-49-6** The universal `sgsHideOnMobile`, `sgsHideOnTablet` and `sgsHideOnDesktop` toggles apply to whole blocks only, a decorative image included. When a block is hidden on a device, the renderer MUST print no file for that device. Slots inside a block cannot use them: `{kind:"none"}` is offered on background and split slots, labelled "No background from this device down", and applies from that device down unless a narrower device has its own source. Test: AC-4. Status: built: `includes/media/render-sources.php::sgs_media_resolve_sources` prints no file for a device that shows none; the universal hide toggles stay whole-block settings.

### Rendering

- **FR-49-7** One renderer, `SGS_Media_Element` extended, MUST print all slots. Everything in §8.2 MUST be removed. Test: AC-5. Status: built: `includes/class-sgs-media-element.php::SGS_Media_Element::render` is the one renderer for slots (`includes/media/render-slot.php::sgs_media_render_slot`), `includes/media/render-background.php` for backgrounds and `includes/media/render-item-slot.php` for item sets. The §8.2 removals are done: AC-5's grep of each name over `plugins`, `theme` and `scripts` (reports, fixtures and tests aside) finds no executable code. The names left are search terms and self-test data of detectors (`check-gate-disposition.py`, `check-media-contract.py`, `content-role-detect/detector5_image_alt_companion.py`, `migrate-media-system/mapping.py` and `selftest.py`), the dispositions in `scripts/data/gate-disposition.json`, the component-name lists of `behavioural-analyser/extract-signatures.py` and two surveys, `migrate-motion/consumer-groups.json`'s record, and prose notes in `scripts/consistency/*.json`, `scripts/data/roles.json` and the `sgs/team-member` `block.json` description.
- **FR-49-8** Different images per device MUST use `<picture>` with one `<source media>` per differing device, queries from `SGS_Breakpoints` and viewport-only. Each source carries its own srcset, sizes, width and height. A device that shows no image (`none` or another kind) gets a source whose `srcset` is a 1-pixel GIF data URI: browsers skip an empty `srcset` and download the image (tested in Chrome, Firefox and WebKit). Test: AC-4. Status: built: `includes/media/render-picture.php::sgs_media_picture` prints one `<source media>` per differing device, with the blank source for a device that shows another kind.
- **FR-49-9** Only the shown files MUST download (§7.1). Each device's Source holds its own kind, one of the slot's allowed kinds, and its file, or none. A slot that allows one kind keeps per-device files of that kind. Test: AC-4. Status: built: same files; the per-device kind test is `tests/fixtures/media/per-device-kinds.json`.
- **FR-49-10** The helper MUST be printed if and only if §7.3 says so, and paint MUST follow §7.4. Test: AC-6. Status: built: `includes/media/render-chrome.php::sgs_media_needs_helper` decides the helper from resolved values; paint follows §7.4 in each atom's emitter.
- **FR-49-11** Every background MUST print one real element in every state (§7.8). Root-`::before` background painting MUST be removed. Test: AC-7. Status: built: `includes/media/render-background.php::sgs_bg_media_html` prints `.sgs-bg-media` for every background block, the hero and the nav drawer; the root `::before` painting is gone.
- **FR-49-12** Every stored string reaching CSS MUST pass the existing value helper for its type: `plugins/sgs-blocks/includes/helpers-css-safety.php::sgs_css_length_value` and `sgs_resolved_css_value`, `plugins/sgs-blocks/includes/helpers-tokens.php::sgs_colour_value` and `sgs_css_gradient_value`; a type with no helper (shadow, blend, filter) gains one beside them, and URLs pass `esc_url()` inside `url()`. They refuse `"`, `'`, `;`, `{`, `}`, `<`, `>`, `\`, newlines and unbalanced brackets, allowing brackets only in `calc()`, `min()`, `max()`, `clamp()`, `var()` and, for colour, gradient and shadow, `rgb()`, `rgba()`, `hsl()`, `hsla()` and the gradient functions, because drafts use them. A gate runs the shared breakout fixture through every emitter. The shared length helpers gain the checks PS-7 found missing, so every caller gets them: quotes must pair up, a bare number is not a length, and no two adjacent terms may sit inside `min()`, `max()` or `clamp()`. Test: AC-8. Status: built: `includes/media/media-values.php` and the atoms' emitters pass every string through the shared helpers; `tests/fixtures/media/breakouts.json` runs through every emitter in PHP and JS.
- **FR-49-13** Per-instance CSS MUST go through `sgs_collect_css`, in real properties, under a scope class hashed from the slot's sorted values. Test: AC-9. Status: built: the renderer returns `css` and the caller passes it to `sgs_collect_css`; the scope class is hashed from the sorted values (`includes/helpers-instance-scope-hash.php::sgs_instance_scope_hash`).
- **FR-49-14** Inline SVG MUST be sanitised at render and in the editor with `sgs_svg_kses_allowed_tags`. Test: AC-8. Status: built: `includes/media/tier-svg.php::sgs_media_svg_element` sanitises inline SVG with `includes/helpers-svg-kses.php::sgs_svg_kses_allowed_tags`; the editor uses `src/utils/sanitise-svg.js`.
- **FR-49-15** Loading MUST use §7.7's single resolver and Bean's above-the-fold rule. The theme's `preload_hero_image` in `functions.php` and `inc/font-preloading.php` MUST be removed. Test: AC-10. Status: built: `includes/media/class-sgs-media-priority.php::SGS_Media_Priority::resolve` is the one resolver, and `preload_hero_image` is gone from the theme; a pinned or tiled lead background prints its own preload link (`includes/media/render-background.php::sgs_bg_media_preload_links`).
- **FR-49-16** Typed `attr()` MUST NOT be used. Real width and height MUST be printed on images, on a video's cover image, and never on an iframe (sized by CSS) or inline SVG (its viewBox). A content or item source with no id MUST carry width and height (the picker, the cloner and the migration fill them); without them nothing prints and the editor says "Image size unknown". A background image source may carry neither when it has no attachment id: a background shifts nothing. Remote Google review avatars are exempt: their box has a fixed size. No attachment lookup at render. Test: AC-11. Status: built: `includes/media/render-picture.php::sgs_media_img_tag` prints real width and height; the migration gives every image Source an attachment id or its file's own size.
- **FR-49-42** Every resized copy WordPress makes of an uploaded JPEG or PNG MUST be saved as AVIF at quality 60 where the server's image editor supports AVIF, else WebP at quality 82, through core's `image_editor_output_format` and per-format `wp_editor_set_quality` (calling `set_quality()` on an editor is reset when the output format differs); the original upload keeps its format; a converted copy larger than its source is discarded. The attachment's main (full-size) file MUST also get a copy in the modern format at its own size, kept only when smaller than the main file, held in the metadata under its own top-level key `sgs-full-modern` (not in `sizes`, so `image_get_intermediate_size` never hands the AVIF to a caller that asks for the full dimensions, such as the social-preview and email plugins) with the name of the file it was made from, and the srcset entry of the main file MUST point at that copy; the main file itself keeps its format and its address, so product feeds, emails, shared links and social previews keep working. Without it a phone that wants the widest candidate of an upload smaller than the next registered size downloads the original JPEG (Mama's Shop, 2026-11-20: three product and promo photos at about 49 KB each, where the copy is 11.5 KB). A copy whose save fails (the encoder throws, returns an error or leaves a file of 0 bytes) is saved again as WebP at the WebP quality and, if that fails too, in the upload's own format; a 0-byte file is never left on disk and the size always stays in the metadata with its real file, MIME type and filesize. The fallback sits in core's editor, one level below `_wp_make_subsizes`, so uploads, `wp media regenerate` and `wp sgs media modernise` all get it. Host behaviour (Hostinger shared hosting, ImageMagick with AVIF through libheif and libaom, 2026-11-19): the AVIF encoder fails intermittently at 600px and wider with "Tile encoder thread creation failed (8.5002)" when the account's thread limit is reached, which used to leave a 0-byte `.avif` and no size in the metadata, so a phone downloaded the original; ImageMagick passes only `heic:speed` and `heic:chroma` to the encoder (`coders/heic.c`), so libaom's own `threads` parameter, which defaults to the CPU count, cannot be capped from PHP and the fallback is the fix. `wp sgs media modernise` selects an attachment whose resized copies include a JPEG or PNG (every size is made again) or whose main file has no copy and was never checked for one (only that copy is made); `--repair` selects only attachments with a 0-byte or missing resized copy or a registered size absent from their metadata and regenerates just those sizes. An opt-in per-site regeneration (`wp media regenerate --skip-delete`, in batches with `MAGICK_THREAD_LIMIT=1`) rebuilds existing uploads' sizes. Measured on the Hostinger canary (ImageMagick 7.1.2): AVIF q60 is 56% smaller than JPEG q82 at SSIM 0.973, WebP q82 32% smaller at 0.977; AVIF encodes about 0.4 s per 1536px copy. Model: the Performance Team's Modern Image Formats plugin; research `~/.claude/memory/research/2026-11-10-wordpress-local-webp-avif.md`. Test: AC-10 (Bean 2026-11-10). Status: built: `includes/media/class-sgs-media-formats.php` and `includes/media/class-sgs-media-modernise.php` (`wp sgs media modernise`); the save fallback is `includes/media/trait-sgs-media-save-fallback.php::Sgs_Media_Save_Fallback::_save`, used by the editor subclasses in `includes/media/class-sgs-media-editors.php` that `Sgs_Media_Formats::editors` swaps in through `wp_image_editors`; the repair is `Sgs_Media_Modernise::repair_ids`, `repair_problems` and `repair` behind `wp sgs media modernise --repair` (tests: `tests/php/MediaSaveFallbackTest.php`). The full-size copy is `Sgs_Media_Formats::add_full_copy` (on `wp_generate_attachment_metadata`, after the larger-than-source discard) and `Sgs_Media_Formats::srcset_full_copy` (on `wp_calculate_image_srcset`); `Sgs_Media_Formats::delete_full_copy` (on `delete_attachment`) deletes it with the attachment; `add_full_copy` marks the attachment (`sgs_full_copy_checked`) only after a save that worked, so a failed encode is tried again on the next run, deletes the copy of an older main file when an edited image is copied again, and an entry found in the old place (the `sizes` list) moves to the new key without a new encode; `Sgs_Media_Modernise::needs_full_copy` and `full_copy` (which reports `sgs_media_missing_file` for a missing main file) add it to existing uploads (`tests/php/MediaFormatsTest.php`, 24 tests; on local-mamas a new upload got its copy and deleting the attachment deleted it, and Shop's srcset names `photo-gift-heart-438x694.avif` where it named `photo-gift-heart.jpg`, 2026-11-20). A resized copy `discard_oversized` keeps in the source format (the AVIF was larger, common for flat PNG icons) carries `sgs_source_kept`, and `Sgs_Media_Modernise::needs_subsizes` skips it (and skips an entry with no MIME type, which another plugin owns), so `wp sgs media modernise` does not re-make it on every run (MediaFormatsTest 20; a copy kept before the mark existed is re-made once more, then marked). Running the command on a site that never had the opt-in regeneration re-makes every resized copy as well as adding the full-size copy (eye-care-test 68, sandybrown 528, indus-test 45 on 2026-11-21; old files kept on disk).
- **FR-49-43** An image slot's picker MUST offer "Trim empty edges" on a library picture that is a JPEG, PNG, WebP or AVIF, only where the host has ImageMagick (`window.sgsMediaTrim.available`, printed by `Sgs_Media_Trim::print_editor_flag`). It posts the attachment to `POST /sgs/v1/media/trim` (`includes/class-sgs-media-trim.php`, `upload_files` plus `edit_post` on the picture), which trims transparent and near-white edges with `Imagick::trimImage` at a 3% fuzz and saves the result as a NEW attachment beside the original (the original is never changed, the copy takes the original's alt text); the slot's device then points at the copy, keeping its own alt text and focal point. A picture with no empty edge, or one that is a single flat colour, is refused with a message and no copy is made. `src/components/media/TrimEdgesButton.js` is the component; `MediaSlotField` mounts it beside Replace and Remove. Test: `tests/php/MediaTrimTest.php` (needs Imagick: run on the WSL PHP) and `tests/js/media-trim-edges.test.js`. Status: built on branch `fix/w4-trustbar`; not merged, not deployed.
- **FR-49-17** Embeds MUST carry the media element marker, and only YouTube (`youtube-nocookie.com`) and Vimeo (`player.vimeo.com`) URLs are accepted, normalised, with `loading="lazy"`, a strict referrer policy and a title from Alt. The map printed by `sgs/business-info` is not a slot and is outside this allow-list; it moves its width and height attributes to CSS. Test: AC-6, AC-8. Status: built: `includes/media/tier-embed.php::sgs_media_normalise_embed_url` accepts YouTube (`youtube-nocookie.com`) and Vimeo only; `sgs/business-info`'s map iframe carries no width or height attribute (its rules are in the block's `style.css`).
- **FR-49-38** Fill MUST fill a stretched flex or grid row, a definite-height parent and a container whose height comes from its own ratio or min-height (through a grid or flex-column content band), and MUST fall back to a small fixed height, never 0, in a parent with no height, without forcing a shorter row taller (§7.2). Test: AC-27. Status: built: `assets/css/media-base.css` (`.sgs-media-box--fill`, `.sgs-fill-wrap`) and the Fill content-band rule.
- **FR-49-39** `sizes` MUST be derived per §7.6. Test: AC-31. Status: built: `includes/media/render-sources.php::sgs_media_sizes_for_width` derives `sizes`, and `includes/media/render-slot.php::sgs_media_render_slot` prints it.

### Editor

- **FR-49-18** Controls and panels MUST be exactly those in §9, in that order, with those labels, and every §12 walkthrough MUST complete by mouse and by keyboard. Test: AC-12, AC-28, AC-29. Status: built: panels from `src/components/media/panels/MediaPanels.js`, mounted by `src/components/MediaElementPanel.js`; AC-12, AC-28 and AC-29 are run by hand on a mirror.
- **FR-49-19** Visibility MUST come from the one rule table, resolved at the active device and resolved kind. A control that does not apply is omitted. A panel with no controls MUST not mount. Test: AC-13. Status: built: `src/components/media/panels/adopted-disclosure.js` and each atom's disclosure rule; a panel with no rows does not mount.
- **FR-49-20** Every per-device media control MUST use the reworked `ResponsiveOverride` (§9.2). Test: AC-14. Status: built: `src/components/ResponsiveOverride.js`.
- **FR-49-21** A hidden control MUST keep its value. Where a visible field loses to another, its help line MUST say so. Test: AC-14. Status: built: a hidden control keeps its value; `src/components/media/panels/reasons.js` holds the help lines for a field another setting overrules.
- **FR-49-22** Editing on a device MUST write only that device. Test: AC-14. Status: built: `src/components/media/mediaSlotWrites.js` writes one device.
- **FR-49-23** The focal picker MUST show the resolved media and resolved point on every device. Test: AC-15. Status: built: `src/components/media/FocalField.js`.
- **FR-49-24** The editor MUST match the front end for every setting, with no editor-only inline styles; video and embeds preview for real. Test: AC-16. Status: built: `src/components/media/mediaPreview.js` emits the same CSS as the front end; the editor prints no inline style on a media element.
- **FR-49-25** Empty, deleted and missing-alt states MUST behave as §9.5. Test: AC-17. Status: built: `src/components/media/MediaSlotField.js` and `MediaSlotPreview.js`.
- **FR-49-26** All media pickers MUST use `MediaSlotField`; a gate refuses raw `MediaUpload` elsewhere and any second focal shape. `sgs/audio` and the captions `.vtt` picker are allow-listed: neither is media this system prints. Test: AC-18. Status: built: `scripts/check-media-contract.py` refuses a raw `MediaUpload` and a second focal shape; the allow-list, with a reason each, is `scripts/data/media-picker-exemptions.json`.

### Effects

- **FR-49-27** `sgs/media` MUST offer effects via `supports.sgs.fx.motionSurface`, filtered per §10.1 by the kind shown on each device. Test: AC-19. Status: built: `sgs/media` declares `src/blocks/media/block.json::supports.sgs.fx.motionSurface`; the Effects list is filtered per device kind.
- **FR-49-28** The Effects target list MUST contain only parts available in the current state, through a declared `availableWhen` predicate on the part. Background video MUST have a part. Test: AC-19. Status: built: adopted blocks declare each part with `availableWhen: {slot, kinds}`; background video has the `background-video` part.
- **FR-49-29** Parallax MUST offer strength, direction and per-device on or off. Overscan MUST follow §10.2 and travel MUST never exceed it. `backgroundAttachment` MUST become the background slot's Pinned setting (§10.3). Test: AC-20. Status: built: overscan in `assets/css/fx-parallax.css`, Pinned as the background slot's `Pinned` setting. AC-20 measured on a scratch mirror's hero and 3000px containers with page-basis and view-basis parallax on the `background` part, swept in 120 to 160px steps at 1440 and 375: largest gap 0px, no movement under reduced motion. The same sweep on the Eye Care hero runs at the eye-care-test release.
- **FR-49-30** The Background panel MUST show one motion line whose button opens Effects on the Background target (§9.6). Test: AC-21. Status: built: `src/components/media/panels/MotionLine.js`, opening Effects through `src/components/media/inspector-focus-store.js`.
- **FR-49-31** Hover zoom MUST clip to the media on every element offering it. Test: AC-6. Status: built for the adopted blocks; the private zoom copies are removed by the motion package (§10.5).
- **FR-49-40** An effect MUST run only on the devices whose resolved kind it supports, and the Effects panel MUST name those devices when they are not all. Test: AC-19. Status: built: server-side in `includes/motion/class-sgs-motion-device-scope.php`, which prints `data-sgs-fx-off-desktop|tablet|mobile`; the Effects panel names the devices.

### Shape

- **FR-49-32** The old media `shape` attribute, `photoShape` and clip-path presets MUST be removed; Circle is a shape in the Shape grid. `sgs/icon.shape` is unrelated and stays. Test: AC-22. Status: built: no adopted block declares a media `shape` attribute or a clip-path preset; Circle is in `ShapeField`.
- **FR-49-33** Masks MUST come from one registry (§7.5), per device, keeping shadow. Test: AC-23. Status: built: `includes/data/icon-shapes.json` is the one registry (its media shapes are listed in §7.5); `assets/css/media-mask.css` loads only for a masked slot; PHP and JS mask CSS are held equal by `tests/js/icon-shapes-parity.test.js`.
- **FR-49-41** The `filter` atom MUST offer Colour: Natural, Black and white (with strength) and White, one `filter` each. `sgsColourTreatment` migrates to White. Test: AC-30. Status: built: `includes/media/atoms/filter.php`; the migration maps `sgsColourTreatment` to Colour White.

### Cloner and migration

- **FR-49-34** A JSON schema MUST describe a slot; the cloner and `wp-build-page` MUST write through it and refuse unknown shapes. Test: AC-24. Status: built: `schemas/media-slot.schema.json` is generated from `scripts/data/media-slot-properties.json`; `scripts/wp-build-page.js` checks object attributes through `scripts/lib/object-attr-check.js`. The cloner writes every slot through the schema's shapes: `scripts/computed-route/tests/media-write-declared.test.mjs` proves each setting a slot names is declared by its block and each written Source passes the schema and `scripts/lib/object-attr-check.js`.
- **FR-49-35** Every draft pattern in §11 MUST map to its target. Test: AC-24. Status: built: `scripts/computed-route/lib/fill-media.mjs::mediaDecisions` writes through the route modules in `scripts/computed-route/lib/media/`. `lib/media/slots.mjs` picks the slot from `supports.sgs.mediaElements` by placement and kinds. `lib/media/write.mjs` writes the per-device Source with kind from the visible element at 375, 768 and 1440, attachment id and URL, width, height and mime (FR-49-16), Decorative for `alt=""`, Alt and caption. The reader (`lib/fill-read-collect.mjs`) lists the visible media with its placement facts. List items write Source objects through `lib/media/write.mjs::itemSource` (§8.3), a carried logo its `logoSource`, the setting record's instance preconditions the instance image as a Source, and the hero's SVG motion reads `backgroundSource`. The old `Url`/`Id`/`Alt` code (`imageSlots`, `schemaImageSlots`, `idSetting`, `nestedImage`, the `intrinsic-ratio` row and its code) is deleted. The §11 sizing rows (`style-rows.mjs` and `fill-height.mjs`) are read for the slot's Ratio and Height only: `lib/fill-media.mjs::withSizing` reads the node's own element's declared sizes, box, natural size and parent onto its media entry and `lib/media/write.mjs` puts the composed `ratio` and `height` beside the Source (a held setting is kept and noted); every other style property of the node's element, and absorption (`absorb.mjs`), stay with the universal property route and the pure modules, never written twice (`scripts/computed-route/tests/fill-media.test.mjs`, `media-route.test.mjs` and `media-write-declared.test.mjs`).
- **FR-49-36** All saved content, theme patterns and build trees MUST be migrated by one detector (§13), and a zero-old-attribute check MUST pass on every target before old code is removed. Test: AC-25. Status: built: `plugins/sgs-blocks/scripts/migrate-media-system/` (`cli.py check` reports 0 old media attributes on every repo target). The check on each site is run at that site's migration (§13).
- **FR-49-37** Every element in §10.4 MUST adopt the system with exactly the listed specialised controls. Test: AC-26. Status: built: every block in §10.4 is adopted (`scripts/data/media-adoption.json`); AC-26's fixtures are `tests/fixtures/media/`.

## 6. Architecture and decisions

### 6.1 The atoms are the one table

The existing media atoms are extended, not replaced. Each atom is one setting group with a data-only registry entry (`src/components/media/atoms/registry.js`: id, bases, types, scope, attaches-to, requires, reads, disclosure, css), a pure JS logic module, a control, and a PHP twin (`includes/media/atoms/*.php`). Blocks adopt atoms through `supports.sgs.mediaElements`, which stays the slot declaration (§8.3). Their gates (`test-media-attr-parity`, `test-media-enum-vocabulary`, `test-media-emitter-parity`, `check-media-atom-purity`, in `plugins/sgs-blocks/scripts/gates.json`) hold each atom's PHP twin, JS module and vocabulary equal.

What changes in the system as a whole: each registry entry gains a `settings` array, one C1 entry per base (§14.3), plus `effects` and `since`. `scripts/generate-media-attributes.mjs` writes the attributes into each adopting block's committed `block.json` (a drift gate keeps them equal), because over 200 gates and the seeder read `block.json`. No registration-time injector exists, so the database and `block.json` hold the same attribute set. Each atom's PHP twin prints real CSS properties through the shared helpers, so the resolver can route every setting, instead of custom-property values painted by a shared stylesheet. `assets/css/media-base.css` carries the static base rules; there is no generated media stylesheet. Stage A's edits to atoms and shared files each landed behind the atom parity gates and a saved-page fixture proving every existing block rendered the same (§14.1).

### 6.2 What happens to each atom

| Atom | Verdict | Change |
|---|---|---|
| source | Extend | Sibling Tablet and Mobile keys become the `Source` responsive object, each device with its own kind, file and optional alt; owns `Loading`; its URL is escaped (FR-49-12) |
| media-type | Fold | Into `Source.kind`, per device, read from the chosen file and limited to the slot's allowed kinds |
| intrinsic | Fold | `Source` carries width and height |
| meaning | Extend | `Decorative` per slot; `Alt` per slot, with a device's own alt in its Source when its file differs; multi-line Alt |
| object-fit | Extend | Becomes `Fit`; `tile` added on backgrounds, owning `Repeat` and `TileSize`; the controls on image sequence, trust bar, brand strip, card grid, gallery and team member move onto the atom |
| focal-point | Extend | Stores `{x,y}`; keeps its disclosure rule; shows the inherited point on an inherited device; `Repeat` moves to Fit's tile settings and `Attachment` becomes the background slot's `Pinned` (§10.3) |
| box-shape | Extend, split | Becomes the `sizing` atom (Ratio, Width, Height, Min and Max width and height, the §7.2 resolver, every device) and the `shape` atom (Shape, Corners, Border, §7.5); its clip-path presets are deleted |
| media-padding | Extend | Keeps its id; owns Padding and Background colour, which paint on the surface (§7.4) |
| overlay | Extend | Hover form, `OverlayBlend` and the 40 starting strength; mounted on the hero |
| shadow | Keep | Hosts `ShadowControl`; the helper fixes clipping (§7.4) |
| opacity | Extend | Per device; Reset; gains `Blend` |
| svg-presentation | Extend | Keeps text shadow; gains Layer order and SVG parts; its animation moves to Effects' SVG loop (§10.5); its duplicate opacity goes |
| video-behaviour | Extend | Becomes `Playback`, adding the pause button; keeps its lock rules |
| caption | Keep | |
| link | Keep | |
| New: filter | New | Colour: Natural, Black and white (with strength), White, in one `filter`; replaces `sgsColourTreatment` |
| New: layout | New | Alignment and Order, on the layout box |

The emitter kinds of §8 map to the atoms' PHP twins: `plain`, `sides`, `corners`, `shadow` and `colour-states` twins call `plugins/sgs-blocks/includes/helpers-responsive.php::sgs_emit_tier_decls` and `sgs_emit_responsive_css`, `helpers-box.php`, `helpers-border-style.php`, `helpers-shadow-layers.php`, `helpers-shadow-hover.php` and `helpers-hover-state.php`; `sizing`, `focal`, `filter` and `shape` are the twins of those atoms. The editor uses each atom's JS module, plus `src/utils/border-preview.js`, `radius-preview.js` and `spacing-preview.js`; `background-preview.js` is split so `borderPaintPreview` survives. Atom modules and the utilities they import keep `.js` on every import, so the parity gate can load the real modules in Node. The existing parity gates check PHP against JS; `plugins/sgs-blocks/tests/fixtures/media/sizing-cases.json` (§7.2's measured combinations with and without a helper) is the sizing atom's fixture, compared as parsed declarations per property and device. Order is by property, then device (desktop, tablet, mobile), with hover last.

A `plain` setting prints one property per device and nothing else.

### 6.3 Media-first

Without §7.3's triggers there is no wrapper: the `<img>` is the block.

### 6.4 Sizing has no modes

Bean's ruling. Ratio, Width, Height and the limits are separate settings that work together, as CSS itself does: pick a ratio and say how tall it should be, or that it must never go under or over a size. Fit and Focal then decide how the file sits in that shape, so a ratio acts like a crop. The earlier mode chips were rejected for keeping the separation that caused the old problems. It is also what the cloner needs: a draft's properties copy across one to one.

### 6.5 Backgrounds are media

A background is a slot in a real `.sgs-bg-media` element. Only a tiled or pinned image paints with CSS, on that element.

### 6.6 Motion stays in Effects

The Background panel says what the background is; Effects says how it moves. Duplicating controls in the panel was rejected: two controls for one effect can disagree, and each new effect would be built twice.

### 6.7 CSS delivery

Base rules in one small static file, `media-base.css`, loaded on pages with media. Optional parts (mask, overlay, video) load only when printed. Per-instance CSS emits only what is set, through the collector.

### 6.8 One cutover

Existing atoms and shared files are edited in place from the start, each change landing live with the atom parity gates and a saved-page fixture proving every existing block renders the same. New files land unadopted. Adopting the new controls, migrating content and removing old code happen in one release on a short integration branch, driven by scripts (§14.1). At no point do two render paths serve one block.

### 6.9 What is reused

| Part | Verdict | Use |
|---|---|---|
| Motion channels, Ken Burns, parallax runtime | Keep | Plus §10.2 |
| `plugins/sgs-blocks/includes/helpers-instance-scope-hash.php::sgs_instance_scope_hash`, `ShadowControl`, `SgsBorderControl`, `SgsBoxControl`, `SgsLengthControl`, link and caption fields | Keep | Rehosted |
| The media atoms, their registry, generator and parity gates | Extend | §6.1, §6.2 |
| `SGS_Media_Element` | Extend | The one renderer (§7) |
| `src/components/MediaElementPanel.js` | Keep | Its dispatch and "no rows, no panel" stay; it mounts §9.4's panels (`src/components/media/panels/MediaPanels.js`) |
| `plugins/sgs-blocks/includes/class-sgs-css-registry.php::sgs_collect_css`, `helpers-image-dimensions.php`, SVG sanitising (`helpers-svg-kses.php`, `helpers-svg-document.php`, `svg-upload.php`) | Keep | Renderer calls them |
| `sgs_hidden_render_*` (`includes/media/hidden-render.php`), `sgs_allowed_svg_tags` (`includes/helpers-svg-kses.php`) | Keep | Used by the renderer and the SVG sanitiser |
| `includes/helpers-end-shape.php::sgs_end_shape_url` encoder | Keep | Mask data-URIs |
| `helpers-shadow-filter.php` | Keep | Masked shadows |
| `src/components/ResponsiveOverride.js` | Keep | §9.2; shows the true inheritance source per device |
| `src/components/media/FocalField.js` | Keep | The one focal picker (§9.2) |
| `src/components/media/MediaSlotField.js` | Keep | The one media picker (§9.2) |
| `includes/media/cover-crop.php::sgs_media_cover_crop_plan` | Keep | §7.6; the crop plan reads the sizing atom's resolved values |
| `includes/data/icon-shapes.json` | Keep | The one shape registry (§7.5) |
| Shape dividers | Keep | Unrelated to media; untouched |
| `plugins/sgs-blocks/includes/class-sgs-media-element.php::render` | Keep | The per-device kind renderer (§7.1): the image branch prints one `<picture>`, the video branch `<source media>` |
| `src/shared/media/device-video.js` | Keep | The one shared device-video module (§7.1), imported by the hero, container and media views |
| Overlay | Keep | Layer inside the helper |

## 7. Rendering contract

### 7.1 Markup

Nesting is always `figure > a > helper > mask > media element`, omitting levels not needed. One source: `<img class="sgs-media-el" …>`. Different images per device: `<picture class="sgs-media-picture">` around `<source>`s and the `<img>`, with `display:contents`. The `<picture>` generates no box: every setting that paints, moves or is observed (opacity, filter, transform, motion, observers) targets the `<img>`, never the picture. Header and footer row rules targeting direct children are extended to reach the image.

The layout box carries `{uid}`, block classes, the anchor, motion attributes, Order, Alignment, Width, Min width and Max width. A bare media element that is the block's root (no figure, link or helper) carries the block's `extra_class` and `anchor` itself (`includes/media/render-slot.php::sgs_media_render_slot`). The surface carries Height, Ratio, Min height, Max height, Border, Radius, Shadow, Padding and Background. Base CSS sets `box-sizing:border-box`.

`<a>` is `display:block`, takes no paint, and has a focus ring following the radius. Overlay and ring carry `pointer-events:none`. A link on a Decorative image is refused: the editor shows "A linked image needs alt text".

Caption width follows the media, not the space around it. When Width resolves to `auto`, the `<figure>` prints `display:table` and the `<figcaption>` prints `display:table-caption; caption-side:bottom`, Gutenberg's own pattern (`packages/block-library/src/image/style.scss`), so a long caption wraps to the media's width, with `overflow-wrap:anywhere` so one long word cannot overflow. PS-2 proves it in all three browsers, including inside a 200px parent, before WP-2 starts.

**Per-device kinds.** Each device resolves its own kind and file, and only the shown files download (tested in Chrome, Firefox and WebKit). Images for every device that shows one are one `<picture>`; a device that shows another kind or none gets a source with a 1-pixel GIF data URI (FR-49-8), so the `<img>` can be eager where it shows and costs nothing elsewhere. Video files for every device that shows video are one `<video>` with one `<source media>` per device and no catch-all source; when it autoplays, each query also requires `(prefers-reduced-motion: no-preference)`. A device or visitor that matches none downloads nothing, and the browser finds the file while parsing. Its cover image is not a printed `poster` attribute, which downloads on every device: it is a `<picture>` beside the video by the same blank-source rule. The shared device-video module sets the shown video's `poster` to that picture's `currentSrc` (already loaded, so nothing downloads twice), because Chrome paints an opaque panel for `<video controls>` with no frame over anything beneath it; until then, and with no script, the cover sits above the video with `pointer-events:none`. It shows before play, without script and under reduced motion (Slice gate, 2026-11-10). Every video slot needs a cover image. Embeds per device are `<iframe loading="lazy">` siblings; SVG is inline. A breakpoint rule from `SGS_Breakpoints`' fractional queries (`767.98px`, `1023.98px`) shows the right sibling at every width, browser zoom included. Renderer markup carries `sgs-media--renderer`, which `media-base.css` keys the Fit default to. One shared view module replaces both `swapVideoSrc` copies: on a breakpoint change it reloads the video's source selection, pauses any video no longer shown and plays the one shown. A hidden eager `<img>`, a hidden autoplay video and a `poster` all download (tested), so none is printed for a device that does not show it. SVG element ids are prefixed per sibling so parts and animations reach the one showing.

### 7.2 Sizing

Each setting prints its own CSS property; the browser combines them. The base stylesheet sets `height:auto` on the media element first, because a printed `height` attribute otherwise acts as a fixed CSS height (proved in real Chrome, Firefox and WebKit, for img, video and inline svg (iframe: Width 100% only, per the embed rule): all 12 combinations of Ratio, Width, Height and limits, with Cover and Contain, resolve as this table says; WebKit video `object-fit` and `object-position` crop the same as img (PS-2)). Ratio, Width, Height, Min width, Max width, Min height and Max height can all be set, per device, in any combination. Three rules fill the gaps CSS leaves: this one, the helper's file ratio and Fill. The layout box and the media element are flex and grid items in many rows, where the browser's `min-width:auto` stops them shrinking below their natural size and overflows the row (proved in Chrome, Firefox and WebKit). The base stylesheet therefore sets `min-width:0` on the layout box and the media element; a Min width the user sets replaces it. The helper is a one-row grid (`grid-template-rows:minmax(0,1fr)`), so a Ratio on the helper crops the media into it and a helper with no Ratio keeps the file's own size; the media rule inside the helper has specificity (0,1,0), because a theme's `img{height:auto}` beat the earlier zero-specificity form. `scripts/tests/test-media-base-css.mjs` measures both in Chromium, Firefox and WebKit.

| What is set | Result |
|---|---|
| Nothing | The file's own size, `width:auto; max-width:100%`, so a 300px file draws at 300px and shrinks with its container |
| Ratio only, or Height only | Width defaults to 100% of the space; the height follows from the Ratio, or is as set |
| Ratio and Height | Width defaults to `auto`, so it follows from the two: 1:1 and 300px tall is 300 by 300. It never exceeds the space (`max-width:100%` stays), and a taller-than-wide Ratio crops |
| Ratio and Width | Height follows from the two |
| Ratio, Width and Height | Width and Height win. Ratio is kept, and its field says it is not in use |

The default width is resolved per device from the resolved values: `auto` when nothing sizing-related is set or when both Ratio and Height are, otherwise 100%. A Width the user sets always wins. A helper printed when nothing sizing-related resolves at a device also prints `width:fit-content`, so a small file keeps its own size and a large one stays within the space (PS-2: 108 of 108 browser cells). Width `auto` with a Height and no Ratio keeps the file's proportions. Width `auto` with a Max height narrows the box rather than cropping it, so any control that sets Width auto says so. Limits apply on top in every case: with Ratio 16:9 at 100% width and Max height 300px, the box stops at 300px and the picture crops into it. A narrower device cancels an inherited value with `auto` (Height, Width), `natural` (Ratio, printed as `aspect-ratio:auto`) or `none` (Max width and Max height print `none`; Min width and Min height print `0`, because `min-width:none` is not valid CSS).

Height has one extra choice, **Fill** (labelled "Match its space"), meaning the height the surrounding layout gives it. Ratio does not apply while Height is Fill.

An embed with nothing set is `width:100%; aspect-ratio:16/9`, printed as CSS on every embed. The renderer prints no `width` or `height` attribute on an iframe (an attribute acts as a CSS width). An embed never prints `width:auto` unless both Ratio and Height are set, because only Chrome transfers a ratio through an auto width on an iframe. An SVG with nothing set keeps the width and height its own markup carries, or its viewBox size when it has none. Where a slot has a wrapper and no helper (a group of per-device siblings, a figure, a link), Width prints on the wrapper, and the sizing atom also prints `width:100%` on the `.sgs-media-el` inside it at every device where a Width resolves (`width:auto` where a narrower device unsets it), so an SVG whose markup says `width="100"` fills the box the Width sets (`includes/media/atoms/sizing.php::sgs_media_atom_sizing_emit` and its JS twin; `tests/php/MediaAtomEmittersTest.php`, proved live at 375, 768 and 1440 with a no-Width control).

A helper has no proportions of its own. When the helper is printed with a Height and no Ratio, the renderer prints the file's own ratio as `aspect-ratio` on the helper, per device, so the media keeps its proportions. Without this a helper at Height 300px draws 600 by 300 where the bare image draws 533 by 300 (measured in real Chrome in a 600px parent). Ratio with Height holds through `<figure>`, `<a>`, `<picture>` and the helper, 300 by 300 each.

Fill means the height the surrounding layout gives the media. The helper prints `height:auto; min-height:100%; flex:1 1 auto; align-self:stretch`, the media is absolutely positioned inside it, and a `::before` with `display:block; height:var(--sgs-media-fill-floor, 12rem)` gives it a floor. When the slot is the only inner block of an `sgs/container` with a px `minHeight`, the renderer prints `--sgs-media-fill-floor` per device as that container's content height (min-height less its top and bottom padding and border, taken at their largest so it never overgrows the box; `Sgs_Layout_Width::fill_floor()`); otherwise the floor is 12rem. A floor taller than the container's own content made a 140px circle 192px tall (AC-25, indus-test). A ratio floor cannot be used: `padding-top:66.667%` forces a row beside 200px of text to 400px (measured). When Width is set it is also printed as `max-width`, because `flex:1 1 auto` would ignore it. An explicit `height:100%` is never printed on the helper: on a flex item it switches off stretch (measured 367 against a 700 row). Fill takes the height of a definite parent, a stretched flex or grid row, an aspect-ratio parent, and a flex-column or grid parent with a min-height; with no height anywhere it is its floor tall (12rem unless a parent min-height sets one, above), and the editor says: "This layout gives the photo no height. Pick a Height instead." The floor is real: a stretched row whose other items are shorter than 12rem is raised to 12rem; a fixed-height row smaller than 12rem is not, because stretch wins. A percentage cannot see a min-height, so a content band whose height comes from a min-height, a Ratio or a stretched row MUST be `display:grid` (one column) or a flex column. A `<figure>` or `<a>` around a Fill helper gets `.sgs-fill-wrap` (`display:flex; flex-direction:column; flex:1 1 auto; align-self:stretch; min-height:100%; min-width:0`); an `<a>` inside such a figure prints `flex:1 1 auto; display:flex; flex-direction:column; min-height:0`, and the helper inside a wrapper prints `min-height:0`. Without them a caption overflows the row and a linked helper collapses (PS-2). Two static low-specificity rules in `media-base.css`, shared by the front end and editor, carry this: `:where(.sgs-container__inner:has(> .sgs-media-box--fill, > .sgs-fill-wrap)){display:grid;grid-template-columns:minmax(0,1fr)}` and the `.sgs-fill-wrap` rules. Min height on the surface is its floor. PS-2 proved it on 13 layouts and the figure and link wrappers in all three browsers. `height:stretch` and `-webkit-fill-available` are not used (Firefox and WebKit do not support them consistently).

The editor uses the same CSS.

### 7.3 When the helper is printed

The helper is printed if, at any device, on resolved values, any of these hold: Height is `fill`; `OverlayColour`, `OverlayGradient` or a hover form is set; Shape is a mask shape (not none, circle, ellipse or pill); the media part has hover scale above 1, Parallax, Ken Burns, a clip entrance or an effect that paints a layer (sheen, glare, ripple, curtain, surface treatment). A caption or link never causes it. Once printed, it is printed for all devices and takes box paint at all devices.

### 7.4 What paints where

| Setting | Without helper | With helper |
|---|---|---|
| Width, Min width, Max width, Alignment, Order | Layout box | Layout box |
| Height, Ratio, Min height, Max height | Media element | Helper |
| Border, Radius, Shadow, Padding, Background | Media element | Helper |
| Fit, Focal, Opacity, Blend, Filters | Media element | Media element |
| Overlay | n/a | Without a mask: helper `::after`. With a mask: `.sgs-media-box__mask::after` |

With the helper and no mask, it has `overflow:hidden; overflow:clip`, as core Cover does, so sticky children keep working. With a mask, the mask layer clips.

**A frame the block owns.** A block that paints Padding, Height or Ratio on its own box around the picture (the card grid's `.sgs-card-grid__image-wrap`; a form tile's own padding) declares it on the slot as `frame: ['Padding', 'Height', 'Ratio']`. The `media-padding` and `sizing` emitters then print none of those on the picture, which fills the box (width 100%), in PHP (`includes/media/media-values.php::sgs_media_frame_owns`) and in the editor (`src/components/media/emit/core.js::frameOwns`). A slot with no `frame` prints every setting on the picture as the table says. Background is not part of it: the picture keeps its own.

Spacing around a slot belongs to the parent's gap or Alignment. The cloner never writes a margin onto a slot.

### 7.5 Shapes

Registry: the existing `includes/data/icon-shapes.json`, read by PHP and JS already, gains `proportions`, `paint`, `ratio` and `surfaces` per entry: `{slug, label, d, proportions, paint, ratio, surfaces}`; mask entries keep today's `d` key (one closed path), and radius entries (circle, ellipse, pill) have none. `proportions` is `stretch` or `keep`. `surfaces` lists where a shape appears; `src/utils/icon-shapes.js` shows icons only those marked for icons, so new shapes do not reach the icon picker. `ratio` is the Ratio written when the shape is picked, as Circle does; an empty `ratio` writes none. `proportions` is the shape's default (`keep` for squircle, hexagon, diamond, octagon and star); Keep proportions is offered on every mask shape. `paint` is `radius` or `mask`. Media shapes: circle, ellipse, pill, squircle, arch, hexagon, diamond, octagon, star, tag, speech bubble, ticket and three blobs (today's file holds hexagon, diamond, octagon, star and blob). The `surfaces` filter and the icon readers' tests (`IconOutlineShapesTest`, `tests/js/icon-shapes-parity.test.js`) change in the same commit as the first added shape, or those tests fail. Shape dividers and the buybox sticker keep their own geometry.

A person looks in one grid and picks a shape; how it is drawn is hidden. Circle, ellipse and pill are drawn with `border-radius` on the surface, needing no helper and keeping ordinary borders and shadows. Picking Circle also sets Ratio 1:1 at that device, when no Ratio is set, as one undo step. Everything else is a mask.

Keep-proportions masks use `mask-size:contain` and an encoding without `preserveAspectRatio="none"`.

Mask structure: helper (shadow as `filter:drop-shadow`, through the shared follow-the-shape output: `helpers-shadow-filter.php::sgs_shadow_decl_map` and its twin `src/utils/shadow-output.js::shadowDeclMap`) > `.sgs-media-box__mask` (the mask, the media, overlay and zoom).

While a mask shape is on: Corners is omitted, and any stored radius kept and noted. Shadow's Spread, Inset and Raw CSS are omitted with "Shadows follow the shape". Padding sits on the helper. Border is omitted with a mask shape, with the note "Borders are not available on this shape. Choose Circle, Ellipse or Pill to keep a border." Circle, Ellipse and Pill keep ordinary borders. Shape is per device; `none` at a device clears it. Embeds cannot be shaped except by circle, ellipse and pill.

### 7.6 Sizes attribute

Derived, never typed, on every `<source>` and `<img>`, per device. The slot's width is the smaller of its own Width and Max width and the box it sits in. The box comes from the layout the page renders, which the server knows (the way WordPress's Enhanced Responsive Images derives `sizes`): `includes/media/layout-width.php::Sgs_Layout_Width` keeps a stack of the blocks being rendered and holds, per device, a width model `min(cap, vw * 100vw + offset)` for each block's own box and for the row and grid cell its children sit in. `sgs/container` contributes its Max width, its content band (`normal` and `wide` read the theme's `settings.layout.contentSize` and `wideSize`, which a client snapshot may override; 1200 and 1400 when unreadable), its horizontal padding, and for a grid its column count per device less the column gaps. A child with its own child sizing (fill, fixed, span) takes the row, not one cell, and a root block with `align: wide` is capped at the wide size. A grid whose tracks are all `fr` (`gridTemplateColumns`) bounds a cell by its widest track, and a grid whose tracks are all px (`574px 522px`, `minmax(0, 341px)`) caps a cell at the widest px track (`Sgs_Layout_Width::px_tracks`); a grid of auto-fill tracks (`repeat(auto-fill, minmax(170px, 1fr))`, also with `min(170px, 100%)` as the minimum) has a column count that follows the viewport, so its cell is printed as one `(min-width: Npx)` entry per column count, each an exact `calc()` for that count: `n` columns start where the row is `n * (minimum + gap) - gap`, the cell is `(row - (n - 1) * gap) / n`, at most eight counts are printed, and the one-column count is the unconditional last entry (no browser needs `round()` or typed arithmetic: Chromium 145 and 157 reject `round()` inside `sizes`, Firefox 146 accepts `round()` but rejects the length-over-length division the column count needs, and only WebKit 26 accepts the whole form, so a `round()` form would fall back to `100vw` in two of the three). `sgs_media_combine_sizes` puts each device's entries under that device's viewport range (`(max-width:767.98px) and (min-width: 608px) …`), dropping a count that starts above the device and every count below the one covering its narrowest viewport. A gap that is not a plain length is read from the theme's spacing sizes (`var:preset|spacing|40`, `var(--wp--preset--spacing--40)`, a `clamp()` as its smallest and largest px): the cell uses the smallest gap and the column count the largest, and a gap of unknown size keeps the cell at the row. Auto-fit collapses empty tracks, so its columns are capped at the item count, which is known only when every child is a plain `sgs/` block with no child sizing; otherwise the cell stays at the row. A single-expression place (the `max()` of a px figure and a model) takes a grid cell as `min(2 * minimum + gap, row)`, which no cell exceeds. A minimum column width (`minColumnWidth`) or a mix of `fr` and px tracks leaves the cell at the row. Padding and gap are always taken at their smallest, so each figure stays an upper bound. A container whose Scroll sideways is on at a device (`scrollSideways`, `includes/container-scroll-row-css.php`) holds each child to one item width: the px `scrollItemWidth`, a `%` of the row, or 80% of it when none is set. A layer block's `layerWidth` (`sgs/decorative-image`) holds everything inside it to that width when it is px, a `%` of its box or a `calc()` of the two (`Sgs_Layout_Width::row_share`); `max-content` leaves the box as it is. Any other block's `maxWidth` (one px figure per device, a bare number is px; the framework's wrapper convention) holds everything inside it too. A product list (`woocommerce/product-template`) divides by its collection's `displayLayout.columns` on desktop only, because its CSS drops columns on narrow screens, after taking off WooCommerce's own 20px (1.25rem) gap between items; the gap is taken as 0 under the theme's shop layout or product rail (`sgs-shop-layout`, `sgs-product-rail`, which set their own gap) and where a block gap is set; a list with its own column count (`sgsShopGridColumns`) divides by that count on each device it covers, over any other layout; the product rail is left out. An item in an item-set block divides the box by its column count, unless the block passes a card width for that device (`item_set.item_width`, which the gallery fills from `scrollItemWidth` on the devices whose layout is a swipe row): the card is held to that width, a px figure, a `%` of the row, a `calc()` of the two (read through `Sgs_Layout_Width::row_share`) or a `vw` figure (at most `100vw`), and the column division is skipped, because a set track does not shrink with the column count. A width that is a token or unknown falls back to the column division. An item-set block may also pass `item_set.item_cap`, a px width every item stays within (the brand strip passes its Max height: the logo box is at most that wide). A slot with a px Height and no Width is held to `Height x image ratio`, as if that were a Max width, because the width follows the image. A block that knows its slot's box better than the row passes it as the render context's `avail` (per device models): the responsive logo passes its px width tiers, its Max width tiers and its Max height times the widest file shape, each inherited from wider devices (`includes/helpers-logo-media.php::sgs_logo_avail`), and the buybox thumbnail strip passes the gallery column divided by `thumbsPerRow`, or capped at the thumbnail size (`galleryThumbSize`, default 64px, at least 48px), each times the selected thumbnail's scale (`src/blocks/buybox/gallery-width.php::sgs_buybox_thumb_avail`). The product card thumbnails pass the attachment and its `woocommerce_thumbnail` size name, so the `srcset` holds the square crops the strip draws, not the full photo's shapes: a file may carry `size` (a registered image size name, kept only with an attachment id) and `render-picture.php::sgs_media_file_size` hands it to `wp_get_attachment_image` and `wp_get_attachment_image_srcset`, `full` when unset. `includes/media/render-sources.php::sgs_media_width_model` builds one slot's box model from these parts, for both `sizes` and the crop plan. Every figure is an upper bound: a length that is a token or unknown is left out, so the box is never taken narrower than it is drawn and the chosen file is never smaller than the drawn width. Printed forms: a capped full-width box `(max-width: Wpx) 100vw, Wpx` (WordPress's own form, `media.php::wp_calculate_image_sizes`); a fluid box `calc(100vw - 64px)` or `min(584px, calc(50vw - 16px))`; a Width in `vw` as given; a `%` Width takes that share of the box; `rem` and `em` at 16px. An `<img>` or `<source>` that several devices share prints every device's value under its viewport range, `(max-width:767.98px) A, (max-width:1023.98px) B, C` (`render-picture.php::sgs_media_combine_sizes`), where it printed the desktop value for all. When no block is rendering around the slot the layout is unknown and the box is `100vw`, as before. Backgrounds keep `100vw`. Lazy images are prefixed `auto, `, as `wp_img_tag_add_auto_sizes` does. Status: built (layout-aware `sizes`, `AC-31` extended by `tests/php/MediaLayoutSizesTest.php`). Cover-cropped images are sized by the crop plan (the paragraph below). Attachment-backed images and each `<source>`'s `srcset` come from `wp_get_attachment_image` and `wp_get_attachment_image_srcset`, with the derived `sizes`, `loading`, `fetchpriority` and `decoding` passed in `$attr`; only external URLs and inline SVG are built by hand. A fixture runs `wp_filter_content_tags` over the markup to show the core filters leave it correct.

The live check is `scripts/check-image-sizes.mjs`: it loads each page in `scripts/data/image-sizes.json` at 375, 768 and 1440px on a 1x screen, reads every `img.sgs-media-el` that has `sizes`, takes the `sizes` entry the browser uses and compares the width it asks for with the width the image needs (its drawn width times its cover-crop factor). An image asking for more than 2x what it needs, or less than 0.85x, is a finding. Findings are keyed by page, width, block and file; a site's baseline holds the known ones, and the check fails on a new finding or on a known one more than 10% worse. `--update-baseline` only drops fixed findings and records improvements, `--seed` writes a site's first baseline, and `--selftest` runs the offline cases. `deploy_verify.py::step_image_sizes` runs it after the upload for any target with a baseline, alongside the page-weight gate (`--page-weight`, and every `--motion-qa-tier full` run). It reads a photo's drawn width as its own content box times any scale on it or an ancestor (a tilted card is judged by its photo, not its rotated outline). Status: built; the one known finding on `local-mamas` and `mamas-test` is a homepage card at 1440px (0.79x: a portrait photo with a relative Height, whose box shape the plan cannot know; the browser still picks a file wider than the photo needs on a 1x screen, and Bean chose on 2026-12-18 to keep it tracked rather than send every such photo's largest file).

A cover-cropped image needs a file as wide as the whole picture at the scale that fills the box, not the box's own width, so `includes/media/cover-crop.php::sgs_media_cover_crop_plan` works out that width per device and prints it, and the image carries `data-sgs-cover-crop`, which removes the `auto` core adds to a lazy image (`auto` reads the box width and picks a file that is too small; the marker is set whenever the plan widens, whether it prints a figure or leaves the attachment's own hint). The box width comes from, in order: a px Width (else a px Max width); the width model of the box the slot sits in (`$boxes`, from `sgs_media_width_model`) times the crop factor `image ratio / box ratio`; or nothing. With no Ratio and no Height the box takes the image's shape and nothing is cropped, unless the host block's stylesheet draws the slot in a frame of fixed shape: the block then passes that shape as the render context's `frame_ratio` (`w / h`), and the plan reads it as the Ratio of each device whose slot sets no Ratio and no Height (the buy box passes `1 / 1` for its square main-photo frame unless the `main` slot sizes the photo, `src/blocks/buybox/render.php`; the slot prints no Ratio rule of its own). With a px Height and no Width the width follows the image but the container may clamp it, so the file is `Height x image ratio` wide either way. With a px Height and an explicit `auto` Width the box takes the container's width (the file's own at most), so the figure is `max(Height x image ratio, <container model>)`. A fill Height inside a container that has a `boxAspectRatio` and no other child takes the parent's ratio as its box ratio (`Sgs_Layout_Width::box()`; with a border or padding only when the ratio is 1 or wider, since the inset can only make a portrait box taller than the ratio says), and prints `max(<floor> x image ratio, <model x crop factor>)`: the fill helper is never shorter than its floor (`media-base.css`, `.sgs-media-box--fill::before`; the parent's content height from its px `minHeight`, `Sgs_Layout_Width::box()['floor']`, else 12rem), so a small box is still that tall and its crop is that wide. When that parent also has a px `minHeight`, no width of its own and sits in a `stack` whose `alignItems` is not stretch, it is `minHeight x ratio` wide (less border and padding), which caps the box model. A parent's `minHeight` alone is a floor on the height, and the drawn width grows with the height, so it is never used as a bound. A relative Height, a fill Height with no such parent, or a width that is not px with no layout model, leaves the box shape unknown: a landscape image then keeps the attachment's own hint with `auto` removed, and a portrait image keeps `auto`. A device that does not crop prints its own box model beside the ones that do, and the element prints one value per device through `sgs_media_combine_sizes`.

The Stage B measurement script (`measure4.mjs`) decodes each downloaded file and counts a load as avoidable oversize only when the file is at least 1.5 times the width the image needs (for a cover crop, the width of the whole picture at its filling scale), a smaller candidate was adequate, and no other image on the page that loaded the same URL needs a file that large (a lazy image reuses a file an eager image already fetched). It measures every path in one browser context, and a browser reuses a larger candidate it already cached from an earlier page (a hidden duplicate on the home page loads a logo's 500px file, then the brands page takes that file for a 167px cell), so `measure5.mjs` opens a fresh context per page, which is how a first visit loads.

### 7.7 Loading and priority

Per slot, first match wins:

1. Inside a hidden surface (mega panel, drawer, modal, wishlist panel, cart): lazy; claims nothing.
2. A REST render, or a page the motion renderer has not armed: lazy, never high, whatever the Load priority (no page around the block).
3. Slot's Load priority is Load first: eager, lead candidate. Load later: lazy.
4. Inside a loop and past the loop's first three items: lazy, claims nothing, whatever the fold says (Load first in rule 3 still wins). A loop is one post or product template (`core/post-template`, `woocommerce/product-template`; every template, a nested one included, is its own loop, opened by `Sgs_Motion_Loop_Delays::enter_template` unless another filter short-circuited that block's render) or one product or collection `sgs/card-grid`; `sgs/post-grid` opens its own around its cards and names each card's post with `loop_item( get_the_ID() )` before the card renders. `sgs/card-grid` and `sgs/post-grid` close their loop in a `finally` block, so a card that throws cannot leave it open. An item is a distinct post ID, counted in the order its first slot resolves (`get_the_ID()`, or the product a card-grid names with `SGS_Media_Priority::loop_item`); a second slot of the same item is the same item, a hidden slot spends no item, and a slot whose item has no ID is not counted. The threshold is `apply_filters( 'wp_omit_loading_attr_threshold', 3 )`, WordPress core's own default, so a Shop page of twelve products prints three eager images and nine lazy ones. A second loop on the page starts again at item 1, while the page-wide cap in rule 5 and the single lead (below) still count across loops. A slot outside every loop is not affected.
5. Above the fold: eager, at most `sgs_eager_image_limit` (16) images per page. Above the fold is Bean's rule (2026-11-09), shared with the motion rule: the page's first top-level content sections, template parts excluded, including every loop item in them. The count is the page's measured section count from the editor's fold scan on save (`plugins/sgs-blocks/includes/motion/class-sgs-fold-scan.php::section_count` (`Sgs_Fold_Scan`), post meta `_sgs_fold_sections`), falling back to two. The test is `plugins/sgs-blocks/includes/motion/class-sgs-motion-fold.php::is_above_fold` (`Sgs_Motion_Fold`), a pure function of the parsed block tree, called as `Sgs_Motion_Renderer::arm_first_section` calls it.
6. Otherwise lazy.

The resolver calls that function once per request. Sections are matched to the armed tree by identity, not by opening order, so blocks the theme renders outside the content tree (header, footer, drawer) never take a section (PS-5 found the header taking the first section on template pages; fixed). A slot with different images per device counts as one image, and eager and high apply only on the devices that show an image (§7.1). A block rendered with no page around it gets lazy and never high: the resolver reads `REST_REQUEST`, the renderer's armed state and `Sgs_Motion_Renderer::in_above_fold()`, and unarmed, REST or a position past the tree means lazy. SGS's own fragment caches are hidden surfaces (rule 1); another plugin's fragment cache replays what it stored, so it is outside this guarantee.

The lead is the first eager image that is not `logo`, `layer` or a brand strip. One per device takes `fetchpriority="high"`: a slot's photo and video cover both carry it, and each device resolves only the one it shows (the other is the blank source there), so a phone's visible cover is prioritised and no device fetches two; only if at least 50,000 square pixels (WordPress's `wp_min_priority_img_pixels` default). The renderer consumes a per-request claim, so two identical blocks sharing a scope hash cannot both take it. A lead is a real element the browser's preload scanner finds, so no preload link is printed for it; the one exception is a pinned or tiled lead background, which paints from CSS and prints its own preload link (`includes/media/render-background.php::sgs_bg_media_preload_links`). Ken Burns on a lead image defaults off.

**Head preload of the lead.** The page output buffer adds `<link rel="preload" as="image" fetchpriority="high">` for the lead right after `<meta name="viewport">` (so `sizes` resolves at the device's width), copying the image's `src`, `srcset` and `sizes` as `href`, `imagesrcset` and `imagesizes` so the browser fetches the file it will draw. Without it the browser finds the `<img>` only when the HTML reaches it, which on a page with its CSS inline can be hundreds of kilobytes in (Mama's Shop: the first product image behind about 970 KB of CSS, requested only as the HTML finished arriving). The lead is read from the finished page: the first `<img>` in the body with `fetchpriority="high"`, whichever block printed it. No preload is added when that image is lazy, has no `src` or one that is not an http(s) or site-relative address (a `data:` placeholder), sits in `<noscript>` or `<template>`, sits in a `<picture>` with `<source>` children (the preload cannot know which source the browser chooses), or is already preloaded; a page without one is returned byte for byte. Status: built: `includes/media/lead-image-preload.php::sgs_lead_image_preload`, called by `class-sgs-css-registry.php::sgs_css_inject`; `tests/php/LeadImagePreloadTest.php` (16 tests).

Not built: an unwrapped SGS picture with a set height loses it on shop pages to WooCommerce's `.woocommerce img { height: auto }`. A blanket two-class selector broke the buy box photo frame and Eye Care's header logo; make it opt-in for a plain `img` in `includes/media/render-slot.php`, explaining the logo first.

Not built (optional): a template page with no measured fold counts the first two sections, so on Shop the gift promo image loads eagerly although it sits far below the screen.

### 7.8 Backgrounds

```
<section class="…{uid}">
  <div class="sgs-bg-media">picture, video, svg or tile layer</div>
  <span class="sgs-bg-overlay"></span>
  content
</section>
```

`.sgs-bg-media` is the one background element (nothing paints a background on the block's root `::before`), keeping stacking of media, overlay, content and shape dividers. The element clips as §7.4's helper does. Spacing inside the section is padding: a first child's margin collapses through the section and lifts the background away from its top edge (PS-10). Tile: `background-image` on the element, with Repeat and TileSize. Pinned: the same CSS background with `background-attachment: fixed` (§10.3). Actual size: `object-fit:none`. Backgrounds default to Decorative, which a content photograph can switch off. A background has no alt requirement, and a background image with no attachment id may carry no width and height (it shifts nothing).

### 7.9 What each kind needs

The same setting needs different code per kind. The emitter and renderer follow this table.

| Setting | Image | Video file | Embed | SVG |
|---|---|---|---|---|
| Printed as | `<img>`, `<picture>` | `<video>` | `<iframe>` | inline `<svg>`, viewBox kept |
| Ratio, Width, Height, limits | CSS | CSS | CSS | CSS |
| Fit | `object-fit`, all five | `object-fit`, all five | Not offered; the player scales itself | `preserveAspectRatio`: Cover is `xMidYMid slice`, Contain is `xMidYMid meet`; only those two offered |
| Focal | `object-position` | `object-position` | Not offered | Not offered |
| Border, Corners, Shadow | CSS | CSS | CSS | CSS |
| Background | CSS | CSS | Not offered | CSS |
| Opacity, Colour | CSS | CSS | Not offered | CSS |
| Blend | `mix-blend-mode` | `mix-blend-mode` | Not offered | Not offered |
| Overlay | Helper layer | Helper layer, `pointer-events:none` | Helper layer, `pointer-events:none` | Helper layer |
| Mask shapes | Yes | Yes | No | Yes |
| Hover zoom, Parallax | Transform | Transform | Not offered | Transform |
| Ken Burns | Transform | Not offered | Not offered | Not offered |
| Loading | Priority, per §7.7 | The cover `<picture>` is the candidate; `<source media>` per §7.1 | `loading="lazy"` | Not applicable |
| Alt | `alt` | `aria-label` | `title`; warns when empty | `role="img"`, `aria-label` |
| Playback | n/a | Element attributes, optional pause button | URL parameters (autoplay, mute, loop, controls, start) | n/a |
| Per-device files and kinds | `<source media>`, blank source where another kind shows | `<source media>` in one `<video>`, no catch-all | Lazy sibling | Inline sibling |

## 8. Data model

Names are `{prefix}{Base}`, first letter lower-cased when the prefix is empty: `sgs/media`'s slot has no prefix, so its attributes are `source`, `alt`, `decorative`, `fit`, `focal`, `ratio`, `alignment` and so on. R = responsive value. Item-set blocks (§8.3) carry the block-level settings with the item prefix and have no block-level Source, Alt, Decorative or Focal: those live in each item.

| Base | Type | Valid | Default | CSS | Paint node | Emitter | Hover form |
|---|---|---|---|---|---|---|---|
| `Source` | R object | `{kind,id,url,width,height,mime,alt,poster:{id,url,width,height},captions:{id,label,lang},markup}`; `kind` is one of the slot's allowed kinds; `alt` only when the file differs from the device it would inherit | empty | none | n/a | none | |
| `Alt` | string | the slot's alt; a device's `Source.alt` overrides it | `""` | none | n/a | none | |
| `Decorative` | boolean | | false; backgrounds true | none | n/a | none | |
| `Fit` | R string | `cover`, `contain`, `fill`, `none`, `scale-down`; image backgrounds add `tile`; SVG `cover`, `contain` only | `cover` through a zero-specificity base rule; an unset Fit prints nothing | `object-fit` | media | plain | |
| `Focal` | R object | `{x,y}` | centre | `object-position` | media | focal | |
| `Height` | R string | length, `fill` (labelled Match its space), `auto` | empty | `height` | surface | sizing | |
| `Ratio` | R string | `w / h`, `natural` (labelled Photo's own) | empty | `aspect-ratio` | surface | sizing | |
| `Width`, `MaxWidth` | R string | length; Width `auto` | empty | matching | layout | sizing | |
| `MinWidth` | R string | length, `none` | empty | `min-width` | layout | plain | |
| `MaxHeight`, `MinHeight` | R string | length, `none` | empty | matching | surface | plain | |
| `Alignment` | R string | `start`, `center`, `end` | empty | `margin-inline-*` | layout | plain | |
| `Order` | R number | -20 to 20 | empty | `order` | layout | plain | |
| `Radius` | R corners | corners | empty | `border-*-radius` | surface | corners | |
| `BorderWidth` | sides | 0 to 40px (not per device) | 0 | `border-*-width` | surface | sides | |
| `BorderStyle` | string | core styles | `solid` | `border-style` | surface | plain | |
| `BorderColour`, gradient forms | string | token, hex, `rgb()`, gradient; a gradient paints as the surface's `background-image` over the border box with a transparent border, resting and hover | empty | `border-color` | surface | colour-states | yes |
| `Padding` | R sides | 0 to 500px | empty | `padding-*` | surface | sides | |
| `Background` | string | token, hex, `rgb()` | empty | `background-color` | surface | plain | |
| `BoxShadow`, `BoxShadowColour` | per `ShadowControl`; the Hover panel owns lift, so the generator writes lift off | | | `box-shadow` | surface | shadow | yes |
| `Opacity` | R number | 0 to 100 | 100 | `opacity` | media | plain | |
| `Shape` | R object | `{shape,proportions}` | none | `mask-image` or radius | mask | shape | |
| `OverlayColour`, `OverlayGradient` | string | token, hex, `rgb()`, gradient | empty | colour | overlay | colour-states | yes |
| `OverlayOpacity` | R number | 0 to 100; 0 at a device clears it; the first colour picked writes 40 in the same undo step | 100 | `opacity` | overlay | plain | |
| `OverlayBlend`, `Blend` | string | CSS blends | empty | `mix-blend-mode` | overlay, media | plain | |
| `Colour`, `Greyscale` | R string, number | `natural`, `greyscale`, `white`; strength 0 to 100 with greyscale | `natural`, 100 | `filter` | media | filter | |
| `Repeat` | R string | `repeat`, `repeat-x`, `repeat-y`, `no-repeat`; background slots only | `no-repeat` | `background-repeat` | media | plain | |
| `Pinned` | boolean | background image slots only; not with Parallax | false | `background-attachment` | media | plain | |
| `TileSize` | R string | length, `auto`; background slots only | `auto` | `background-size` | media | plain | |
| `Loading` | string | `auto`, `first`, `later` | `auto` | none | n/a | none | |
| `EmptyState` | string | `''` (draw nothing) or `tile`; content slots only (a hero's picture cell, `sgs/media`) | `''` | none | n/a | none | |
| `EmptyLabel` | string | the text on the tile; the picture icon when empty | `''` | none | n/a | none | |
| `Playback` | object | `{autoplay,muted,inline,loop,controls,lazy,start,pause}`; `pause` shows a pause button on autoplaying video, off by default; an autoplaying embed prints without autoplay and the view module starts it unless the visitor prefers reduced motion | per kind | none | n/a | none | |

`EmptyState` (the `empty-state` atom, `includes/media/atoms/empty-state.php`, `src/components/media/atoms/empty-state.js`) is the one atom whose output is markup, not CSS: unset, a slot whose source is empty or deleted prints nothing; set to `tile`, `sgs_media_render_slot()` draws `includes/product-card-no-photo.php::sgs_product_card_no_photo_markup()` (the label, else the picture icon) in the slot's own frame, as a span inside the slot's span element (valid nesting; the label is real text exposed to assistive tech, the label-less icon is `aria-hidden`; the product card's own tile stays a div), so Ratio, Width, Height, corners, border and shadow shape it like a picture and the hero's grid cell prints (`tests/php/FixR106Test.php`). Its C3 emitter prints nothing and its static rules sit in `assets/css/media-base.css` (`.sgs-media-empty`). Colour prints one `filter`: `grayscale(N%)` or `brightness(0) invert(1)`. Hover rules sit inside `@media (hover:hover)` with a 200ms transition, removed under reduced motion. Overlay hover is a second colour in the overlay's control, which is all a darker-to-lighter hover needs. All other hover behaviour (zoom, brighten, grey-to-colour) is the Hover panel's.

Device or global: every setting marked R is per device through `ResponsiveOverride`; every other setting applies to all devices and says so off Desktop.

Defaults: Fit defaults to `cover` through `assets/css/media-base.css` (`.sgs-media--renderer`, zero specificity), a no-op on a box that does not crop, and an unset Fit prints no declaration. An unset Focal displays as "Centre (default)" and writes nothing. Playback: block video controls on, autoplay off, loop off, inline on, lazy on; background video autoplay, muted, loop, inline on, controls off, on every device that shows video, with its cover image while loading and under reduced motion.

`sgs/media` also has `caption`, `captionTag`, link fields, the `caption*` typography and colour family and the player's `videoTime*`. SVG slots add `SvgLayer` ("Layer order": Behind content, In front of content) and `SvgTextShadow`; a background SVG also keeps `SvgParts` and `SvgPartsTrigger` (named-part animation).

Source: embed per FR-49-17. `svg` is pasted or uploaded markup, printed inline; an `.svg` chosen as a photo is an `<img>`. A post-driven card, product or post slot reads the post's featured image: the block resolves it into an image Source, and the renderer has no `featured` kind.

### 8.1 DB and gates

The paint node is a field in each atom's registry entry, read by its twin; no new DB column. `css_element` carries the node names (`media`, `surface`, `layout`, `overlay`, `mask`) so the resolver can route. The generator writes an entry in `attr-classification-overrides.json` for every attribute it generates, merging into any existing entry for that key. An entry carries only `role` and `tier_shape`: an entry naming a property or layer contradicts what the seeder derives and fails the consistency suite (WP-1), so the generator writes no `css_property` or `css_element`. Responsive attributes are `object` with `tier_shape: tier_object` (the seeder stores it for object attributes, PS-1); without it the seeder guesses shapes. PS-1 proves this, plus the resolver, `check_value_identity`, the inline-styling gates, and `check-wiring-fingerprint`.

### 8.2 Removed

Attributes: per-block maps in §13. None of the following exists in the tree; AC-5 greps each name:

`sgs_render_media`, `sgs_responsive_image`, `sgs_image_loading_attrs`, `sgs_next_background_image_index`, `sgs_content_image_claims_priority`, `preload_hero_image` (theme `functions.php` and `inc/font-preloading.php`), the atoms `media-type` and `intrinsic` (folded into `source`), box-shape's clip-path presets, the media atoms' Lottie code (the `lottie` entry in the registry's `types`, the Lottie branches of `source.control.js`, `video-behaviour.control.js` and `helpers-tier-media.php`, `src/components/media/controls/LottieControls.js`, and `sgs_render_lottie` in `includes/lottie-render.php`, whose file stays for the Lottie effect's `sgs_lottie_layer_add_source`), `includes/media-element-attrs-register.php` and `media-element-attributes.generated.php` (attributes are committed instead), `assets/css/media-element.css`, `assets/css/media-atoms/*.css`, `scripts/generate-media-stylesheet.mjs`, `helpers-media-position.php`, `includes/image-controls.php`; JS `src/components/media/canvasStyle.js`, the four `*PanelLayout.js`, `src/blocks/media/components/MediaStylingPanel.js`, `src/components/MediaSizingPanel.js`, `src/components/FocalPositionField.js`, `src/components/MediaPicker.js`, `src/blocks/extensions/image-controls.js`, `src/components/media/controls/MediaBoxShapeControls.js`, `ObjectFitField.js`, `src/utils/objectPosition.js`, both `swapVideoSrc` copies (`src/blocks/hero/view.js`, `src/blocks/container/view.js`); script `surveys/check-image-controls-support.py`; their `gates.json` and `package.json` entries; the flag `supports.sgs.imageControls`; the `img[data-sgs-mc~="background-position"]` overscan rule. The atom gates stay and are extended.

`sgs_hidden_render_*` live in `includes/media/hidden-render.php` and `sgs_allowed_svg_tags` in `includes/helpers-svg-kses.php`. Other gates, inspector rule `40-media-svg-sanitised`, `wf_media.py`, `check-dead-controls.js` and the tests naming removed code are dispositioned by WP-15a's list (`plugins/sgs-blocks/scripts/data/gate-disposition.json`, kept complete by `check-gate-disposition.py --check` in the fast tier).

### 8.3 Slot declaration

`supports.sgs.mediaElements` is the slot declaration: each entry names a prefix, its `context`, its `kinds` and, when its §10.4 Settings column is narrower than the adopted atoms, a narrowed `atoms` list (an entry without `atoms` uses every adopted atom, `ADOPTED_ATOM_IDS`, so the panels and the generator agree). Each block's slots, kinds, contexts and narrowed atoms are recorded in `plugins/sgs-blocks/scripts/data/media-adoption.json`, which the adoption script (`scripts/adopt-media-blocks.mjs`) reads. The `kinds` entry (the allowed kinds; the kind choice shows only when there are two or more) is also the adoption marker: the generator writes attributes and override entries only for an entry that declares it (WP-1). The generator refuses unknown names. A block with no entry has no media controls.

Item-set blocks declare block-level settings with the item prefix (Ratio, Fit, Radius, Shape, Loading, hover zoom) as ordinary attributes, and per-item values inside each item object under `source`, `alt`, `decorative`, `fit`, `focal`, using §8's value shapes; the item slot has no block-level Source, Alt, Decorative or Focal. Items inherit the block-level Fit. `tier_shape` is `slot-array`, written by the generator's override entry (PS-1: the seeder and gates accept it with no reference-table row). The seeder makes no rows for per-item fields; WP-1 adds them if the cloner or the wiring gate needs them. Per-item CSS uses scope `{uid}-i{index}`.

## 9. Editor

### 9.1 Global

Labels print once. Each panel is a collapsible `PanelBody`; only the first panel of each inspector tab starts open, every other starts closed (a slot opens its first panel with the `openPanel` prop; every `PanelBody` says `initialOpen` outright, checked by `scripts/check-panel-initial-open.js`). A panel that holds a value shows a small Reset on its first row (`SgsPanelReset`; an untouched panel shows none, and there is no menu). Multi-write actions (Circle, Replace, Reset) are one undo step.

### 9.2 Shared components (new ones in `src/components/media/`; reworked ones stay in `src/components/`)

- **`ResponsiveOverride` (reworked):** the only per-device wrapper for media. Off desktop, an inherited field shows the inherited value as a grey placeholder inside the field, with "Mobile: using Tablet" naming the true source, or "Mobile: default". Dots mark Tablet and Mobile when they hold their own value, and a closed panel shows one when anything inside does. The dot is a shape with an accessible name. Where a mount passes a label, the Tablet and Mobile dots sit beside it on the label's row and a label the inner control draws with the same text is hidden (it stays the control's accessible name); a mount with no label keeps the dots on a row above the control until its label is added (`scripts/report-label-less-responsive-overrides.py` lists them). Reset names the true source ("Reset to Tablet" or "Reset to Desktop") off desktop, "Reset to default" on desktop. A panel's Reset off desktop reads "Reset Mobile in this panel" and affects only that device. Settings not marked R in §8 show "Applies to all devices" when not on Desktop. The device name is part of each accessible label. `lint-responsive-controls.py` is updated in the same commit. Many blocks import the component, and `ResponsiveControl`, `ResponsiveBoxControl` and `ResponsiveLengthControl` are its siblings: it changes only its display, so non-media blocks are checked on a sample.
- **`MediaSlotField`:** per device through `ResponsiveOverride`: a kind choice limited to the slot's allowed kinds (hidden when it allows one), Media Library first, preview, Replace, Remove, the inherited media off Desktop ("Mobile: using Desktop's video"), and for video a required Cover image. On Replace, Focal resets to centre unless "Keep focal point" is ticked, and if Alt is non-empty the panel says "Alt text still describes the previous photo. Update it." with focus on Alt. A device with its own file shows its own Alt field, empty meaning it uses the wider device's alt, with "This file differs from Desktop's. Describe it." Empty Alt on first pick copies the library alt. Video preview has pause. Alt is a multi-line box with one help line: "Describe the photo for someone who cannot see it." Decorative is a checkbox beside it that hides it.
- **`FocalField`:** shows the resolved media and point. Drag or click; X and Y percent 0 to 100; quick picks Top, Centre, Bottom, Left, Right; Reset. On a device with its own image inheriting Focal: "Using Desktop's focal point on this image." Help: "Choose the part of the photo that must stay in view when it is cropped." Keyboard: the percent inputs and arrow keys, announced in a live region.
- **Sizing fields:** separate, always-available controls. **Aspect ratio** chips: Photo's own, 1:1, 4:3, 3:2, 16:9, 4:5, 3:4, 9:16, 21:9, Custom; embeds offer 16:9, 4:3, 21:9 and 9:16 only. The list merges `useSettings('dimensions.aspectRatios')`, so a client's snapshot can add a ratio. **Width** and **Height** as lengths, with Auto, and Match its space on Height (help: "Makes the photo as tall as the space around it, such as a card stretched by the text beside it."). With Height set and Width and Ratio empty, Height says "The photo is full width and cropped to this height." with a Keep the photo's shape button that sets Width to Auto. **Min width, Max width, Min height, Max height** as lengths or None, in a collapsed group, Smallest and largest size. One line at the top of Size and crop states the result at the active device, for example "Mobile: full width, square (1:1), cropped to fill". Nothing clears anything else. A value §7.2 does not use stays, and the field says why: "Not used while Width and Height are both set."
- **Shadow:** the shared `ShadowControl` alone (its Simple tab already lists the theme's styles, so media keeps no preset chips of its own). On a mask shape it is told `followShape`: Spread, Inset and Raw CSS are hidden and the panel says "Shadows follow the shape". Status: built (Stage E1, W3).
- **Corners:** one slider with a link for four corners and a Round preset.
- **Fit and Focal hint:** where Fit and Focal do not apply because the box does not crop, one line in their place: "To choose which part of the photo shows, first give it a shape: pick an Aspect ratio or a Height."
- **Circle:** when the box resolves non-square at a device: "This is an oval because the photo area is not square." with Make it square (1:1).
- **`FitField`:** icon chips, each with a plain caption and each kind's options from §7.9: Crop to fill, Show all, Stretch, Actual size, Never enlarge, and on image backgrounds Tile.
- **`ShapeField`:** one grid, labelled Shape, drawing the client's own photo in each shape: None, Circle, Ellipse, Pill, the mask shapes; Keep proportions where a shape allows it.
- **`Chips`:** the shared contract for ratio, fit and mask grids: `role="radiogroup"`, arrow-key roving focus, 44px targets, selected not by colour alone, visible focus, hover brightens.
- **`MediaElementPanel` (reworked):** mounts §9.4's panels from the atoms' disclosure rules. The Settings and Styles inspector slots mount at once and only the panels' body loads lazily inside them, so a panel keeps its place in its tab on first select (a background mounts the Styles slot only). A block's own buttons go beside Replace and Remove through `slotActions` (`MediaSlotField`'s `extraActions`).
- **`SgsInnerSection`:** a light collapsed section inside a panel (a `PanelBody` with `sgs-inner-section`: no card border, a small title, a bar beside the title when a closed section holds a value), one level deep; `scripts/check-inner-section-depth.js` refuses a third collapsible level. The Background panel holds "Background surface" and "Extra SVG layer" as inner sections (`panelContent.background`).
- **`SgsPanelReset`:** one small Reset for a whole panel, drawn only while the panel holds a value. `components/media/panels/MediaPanels.js::MediaPanels` draws it on every media panel with rows ("Reset" on Desktop, "Reset Tablet" or "Reset Mobile" off it, clearing only that device); `row-io.js::resetHasValue` says whether Reset has anything to clear, leaving out attributes that hold the block's default.
- **`SgsResetPanel`:** a titled panel (or, nested inside another panel, a light `SgsInnerSection`; or `bare`, only Reset above the controls) with one `SgsPanelReset`; it replaces a core `ToolsPanel` whose items were all shown by default, whose header menu held only a reset. `scripts/check-reset-only-menus.js` refuses a "Panel options" menu and a reset-only `ToolsPanel`.

Lengths use `SgsLengthControl` with `presets={false}` in `ResponsiveOverride`.

### 9.3 Rule table

Each atom's existing `disclosure` rule, run at the active device against resolved values. Kinds: I image, V video file, E embed, S SVG. Context B background.

| Control | Kinds | Condition |
|---|---|---|
| Alt / Title | I V E S | Omitted when Decorative. Label "Alt text" on I; "Title (for screen readers)" on V, E (E warns when empty); S aria-label |
| Decorative | I V S | Not with a link |
| Poster ("Cover image before play") | V | |
| Load priority (Automatic, Load first, Load later) | I, poster | |
| Caption (None, From library, Write my own) | I V | Text box with Write my own |
| Caption tag | I V | Caption text exists |
| Link | I | |
| When there is no picture (Draw nothing, Draw a "no photo" tile) and Text on the empty tile | I V S, content slots | The text shows only with the tile |
| Playback | V E | Muted and Inline lock with Autoplay. Embed has autoplay, mute, loop, controls, start at |
| Captions file | V | Per device inside the Source |
| Aspect ratio | I V E S | Not when Height is Match its space |
| Width, Height | I V E S | |
| Limits (Min width, Max width, Min height, Max height) | I V E S | |
| Fit | I V S | The box crops |
| Focal | I V | The box crops and Fit is not `fill` |
| Alignment, Order | I V E S | |
| Corners | I V E S | Omitted with a mask shape, circle, ellipse or pill |
| Border width | I V E S | Omitted with a mask shape |
| Border style, colour | same | A width is set; omitted with a mask shape |
| Shape | I V E S | Embed: circle, ellipse, pill only |
| Shadow | I V E S | With a mask, per §7.5 |
| Padding | I V S | Omitted on embeds: a player fills its own frame |
| Background | I V S | |
| Overlay | I V E S | Strength and blend after a colour is set |
| Photo opacity, Colour (Natural, Black and white, White) | I V S | Strength with Black and white |
| Blend | I V | |
| Typography: Caption and colour | I V | Caption exists |
| Typography: Video time | V | Player showing |
| SVG panel | S | |
| Repeat, Tile size | B, I | Fit is Tile |
| Pinned ("Keep the photo still while the page scrolls") | B, I | No Parallax on the background |

Backgrounds show Media (per device, with its kind), Decorative and Alt, Fit, Focal, Tile options, Pinned, Overlay, Opacity, Loading, for video Cover image and Pause button, and the motion line, and never Size, Width, Alignment, Order, Border, Radius, Shadow, Padding, Mask, Caption or Link.

### 9.4 Panels

`sgs/media`, Settings: **Media** (kind and source, Poster, Alt or Title, Decorative, Load priority); **Caption and link**; **Video** (Playback, Captions).

Styles: **Size and crop** (Aspect ratio, Width, Height, Smallest and largest size, How it fills, Focal); **Position in the layout** (Alignment, Order in the row); **Border and shape** (Shape, Corners, Border, Padding, Background colour); **Shadow**; **Overlay and filters** (Overlay colour and gradient, Overlay strength, Overlay blend, Photo opacity, Photo blend, Colour); **Typography**; **SVG**; **Hover**; **Entrance and reveal**; **Effects**.

Caption colour sits in Typography as a declared `colourExemption`. Caption typography offers size, family, weight, style, line height, letter spacing, transform, alignment. Video time offers size, family, weight.

Background panel: Media (per device, with its kind), Decorative and Alt, How it fills, Focal, Tile options, Pinned, Overlay, Photo opacity, Load priority, for video Cover image and Pause button, motion line. Surface tone, blur, saturate and opacity stay in their own Surface panel, owned by the wrapper. On the toolbar: Replace and Alignment. Hover panel subtitle: "Overlay, border and shadow changes on hover are set in their own panels."

Each motion panel carries a one-line subtitle, and Hover says "Hover has no effect on touch screens" on Tablet and Mobile.

Catalogue of ranges: Width, Min width, Max width: `px`, `%`, `rem`, `em`, `vw`, `ch`, 0 to 5000. Heights: `px`, `%`, `rem`, `em`, `vh`, `svh`, `dvh`, `vw`. Radius: `px`, `%`, `rem`, `em`, 0 to 9999. Padding: `px`, `rem`, `em`, `%`. Opacity, strength, greyscale: percent, step 1. Parallax strength: chips Gentle (0.1), Medium (0.2), Strong (0.4), and a custom -1 to 1 in Fine-tune. All in the atom registry.

### 9.5 States

Empty: four buttons (Photo, Video file, YouTube or Vimeo link, SVG). Deleted file: red "Image missing" with Replace; the page prints nothing, no broken icon, no shift. Missing alt on a non-decorative image: an inline warning, never a block. Unsupported embed: "This address is not a supported video". Hidden via a Hide toggle or `none`: an editor-only dashed bar naming where it shows.

### 9.6 Motion line

Bottom of the Background panel: "Background motion: Parallax, gentle [Change]" or "Background motion: none [Choose motion]", first two effects then "+N". The button dispatches `open({clientId, panel:'effects', target:'background'})` with an incrementing `requestId` to the new `inspector-focus` store (WP-10a). Effects, now controlled, opens, selects the target, scrolls to itself and moves focus to its heading, announced in a live region. Choose motion creates nothing.

### 9.7 Parity

The editor uses the emitter's CSS. Video shows its cover image or a live element; an embed shows its iframe with pointer events off.

## 10. Effects

### 10.1 Targets and what each kind offers

Parts in `supports.sgs.elements`. `media` on `sgs/media` is not a wrapper part; the manifest gate follows. `nav-drawer` declares the `background` and `background-video` parts like the other background blocks. Backgrounds: `background` (selector `.sgs-bg-media`), `background-video` (declared), `svg-bg` (name kept). A part carries `availableWhen: {slot, kinds}`, which the target picker evaluates. `absentIn` remains QA-only.

Media uses the motion system's existing libraries, each with Fine-tune (Spec 38A), filtered only by what the element can carry:

| Panel | What media gets |
|---|---|
| Hover | The whole library: lift, scale, rotate, translate, image zoom, grey to colour, magnet, follow pointer, border accent, each at three intensities, plus Fine-tune values such as brightness and blur |
| Entrance and reveal | The whole library: fades, slides, scale, rotate, blur and bounce entrances, reveals, keyframe entrances, at three intensities, plus Fine-tune including the clip reveal. Split reveal, scramble and nav-panel items need text, so they are not listed on media; draw needs SVG |
| Effects | Every registered effect whose `fx_effects.scope` and `requires` the part satisfies, evaluated per device against the kind shown there. By today's registry that offers media parallax, Ken Burns (images), ambient float, scrub, scroll progress, follow pointer, sheen, glare, ripple, curtain, morph and motion path; SVG loop and draw on SVG; surface-treatment (WebGL) on images; backgrounds add their surface effects. Each stays marked unproven until its fixture passes (§10.5) |

The filter is the registry's own (`motion_presets.target_level`, `fx_effects.requires` and `scope`), extended so Ken Burns and parallax accept the media part and the background part; no media-only list is kept. Effects that paint a layer (sheen, glare, ripple, curtain) print the helper (§7.3). Which kinds an effect fits is the `fx_effects.media_kinds` column (`scripts/dbschema/schema.sql`), separate from `requires`, which is the block-provision token the qualifying-blocks generator reads. A slot whose kind differs per device runs each effect only on the devices whose kind it supports: `includes/motion/class-sgs-motion-device-scope.php` scopes it on the server and prints `data-sgs-fx-off-desktop|tablet|mobile`, so a phone-only effect does not run on desktop, and the panel names the devices ("Desktop and tablet; the phone shows a photo"). Switching the editor's device preview updates the list. A transform that runs once on load or scroll is an entrance; Ken Burns is a continuous drift.

How the panels fit: **Hover** answers the pointer. **Entrance and reveal** plays once, on load or on scroll. **Effects** runs continuously or with the scroll. The Background panel holds no motion controls: its motion line shows what is set and opens Effects on the Background target (§9.6). Overlay hover is a second colour in the overlay's control. Per-device behaviour follows Spec 38A.

### 10.2 Parallax

Stored as `speedRatio` (-1 to 1, with direction as the sign), `clamp` (px) and `basis`. Axis y only. Default 0.2. A layer targets the part; the `background` boolean is removed.

**Driver.** Parallax keeps `@sgs/scroll-driver` and `fx-parallax.css`. Measured on the Eye Care hero, the visible lag came from the header restyling the page at scroll start, fixed separately; a browser-native animation stays in step even when the main thread is busy, but its per-block range is unproven, so it is Stage C (§14.1). Stage C models Motion's `scroll()` (`attachToAnimation`): native when `window.ViewTimeline` and `CSS.supports('animation-timeline: view()')` exist, named `rangeStart` and `rangeEnd` on a ViewTimeline, `scroll-driver.js` as the fallback, parallax on its own wrapper. `animation-composition:add` is not used: no library does, and it trailed by p95 77 px under a stall (`Q2-driver.md`). Two items must be proven first: a named-range form lagged in Q2 while the header shrank, and Chrome renderer crashes seen in that run have no known cause, so the native path ships off by default until reproduced. `T11`'s harness moves to Playwright's `page.screencast` (1.59 or later).

`basis:page` is measured from the block's own top: `distance = max(0, scrollY − blockTop)`.

Overscan, per side, printed in the moving element's scoped rule, as inset and height:

| Basis | Top | Bottom |
|---|---|---|
| view | `|r| × (H + V) / 2` | same |
| page, r > 0 | `|r| × H / 2` | same |
| page, r < 0 | `|r| × H / 2` | `|r| × H` |

H is the block height, V is `100lvh` to match the driver's `window.innerHeight`. Travel clamps to overscan. Reduced motion: no movement. Verified at speeds 0.1, 0.5 and 1, both signs, both bases, at 375 and 1440.

`speedRatio` 0.18 on the Eye Care hero gives the draft's ±9% at the page's top. The overscan rules are in `assets/css/fx-parallax.css`; `Sgs_Motion_Map_Parallax::plan_background` keys a background's parallax layer by the `background` part.

### 10.3 Pinned background

Pinned is the fixed attachment, modelled on core Cover's `.has-parallax`: the image paints as a CSS background on `.sgs-bg-media` with `background-attachment: fixed`, reset to `scroll` on iOS and under reduced motion. It works today on desktop: the photo holds within 3px of the screen across a scroll at 1440 and 375 (T12). Parallax at strength 1 does not replace it: the photo exists only inside its own box, so while the section enters or leaves, up to 11% of the viewport shows no photo in about half the frames (same report). Today a background colour on the container hides a fixed photo, because the photo paints on `::before` at `z-index:-1`; §7.8's real element ends that, and PS-10 proved it in Chrome and desktop WebKit at 1440 and 375: the photo holds still with no gap, a background colour no longer hides it, `overflow:clip` does not break it, and reduced motion scrolls it. The iOS reset is Cover's `@supports (-webkit-touch-callout: inherit)` rule, copied, and untested on a device. A transform on the section or an ancestor (an entrance, a hover lift) stops a fixed background holding, so Pinned is not offered with a transform-based entrance or hover on the same block. Pinned applies to image backgrounds only, and Parallax and Pinned are not offered together.

### 10.4 Elements

| Element | Prefix | Context | Kinds | Settings | Specialised |
|---|---|---|---|---|---|
| `sgs/media` | none | content | all | all | Caption, Link |
| Container, trust bar, site header, site footer, multi-button, physics canvas, nav drawer | `background` | background | I V S | Source, Fit, Focal, Repeat, TileSize, Pinned, Overlay, Opacity, Loading | Tile, Surface panel where declared |
| Hero background | `background` | background | I V S | same | SVG parts |
| Hero split | `split` | content | I V S | all but Caption | Column placement |
| Decorative image | `layer` | element | I S | Source, Fit, Focal, Width, Max width, Height, Ratio, Opacity, Shape, Blend, Radius, Border, Shadow | Position, rotation, anchor, flip, fade on scroll |
| Gallery | `item` | item | I V | Source, Fit, Focal, Ratio (with the other Size settings the sizing atom carries), Radius, Shape (with Border), Loading; the item slot's atoms are `source, meaning, object-fit, focal-point, sizing, shape` | Grid, masonry, scroll and carousel layouts, caption reveal, lightbox, drag reorder, tile min height, item link |
| Card grid, post grid | `image` | item | I; a post-driven card's Source is the post's featured image, resolved by the block into an image Source (the renderer has no `featured` kind) | Source (per item), Fit, Focal (card grid only), Ratio, Height, Radius, Shape, Loading | Grid, image fallback; card grid's `imagePadding` stays a block attribute |
| Product card | `image`, `logo` (content, block-level Source, Alt, Decorative, Focal); `thumb` (item) | content and item | I | Source, Fit, Focal, Ratio, Height, Radius, Border, Shadow, Loading; `logo` Source, Width | Colour swap, thumbnails |
| Buybox | `preview` (content); `main`, `thumb` (item) | content and item | I | Source, Fit, Focal, Ratio, Height, Radius, Border, Shadow, Loading | Colour swap, thumbnails, configurator preview; the box draws Border, Radius and Shadow on its frame, thumbnail button and preview box |
| Team member | `photo` | content | I | Source, Fit, Focal, Ratio, Radius, Shape (a circle is Shape plus Ratio 1:1) | Layout |
| Testimonial | `avatar` (the person's photo), `logo`, `work` | content | I | Source with Alt and Decorative each, Fit; `avatar` and `work` also Focal; `avatar` also Radius, Shape | |
| Before-after | `before`, `after` | content | I V S | Source, Fit, Focal per side; the frame's own `height`, `maxWidth` and `borderRadius` are shared by both sides | Divider |
| Timeline | `entry` | content | I V | Source (per entry, with Alt and Decorative), Fit, Focal, Ratio, Width, Height, Radius | |
| Responsive logo, nav drawer logo, choice-flow header logo | `logo` and `logoDark` (the dark source is its own slot); `chromeLogo` (nav drawer); `headerLogo` (choice flow) | content | I S | Source, Loading, Alt, Decorative; the block's own width, caps and colour treatment stay (`colourTreatment` on the responsive logo) | Light and dark source, SVG parts, the logo's own switch width |
| Choice-flow option, form tiles, option picker swatch | `option`, `tile`, `swatch` | item | I | Source, Fit, Width, Shape; option also Focal; `swatchSize` and `optionMediaSize` stay the blocks' own settings, and a Shape on `swatch` rounds the colour dot too | The flow's own fit setting; the `tile` slot's Corners share storage with the card's `tileRadius` |
| Trust-bar badge | `badge` | item | I | Source, Fit, Radius, Shape, Colour | Marquee |
| Brand strip | `logo` | item | I | Source, Fit (defaults to contain on this block), Radius, Shape (the tile's shape per device: circle, none, square), Colour | Marquee |
| Image sequence | `thumbnail` | content | I | Source, Fit, Ratio | Frame sets |
| Measured diagram | `drawing` | content | I S | Source only: a crop would break the measurements | Measurement overlay |

Not media settings: `sgs/business-info`'s map, `sgs/audio`, pure icon pickers (`iconSvg`), and the fixed artwork in `sgs/google-rating-badge`, `sgs/star-rating` and `sgs/trustpilot-reviews`. Gates allow-list them. Small fixed thumbnails keep their own attributes and are not slots: cart, wishlist panel, product search, store selector flags, nav drawer menu items, mega panel cards and Google review avatars. Their responsive CSS goes through `includes/helpers-responsive.php::sgs_emit_responsive_css`; `sgs/cart` and `sgs/wishlist-panel` keep their JS-built `<img>`.

### 10.5 Target against what exists

Status from running each effect in real Chrome, with WebKit where stated (`T10-effects-run.md`, and `-B.md` for the 28 T10 could not run). Target from product docs and the three drafts (`T7`, `T8`). Status is one of: built and good; built, needs rework; missing.

| Effect | Status | Decision |
|---|---|---|
| Hover library and Entrance library, with Fine-tune | Built and good on `sgs/media` | Offer whole, filtered by what the element can carry |
| Image hover zoom, grey to colour, indent, width, ring, accent | Built and good (T12); zoom has three private copies (gallery, card grid, post grid) and grey to colour four systems | One route each; delete the copies |
| Parallax | Built and good; its lag was the header's, fixed | Native driver in Stage C (§10.2) |
| Ken Burns | Built and good; reachable from `sgs/media` through its media part (`src/blocks/media/block.json::supports.sgs.fx.motionSurface`) | Offered on images (§10.1) |
| Float, SVG loop, draw | Built and good | Offer per §10.1 |
| `sgs/media` SVG presentation animation | Built, needs rework: the SVG wrapper lacks the `sgs-media-el` marker, so the composed animation never applies (T12, cause proven) | Replaced by Effects' SVG loop (§6.2); migration maps it |
| Surface treatment (WebGL) | Built and good: the host is the `<img>` itself (`sgs/decorative-image`) or a wrapper that contains it (`plugins/sgs-blocks/src/shared/effects/fx-surface-treatment.js::initTreatment`) | Offered on images (§10.1) |
| Particles, grid dots, generative background on backgrounds | Built, needs rework: on container image and SVG backgrounds their CSS overrides the host's absolute position and the canvas lands inside the `<img>`; generative background reads only the block's first tag | Hosted on the background part (§7.8) in WP-8 and WP-10b, with fixtures |
| Pinned background | Built and good on desktop as Attachment Fixed; a background colour hides it; iOS ignores fixed attachment | Pinned, first release (§10.3) |
| Background video | Built; video player chrome works (T12); no background-video fixture | Keep; AC-4 and AC-7 cover it |
| Image sequence | Built and good (T12) | Keep on its block |
| Scrub, pin, horizontal panels, scroll transforms | Built and good | Keep on their blocks; scroll transforms reach media through scrub (§10.1) |
| Carousel loop, draggable, page transitions, counter, countdown, timeline progress, review and testimonial sliders, post grid loading, header behaviours, nav indicator, label magnet, anchor smooth scroll | Built and good (T12) | Keep on their blocks |
| Flip | Built, needs rework: no slide in 4 of 5 runs, cause unproven (T12) | Motion track (Spec 38A) |
| Curtain | Built, needs rework: does not play when it is the drawer's only motion (`plugins/sgs-blocks/src/shared/nav-interactivity/drawer-control.js::hasOpenMotion`) | Motion track (Spec 38A) |
| Before-after divider | Built and good: the block sets no `direction` on the vertical range input (`git grep -n "direction: rtl" plugins/sgs-blocks/src/blocks/before-after` finds nothing) | Keep |
| Audio visualisers | Built, needs rework: spectrum and oscilloscope are blank at rest | Not media (§10.4); motion track |
| Marquee | Built; hover slowdown and a 375 title position fail | Motion track |
| Follow pointer, magnet, sheen, glare, ripple, cursor field | Built; ripple and cursor field partly work | Offered on media where the registry filter passes (§10.1); fix ripple and cursor field in the motion track |
| 3D tilt | Missing; no draft uses it | Not added; Hover's rotate covers flat tilts |
| Click effects | Missing; no draft uses them | Not added |
| Click-to-play cover on an embed | Missing; no draft uses it | Not added: embeds stay lazy iframes |

## 11. Cloner and agent contract

Schema: `schemas/media-slot.schema.json`, refusing unknown keys and shapes. `wp-build-page` reads it. Tiers are written only where a device differs from what it would inherit. Rows match top to bottom; first match wins; an absorbed wrapper is matched on its merged box.

| Draft pattern | Target |
|---|---|
| Image, video or iframe with `position:absolute` and `inset:0` (or full width and height) behind sibling content | The parent's Background slot |
| Frame height set by a parent, or `height:100%` of a definite parent | Height Fill |
| `height:100%` of an indefinite parent | No Height (a picture painted as its own background excepted: Match its space, below); `<image-slot>` writes Match its space |
| `aspect-ratio`, `width`, `height`, `min-width`, `max-width`, `min-height`, `max-height` | The setting of the same name, as declared (the media writer writes Ratio, Height and Min height, and owns them: no styling answer changes them; `scripts/computed-route/lib/media/write.mjs`). A height on a box that keeps the file's ratio at every width writes Height with Width `auto` |
| Computed `object-fit` where the box crops, including `fill` | Fit; no crop writes neither Fit nor Focal |
| `object-position` as percentages, keywords, or keywords with offsets (`left 20% top`) | Focal, converted to `{x,y}` (a px offset uses the rendered image size); unparseable is reported |
| `border-radius` of 50% on all corners | Shape Circle if square, else Ellipse |
| Fully rounded ends | Shape Pill |
| Any other `border-radius` | Corners |
| `clip-path`: `circle(50%)`, `ellipse(50% 50%)` | Shape Circle or Ellipse |
| `clip-path`: `inset(… round R)` | Corners R |
| `clip-path`: polygon within 1% of a registry shape | That Shape; else Custom CSS, reported |
| Border, shadow, padding, opacity, order | As named |
| `filter: grayscale()`; `brightness(0) invert(1)` | Colour Black and white with its strength; Colour White; other filters Custom CSS, reported |
| `mix-blend-mode` | Blend |
| `margin-inline:auto` | Alignment centre |
| Absolutely positioned decoration with offsets, not behind sibling content, no text | `sgs/decorative-image` layer: position, rotation and anchor from its offsets |
| Other margin | Not written |
| Overlay child | Overlay |
| `:hover` scale on image or wrapper | Hover Zoom on the media part |
| A transform that runs once on load or scroll | Entrance Scale, with its from, to, duration, delay and easing |
| Google Maps `<iframe>` | `sgs/business-info` map; `grayscale()` to its map filter; other filters Custom CSS, reported |
| Cursor-following `clip-path: circle()` over a second layer | Container Effects, Cursor field, image reveal |
| A different file or kind visible at 375, 768 and 1440 (`display:none` siblings, `<picture>`, `<video>` with `<source media>`) | Per-device Source, with the kind per device |
| `<image-slot>` no shape | Corners 12px; with shape rect: none; rounded: Corners; circle, pill: that Shape |
| `<picture>` | Per-device Source |
| `<figure><figcaption>`, `<a>`, `<iframe>`, `<svg>`, `<video>` | Caption, Link, embed, svg, Playback |
| `url()` `background-image` with children | Background slot; size cover or contain to Fit, auto with repeat to Tile, position to Focal; attachment fixed to Pinned |
| `url()` `background-image`, no children | `sgs/media`. A background has no size of its own, so where the layout gives the box its height (`height:100%`, or no height in a stretched grid or flex row or above a `min-height` that is not 0, auto or none) and no `aspect-ratio` or percentage vertical padding with no height (the ratio-box pattern) sizes it, Height is Match its space, never the file's height; a padding-sized box, another percentage or a length keeps the rows above (`scripts/computed-route/lib/media/fill-height.mjs::heightFill`) |
| Gradient `background-image` | The block's own background gradient setting |
| `clip-path` on a text element | Custom CSS, reported |

Fill's image route is `scripts/computed-route/lib/fill-media.mjs::mediaDecisions`, which writes through the modules in `scripts/computed-route/lib/media/` (`slots.mjs::blockMediaSlots`, `absorb.mjs`, `kind-per-width.mjs`, `write.mjs::mediaWrites`). The route picks the slot by `supports.sgs.mediaElements` prefix and context, merges per device, reads at 375, 768 and 1440 and classifies the visible element at each (img, video, iframe, svg) to write the kind per device, writes width, height and mime (FR-49-16), and writes Decorative for `alt=""`. An image's height is its own Height setting, never a max-height. `scripts/computed-route/lib/apply-svg-file.mjs` (hero SVG-file detection) and `lib/calibrate-instances.mjs` (the setting record's instance preconditions) read and write Source objects.

**Absorption:** an element is merged into the media when it has exactly one image, video or picture child, plus at most one absolutely-positioned overlay with no text or one figcaption; it has no text of its own; and its overflow is hidden or clip, or it declares ratio, radius, border, shadow or background colour the image does not repeat. Controls, positive: radius only, ratio only, overflow only, overlay, figcaption, background colour. Negative: text, two images, badge.

## 12. Acceptance tests

Editor on a local mirror; front end in real Chrome at 375, 768 and 1440, Firefox and WebKit where stated.

- **AC-1** After `sgs-update`, every setting has a DB row with its property, `tier_object` and paint node in `css_element`; the drift gate fails on an edited block.json (negative control).
- **AC-2** Detector over `block.json`s: no flat media tiers, one Focal shape, Alt only at slot level or inside a device's Source.
- **AC-3** Fixture of Ratio, Width, Height and each limit in combination, per device, matches §7.2 in editor and front end, including ratio with a height, a width, or a maximum, inside `<figure>`, `<a>`, `<picture>` and the helper; a caption wraps to the media; all three browsers (Chrome, Firefox and WebKit), including WebKit video `object-fit` and `object-position`, which the research run could not test.
- **AC-4** Per-device kinds (photo and video, video and photo, photo and SVG, video and none, embed and photo) at 375, 768 and 1440 in Chrome, Firefox and WebKit: only the shown device's files download, cover images included; under reduced motion no autoplay video downloads; with JavaScript off the cover or photo shows; a resize across a breakpoint plays the newly shown video and pauses the hidden one. Three-source picture: one image request per width. `none` and a Hide toggle: none. `wp_filter_content_tags` leaves the markup correct.
- **AC-5** Each §8.2 name greps empty.
- **AC-6** Helper present for each trigger, including at one device only and hover colour only; absent for caption only, link only, both, or none. Circle with shadow and overlay is a true circle on image and embed; with hover zoom on an image. Focus rings not clipped.
- **AC-7** Every background state prints `.sgs-bg-media`; parallax moves it; with a divider and overlay, stacking holds at three widths.
- **AC-8** Shared fixture of breakouts, run through PHP and JS, neutralised; SVG script and handlers removed on the front end; a non-allowlisted embed refused; every emitter output validates.
- **AC-9** No per-block style tags; two identical blocks make one rule; scope class stable across two loads; CSS order per §6.2.
- **AC-10** On home, shop, product, post and contact at 375x667 and 1440x900: every image in the sections `is_above_fold` names (the measured count, else two) is eager, up to 16; the first eligible one is high, one per page; everything else is lazy; none eager from hidden surfaces; REST or cached fragments are never high; a per-device slot is eager only where it shows an image; shop and product pages are checked on the template-armed path. The lead image's resized copies are AVIF or WebP (FR-49-42). Page load speed is owned by the page-weight plan, not this spec.
- **AC-11** Firefox and WebKit reserve the same space as Chrome; no typed `attr()`.
- **AC-12** Panels, order and labels per kind match §9.4 (DOM check).
- **AC-13** Each rule-table row visible and omitted at each device; no empty panel; no duplicate labels.
- **AC-14** On Tablet a change writes only tablet; Mobile says "using Tablet"; dots and Reset work; undo restores in one step; a field another setting overrules says why; global controls say so; a sample of non-media `ResponsiveOverride` users behaves as before; dragging the editor canvas through 375, 767, 768, 1023 and 1024 shows the matching device in the panel.
- **AC-15** Inherited tier's picker shows the inherited point on the inherited image.
- **AC-16** A 12-slot matrix (Height, Ratio, Width, Fit, kind, hover, gradient, shadow) is equal within 1px across editor and front end at three widths; no `style` attribute on any media element in the editor.
- **AC-17** Each §9.5 state shows its message; the deleted file prints nothing.
- **AC-18** Gate fails on a hand-rolled picker and on a second focal shape (negative controls).
- **AC-19** Effects listed per §10.1's filter, per device by resolved kind; switching the editor's device updates the list; an effect does not run on a device whose kind it does not fit, and the panel names the devices.
- **AC-20** Parallax per §10.2, no gap, measured, including a block at 3000px and a shrunken mobile toolbar. Pinned per §10.3, with a background colour set, in Chrome and WebKit, and scrolling normally under reduced motion; the panel refuses Pinned beside a transform-based entrance on the same block.
- **AC-21** The motion line opens Effects targeted at Background, repeatedly, and moves focus.
- **AC-22** No old media shape attribute or clip-path preset; `sgs/icon` shape unaffected; Circle sits in the Shape grid.
- **AC-23** Each mask shape on a photo with shadow, under 2% pixel difference at a 4-level tolerance, all three browsers; per-device mask.
- **AC-24** Fixture per §11 row, including a draft with a video on desktop and a photo on mobile; absorption controls; schema refuses unknown shapes; `wp-build-page` accepts slots.
- **AC-25** Detector survey zero old attributes on every site, pattern and tree; computed width, height and object-fit within 1px before and after except the listed allowed changes (hero images whose Size and Position are inert today are expected to change); the Integrator runs full regression checks (computed styles and captures at 375, 768 and 1440, before and after) on `eye-care-test` (darkcyan), `indus-test` (lavender-dinosaur) and `mamas-test`, samples sandybrown (mostly scratch content), and skips `eye-care-clone-test`, which is to be wiped (Bean 2026-11-11); Bean checks by eye only `eye-care-test` and `indus-test`, the two sites being readied to go live (Bean 2026-11-10, FP-13). `scripts/media-ac25` captures every media paint at the three widths and compares before and after. Before-after pictures now fill the frame with a centre crop instead of the old natural height showing the top edge (10 instances, all on sandybrown): an allowed change (Integrator, 2026-11-11).
- **AC-26** One full fixture per context (content, background, item, layer), a render and settings-list smoke check per block, and the Eye Care hero parallax and focal point on settings alone.
- **AC-27** Fill in a bare parent, fixed parent, stretched flex item, grid cell, min-height section (grid or flex-column content band) and ratio container; never 0, and a row beside shorter text is not forced taller; in Chrome, Firefox and WebKit.
- **AC-28** Keyboard only: the walkthroughs touching `Chips`, `FocalField`, `ShapeField` and the motion line complete; axe finds no serious issue in any panel; 44px targets; visible focus.
- **AC-29** Each walkthrough completes: replace a photo; circle; different mobile crop; arch with shadow; fill in a card; overlay lightening on hover; video with a cover image; embed with radius; phone-only image; hero parallax from Background; hover zoom; working on Mobile; Reset.
- **AC-30** Colour: Black and white and White match the old `sgsColourTreatment` output on a migrated logo; the cloner maps `grayscale()` and `brightness(0) invert(1)`.
- **AC-31** A fixture of `sizes` strings passes per §7.6's rules.
- **AC-32** A photo uploaded through the WordPress 7.1 editor renders with more than one `srcset` source and stored `width`, `height` and `mime` that match.

Stage C adds a smoothness test for the native driver: judged from painted frames with CPU slowed 4x, worst of 5 runs, at 375 and 1440, with `Input.synthesizeScrollGesture`; at ratio 0.18, p95 error at most 4 px and maximum at most 6 px; the effect switched off must read at most 1.1 px or the run is void. Frame rate and `requestAnimationFrame` sampling are not evidence.

## 13. Migration

Tool: `plugins/sgs-blocks/scripts/migrate-media-system/` (survey, fix, check, self-test with a negative control). It refuses any attribute with no mapping, and the survey output is committed. It recurses into parent blocks as well as their inner blocks, pins the old default wherever the new default differs, and is idempotent per post. Targets: saved content in all five sites, `theme/sgs-theme/patterns/`, `sites/*/build/` trees and skeletons, motion fixtures including the canary's ten QA pages, and the computed-route data files (`scripts/computed-route/data/*.json`).

| Old | New |
|---|---|
| `mediaType`, `videoSource`, `imageId/Url`, `videoUrl/Id`, `svgContent`, tiers | `{prefix}Source` (`source` on `sgs/media`, whose slot has no prefix; `alt`, `decorative` and `fit` likewise) |
| Saved Lottie media (one block: the `qa-lottie` test page, 4087, on sandybrown) | Reported and resolved by hand |
| `thumbnailId` and tiers | `Source.poster` |
| `imageAlt`, per-tier alts | `mediaAlt`; a per-tier alt that differs moves into that device's Source |
| `imageDecorative` | `mediaDecorative` |
| `mediaSizing: fill` | Height `fill` |
| `mediaSizing: height` | Height; Width by §13.1, so the page does not change |
| `mediaSizing: ratio` | Ratio, Height `auto` (§13.1) |
| `mediaSizing: auto` | Width by §13.1 |
| `aspectRatio` | Ratio |
| `objectFit`, tiers | Fit |
| `objectPosition`, focal strings, `{x,y}`, keywords (left, top 0; centre 0.5; right, bottom 1) | Focal; unparseable is reported, refused |
| `minHeight`, SVG min height | Min height (the larger) |
| `opacity` × SVG opacity | Opacity |
| `imageBlendMode` | Blend |
| `displayWidth` | deleted |
| `style.color.duotone`, `supports.filter` | deleted |
| `shape` rounded | Corners 12px |
| `shape` circle | Shape Circle |
| `photoShape`, `galleryStickerShape`, `splitMediaShape`, decorative `shape` | Shape or Corners |
| `backgroundImage*`, `bgVideo*`, `bgSvg*` | `backgroundSource` |
| `backgroundSize`, `backgroundPosition`, `backgroundRepeat` | Fit, Focal, Repeat, TileSize |
| `backgroundAttachment: fixed` | Pinned |
| Parallax `background:true` | Layer on the background part |
| Motion layers on old parts | New part names |
| `splitMedia*` | `split*` |
| Hero `splitMediaType*`, `splitImage*`, `splitVideo*`, `splitSvg*`, their tiers and per-tier alts | `splitSource`, kind and file per device; a Lottie tier is reported |
| Base `SvgPosition` (layer order) | `SvgLayer`: `background` becomes `behind`, `foreground` becomes `front` |
| Bases `LottieId`, `LottieTrigger`, `LottieSpeed` on media slots | Reported (Lottie is not a media kind) and resolved by hand |
| Bases `VideoPlaysInline`, `VideoLazyLoad` | `Playback` inline, lazy |
| Bases `VideoAlt`, `VideoMimeType` | The device's `Source.alt`, `Source.mime` |
| Bases `BorderRadius`, `BorderWidth`, `BorderStyle`, `BorderColour`, `BorderColourGradient` | Radius, Border width, style, colour |
| Bases `BoxShadow`, `BoxShadowColour`, `BoxShadowColourHover` | Shadow family, names kept |
| Base `OverlayBlendMode` | `OverlayBlend` |
| Bases `Width`, `Height`, `MaxWidth`, `MaxHeight` | Width, Height, Max width, Max height |
| Bases `SvgAnimation`, `SvgAnimationSpeed` | An `svg-loop` (pulse, wave) or `ambient-float` layer on the media part, same speed; `none` is deleted |
| Bases `SvgTextShadow`, `SvgLayer`, link fields | Names unchanged |
| `chromeLogoTablet/Mobile` | Responsive logo Source |
| `sgsObjectPosition`, `sgsObjectFit`, `imageZoomHover`, `sgsHoverZoom*`, `scaleHover`, `grayscaleHover` | Focal, Fit, Hover effects on the media part |
| `backgroundColour`, `mediaBackgroundColour` on media elements | Background |
| Custom CSS setting focal, size or per-device visibility | Settings, each reported |
| Caption size family | `caption*` responsive |
| Overlay family on backgrounds | Names unchanged |
| Container `boxAspectRatio` | Stays: a layout setting |
| `videoAutoplay`, `videoLoop`, `videoMuted`, `videoControls`, tiers | `Playback` |
| `videoCaptions*` | The device's `Source.captions` |
| `sgs/media` `imageHeight`, `imageWidth` | Source width and height |
| Product card `image`, `imageId` | `imageSource`; a bare URL has its size read during migration |
| Product card `imageFill` | Height Fill |
| Product card `imageAspectRatio` | Ratio |
| `imageSize` on product card, gallery, post grid | Deleted; sizes are derived |
| Gallery `mediaItems` | Item `source`, `alt`, `decorative`, `fit`, `focal` |
| Card and post grid `imageHeight`, timeline `mediaHeight`, `sgsHeight` | Height |
| Timeline `mediaAspectRatio`, `mediaBorderRadius`, `milestoneMediaWidth` | Ratio, Radius, Width |
| `imagePadding`, `mediaBackgroundColour` | Padding, Background; hero `mediaPadding` becomes `splitPadding` and `mediaBackground` becomes `splitBackground` |
| `sgsMaxWidth` | Max width |
| `logoId`, `logoUrl`, tiers, `darkLogoId`, `chromeLogo*`, `headerLogo` | `logoSource` and its dark source; width and box settings by name |
| `inlineSvg`, `svgParts*`, `chromeLogoSvgParts*`, `bgSvgParts*` | Inline SVG Source; `SvgParts`, `SvgPartsTrigger` |
| `bgSvgOpacity`, `bgSvgMinHeight` | Opacity; the block's min height |
| Before-after `beforeImage*`, `afterImage*`, `*MediaType`, tiers | `beforeSource`, `afterSource`, Alt, Decorative |
| Measured diagram `drawingImageId`, `Url`, `Alt`, `Decorative`, `drawingImageWidth`, `drawingImageHeight` | `drawingSource` (the width and height, the drawing's measurement scale, become the desktop Source's `width` and `height`), Alt, Decorative |
| Team `photo`, tiers; testimonial `avatarMedia`, `orgLogo`, `workMedia` | Each slot's Source |
| Buybox `mainPhoto*`, `galleryThumb*`, `previewImageId` | Radius, Border, Shadow, Source by slot |
| `optionMediaSize`, brand strip `logos[].media`, `tileShape` | `optionMediaSize` stays (a percentage of the picture band, not of the option); the logo's Source; `tileShape` becomes `logoShape` (none stays none, circle stays circle) |
| `itemThumb*`, `avatarSize`, `avatarBorderRadius`, `itemMedia*`, `drawerCardMedia*`, `drawerCardThumbSize`, `flagUrl` | Stay: not slots (§10.4) |
| Old loading and priority attributes | `Loading` |
| `swatchShape` | `square` becomes Shape none, `round` becomes circle, other values are deleted; `swatchSize` stays (the colour dot's size) |
| Brand strip `imageEffect`, `sgsColourTreatment` | Hover filter where it is grey to colour; a static greyscale to Colour Black and white; `white` to Colour White |
| Decorative image `hideOnTablet`, `hideOnMobile` | Universal `sgsHideOn*` |
| `logoSwitchCustomPx` | Stays: the responsive logo's own switch width |

Saved content is every store holding block markup: every post of every type and status (revisions included, so a restored revision cannot bring the old shape back), post meta holding markup, and the `widget_block` option; `corpus.py::export_command` exports it read-only on a mirror or over SSH. `fix --mirror NAME --apply` backs up the database first and writes with `$wpdb`, refusing a row changed since the export; `restore --mirror NAME --backup FILE` returns it (`scripts/migrate-media-system/README.md`). Each real mirror's survey is committed under `plugins/sgs-blocks/reports/media-migration-survey/`. A full fix leaves the `reported` and `refused` items, which are resolved by hand before the check can pass: an image stored as a URL that is not an upload and whose size cannot be read, explicit background sizes, a decorative-image overlay with a colour, and Lottie. `sgs/button`'s `scaleHover` is Spec 38A's and exempt from the report.

Deploy and migrate are one step per site: back up the database, deploy, run the detector's fix and check, purge caches, or restore. Site order: mirrors, sandybrown with full motion QA, mamas-test (Mama's work resumes when it passes AC-25), then indus-test, one at a time; `eye-care-clone-test` is skipped, because it is to be wiped (Bean 2026-11-11). `eye-care-test`, the presented site, runs last only with Bean's agreement; `build-deploy.py` refuses a post-cutover build on any target whose detector check is not clean (its `media-guard` step, `scripts/deploy_media_guard.py`), so it can take no framework deploy until it migrates. Rollback: restore that site's backup and redeploy the previous tag.

### 13.1 What the tool does beyond the table

- **A bare URL.** An image stored as a bare URL, in any slot, takes its attachment id when the URL is one of the site's uploads, else the file's own width and height (read from the mirror's uploads, over HTTP with retries, or from a data URI), else the block is refused with the URL named.
- **Undeclared targets.** A block whose migrated attributes include a name its `block.json` does not declare is refused whole (`scripts/migrate-media-system/blocks.py::guard_declared`).
- **`sgs/media` sizing.** `mediaSizing: height` gives Height. A bare image (no caption, link, overlay or per-device file) gets Width `auto`; a video or SVG gets Width `100%` and its Height is deleted (the old block never drew it); a figure image and an embed get no Width; a stored Width is never replaced. With `mediaSizing` unset or `auto`: nothing for a bare image or an embed, Width `100%` for a figure image, video or SVG. `mediaSizing: ratio` gives Ratio and Height `auto`, and a bare image also gets Width equal to its file's width.
- **Attachment and repeat.** `attachment` and `repeat` on `sgs/media` and `sgs/decorative-image` are deleted (on an `<img>` or video they painted nothing). A decorative-image overlay with no colour or gradient is deleted; one with a colour is refused, because the layer slot has no Overlay.
- **Backgrounds.** An SVG beside an image or video stays on the block's own SVG layer (`bgSvgContent` and its settings). `bgSvgParts` and `bgSvgPartsTrigger` become `backgroundSvgParts` and `backgroundSvgPartsTrigger`. `overlayGradient` and `overlayGradientHover` become `backgroundOverlayGradient` and `backgroundOverlayGradientHover`; `backgroundOverlayBlendMode` becomes `backgroundOverlayBlend`; `backgroundOverlayColour`, `backgroundOverlayColourHover` and `backgroundOverlayOpacity` keep their names. `backgroundSize` cover or contain with a repeat stays Fit cover or contain, and only size `auto` with a repeat becomes a tile; explicit sizes are refused.
- **Hero.** A split image with no stored desktop width gets `splitWidth.desktop` equal to the width the old page printed (WordPress's `large` size, at most 1024, never above the file), so the hero keeps its height; a saved tablet or phone width stays beside it. A split image or video with no saved phone position and a cover fit gets `splitFocal.mobile` `{x:0.5,y:0.2}`, the old block's phone crop default (`center 20%`). Both apply only to a hero converted from the old attributes (`blocks.py::pin_hero_split_width`, `blocks.py::pin_hero_mobile_crop`). `splitMediaAlign` becomes `splitAlignment`.
- **Gallery.** `tileFitContain: true` becomes `itemFit` contain and clears each item's own fit; the attribute is deleted.
- **Timeline.** Each `entries[]` image id or URL, or video object, becomes that entry's `source`; `milestoneMediaDecorative` becomes the entry's own `decorative`.
- **Before-after.** `videoAutoplay` folds into `{side}Playback.autoplay` for each side whose Source is a video; the tablet and mobile tiers are dropped.
- **Product card and buybox.** `brandLogoHeight`, `brandLogoWidth`, `brandLogoMaxHeight` and `brandLogoMaxWidth` become the `logo` slot's; `previewBorderWidth` and `previewRadius` become the `preview` slot's sides and corners; `galleryThumbBorderColourHover` becomes `thumbBorderColourHover`; the product card's string `imageHeight` becomes Height; `galleryStickerShape` stays.
- **Trust bar.** `badgeImageSize` N becomes `badgeWidth` `{desktop:"Npx"}`, clamped to 24 to 160; 60, the default, writes nothing.
- **Alt names.** Any Source built from an object carries its alt to `*Alt` where the block declares it: the choice flow's `headerLogo.alt` becomes `headerLogoAlt` and the responsive logo's `alt` becomes `logoAlt`.

## 14. Build plan

### 14.0 Working rules

The main thread is the Integrator: only it reseeds, regenerates tracked files, edits baselines, and deploys. A reseed takes about six minutes; nothing commits during one. Build agents work in their own git worktrees, never link `node_modules`, commit with explicit pathspecs, never run `sgs-update` or `build-deploy.py`, keep editor checks on local mirrors and never burst Hostinger. Up to eight agents at once.

### 14.1 Stages

**Stage A, on main.** Edits to existing atoms and shared files land live from the start, each with the atom parity gates and a saved-page fixture proving every existing block renders the same (`sizing-cases.json`, AC-3's fixture); this includes the `theme.json` viewport change, the `ResponsiveOverride` display change (checked on AC-14's sample), `icon-shapes.json` additions (with §7.5's tests) and WP-0b's wrapper split. New files land unadopted; new gates carry an "active from cutover" switch. **Slice gate, after WP-1, 2, 4, 5, 5b:** `sgs/media` with a photo on desktop and a video on mobile, built by hand on one mirror with the new controls (no migration tool or new cloner), editor and front end checked, downloads per AC-4; a container background's Background panel is checked in the editor only, because nothing renders a container background through the new system before WP-8, whose done criteria carry the front-end check. WP-6, 10a, 13 and 14 start only after it passes, which reorders Bean's original step 5; the contracts stay open to correction until then. **Stage B, one cutover release.** A short integration branch, opened after Stage A, applies block adoption by script and hand, runs migration on mirrors, passes both gate tiers and PS-8, merges to main in three or more commits (FP-5), and removes old code in the same release. Every block folder Stage B edits is frozen from the moment the branch opens, enforced by a pre-commit path check. The migration's fix and check and the AC-18 scan cover the blocks of `scripts/data/media-adoption.json` that have adopted (`mapping.migration_scope`; `--all-blocks` lifts it). Adoption stays a re-runnable script against fresh `main`; if the branch has not merged within three sessions, delete it, re-run later, and release Mama's waiting items as ordinary work. **Stage C, after cutover, additive and needing no migration:** the native parallax driver with §12's smoothness test, and uploaded mask shapes; each gets an FR when scheduled.

Eye Care's remaining checks carry on alongside Stage A. Mama's work that touches media waits for the cutover.

### 14.2 Proofs (run first, independent)

PS-1 DB and gates accept §8, including one item-set block's `slot-array` shape, which exists nowhere yet (`SGS_FRAMEWORK_DB` on a private copy, proven by sha). PS-2 §7.2 Fill design, in standards mode, 13 layouts, in Chrome, Firefox and WebKit, plus WebKit video `object-fit` (untested in the research run, which timed out), the caption rule and the helper's file ratio. PS-5 the loading resolver on REST and cached fragments. PS-7 `sizing-cases.json` and one case of each new kind give equal CSS in PHP and JS. PS-8 is AC-25's comparison, its "before" captured in Stage A. Outcomes: PS-2 fails: Fill requires a parent height and shows "Needs a tall container". PS-5 fails: no high priority on fragments. PS-10 Pinned per §10.3 on the real background element, with a background colour, in Chrome and WebKit. PS-11 the per-device kind browser tests re-run against WP-2a's real markup. PS-1 gates WP-1; PS-2 gates WP-2a; PS-7 gates WP-2b; PS-10 gates WP-8; PS-11 gates the Slice gate. PS-3, PS-4, PS-6, WP-7, WP-11 and WP-12 were retired in earlier versions; their numbers are not reused. Results, 2026-11-10: PS-1, PS-2 and PS-7 pass with changes, applied in this version; PS-10 passes; PS-5 failed on template pages, then passed once the motion renderer matched template sections by identity (`e783fee50`), so WP-3 is unblocked. The Slice gate passed on 2026-11-10 after fixes. PS-11 passed 135 of 135 against WP-2a's markup in Chrome, Firefox and WebKit at 1440, 768 and 375, with and without reduced motion (2026-11-10); its stub files cannot show paint, so the cover image showing before play and a hidden video pausing on resize are checked with real files at the Slice gate. PS-8 runs in Stage A.

### 14.3 Contracts (frozen before WP-1)

**C1 Atom setting** (each atom gains a `settings` array of these, plus `effects` and `since`):

```json
{ "base": "Fit", "type": "string", "enum": ["cover","contain","fill","none","scale-down"],
  "enumByContext": { "background": ["tile"] }, "default": "cover", "responsive": true, "since": "1.0",
  "emitter": "plain", "css": { "property": "object-fit", "paintNode": "media" },
  "control": { "component": "FitField", "label": "How it fills", "panel": "size-and-crop", "order": 6 },
  "slots": "all" }
```

**C2 Renderer:** `SGS_Media_Element::render( array $slot, array $attrs, array $context = [] ): array` returning `{html, css, needs_helper, lead_candidate}`. `$slot`: `{prefix, kinds, context, wrapper}` (`wrapper`: a figure or link is printed around the media). `$context`: `{uid, block, area, section_index, item_set:{index,columns}, in_editor, extra_class, anchor, role, effects, entrance, hover}` (`role` feeds §7.7's lead rule; `effects`, `entrance` and `hover.scale` feed §7.3). Empty or deleted source returns empty `html`. The caller prints `html` and passes `css` to the collector. `render()` is the class's one method; the older `style`, `scope_class`, `requires_box`, `element_classes`, `box_classes`, `fills_box` and `debug_attr` are folded into it or gone.

**C3 Emitters:** each atom's PHP twin, `sgs_media_atom_<id>_emit( array $slot, array $attrs, string $uid, bool $helper ): string`, collected by the renderer (the older `sgs_media_atom_<id>_css` form is gone). Attribute keys are `{prefix}{Base}`, first letter lower-cased when the prefix is empty. Selectors: layout `.{uid}`; surface `.{uid}` or the helper; media `.{uid} .sgs-media-el` with a helper or a wrapper, else `.{uid}`; overlay `::after`; mask `.sgs-media-box__mask`. Keys sorted before hashing. JS twin: each atom module's `emit( slot, attrs, uid, helper )`, collected by `src/components/media/emit/emitters.js::emitSlot` in alphabetical id order (the order PHP sorts to; the parity gate compares the strings in order), which `mediaPreview( slot, attrs, uid ) -> { css, className, needsHelper }` calls. `scripts/tests/test-media-emitter-parity.mjs` (fast tier) holds PHP and JS equal on every fixture case. Fixture: `tests/fixtures/media/matrix.json`.

**C4 Rules:** each atom's `disclosure( attrs, device, prefix )`, keeping its two legal return shapes.

**C5 Priority:** `SGS_Media_Priority::resolve( array $context, array $facts ): array` returning `{loading, fetchpriority, claims:{eager,lead}}`, calling the shared above-the-fold function (§7.7). `$context` carries the slot's `hidden`, `load` (`first`, `later` or empty), `role`, `width` and `height`; `$facts` (`rest`, `armed`, `fold`, or `tree`, `path` and `post_id`) default to the request, with armed read from `Sgs_Motion_Renderer::is_armed`. A loop's items are counted between `SGS_Media_Priority::begin_loop()` and `end_loop()` (§7.7 rule 4); `loop_item( $key )` names the item for a block whose items are not the global post.

**C6 Store (new, WP-10a):** `inspector-focus`: `open({clientId,panel,target,requestId})`, `getRequest(clientId)`, `clear(clientId)`. The Background target is the part matching the resolved kind.

**C7 Shapes:** `icon-shapes.json`, per §7.5.

**C8 Generator:** `scripts/generate-media-attributes.mjs` reads the registry and each `supports.sgs.mediaElements`, writes attributes marked `_generated: "media-atoms"` into `block.json`, `--check`, `--block <slug>`. When a block already declares an attribute it would write with a different type, it fails naming the attribute; adoption replaces such attributes (`sgs/media`'s `opacity`, `overlayOpacity` and `alignment`) and WP-14 converts stored values (opacity 0 to 1 becomes 0 to 100). Its `--check` compares the committed `block.json` files with the registry.

**C9 File layout** (new files; each package owns its own and touches no other package's):

| Package | New files |
|---|---|
| WP-1 | `src/components/media/atom-settings.js`, `scripts/lib/media-block-json.mjs` (built) |
| WP-13 | `plugins/sgs-blocks/schemas/media-slot.schema.json` |
| WP-2a | `assets/css/media-base.css`, `media-overlay.css`, `media-video.css`; `includes/media/tier-embed.php`, `tier-svg.php`; `src/shared/media/device-video.js` |
| WP-2b | `includes/media/atoms/sizing.php`, `shape.php`, `filter.php`, `layout.php`, with JS twins of the same names beside `src/components/media/atoms/registry.js` |
| WP-3 | `includes/media/class-sgs-media-priority.php` |
| WP-4 | `src/components/media/MediaSlotField.js`, `FocalField.js`, `FitField.js`, `ShapeField.js`, `Chips.js`, `mediaPreview.js` |
| WP-6 | `assets/css/media-mask.css` |
| WP-8 | `assets/css/media-bg.css` |
| WP-10a | `src/components/media/inspector-focus-store.js` (the plugin's first `@wordpress/data` store) |
| WP-14 | `scripts/migrate-media-system/` (survey, fix, check, self-test) |
| WP-15a | `scripts/data/gate-disposition.json` |

Paths are under `plugins/sgs-blocks/` unless stated.

C0 ships these signatures as documentation, plus the shared fixtures in `plugins/sgs-blocks/tests/fixtures/media/` (`sizing-cases.json`, `matrix.json`, `breakouts.json`, `per-device-kinds.json`; see its README), not stub code. They stay open to correction until the Slice gate passes. One sizing case is open: a helper printed with nothing sizing-related set must keep a small file at its own size; PS-2 finds and proves the rule.

### 14.4 Packages

| Package | Owns | Needs | Stage |
|---|---|---|---|
| C0 Contracts | §14.3 signatures, fixture files, file layout (Integrator) | | Done (`0121d328c`) |
| Proofs | proof scripts, reports | C0 | PS-1, 2, 5, 7, 10, 11 done (§14.2); PS-8 in Stage A |
| WP-H Header (ahead of Stage A) | Stop the header's shrink restyling the page; every sticky and anchor consumer unchanged | | Done (`89b3531b5` to `91d955343`) |
| WP-0b Wrapper split | Background code out of `class-sgs-container-wrapper.php` (it now holds none; backgrounds print through `includes/media/render-background.php`), no behaviour change | | Done (`b4c079f33` to `176d04845`; 821 captured files identical) |
| WP-1 Core | Atom registry `settings`, `effects` and `since` data; the generator writing `block.json` and override entries for adopted slots (marker `kinds`, §8.3) with its `--check` and `--self-test`; Spec 32 and 35 amendments; `theme.json` `settings.viewport` at `767px` and `1023px` | PS-1 | Done (`bebcc02ec`); the slot schema and the `role: content` spike moved to WP-13 |
| WP-15a Gates | New gates; `gate-disposition.json` classifying every gate and test naming removed code as reused, changed or deleted | WP-1 | Done (`a6be06248`): 88 entries, `check-gate-disposition.py` and `check-media-contract.py` (AC-2, AC-18, silent until a slot declares `kinds`) in the fast tier; the AC-2 attribute stems are re-checked against the adopted names in Stage B |
| WP-2a Markup | `SGS_Media_Element` extended into the renderer, §7.1, §7.3, §7.9; per-kind output in `includes/media/tier-embed.php` and `tier-svg.php`; the shared device-video module; `media-base.css` (with the Fill content-band rule), `-overlay`, `-video.css` | WP-1, PS-2 | Done (`d4777b250` to `143da2386`, integration fixes `c04880e84`); 821 captured files identical on local-sandybrown; inline SVG edited with `WP_HTML_Tag_Processor`, `wp_kses` last |
| WP-2b Atoms | Each atom's PHP twin printing real properties; the new `sizing`, `shape`, `filter` and `layout` atoms; folding `media-type` and `intrinsic`; the value helpers per FR-49-12 | WP-1, PS-7 | Done (`4dac17556`, `8cc77a69e`): the `_emit` twins sit in the atoms that print CSS (`includes/media/atoms/`); a bare number is refused only by `sgs_media_length` (the shared `sgs_css_length_value` keeps `24` as `24px` for existing callers) |
| WP-3 Loading | `includes/media/class-sgs-media-priority.php`, calling `Sgs_Motion_Fold::is_above_fold` with `Sgs_Fold_Scan::section_count` (§7.7); removes `preload_hero_image` | WP-1, PS-5, the motion renderer matching sections by identity (done, `e783fee50`) | Done (`98ac0a95a`, `4ceec90ea`): the hero's lead is a real element, so no preload helper remains, and the product card uses the resolver (`tests/php/ProductCardImagePriorityTest.php`) |
| WP-4 Controls | The atoms' controls per §9.2, `mediaPreview.js`, reworked `ResponsiveOverride` | WP-1 | Done (`25e384535`); AC-14 sample (container, button, accordion, post grid, timeline) unchanged apart from the §9.2 wording; the captions file picker inside `MediaSlotField` (§9.3 Video) moves to Wave 1 |
| WP-5 Disclosure and panels | The atoms' disclosure rules per §9.3, `MediaElementPanel` reworked into §9.4's panels | WP-1 | Done (`31c71803d`) |
| WP-5b Adopted vocabulary | §8-named settings for the older atoms (`emit/adopted-settings.js`), their disclosure, WP-4's fields and the remaining §9.2 fields wired into the panels, `ShadowControl`'s `hide` (Spread, Inset and Raw CSS under a mask), the generator writing §8 attributes, the purity gate reading `paints` | WP-2b, 4, 5 | Done (`b2bff467e`, `817e835ca`); `SvgParts` and `SvgPartsTrigger` get adopted rows in WP-8 |
| WP-6 Masks | `icon-shapes.json` additions with `surfaces`, `media-mask.css`, `ShapeField` | WP-1, Slice gate | Done (round 3): 15 media shapes, `media-mask.css` loaded only for a masked slot, PHP and JS mask CSS identical in 10,773 cases, captured in Chrome, Firefox and WebKit |
| WP-10a Effects UI | Motion targets and fields, the new store, `render-paths.json`, `motionSurface` on `sgs/media`, registry filters accepting the media and background parts, per-device effect scoping (FR-49-40) | WP-1, Slice gate | Done (round 3): the `inspector-focus` store, the Background motion line, Effects opened and focused by the store, the effect list filtered by each device's kind; scoping writes the layer's tablet and mobile `off` tiers; each adopting block declares its parts `{surface, availableWhen:{slot, kinds}}` and `sgs/media` gains `motionSurface` at adoption |
| WP-13 Cloner | New files for Fill's image route (§11), the kind per width, parity, skeleton rules, `wp-build-page` descending into object attributes, `schemas/media-slot.schema.json` generated from attribute `properties` (FR-49-34), the `role: content` spike on object attributes, Spec 48; the switch-over commit is in Stage B | WP-1, Slice gate | Done (round 3): `schemas/media-slot.schema.json` from `scripts/data/media-slot-properties.json` (the §8 value shapes) with `check-media-slot-schema`; `scripts/lib/object-attr-check.js` in `wp-build-page`; route modules under `scripts/computed-route/lib/media/`, wired into `lib/fill-media.mjs::mediaDecisions`; the seeder and wiring gate accept `role: content` on an object attribute |
| WP-14 Detector | Migration tool, mapping rows, run on mirrors in Stage B | WP-1, Slice gate | Done (round 3): `scripts/migrate-media-system/` (survey, fix, check, self-test, idempotent fix); hover, zoom, Lottie and SVG animation attributes are reported for WP-10b, and a hero setting both `mediaPadding` and `splitMediaPadding` is refused for a hand decision |
| WP-16 Formats | FR-49-42: AVIF q60, else WebP q82, for every resized copy through WordPress core (no outside service; LiteSpeed Cache's QUIC.cloud image optimisation stays off), a converted copy larger than its source discarded, the opt-in per-site regeneration, and a deploy check that LiteSpeed's own lazy load stays off so §7.7 decides loading | WP-1 | Done (`e822a385a`, `d87737ba1`): `includes/media/class-sgs-media-formats.php` and `class-sgs-media-modernise.php` (`wp sgs media modernise`); the attached file and the `-scaled` copy keep the upload's format, so social previews and emails still work, and the main file's modern copy (`sgs-full-modern`) stands in for it in the srcset; `scripts/deploy_page_cache.py` keeps LiteSpeed's lazy load and image optimisation off on every target |
| Wave 1 | `sgs/media`, decorative-image, gallery | WP-2 to 6 | Done (`cc8ec5bbd`, `1fd66e1da`, `8565eeb4c`, `55324b7b4`, `6cabdd2c7`): `sgs/media` prints through the renderer with the adopted panels, `sgs/decorative-image` is the `layer` slot, and the gallery prints each item through the renderer; `tileFitContain` is deleted |
| WP-8 Backgrounds | Background layer with per-device kinds and Pinned; a Pinned or tiled background that is the page's lead is a CSS background the preload scanner cannot see, so it prints `<link rel="preload" as="image" imagesrcset imagesizes media="..." fetchpriority="high">` per device instead of an element claim; BackgroundPanel, `media-bg.css`, wrapper adopters; surface effects hosted on the background part (§10.5); done when one container background built by hand with the new controls passes the Slice gate's editor, front-end and AC-4 checks | WP-0b, 2, 4, 5, PS-10 | Done (`54fcb2cc4`, `c13ddb0ed`, `596b343b1`, `ba6a5c0aa`, `11aab77d3`): the seven background blocks and the nav drawer print `.sgs-bg-media` and `.sgs-bg-overlay` through `includes/media/render-background.php`; the lead preload link per device and Pinned are built; `media-bg.css` and the shared Background panel are in. Surface effects hosted on the background part: with WP-10b |
| WP-10b Motion runtime | Overscan, one route for image zoom and grey to colour, the effect fixes §10.5 assigns here; server-side scoping of an effect by the kind each device resolves (Desktop has no `off` tier, so a phone-only effect still runs there); the effect-to-kind table moved from `effect-kinds.json` (removed in `fb4f4e5a2`) into `fx_effects.media_kinds` (FP-1) | WP-2, 8 | Part 1 done (`fb4f4e5a2`, `417486838`, `98e52e068`, `e3a05e33e`, `ae3a25f1b`, `bba667bcb`): overscan on the background part, `fx_effects.media_kinds`, server-side device scoping, the SVG animation migration. The hover route, the motion parts' render paths and the effect fixtures are the motion package's (MR2) |
| WP-9 Hero | `src/blocks/hero/*` | WP-8 | Done (`906ff3236`, `1342b76f7`, `36ddaff49`, `59e797f6d`): the hero's background prints through the background renderer and its split image through the content renderer; `HeroSplitMediaPanelLayout.js` is deleted |
| Wave 3 | Card grid, post grid, product card, buybox, brand strip, responsive logo, nav drawer logo, choice-flow header logo | Wave 1 | Done: card grid and post grid (`3432f8c3b`, `509800f7c`, `ef9b2b0c3`), product card and buybox (`e19c0f199`, `27fec34bb`, `c24773c87`), the four logo blocks (`79f19f566`, `78987d6ea`) |
| Wave 4 | Team member, testimonial, before-after, timeline, choice-flow options, form tiles, option picker, image sequence, measured diagram, trust-bar badge; style-call replacement in the small fixed thumbnails; `sgs/business-info` map width and height to CSS (FR-49-17) | Wave 1 | Done: before-after (`857f2a756`), timeline (`eb2fe6cb9`), team member (`17068d25e`), testimonial (`4184a4b56`), image sequence (`0f1167f0c`), measured diagram (`f8cc3f66a`), trust bar (`dfc6b46bd`), option picker (`fb0f6b2d6`), form tiles (`a3bed0a79`), choice-flow question (`5dbf07a6e`), the small fixed thumbnails (`ccbeb279b`) and the business-info map's CSS sizing |
| WP-15b Docs, removal | Specs 02, 35A, 36, 48, rules, CLAUDE files; §8.2 | all | Docs done on the integration branch (specs 02, 35A, 36, 48 and 49, rules, CLAUDE files, dev-setup); the §8.2 code removal is the removal package's, checked by AC-5 |

Parallel after WP-1: WP-0b, 2a, 2b, 3, 4, 5. Parallel after the Slice gate: WP-6, 10a, 13, 14. Stage A closed on 2026-11-10 (main `7aa0a65d3`): every Stage A package, the Slice gate, a full second opinion (five reviewers, every finding fact-checked) and its 32-row hardening wave, recorded with what Stage B packages own. Stage B's §14.1 setup package (adoption script, folder freeze, deploy refusal, saved-content survey, fix, check and restore) landed on `main` (`9fe19a727` to `e16da1326`). On the integration branch every block in `scripts/data/media-adoption.json` is adopted (`eb56d97d4`), with the gradient border (`8c5589b3b`), the Fit default and the helper's Ratio crop (`0030ebb99`) and the migration complete for the repo (`cli.py check`: 0 old media attributes on any target). Waves within Stage B ran after their needs. Generated files and baselines change only through the Integrator.

## 15. Non-functional

Accessibility: WCAG 2.1 AA; alt and title warnings; keyboard paths; reduced motion honoured; no serious axe findings. Performance: §7.7, §7.9. Editor code: each block's editor bundle carries its own copy of shared components (the plugin's build has no shared editor chunk); the adopted panels load lazily as one chunk (`build/media-panels.js`), and a plugin-wide shared editor chunk is open, not scheduled. Security: FR-49-12, FR-49-14, FR-49-17. Browsers: Chrome, Firefox and WebKit gates. No media PHP file over 500 lines; `render.php` only calls the renderer. JS-written custom-property values are allowed at runtime; PHP and editor style attributes are not.

## 16. Traceability

Register items: H1 done (`24095ea4f`, resolved CSS values through token helpers). Q1, Q2: §6.5, §7.1, §7.8. Q3: §9.6. Q4: §6.6, FR-49-28. F1: FR-49-4, FR-49-23, §10.4. F2, F3, F4: §9.2 `FocalField`, §9.3, §9.4. B1: FR-49-29, §10.2. B2: §6.6, §9.3. M1: §9.4. M2: FR-49-27. M3: §9.4. M4: FR-49-19, §9.3. M5: §9.4. M6: §7.4, §9.4. M7: FR-49-32, Circle, §7.5. M8: §9.2. R1: FR-49-19, FR-49-20. R2: §10.4. R3: §6.1, FR-49-26, WP-15a, WP-15b. R4: §10.

FR to AC: FR-1 AC-1; FR-2 to 4 AC-2; FR-5 AC-3; FR-6, 8, 9 AC-4; FR-7 AC-5; FR-10, 17, 31 AC-6; FR-11 AC-7; FR-12, 14, 17 AC-8; FR-13 AC-9; FR-15 AC-10; FR-16 AC-11, AC-32; FR-18 AC-12, AC-28, AC-29; FR-19 AC-13; FR-20 to 22 AC-14; FR-23 AC-15; FR-24 AC-16; FR-25 AC-17; FR-26 AC-18; FR-27, 28, 40 AC-19; FR-29 AC-20; FR-30 AC-21; FR-32 AC-22; FR-33 AC-23; FR-34, 35 AC-24; FR-36 AC-25; FR-37 AC-26; FR-38 AC-27; FR-39 AC-31; FR-41 AC-30.

## 17. Open questions

None. Bean's rulings on 2026-11-09: no CSS size target for this work; duotone left out; videos play on phones. On 2026-11-10: a different kind per device wherever a slot allows two or more kinds; the white logo filter and the logo switch width stay; the image-size dropdown goes; the fixed background stays, as Pinned (Parallax at full strength leaves gaps, T12); Effects is the whole registry filtered by the kind on each device; existing atoms and shared files are used and extended from the start; under a mask shape the shadow is drawn on the box as `filter:drop-shadow` and follows the shape, with Spread, Inset and Raw CSS hidden (§7.5). On 2026-11-11: full regression checks only on `eye-care-test`, `indus-test` and `mamas-test`, sandybrown sampled, `eye-care-clone-test` skipped; before-after pictures fill the frame (Integrator).

## 18. Appendices

The per-block, per-file and per-control reference for the system as built. Citations are under `plugins/sgs-blocks/` unless stated. `scripts/data/media-adoption.json` is the machine-readable form of Appendix A's slot columns, and the generator writes each slot's attributes into `block.json`.

### Appendix A: per block

Each row names the block's slots (prefix, context, kinds), what it prints and which settings it keeps as its own. The last column is the integration-branch commit that adopted it. "Item-set" blocks carry the block-level settings with the item prefix and each item's Source, Alt, Decorative, Fit and Focal inside the item (§8.3).

| Block | Slots | Markup and panels | Kept as the block's own | Adopted |
|---|---|---|---|---|
| `sgs/media` | none (no prefix); content; I V E S | Attributes `source`, `alt`, `decorative`, `fit`, `focal`, `ratio`, `width`, the limits, `alignment`, `order`, radius, border, padding, `background`, shadow, `opacity`, `shape`, overlay, `colour`, `blend`, `loading`, `playback`, caption, link. `render.php` calls the renderer once. Markup `<figure> > <a> > [helper > mask >] <img class="sgs-media-el">`, levels omitted when unused; `<picture class="sgs-media-picture">` only for different per-device files; an embed carries the media marker. Panels: Media, Caption and link, Video; Size and crop, Position in the layout, Border and shape, Shadow, Overlay and filters, Typography, SVG, Hover, Entrance and reveal, Effects. `supports.sgs.fx.motionSurface` is declared | Caption, caption tag, link (a figure and anchor only make sense here); Video playback and captions file; `videoTime` typography; SVG layer and text shadow (its animation is Effects' SVG loop); Load priority; the kind choice per device | `1fd66e1da` |
| `sgs/container`, `sgs/multi-button`, `sgs/physics-canvas`, `sgs/site-header`, `sgs/site-footer`, `sgs/trust-bar`, `sgs/nav-drawer` | `background`; background; I V S | `backgroundSource` (responsive object), `backgroundFit`, `backgroundFocal`, `backgroundRepeat`, `backgroundTileSize`, `backgroundPinned`, `backgroundLoading`, the overlay family. Markup `<section class="{uid}"><div class="sgs-bg-media">..</div><span class="sgs-bg-overlay"></span><div class="sgs-container__inner">..</div></section>`; `.sgs-bg-media` is a real element in every state, and the root `::before` painting is gone. Panel: Background (Media per device with its kind, How it fills, Focal, Tile options, Pinned, Overlay, Photo opacity, Load priority, the motion line), mounted from `MediaPanels` | SVG layer settings (`bgSvgContent`, layer order, opacity, min height, text shadow); the Surface panel (tone, blur, saturate, fill opacity: read by the site header, kept apart from the media system); shape dividers; `minHeight` and `boxAspectRatio` (layout) | `54fcb2cc4`, `c13ddb0ed`; nav drawer `11aab77d3` |
| `sgs/hero` | `background` (as above); `split` (content; I V S) | Background as the container's. Split: `splitSource`, `splitAlt`, `splitDecorative`, `splitFit`, `splitFocal`, `splitRatio`, `splitWidth`, `splitHeight`, limits, `splitShape` and corners, border, shadow, `splitPadding`, `splitBackground`, overlay; one `<picture>` for the devices showing a photo, one `<video>` for those showing video. The split's sizes divide the viewport by the grid's track count per device. The lead is a real element (no preload helper) | `backgroundSvgParts` and `backgroundSvgPartsTrigger` (named-part animation); shape dividers; min height; column placement (`splitContentOrder`, `splitAlignment`); content padding; hero variants | `906ff3236`, `1342b76f7` |
| `sgs/decorative-image` | `layer`; element; I S | `layerSource`, `layerAlt`, `layerDecorative` (default true), `layerFit` (no default: an unset Fit draws cover through the base rule), `layerFocal`, `layerWidth`, `layerMaxWidth`, `layerHeight`, `layerRatio`, `layerOpacity`, `layerShape`, `layerBlend`, radius, border, shadow. Markup: a naked `<img class="sgs-decorative-image sgs-media-el">` as the root; a helper only for a mask, overlay or hover zoom. Panels: Media, Size and crop, Border and shape, Shadow, Position, Transform, Hover, Entrance, Effects. `sgsHideOn*` are the only hide toggles | Position from each edge, anchor to parent or section, rotation per device, `zIndex`, flip, fade on scroll, overflow (they describe a floating layer) | `8565eeb4c` |
| `sgs/gallery` | `item`; item-set; I V | Block level `itemFit`, `itemRatio`, `itemRadius`, `itemShape`, `itemLoading`, `itemWidth`, `itemHeight`, the limits, `itemBorder*`; per item `{source, alt, decorative, fit, focal, caption, link*, _key}`. Panels: Layout; Images (one `MediaSlotField` per item); Item tile; Hover; Entrance. Markup per item `<a> > <img>` with core srcset; per-item scope `{uid}-i{index}`. The `imageSize` dropdown and `tileFitContain` are gone | Layouts grid, masonry, scroll and carousel; columns per device; gap; caption reveal; the existing lightbox; drag reorder; multi-select upload (`MediaGalleryPicker`); tile min height; per-item caption and link | `55324b7b4`, `6cabdd2c7` |
| `sgs/card-grid`, `sgs/post-grid` | `image`; item-set; I | Block level `imageFit`, `imageWidth`, `imageHeight`, the limits, `imageRadius`, `imageShape`, `imageLoading`, `imageBorder*`, plus `imageRatio` and (card grid only) a per-item Focal; per card `source`, `alt`, `decorative`, `fit`, `focal`. A post-driven card's Source is the post's featured image, resolved by the block into an image Source. `includes/class-post-grid-media.php` prints each card through the renderer | Grid layout; `imageFallback` and `noImageLabel` (the empty state for a missing photo); post grid `showImage`; card grid `imagePadding` | `509800f7c`, `ef9b2b0c3` |
| `sgs/product-card` | `image`, `logo` (content, block-level Source, Alt, Decorative, Focal); `thumb` (item) | `imageSource`, `imageLoading`, `imageFit`, `imageFocal`, `imageRatio`, `imageHeight` (Fill is Height `fill`), `imageShape`, `imageRadius`, `imageBorder*`, `imageBoxShadow*`, `imagePadding`, `imageBackground`; `thumbFit`, `thumbShape`, `thumbRadius`, `thumbBorder*`; `logoSource`, `logoWidth`, `logoHeight`, the limits. A Fill photo's box carries the Ratio; a bound photo prints its own width and height, without srcset, when the colour swap is bound | The colour swap on option pick, the thumbnail strip | `27fec34bb`, `c24773c87` |
| `sgs/buybox` | `preview` (content); `main`, `thumb` (item) | `mainFit`, `mainRatio`, `mainWidth`, `mainHeight`, the limits, `mainShape`, `mainRadius`, `mainBorder*`, `mainBoxShadow*`, `mainPadding`, `mainBackground`; `thumbFit`, `thumbShape`, `thumbRadius`, `thumbBorder*`; `previewSource`, `previewFit`, `previewShape`, `previewRadius`, `previewBorder*`. The block draws Border, Radius and Shadow on its frame, thumbnail button and preview box | The colour swap (`data-wp-bind`), the thumbnail strip, `galleryStickerShape`, sticker text and position, the configurator preview | `27fec34bb` |
| `sgs/team-member` | `photo`; content; I | `photoSource`, `photoAlt`, `photoFit`, `photoFocal`, `photoShape`, `photoRadius`, `photoBorder*`, Ratio and Decorative from the sizing and meaning atoms; a circle is Shape plus Ratio 1:1 | Card layout controls | `17068d25e` |
| `sgs/testimonial` | `avatar` (the person's photo), `logo`, `work`; content; I | `avatarSource`, `avatarAlt`, `avatarFit`, `avatarFocal`, `avatarShape`, `avatarRadius`, `avatarBorder*`; `logoSource`, `logoAlt`, `logoDecorative`, `logoFit`; `workSource`, `workAlt`, `workDecorative`, `workFit`, `workFocal` | Card layout; Google review avatars (a fixed-size remote image, not a slot) | `4184a4b56` |
| `sgs/before-after` | `before`, `after`; content; I V S | `beforeSource`, `afterSource`, `beforeAlt`, `afterAlt`, `beforeDecorative`, `afterDecorative`, `beforeFit`, `afterFit`, `beforeFocal`, `afterFocal`, `beforePlayback`, `afterPlayback`, `beforeLoading`, `afterLoading`; a video side's captions file sits in its Source. The frame's own `height`, `maxWidth` and `borderRadius` are shared by both sides, and both pictures fill the frame (centre crop). Panel titles carry the side ("Before: Media") | The divider and `startPosition` (the interaction) | `857f2a756` |
| `sgs/timeline` | `entry`; content; I V | `entryFit`, `entryFocal`, `entryRatio`, `entryWidth`, `entryHeight`, the limits, `entryShape`, `entryRadius`, `entryBorder*`, `entryLoading`; per entry `source`, `alt`, `decorative` | None | `eb2fe6cb9` |
| `sgs/responsive-logo` | `logo` (I S) and `logoDark` (I); content | `logoSource`, `logoDarkSource`, `logoAlt`, `logoDecorative`, `logoLoading`; the `<picture>` comes from the renderer, and loading from the resolver | `logoSwitchMode` and `logoSwitchCustomPx` (the switch width), the block's own width and caps, `colourTreatment` (the white logo filter; `sgsColourTreatment` is not this), `inlineSvg` with `svgParts*` (draw-on animation needs inline SVG) | `79f19f566`, `78987d6ea` |
| `sgs/nav-drawer` logo | `chromeLogo`; content; I S | `chromeLogoSource`, `chromeLogoAlt`, `chromeLogoDecorative`, `chromeLogoLoading`, the responsive logo's shape | Logo box settings, inline-SVG parts, link and show toggle; the drawer's background is the shared background slot | `79f19f566`, `78987d6ea` |
| `sgs/choice-flow` header logo | `headerLogo`; content; I S | `headerLogoSource`, `headerLogoAlt`, `headerLogoDecorative`, `headerLogoLoading`; the summary image stays JS-built with explicit width and height | Flow chrome, `headerLogoHeight` | `79f19f566`, `78987d6ea` |
| `sgs/choice-flow-question` | `option`; item; I | Per option `source`, `alt`, `decorative`, `fit`, `focal`; block level Fit, Width, Shape | `optionMediaSize` (a percentage of the picture band), the flow's own fit setting | `5dbf07a6e` |
| `sgs/form-field-tiles` | `tile`; item; I | Per tile `source` object (with an id, or width and height); block level Fit, Width, Shape | The `tile` slot's Corners share storage with the card's `tileRadius` | `a3bed0a79` |
| `sgs/option-picker` | `swatch`; item; I | Per item `source`; block level Fit, Width, Shape (a Shape on `swatch` rounds the colour dot too) | `swatchSize` (the colour dot's size) | `fb0f6b2d6` |
| `sgs/trust-bar` badge | `badge`; item; I | `badgeWidth` (responsive; 24 to 160px), `badgeFit`, `badgeRadius`, `badgeShape`, `badgeColour`, per-item `source`; the background is the shared background slot | The marquee; `shapeDividers`; the badge's shadow stays on the item | `dfc6b46bd` |
| `sgs/brand-strip` | `logo`; item; I | `logoFit` (defaults to contain on this block), `logoShape` (the tile's shape per device: circle, none, square), `logoRadius`, `logoBorder*`, `logoColour`, `logoGreyscale`, per-item `source` | The marquee and row layout, gap, `logoOpacity`, `logoMaxWidth` (strips need a common size); the grey-to-colour `imageEffect` is a hover effect on the media part | `79f19f566`, `78987d6ea` |
| `sgs/image-sequence` | `thumbnail`; content; I | `thumbnailSource`, `thumbnailAlt`, `thumbnailDecorative`, `thumbnailFit`, `thumbnailRatio` | The frame sets (`desktopFramesUrl` and the tablet and mobile sets) | `0f1167f0c` |
| `sgs/measured-diagram` | `drawing`; content; I S | `drawingSource`, `drawingAlt`, `drawingDecorative`: Source only, because a crop would break the measurements; width and height stay as measurement data, not display sizes | The measurement overlay and intrinsic sizing | `f8cc3f66a` |
| `sgs/business-info` map (not media) | none | The map `<iframe>` carries no width or height attribute; its sizing is CSS in the block's `style.css`; the YouTube and Vimeo allow-list (FR-49-17) does not apply | Address and zoom controls, `mapSource`, `mapHeight`, `mapFilter` | Wave 4 |
| `sgs/audio`, pure icon pickers (`iconSvg`), `sgs/google-rating-badge`, `sgs/star-rating`, `sgs/trustpilot-reviews` (not media) | none | Unchanged; `scripts/data/media-picker-exemptions.json` allow-lists the audio picker and the contract gate ignores the fixed plugin artwork | | none |
| `sgs/cart`, `sgs/wishlist-panel`, `sgs/product-search`, `sgs/store-selector` flags, `sgs/nav-drawer-menu` items, `sgs/mega-panel` cards, `sgs/google-reviews` avatars (small fixed thumbnails) | none | Not slots. They keep their own attributes (`itemThumbSize`, `itemThumbRadius`, `flagUrl`, `itemMedia*`, `drawerCardMedia*`, `avatarSize`) and print through `includes/media/fixed-thumb-fit.php::sgs_fixed_thumb_fit_css` and `sgs_emit_responsive_css`; cart and wishlist rows keep their JS-built `<img>` with explicit width and height; a Google avatar is the fixed-size exception to FR-49-16 | Reveal behaviour, JS rendering | `ccbeb279b` |

### Appendix B: the media system's files

Plugin paths are under `plugins/sgs-blocks/` unless stated. Nothing listed in §8.2 exists.

| Area | Files | Role |
|---|---|---|
| Renderer | `includes/class-sgs-media-element.php`, `includes/media/render-slot.php`, `render-sources.php`, `render-picture.php`, `render-chrome.php`, `render-item-slot.php` | `SGS_Media_Element::render` and the helpers behind it: source resolution per device, `<picture>` and `<video>`, the helper decision, item-set slots |
| Per-kind output | `includes/media/render-picture.php` (image and video elements), `tier-embed.php`, `tier-svg.php` | The image and video elements; the embed iframe and its allow-list; the inline SVG |
| Backgrounds | `includes/media/render-background.php`, `background-css.php`, `class-sgs-background-media.php`, `background-capability.json` | `.sgs-bg-media` and `.sgs-bg-overlay` for every background; `background-capability.json` is what the contract gate (G7) reads to know a background renderer exists |
| Loading and formats | `includes/media/class-sgs-media-priority.php`, `class-sgs-media-formats.php`, `class-sgs-media-modernise.php` | The single loading resolver (§7.7); AVIF or WebP resized copies and `wp sgs media modernise` (FR-49-42) |
| Atoms (PHP) | `includes/media/atoms/*.php`, `includes/media/emit-none.php`, `media-values.php` | One emitter twin per atom id, printing real CSS properties through the shared value helpers |
| Atoms (JS) | `src/components/media/atoms/registry.js` and each atom's module and control, `src/components/media/emit/`, `atom-settings.js`, `mediaPreview.js`, `sizing-model.js` | The registry (one table, C1), the editor twins and the editor preview |
| Editor fields and panels | `src/components/media/MediaSlotField.js`, `FocalField.js`, `FitField.js`, `ShapeField.js`, `Chips.js`, `SizingFields.js`, `ItemSlotFields.js`, `SlotPicture.js`, `ItemSlotPicture.js` (an item set's canvas picture through the same path: the item laid over the block's `{prefix}*` settings, one scope class per item), `src/components/media/panels/`, `src/components/MediaElementPanel.js`, `src/components/ResponsiveOverride.js`, `src/components/media/inspector-focus-store.js` | The controls of §9 and the `inspector-focus` store |
| Shared runtime | `src/shared/media/device-video.js`, `src/shared/effects/`, `includes/motion/class-sgs-motion-device-scope.php` | One device-video module (replacing both `swapVideoSrc` copies); effect runtimes; server-side device scoping |
| CSS | `assets/css/media-base.css`, `media-overlay.css`, `media-video.css`, `media-mask.css`, `media-bg.css`, `fx-parallax.css` | Static base rules, loaded on pages that print media; optional parts load only when printed |
| Shapes | `includes/data/icon-shapes.json`, `includes/helpers-end-shape.php`, `includes/helpers-shadow-filter.php`, `src/utils/icon-shapes.js` | The one shape registry; mask data-URIs; masked shadows |
| Kept helpers the renderer calls | `includes/class-sgs-css-registry.php`, `helpers-responsive.php`, `helpers-box.php`, `helpers-border-style.php`, `helpers-shadow-layers.php`, `helpers-shadow-hover.php`, `helpers-hover-state.php`, `helpers-css-safety.php`, `helpers-image-dimensions.php`, `helpers-svg-kses.php`, `helpers-svg-document.php`, `helpers-instance-scope-hash.php`, `svg-upload.php` | Collector, emitter kinds, value validators, SVG sanitising, scope hashing |
| Generators | `scripts/generate-media-attributes.mjs`, `scripts/generate-media-slot-schema.mjs`, `scripts/adopt-media-blocks.mjs` | Attributes into `block.json` (`--check`, `--block`); the slot schema; block adoption from `scripts/data/media-adoption.json` |
| Gates | `scripts/check-media-contract.py` (AC-2, AC-18, G7), `scripts/check-media-atom-purity.js`, `scripts/check-media-disclosure-coverage.js`, `scripts/check-gate-disposition.py`, `scripts/tests/test-media-attr-parity.mjs`, `test-media-emitter-parity.mjs`, `test-media-enum-vocabulary.mjs`, `test-media-base-css.mjs`, `scripts/media-ac25` (repo root) | Attribute parity, PHP and JS emitter parity, the contract and the base-CSS measurement; `scripts/data/gate-disposition.json` classifies every gate and test that named the old code |
| Fixtures | `tests/fixtures/media/` (`sizing-cases.json`, `matrix.json`, `breakouts.json`, `per-device-kinds.json`, `helper-cases.json`, `adopted-block.json`, `gradient-border/`, `hero/`) | The shared PHP and JS cases |
| Migration | `scripts/migrate-media-system/` (survey, fix, check, restore, self-test, `mapping-frozen.json`, README) | Saved content, theme patterns and build trees; never regenerate `mapping-frozen.json` |
| Cloner | `schemas/media-slot.schema.json`, `scripts/data/media-slot-properties.json`, `scripts/computed-route/lib/media/`, `scripts/wp-build-page.js` (repo root) | The slot contract and the route modules `lib/fill-media.mjs::mediaDecisions` calls (Spec 48 FR-48-39) |
| Data and DB | `scripts/dbschema/schema.sql` (`fx_effects.media_kinds`), `scripts/attr-classification-overrides.json`, `scripts/data/media-picker-exemptions.json` | The seeder and the exemption list |
| Docs | Specs 02, 35A, 36, 48, 49, `.claude/rules/*.md`, `.claude/dev-setup.md`, the CLAUDE files | Current-truth text; `.claude/catalogues/` regenerate from the code |

### Appendix C: per control (§9.3)

Leaders compared: Gutenberg, Kadence, Stackable, Spectra, GenerateBlocks (T5, source code) and Elementor, Bricks, Webflow, Framer (T6, vendor docs). "Control" is what ships; "Why" is the comparison that chose it.

| Setting | Control | Why |
| --- | --- | --- |
| Alt / Title | Multi-line box, help "Describe the photo for someone who cannot see it."; labels "Alt text" (I), "Title (for screen readers)" (V, E; E warns when empty), aria-label (S); omitted when Decorative | Gutenberg and Kadence use a text area; Bricks shows the library value is overridable |
| Decorative | Checkbox beside Alt, hides it; not with a link | Gutenberg's "Mark as decorative" is the plainest; Webflow fuses it into the alt dropdown; hiding Alt avoids a contradictory state |
| Poster | Media tile "Cover image before play" | Kadence and Stackable show a separate picker; the plain words are what clients lack |
| Load priority | Three-way: Automatic, Load first, Load later (I, poster) | No product has a fetch-priority control; Bricks and Webflow use eager and lazy words, Kadence and Spectra a toggle |
| Caption | None, From library, Write my own; text box only for the last | Elementor and Bricks use the same three-way pattern; every product also lets you type on the canvas |
| Caption tag | Select (Figure caption, Div), shown only when caption text exists | Hidden until relevant |
| Link | `LinkPopoverControl`, I only | Gutenberg's popover is already familiar; Elementor and Bricks reveal sub-options per choice |
| Playback | Toggles Autoplay, Muted, Loop, Show controls, plus a pause button option off by default; Muted and Inline lock on with Autoplay; embeds add start at | Elementor's labelled toggles are clearest; Webflow keeps the pause button on for WCAG 2.2.2; Bean's standing rule |
| Captions file | Video-only file field, per device inside the Source | WCAG captions; kept although no draft uses it (T-merge) |
| Aspect ratio | Chips: Photo's own, 1:1, 4:3, 3:2, 16:9, 4:5, 3:4, 9:16, 21:9, Custom; embeds 16:9, 4:3, 21:9, 9:16; merges `useSettings('dimensions.aspectRatios')`; not when Height is Match its space | Every client-facing tool uses named presets with a Custom entry; only GenerateBlocks uses raw text; chips show all options |
| Width, Height | Lengths with Auto; Height also Match its space; help text when Height alone is set | Number plus unit with visible "auto" is the Stackable and Gutenberg pattern; Match its space is SGS-original |
| Limits | Four lengths in a collapsed group "Smallest and largest size" | Only GenerateBlocks exposes all four; clients rarely need them |
| Fit | `FitField` icon chips with plain captions: Crop to fill, Show all, Stretch, Actual size, Never enlarge, Tile on image backgrounds | Gutenberg's toggle group is nearest; CSS words such as `scale-down` are what the field gets wrong |
| Focal | `FocalField`: drag or click, X and Y 0 to 100, quick picks, Reset; hidden when the box does not crop or Fit is `fill` | The drag picker is the field standard on images; position dropdowns are what clients get on backgrounds |
| Alignment, Order | Alignment: three icon buttons per device; Order: number stepper | Icon buttons match Spectra, Stackable and the toolbar convention; T-merge chose a stepper for Order (T5 had suggested "Show first / Show last") |
| Corners | One slider, link for four corners, Round preset; omitted with a mask shape, circle, ellipse or pill | A single slider is Stackable's and the simplest; Webflow shapes by radius |
| Border width | Width first; omitted with a mask shape | Matches WordPress's panel and Elementor's reveal |
| Border style, colour | Style chips (Solid, Dashed, Dotted) and colour swatch, shown once a width is set | Same reveal pattern |
| Shape | `ShapeField` grid drawn on the client's own photo: None, Circle, Ellipse, Pill, mask shapes (three blobs kept); embeds circle, ellipse, pill only | Stackable's thumbnail grid beats Kadence and Spectra name dropdowns; Bricks uses a name list |
| Shadow | The shared `ShadowControl` (theme styles first in its Simple tab); `followShape` on a mask shape | One shadow control for every block; Stackable's presets are the model for the Simple tab |
| Padding | Four-side linked box per device; omitted on embeds | Linked box is familiar from core |
| Background | Colour swatch, theme palette first, shown when the photo does not fill its frame | Same pattern across Kadence, Stackable, GenerateBlocks |
| Overlay | Colour or Gradient, then "Overlay strength" slider (starting 40; hover form) once a colour is set; blend after | Every product uses a slider; "strength" reads better than "opacity"; Bricks has colour only |
| Photo opacity, Colour | Opacity (per device, Reset) slider "Photo opacity"; Colour chips Natural, Black and white (with a strength slider) and White (decision) | Where present they are sliders; plain words beat CSS names |
| Blend | Select with plain hints (Multiply "darker", Screen "lighter") under More options, I V | All four builders use a CSS-name select; none has helper wording |
| Typography: Caption and colour | Caption typography family and colour, shown when a caption exists | Reuses SGS typography; no product comparison made |
| Typography: Video time | Player readout typography, shown while the player shows | Spec-defined for the player readout |
| SVG panel | Layer order, text shadow, SVG parts (its animation is Effects' SVG loop); opacity and min height not duplicated | Inline SVG needs its own settings; the atom's duplicate opacity goes |
| Repeat, Tile size | Chips Don't repeat, Repeat across, Repeat down, Repeat both; Tile size length shown only when Fit is Tile; `space` and `round` cut | Gutenberg's single toggle is simplest; `repeat-x` is unreadable to clients; Webflow, Stackable, Spectra all offer repeat and size |
