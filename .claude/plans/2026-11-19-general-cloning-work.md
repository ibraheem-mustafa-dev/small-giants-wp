---
status: active
doc_type: plan
created: 2026-11-19
---

# General cloning work: a site cloned from a handoff folder with almost no hand work

## Where it stands

- **2026-12-23.** Mechanism and framework work only; nothing here is being built while the page groups are worked (`2026-11-25-land-fixes-and-editor-cleanup.md`).
- **Next step:** take an item when a page group or the SGS or MIC clone needs it; the overall proof under "Proof still owed" closes with that plan.
- **Needed from Bean:** nothing.

## Goal

Bean designs, builds and clones whole new sites (SGS with no shop, MIC with a shop) and his time is the scarcest thing: a foundation is built from one command, each surface arrives presentable from one command, and he looks at one page per layout type. Rank work by hand work removed per day of building. Individual page faults are in `.claude/reports/open-register.json` (measured afresh per page group); this file holds only mechanism and framework work. Landing and deploy work is in `2026-11-25-land-fixes-and-editor-cleanup.md`.

## Bean's rulings that still bind

### How cloning runs

- Fix what exists before building on it (2026-11-18).
- A foundation is built once (tokens with their animation records, media, menus, business details, then header, footer, nav drawer and basket drawer), then one surface at a time, each fix made in the system (2026-11-18).
- A clone goes through by default. Bean reads no long review table; the agent compares the clone with the draft, proposes fixes and says where Bean's own eye would do better; Bean looks at one page per layout type (2026-11-18).
- A clone is judged beside the draft only: two-panel pictures, draft and clone. The hand-finished site is never a comparison panel, because it differs from the draft on purpose (2026-11-19).
- A look the clone cannot show never stops the clone. The page is built and every unread look is listed by block, element and what it paints; it is never counted as read or fixed. Strict mode is for tests only (2026-11-21).
- Root causes, not fault rounds: treat each fault as an instance of a mechanism, fix the mechanism and keep a detector as a guard (2026-11-20).
- The clone writes the draft's exact stated value; the half-pixel tolerance is only for comparing measured renders.
- Featured, current, open, detached and pill looks are conditions of one kind; no stored per-placement condition schema.
- No guessing: "unclear" or "needs a browser" is never a cause. Trace every fault through the draft's code and the pipeline's records to the deciding code (2026-11-21).
- Hand-built sites are a diagnostic only. Compare them setting by setting first (`scripts/computed-route/tools/hand-vs-clone.mjs`; `sites/<client>/build/<surface>.tree.json` is the hand-built tree), but every fix reads the look from the draft; never copy a hand-built value into a rule, fixture or test expectation. Ask: would it work on a draft nobody built by hand? (2026-11-21).
- Lean proof per fix: a failing test and its negative control in one file, that module's tests and one offline propose or Fill; mutation lists only for detectors and guards; full suite, `check-mutation-lists` and the client-name check once per wave (2026-11-21).
- The proof of concept must match the draft from the writer's own proposals, with no finaliser picks (2026-11-24).
- The clone-coverage register stays, because the intake review reads it (2026-11-24).
- Rewind-lost route fixes return one rule at a time, each checked against the code first.
- Held out: `indus-foods/about`, `indus-foods/food-service`, `eye-care-ward-end/about` and `eye-care-ward-end/contact` stay out of detector lists, sweeps and briefs and are cloned once at the end with no fixing (2026-11-20). (unverified: the register already holds items naming some of these pages, so the hold-out may be spent)

### What the route writes

- A button that matches a preset takes the preset; one that differs keeps its difference. A preset takes the size most of its family share. A button is cloned as a preset when the draft mounts it with a preset name, with its own styles otherwise; no rule forces a differing button to be a named version (2026-11-18, 2026-11-19).
- A draft carries the tokens and presets it uses, as many as it has and under its own names, set on the blocks they apply to (2026-11-18).
- What no setting holds is written as Custom CSS by the route, never by hand (2026-11-18).
- A draft wrapper's CSS is never dropped. Where its parent's own settings are equivalent the values are written on the parent (paddings summed per side); a container of its own only when needed. A wrapper with side padding alone stays a node (2026-11-21, reversible).
- A review section that names a review platform becomes that platform's block (`sgs/google-reviews`, `sgs/trustpilot-reviews`); reviews in the client's own style stay a testimonial slider (2026-11-21). The rule requires the platform's mark (`needs: [ "mark" ]` in its data); removing that row restores the wider rule.
- A product choice the draft's basket line omits is still a variation axis, and the omission is recorded as a draft defect (2026-11-21).
- Two stacked hero gradients go in the hero's own overlay setting, scoped Custom CSS only for what it cannot hold (2026-11-21).
- A card is one whole link when the draft draws it as one `<a>`; the button is the link only when the draft links only the button (2026-11-22).
- A coming-soon menu entry is dropped (2026-10-09, confirmed 2026-11-22).
- A labelled empty picture slot clones as a tile showing its name, never an invented picture or placeholder icon, and the report lists the pictures to supply (2026-11-19).
- Custom-built features are not expected to clone (Mama's "Build your Zookie" is a custom build; its parts are not counted), and a showpiece hero may be hand-finished (2026-11-19, 2026-11-23).
- A cloned modal's own close button is not hidden: no draft needs it (2026-11-23).

### Handoff and drafts

- The Claude Design instructions trust the tool's judgement and list no cases: tidy, say what changed, ask only where a change would alter the design or the meaning is unclear (2026-11-19).
- No Components page, block map or section-level block choice in the handoff; it gets a list of what we have, in design words (2026-11-18).
- Bean does not re-export a project to test the instructions: edit the handoff files here. Stale intake records are fixed by rerunning intake, not worked around (2026-11-19).
- Every draft draws its own page-not-found page, and a search results page only when the site has a search box (2026-11-19).
- "Control" means an editor sidebar control; a button or field on a page is called a button or field (2026-11-19).

### Blocks and sites

- An optional setting that extends a feature never changes another site's output unless it opts in; a fix applies everywhere (2026-11-18, narrowed 2026-11-20).
- Block work goes through the shared files (Spec 32, 35 and 35A), never per-block hand work: inspector panels by element then property family, never named for a device; a per-device border uses `TierBorderControl`; the scrollbar choice is in the layout family, its colour in colour (2026-11-21).
- Full-row span is the existing child-sizing extension; add no second way. Back to top needs no plugin work: floating is the Floating UI panel, inline is the draft's control with link source `top` (2026-11-21).
- `sgs/google-reviews` uses the shared scrollbar setting and keeps Google's brand colours by default (2026-11-21).
- Mama's takes F-27's new `small` size (13px to 14px) at its next re-extract and snapshot push; check basket, checkout and account first (2026-11-22). Its committed snapshot still holds 13px.
- A standard scalar-to-per-device migration needs no further go: sweep every site with backups and deploy after (2026-11-22).
- When a list of missing block settings is final, show Bean each entry with how it is fixed: new setting, new part, route fix, different block or decoration (2026-11-21). (unverified whether delivered)

## Standing limits

- Never write to `local-mamas`, `mamas-test` or `eye-care-test` from a route run; use a scratch copy (`scripts/local-wp/scratch-mirror.sh`, `scripts/computed-route/tools/scratch-target.mjs add`). Ask Bean before creating anything on the hosting account.
- No test or mutation run may launch a route command: one once removed a guard and wrote to `eye-care-test`. Test a guard by calling the guard function; run tests through `tools/run-tests.mjs` and mutations through `tools/mutate.mjs` (both set `SGS_NO_SITE=1`). A helper's live clone gets its own scratch copy and one exact `site-run.mjs` command.
- A clone's picture is never cropped to screen width (sideways overflow must show, with page width against screen width in the caption), and every picture says what was and was not cloned.

## Open work

### Proof still owed

- The overall proof: draft-against-clone pairs at 375, 768 and 1440 with Bean's eye (FP-13), run through `2026-11-25-land-fixes-and-editor-cleanup.md`, "Order and method for the page groups".
- Button presets (Spec 32 FR-32-2): on a scratch copy, a fifth named preset paints a button, a WooCommerce button and the basket drawer's buttons from the snapshot alone (switches `settings.custom.namedButtonPresets`, `shopButtonPreset`). Also a mount `version` bound in a loop. (unverified)
- The foundation command's full live run (Spec 48 FR-48-113; built and run only through the manifest): strip a scratch copy of `local-mamas` with `scripts/local-wp/scratch-mirror.sh strip local-mediatest-<name>` (it also clears the copy's `wp_global_styles` post), keep `plugins/sgs-blocks/node_modules` in the worktree, run `node scripts/computed-route/build-foundation.mjs mamas-munches-redesign --site <copy> --plan`, then without `--plan` and with `--replace-snapshot`; set the copy's plugin folder to mode 777 after the sync.
- The `verify` stage of `site-run.mjs` (`tools/clone-ledger.mjs` with the run ledger) has no proven full run with build and apply, and some reads still leave no ledger row (carried skeleton elements, inventory read). (unverified)

### Route mechanisms

- Residual Custom CSS (Spec 48 FR-48-109 "Not built"): the script-effect CSS equivalent, a loop's shared look on every copy, an out-of-flow element placed against a matched ancestor.
- A draft's header blur is never written: `surfaceBlur` has no `css_property` in the framework database on any block that holds it, and `surfaceSaturate` none except on `sgs/mega-panel`. Seed them (both paint `backdrop-filter`; `lib/resolve.mjs::formatValue` already converts the blur) and check `lib/fill-header-sticky.mjs::stickyHeaderWrites` writes it (EC-023, MM-010).
- A slider whose slides are not quotes has no block: try the container's sideways-scroll mode before calling it missing. (unverified)
- The collage hero rules need two fixtures: a pixel-placed case and a layered section that is not a hero.
- Mama's view-order card keeps its link on the button (`rules.cardAction.boundLink` in `lib/skeleton-rules.mjs`) until `lib/template-piece-order.mjs` writes `sgsBlockLinkSource: 'order-view'` on the card; then `boundLink` goes.
- No reader singles out a draft's featured menu item, so no node carries `drawnVariants` and `featuredItemIds` is never written; neither nav menu's featured look is written by Fill. Build the reader that stamps `node.drawnVariants` (`lib/setting-variant.mjs::variantHeld` already gates on it).
- A platform review block is chosen only where the draft draws the platform's logo. A draft that shows Trustpilot's logo on cards in the client's own colours would lose its look (30 styling settings against the slider's 69): when one comes, Bean chooses between extending the block and narrowing the rule.
- Paint conservation counts a node's own element as read even where the look sits on a part no slot names. (unverified)
- Not written or unproven, check on the next reclone: a home link's ceiling and centring onto the logo block's `maxWidth`, `align` and `margin`; a button-styled text link; a centred heading's `boxAlign` from the draft's `auto`; Google reviews rating, count, see-all links and summary rows; a unit list's root taking its first item's box; a display read switching a render-branch setting (`sgs/product-card` `sourceMode`, `sgs/testimonial` `variant`, `sgs/icon` `iconSource`); Eye Care's mega-menu tab surfaces matching intake (`lib/manifest-build.mjs::panelStates`); a `cardTitle` kicker made a heading; a stale own decision falling to the default; the gift card's `pa_amount` attribute the catalogue step cannot remove; size-guide links inside a mega panel (footer and drawer are built). (all unverified)
- Forms and flows: form prefill from a link parameter (`valueFromParam` is written by `lib/fill-form.mjs`; the Indus careers link is unproven) and Eye Care's bag drawer "Add my prescription". (unverified)
- Shop: F-7 (disc fill), F-22, part locators for `sgs/account`'s new parts; the shop walk opens no filter drawer below the breakpoint (RW-18 cause 4); count check for `thumbsPerRow`, `pickTileColumns`, `giftTileColumns`. (unverified)
- Accordion header font: route a header's text to `sgs/accordion` `itemTitle*` (F-58; padding now has `boxFamilies`).
- Modal names its post by id only (`modalRef`), wrong on a copy: add a slug fallback (`get_page_by_path( $slug, OBJECT, 'sgs_modal' )`) only if the id handover keeps recurring.
- Indus trade application form: step-indicator pieces to `sgs/form` step parts by role, status dot and checklist rows; Eye Care lens flow chrome parts ambiguous or unpainted. (unverified)

### Tokens and handoff

- Extractor: carry every draft token under its own name. The picker scale still caps at 6 font sizes and 8 spacing steps (Spec 32 FR-32-29, `plugins/sgs-blocks/scripts/snapshot_token_roster.py`); the 2026-11-18 ruling keeps the framework slot names and adds the draft's names beside them (needs the roster gate and a theme printer after `theme/sgs-theme/inc/colour-roles.php::colour_roles_css`). Done when a scratch extraction of Mama's holds every token the draft declares and each refusal is in the trace.
- `handoff-check.mjs` warns only for a missing 404 and search results page; other FR-48A-16 pages and states are unchecked. `plugins/sgs-blocks/scripts/generate-handoff-block-list.py --check` is not a gate.

### Block gaps (build when a clone needs one, default off)

- No setting found in `block.json`: `sgs/gallery` per-tile rotation; `sgs/container` `scroll-margin-top`; `sgs/icon` root height; `sgs/accordion-item` open-state shadow; `sgs/form-field-text` input font size, padding, height, width; `sgs/option-picker` sideways scroll; `sgs/business-info` `word-break`; the logo block's self-alignment (unverified).
- Shared wrapper carries a tablet column template over the hero's one-column phone rule, and the hero's rule rejects a template with a comma (`minmax(0, 1fr)`). (unverified)
- Still number or scalar shapes (Spec 35 §4; schema change plus content sweep): `sgs/responsive-logo` `width*`, `sgs/brand-strip` `maxHeight*`, `sgs/tabs` `mobileLayout` (phone-only scalar).
- Plugin follow-ups (unverified): `sgs/process-steps` per-step colour rows need a step selector; carousel controls row gap, justify, margin, padding, diagonal hover and press shift, dots order and transition (Spec 02 FR-2-41); a hidden nav menu still prints its detached burger; route mappings for a draft row gap to `sgs/nav-drawer-menu` `itemGap`, badge position to `sgs/label` `sgsPosition`/`sgsInset*`, and carousel arrow position.
- Canvas preview of carousel arrows: Bean has not decided (recommendation: after the first SGS and MIC clones).

### Setting record and framework DB

- Unproven entries in the record: browser-pass steps (advance the choice flow, open the nav drawer from a header burger at 375 and 768, emulate forced colours) prove most; 2 wishlist-panel `a` rules are dead CSS; 5 gift-order `field*` entries need `apply_verdicts.py` and a restamp. (unverified)
- Block faults the record check found (unverified): `sgs/form` error-text rule; a file input covering its label's hover; step circles reading a progress colour set outside them; parts declared but never printed, printed but never declared, and dead CSS placements; a frame leak in `plugins/sgs-blocks/scripts/qa/lib/render-css-harness.php`'s child render closure.
- `plugins/sgs-blocks/scripts/setting-record/fixtures.json`: `sgs/business-info` has no email, business name, tagline or social, so those layouts render empty offline. Add clearly fake values with variants; batch with other fixture edits (a fixture edit re-checks every block, about an hour).
- `plugins/sgs-blocks/scripts/block-source-scan/reference.py` needs retired calibration files: point it at the setting record or retire the tool.

### Motion check (how much framework motion a clone carries)

- Round one (code reading, 2026-11-19) is done: every picture shown so far is a still with motion off. Still owed: one recording round per site (draft beside scratch clone, motion on, 1440 and 375) and one planted draft page for capabilities no draft uses.
- List capabilities from records, never memory (`plugins/sgs-blocks/scripts/seed_motion_fx_data.py::FX_EFFECTS`, `scripts/data/motion-presets.json`, `motion_targets`, `motion_fields`, Spec 38 and 38A); read routes: `scripts/computed-route/lib/capabilities.mjs`, `motion-effects.mjs`, `motion-behaviours.mjs`, `fill-motion*.mjs`, `apply-motion*.mjs`, `motion-refusals.mjs`.
- Done when Bean has one table (capability; framework has it; a draft uses it; route reads it; proven on a clone, with recording) and a ranked list of what does not carry. Check first: Eye Care's `route`-triggered entrances, press looks on non-buttons, resting tilt on an ordinary box (Spec 48 FR-48-102).

### Run tooling and speed

- `scripts/local-wp/mirror_theme_json.py` reads the committed `calibration-targets.json` only, not scratch copies.
- `scripts/wp-build-page.js --template-part` creates the part with area `uncategorized` (needs an `--area` flag).
- `node scripts/computed-route/lint.mjs` exits 1: `README.md` misses many files and exports.
- Speed (unverified on current code): let the clone start before intake's draft-defects pass finishes (it dominated intake; high risk); apply once for all surfaces and re-read only touched pairs.
- `lib/build-turn.mjs` and the ledger lock exist, but apply still writes shared files per run and `no-setting-review.json` holds only the last surface's rows. (unverified)
- Deferred past the first SGS and MIC clones: join Fill writes to the framework DB to find settings accepted but not painting the draft's property (mostly shorthands, such as `minHeight` painting `height`); Indus's short-bar kickers (the label's line marker is not read).
- Bean to upload the current `.claude/claude-design-handoff/` files to the Claude Design project. (unverified)

## Known traps

- Calibration is retired: a block change needs `check.py --changed` and `site_look.py`, never a browser calibration.
- Never stack on an unproven cause: a package folder was once emptied during a deploy-gate run and the cause is not proven. `plugins/sgs-blocks/scripts/deploy_ship.py`'s isolation still symlinks both `node_modules` into a temporary worktree and removes it with `git worktree remove --force` without unlinking. Do not deploy from a worktree whose packages matter; unlink any `node_modules` link before removing a worktree.
- A fresh worktree needs the untracked intake inputs (`sites/<client>/build/intake/facts.json`, `inventories/`, `replay/`), or proposals are made with no fact record and only a log line says so. It also needs `npm ci` in `scripts/computed-route` and `plugins/sgs-blocks`.
- The route suite runs without `SGS_SECRETS_ROOT` (some tests expect their fixture secrets root); route commands need it in a worktree.
- `npm run build` can fail `migrate-media-system` in a worktree because run outputs under `sites/<client>/build/qa/fill/` hold old attribute shapes: move them aside or build with `npx wp-scripts build --experimental-modules --webpack-copy-php`.
- Never run a mutation list while the suite runs in the same worktree. A landing that edits quoted source lines needs mutation entries and source-pinning tests re-aimed.
- Start long route commands with the Bash tool's `run_in_background`, never a trailing `&` (the process dies silently).
- Write JSON and patch scripts with the Write tool: a heredoc mangles backslashes and tabs.
- `render-scope.py` compares `build` folders: build both checkouts the same way at their own commits. The render check's pixel pass gives false alarms: read element and style diffs first. A mirror swept before a render check confounds its "before" side.
- Pictures taken with motion off show a marquee wrapped (false height differences); `fullPage: true` can show loaded images as blank, so capture at a fixed height.
- A proof run leaves surfaces it did not build showing placeholders or older output that looks built: mark or clear them.
- Sync a mirror from a clean worktree, not the shared checkout (gitignored clutter makes it many times slower). Check `df -h /e` before a scratch copy or render check: a full E: hung WSL.
- `publish-framework-db.py` is refused while another process holds the database: retry. A new property suffix in `data/property-suffixes.json` may need a second reseed (unverified). Announce every reseed first.
- On the server `wp db export` fails silently: use `scripts/local-wp/backup-remote-db.sh`, and run the deploy's old-shape audit read-only before sweeping a site.
- A full re-extraction of Eye Care's snapshot can drop hand-added `accentSets`, `measuredDiagramPresets` and a header rule: compare before taking it (unverified).
- Before calling a setting missing, check the settings table, the motion settings, a sibling block and the hand-built site. An element no block fits builds nothing, contents included.
- A rise in Fill's unmapped count after more parts are read is expected (they now say why), so read it before trusting it.
- A helper brief lists what is already fixed on `main` (helpers have fixed the same fault twice); helpers commit each finished piece and write notes after every step.
