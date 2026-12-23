---
doc_type: plan
status: active
created: 2026-11-25
---

# Clone fixes for Mama's, Eye Care and Indus, then SGS and MIC, with the block editor clean-up

## Where it stands

- **2026-12-23.** Account and sign-in are closed. Header, menu, drawer and basket fixes are being joined (`2026-12-22-header-fixes.md`). The other groups hold 170 open items in `.claude/reports/open-register.json`; none is compared with its draft since the 22 December reclone. Nothing from the header set is deployed.
- **Next step:** join the header builds, one framework DB reseed and plugin build, reclone every page of all three clones with the walk, read the results, then measure group by group.
- **Needed from Bean:** review each group after it is recloned; the items under "For Bean"; nothing at present (Eye Care's shop heading following the draft is approved; builder `headings` in `wt-f-lat`).

## Beside the page groups

- **Coupon codes: closed on the live shop (23 December).** `mamas-test` runs `a9f37e9e5` (blocks only; database backup `coupon-fix` on the server); coupon, menu and "any" requests return 400, posts and products 200; home, shop, product, basket, checkout and sign-in checked before and after. Private codes should still be changed by Bean.
- **Live shop, pale button words: the words are fixed on the live shop (23 December).** `mamas-test` runs theme `f4c2ab06b` and blocks `a9f37e9e5`; "Checkout securely" and "Pay" read brown on yellow at 390 and 1440, every other button is unchanged, and shopping works (`E:/sgs-tmp/r9/live/btnmap-after.json`, `after2.json`). Cause: WooCommerce puts the class `wp-block-button__link` on its own buttons, so rules written for WordPress's built-in button block beat the preset. **Still live until the group deploy:** pointing at the two buttons slides in a dark layer with white words (readable, not the preset). The first general fix did not cure it, because WooCommerce wraps the basket button in `.wp-block-button` as well; `20388f83c` leaves out `.wc-block-components-button`, proved on the live basket and checkout markup (`livehov.mjs`: brown words on cream, no layer). Two guards stop a return: `check-text-on-primary.py` refuses a button rule without that exclusion, and the deploy's shop check (`scripts/check-shop.mjs`) fails when a buy button's words are under 4.5:1 at rest or hovered.
- **Tools clean-up (Bean approved both steps).** Step 1 is done (36 one-off tools deleted, `8377ee9dc`). `migrate-border-control.js` and the per-block content sweeps (close standard, icon list gap, connector line, gallery layout, hero fit, trust bar ticker) go once every site is swept. Step 2, after the group deploy: trim history and overlong comments (compare each file to prove only comments changed), merge overlapping checks, add a check that refuses new ones. Also in step 2: WordPress's built-in button is drawn on no public page read on Mama's, Indus or Eye Care (only on a canary fixture page, `/focus-system-fixture/`; re-read the pages that timed out), so its special styling (dark hover layer in `extensions.css`, the four registered looks in the theme's `functions.php`) can go.
- **Speed, bugs and upgrades review (Bean, 23 December): plan B approved ("Go"), being built from `E:/sgs-tmp/r10/rules.md` in `wt-f-mnu` (bugs, server trims), `wt-ent` (menu button, next page, jQuery) and `wt-f-chk` (tools).** After each part, measure against its target (menu button under 0.5 s, Eye Care product 1.8 s, Eye Care and Indus home 2.8 to 3.4 s, deploy about 6 minutes); where a target is missed, the deeper redesign of that part goes to Bean as a design first. Every finding was checked by a second agent: `E:/sgs-tmp/r9/council/verified.md`. Recommended (plan B, fix the bottlenecks), in order: (1) bugs: `money.js::formatMoney` ignores thousand separators, the signed-out account redirect loops when its sign-in address has a query, Load more after a filter, `build-deploy.py` reporting ABORTED after going live, the unused open Stripe action; (2) tools: the `<exclude>` lines in `phpunit.xml.dist` (83 s to under 1 s per isolated file), one lint call for all PHP files, recorded third-party frames in walks, checks that rewrite `attr-role-map.json`; (3) sites: the menu button dead for 3 to 4 s on a slow phone, the server trims (S1, S2 and S5 need rework first), deferred jQuery on Eye Care product pages only (it slows Mama's), earlier prefetch, page cache for Eye Care and Indus; (4) a scripted buy journey after each deploy. All of it goes out with the group deploy. **State, 23 December:** bugs and server trims, the first eight tools commits and the button reading are joined; `menu` and the rest of `tools` are running. Found and not built: a gift card's own amount reads "12,50" as 1,250 on a euro shop; a post grid filter chip can show posts outside the block's categories; post grid `offset` may upset the page count.

## Order and method for the page groups (was Task 10 item 22 (e))

**Goal:** the pipeline clones a Claude Design draft with no hand fixes. Done means a from-blank run of all three clients through the complete route (walk included), every item passed by a live test or accepted by Bean, Bean's eye check (FP-13), then the SGS and MIC clones.

**Order (23 December):** header and basket, checkout with order confirmation, product (tabs, diagrams, reviews, lens flow, size guide), shop, footer, home, forms, other pages, blog. Nothing outside headers and baskets is measured before the full reclone.

**Method (Bean, 19 December). The next group starts only when every entry is cleared on every site that has it:** passed by a live test or accepted by Bean.

1. Full inventory before any fix, on desktop, tablet and phone, four ways: the difference checker's rows; the register's items; settings the finished site holds and the clone never wrote; a read by hand of what no script opens (hover, focus, open, filled, empty and error states, motion, and states the draft's `handoff/surfaces.json` describes only in words). Each entry has site, state, width, evidence; a later find says which read missed it, and that read is repaired.
2. Group by cause; fix at the most general level: pipeline rule, then setting or part, then block, then one surface (with the reason recorded).
3. Block sweep: a cause in one block means reading every instance on all three clones, fixing its causes together and comparing a trial fill of every surface holding it before and after. Sweep near-universal blocks by setting.
4. Rebuild the group on each site from one pinned commit. 5. Compare again with all four reads, and other pages against a baseline. 6. Show Bean draft and clone side by side.

**Forms are a different road:** each is a saved `sgs_form` post (Indus `enquiry`, `careers`, `catalogue`, `trade-application`; Eye Care `form-submit-contact`; Mama's `form-send`). Inventory every place each is embedded and every state (empty, filled, error, each step, sent); fix once in `lib/skeleton-form-steps.mjs`, `lib/fill-form.mjs`, `sgs/form`, `sgs/form-field-*`. The same saved-post rule covers the lens flow and size guide modal, menu panels and drawers.

**A shop is not done** until part-look's live `--verify --seed <seed-out.json> --strict` passes on a scratch copy of the finished clone (Mama's, Eye Care, MIC).

**Run copies** (every page recloned 22 December, inventory to apply with no walk, except Mama's four blog surfaces): Mama's `E:/sgs-tmp/wt-mm2` on `local-mediatest-full-mm` (8141); Eye Care `E:/sgs-tmp/wt-ec-base` on `local-mediatest-ec-base` (8189); Indus `E:/sgs-tmp/wt-in3` on `local-mediatest-in3` (8179). Scripts in `E:/sgs-tmp/tmp/` (`trial.sh`, `syncrun.sh`, `hdr-states.mjs`, `hdr-compare.py`) and `E:/sgs-tmp/full-runs/` (`measure.sh`); reseeds and runs are logged in `E:/sgs-tmp/full-runs/events.log`. Finished sites, read only: `local-mediatest-eyecaretest` (8130), `local-indus` (8083), `local-mamas` (8084).

**Every review round** (Bean, 15 December) reads, beside the register: the walker's open hover, style, box and part rows no item covers, grouped by cause; `site-check.mjs --with-cart`; and a look with a product in the basket, a test order (Eye Care cash on delivery; Mama's `wc_create_order` over WP-CLI, never a card; read a completed one and a gift in progress) and a signed-in customer. Scratch clones may be written; `local-*` mirrors and remote sites may not.

## Decisions that still bind

**Target and scope**

- 3 and 12 December: the draft is the only target. A difference against a hand-built site alone is never a clone fault; finished sites are reference data for working out the pipeline's logic, never a thing to copy; no change is proposed to an approved finished site; a ruling made while hand-building a site does not bind the pipeline (a preference over the draft is a per-site polish list). Each client's divergence ledger was emptied on 3 December.
- 12 December: leave the draft only when its look at one width is a side effect its other widths contradict, shown with evidence.
- 10 December: a fix teaches the pipeline the criterion that picks a block or setting, never a list of past picks; a past approval of Bean's is never evidence for a block choice. No further `floatPosition` settings (only the blocks already opted in): an out-of-flow corner piece is `sgs/decorative-image` with position, width and rotation.
- 9 to 20 December: the finished test and live sites show which block and settings a mis-cloned item should become; when a cause is unclear, compare with them (read-only).
- 9 December: opening hours keep the draft's printed wording.
- Hover colour and shadow timing are set through the motion settings (`paintDuration`, `paintEasing`, `shadowDuration`, `shadowEasing`); no new transition settings.

**How work runs**

- 10, 18 and 19 December: one session works all three clients; a builder owns a whole cause group, not an item; reviewers only for plugin, security or shared-interface changes.
- 20 and 21 December (speed): a trial starts at `propose` and is compared with the draft's pictures; one sweep up front covering every surface, width, state, motion and off-tier breakpoint; independent causes to one helper each with no helper cap, inside the cloning rules' inventory-first limit; the main session checks each fix (correct, rebuilds nothing that exists, reuses existing pieces, right stage); one rebuild and the same sweep to close; release gates, push and DB publish after.
- 13 and 16 December: draft elements are the host block's own parts where the host draws one, never a generic block inside it ("parts first"); every side road is folded into the main route; a measurement rebuild waits until no other session is building.
- 12 December: every fix gets a failing test first; one full rebuild per wave. 16 December: every font setting goes through the shared typography helper.
- 20 December: Bean looks at desktop and phone pictures only; Claude also compares tablet.
- 22 December: check a reported difference on the page before passing it on.
- 9 to 13 December: each run reads its own copy of the framework database; test and live sites get no extra gates for now.

**Looks and behaviour**

- 22 December: a hover change the draft gives no speed uses the site's normal ease; a stated speed is copied exactly. Blocks' built-in hover effects are general defaults: no new settings for them, the route switches them off where the draft shows none. Every new setting goes through the shared helpers and standard controls, after the four checks (framework DB, motion system, Customizer, live and test sites).
- 21 December: a draft hover that only presses down also goes through `sgsMotion` hover; retire the buy box's `addToCartHoverLift` at the product group after checking the live shop's uses; a drawer arrow prints the draft's own character.
- 22 December, kept as they are: drawer rows' 5px slide on keyboard focus; the menu button's hover look as its press look; the drawer scrollbar showing only on scroll or hover; Mama's `£5`; the 2px press on two drawer buttons (the draft's one 3px press token; D-36/D-37); Eye Care's dropped "Glasses SOON" row; "free delivery unlocked" with only a Taster Trio.
- 23 December: as many mega menu versions as the draft draws (Spec 36 FR-36-34); "Add prescription" copies the draft (the line is swapped; "No prescription" from the bag changes nothing); every deploy waits for the header set, merges all local work and goes out as one group.
- 21 December: empty Indus brand tiles keep the brand name; one set of counter number type controls; a draft's separate drawer menu is a second version in the same mega menu post (`sgsShowIn`), with no per-device typography or container-layout migration.
- 20 December: account tab counts stay hidden at zero (other counts follow their draft); coming-soon entries are not menu items.
- 25 November to 20 December: the trust bar never stacks under reduced motion (the route writes `reducedMotionMode` swap on a one-line ticker); a press-in comes from the button tokens (Custom CSS only where no such look exists); a brand gradient paints a filled glyph; the text-only trust bar style is not restored.
- 21 December: a small button size is saved as site-wide styles; drawer focus rings use the panel anchor (a finished Indus ring moving 76px at its next deploy is fine). 1 December: a button look by product type is parked (FR-27-K7).
- The order number is one site-wide prefix, off by default.
- 19 December: the checkout country box stays although no draft draws it. 18 December: parts the payment provider draws (wallet buttons, card form, Find address) are accepted as different.
- 12 December: forms always keep the red inline errors (a deliberate departure); the Eye Care footer "All brands" is a plain link to the shop page. 11 December: the lens flow advances on pick as the draft does (per-site `advanceMode`); Google reviews cards keep the full wordmark.
- 3 December: Baby Shower gift card price reads "from £10", applied when the product card's price line is fixed; Mama's custom gift card amount £10 to £100 is Bean's own ruling (17 November), not a fault.
- 1 December: pick lists shown all at once are a pick builder built from native blocks on their page, never a choice flow. Mama's home "Build your Zookie" is custom-built and never a fault.
- 26 November: test and probe pages stay on each site until that site reaches its show state, then all go together (canary motion-QA pages are never removed). A cloned page's parent follows the draft's page routes, never its menu (FR-48-30). Shadows are never clipped.
- 25 November: `sgsFocusRests` and the button's `focusStyle` stay as they are. A "More options" section on giant panels is not worth it for now.

## Before any deploy

Run `render-scope.py` from each site's deployed commit (read it: `.claude/dev-setup.md`, "What each site runs") to the build, then the live shop ritual (database backup, render-check on the listed states, basket, checkout and account before and after). Look at Mama's checkout and sign-in first, and check Mama's footer logo.

- **Drawer panel position:** run `migrate-nav-drawer-panel-position.php` straight before each site's deploy, and on each local mirror in the same step as `sync-build.sh` (`.claude/dev-setup.md`, the `reserved-name` refusal). Every site holds two to five such drawers, the live shop's menu drawer included.
- **Sweeps on the three deployed sites:** whether the account merge, ticker and spacing sweeps were applied there is not recorded, so run each sweep's dry run on the three sites and apply where it finds rows. The per-block content sweeps (`migrate-close-standard.py`, `migrate-icon-list-gap.py`, `migrate-connector-line-style.php`, `migrate-gallery-layout.php`, `migrate-hero-custom-fit.php`, `migrate-trust-bar-ticker.php`, `migrate-border-control.js`) are deleted once every site's dry run finds nothing.
- **Counter:** in the release that carries it to indus-test, after upload and before Bean looks, run `wp sgs counter-number-type-migrate` (dry: one post, page 92), `--apply`, dry again (nothing).
- **Mega panel drawer type:** on a site with a `sgs_mega_menu` post, dry-run `wp sgs mega-panel-drawer-type-migrate` after the code lands, never before (Indus is done).
- **Saved text styles:** confirm no saved post on each hosted site holds `is-style-quote`, `-caption` or `-lead` on `sgs/text`.
- **Known visible changes:** link underline settings on `sgs/text` and siblings now show in paragraphs; button presets' press-in (Mama's account, cart, checkout buttons) and hover easing (Mama's, Indus); the fallback font no longer supplies symbols (arrows, ticks and stars change on every site); account `beside-button` changes the live shop's sign-in page (look at it and checkout with a built plugin); the reduced-motion trust bar; a content-sized `fx-marquee` strip is held to its room; a panel-row timeline's swipe hint on narrow screens (approved Indus); the theme no longer forces phone h1 line height 1.2 (check Mama's, Indus, Eye Care); Eye Care checkout labels move 5px and the live shop's chosen payment card loses its white top strip; the Indus Brands drawer tag and footer drawer ring move on indus-test; WooCommerce filter tick boxes draw their tick again.
- **Gates:** `check.py --changed --restamp` (the cascade proof the build gate skips); five settings were reported as painted by no fixture (`accountPasswordHelperPlacement`, `headerLostBackPlacement`, `headerLostSentIconShapeSize`, `headerLostSentIconSize`, `sgs/gift-order` `basketFields`) (unverified).
- **Live shop housekeeping (unverified):** the Stripe card gateway image returns 404 (re-save the Stripe card settings); remove Custom CSS `overflow-y:visible` from live pages 101 and 102 once the shop-narrow theme change is live.
- `eye-care-clone-test` copy and deploy are parked (Bean, 1 December). When taken up: its old-shape audit stops on posts 104, 111, 113, 118, 141, 160, 164, which the copy replaces; `push-to-remote.sh` copies the whole database, so remove test products first.

## Known traps

- The header work is built against a private database (`E:/sgs-tmp/reseed-1219h/fw14.db`): the shared one needs one `/sgs-update` reseed from the landed code, announced in `events.log`, never during a measurement.
- `E:/sgs-tmp/full-runs/prep-1217.sh` drops `wt-in3`'s patches to `surfaces.json` and `page-map.json`; `in3-patch-1218.py` reapplies them.
- Each run copy's `scripts/computed-route/node_modules` is a real copy (a hook refuses a link).
- `E:/sgs-tmp/reclone-outputs-2026-12-01` is the only copy of the 1 December reclone outputs.
- Tests: the route's live tests are `tests/*.live.mjs` (`node tools/run-tests.mjs --live`, draft servers 5390, 5392, 5393 and the clones up); the font-wait test (`MUST FAIL (b): the font wait reads a late font loaded`) depends on timing. `check-render-undefined-vars.py --self-test` needs `plugins/sgs-blocks/vendor` (copy it into a worktree); `site-look/tests/test_site_look.py` takes over 5 minutes a test on a cold worktree.
- Rebuild and compare before believing a fix: copy the plugin build to each run copy's scratch site (`syncrun.sh`); open the Indus clone at `localhost:8179`, not `127.0.0.1`.
- Compare trial fills only from runs of three or fewer; a one-run change in motion or picture size on a loaded machine is noise. Entrance delays vary 50ms under load and can write a false tablet or phone delay.
- A mutation check edits code in place: never run one in a copy a trial fill is reading.
- A shared stylesheet or helper change makes every block's site look stale and the run's closing report rebuilds them one at a time (hours): run `site_look.py --all --jobs 14` first (about 34 minutes for Mama's). A fresh checkout has no site-look store and Fill places no form chrome, silently (unverified).
- A new block attribute with a stored default changes every instance's scope class: an opt-in setting declares no default. Regenerate setting records after the last merge, on the reseeded DB.
- Before a motion fix, read how the finished site sets it, fine-tuning included (a marquee's pause is `hoverRate` 0).
- A from-blank run carries the tracked `intake.json`, `review.md` and `skeleton/decisions.json`, and proposal rewrites tracked `build/skeleton/*.json` uncommitted: running Fill from `main`'s copies builds an old plan. `git checkout -f` drops a copy's uncommitted `menu-map.json`, `media-map.json` and Indus page-map entries (`E:/sgs-tmp/full-runs/keep-site-records.mjs`, `in3-patch-1218.py`; write LF).
- Block choices name an element by number, so a new draft export points them elsewhere.
- 1.5px borders show only at 150% display scale (`deviceScaleFactor` does not change the rounding). A route run sometimes dies at the sign-in click (cause unproven): rerun in a fresh process. `sync-build.sh` stops on a dangling link (`rsync -L`). `tests/part-look-compare` fails outside `run-tests` (needs `SGS_NO_SITE`); PHPUnit stubs declared at run time depend on test order (a part goes red, never silent).
- Mama's `build/surfaces.json` names the deleted copy `local-mediatest-mm-blog` for `blog`, `blog-author`, `blog-post`, `blog-search`: pass `--only` without them (`E:/sgs-tmp/full-runs/mm-only-1217.txt`); they stay out of runs until FR-48-118.
- Shop steps patch the block already on a cart or checkout page, so a copy of a finished site can keep its hand-written Custom CSS under the route's settings (`scratch-mirror.sh::reset_shop_pages` is not called by the route) (unverified).

## Open: route and pipeline

**Reach first**

- The 22 December reclones left about 42,000 completeness leftovers, some 70% "not read". First check the surfaces "built from another structure" (Indus home and `template-single`, Eye Care shop) and the card-grid overlay parts lost on Eye Care home. The cause tables in `E:/sgs-tmp/tmp/ff/g3/` and the checkout dumps in `E:/sgs-tmp/tmp-g3-inventory/` are unreliable until pages are refilled. A missing setting goes to Bean as a family.
- **Live check per fix** (was Task 10b item 19): every fix whose item can be read in the rendered clone gets a LIVE test (draft against clone at 1440, 768, 375, in the item's state) that runs after each rebuild.
- **Polish step** (Bean's idea; parts 0 and 2 wanted, part 1 waits until the header causes are fixed): (0) the run's walk opens the signed-in account views (move `E:/sgs-tmp/tmp/acct-states.mjs` and the spacing read `gaps.py` into the repo); (1) a leftover row with a draft value and no setting is written as scoped Custom CSS with a gap row (FR-48-109), kept only if the live page moves closer; (2) `parity/detect.mjs` and `site-check.mjs` run at the end of every clone run and join the ranked list; (3) an `align` fault is fixed once in shared styles, never patched on a clone. Writing them per clone now would hide faults one root fix removes.
- **Parts-shadow check** (10b item 1): after propose, a general block inside a host that has its own such part (by element manifest and `setting_placements`) is a named skeleton problem; `tools/route-sweep.mjs` fails a landing that adds one. Done when it flags the old form submit and saved notice on saved Indus and Mama's skeletons and passes on `main`.

**Mechanisms** (unverified unless stated)

- `lib/nav-current-item.mjs::headerLinksIn` reads only `aria-current`, so Indus (drawn underline) marks no menu item (verified).
- `calibrate.mjs::discoverEffects` keeps only the shallowest element per property and the skeleton reads only the first entry (IN-198): proposal is to keep each element where a property changes and read a second entry; touches every block, so `/second-opinion` and a trial-fill diff of every surface first.
- Not carried from drafts: selected-state shadow and offset, sticker position, sidebar width; draft values equal to the CSS initial value (so a block default shows). A letter-spacing unit is written beside each letter-spacing value.
- Solve: judge a write by what its property can move, per width; write coupled settings together (quote mark size with line height); ignore `content` rows.
- Remaining side roads: part-look reading parts through skeleton nodes; part-look's residual-CSS fold; Apply's state-motion family against `lib/fill-state-motion.mjs`; Apply's width family against Fill's width and grid writers; the `flowOpener*` stand-in; three account settings WooCommerce owns. A check listing every hover or state setting no route code writes.
- `lib/part-derive-live.mjs` (automatic part finder) is not wired in: it finds at most 53, some wrongly (`data/part-locator-gaps.json` lists parts with no finder). A `background-color` after a background image is read as clearing it (unverified). The ledger run cannot read the basket drawer's open state (unverified). Confirm the variant-floor survey (`c-parts-survey`) (unverified).
- A page-wide `<article>` wrapper is proposed as a split `sgs/hero` (R259); mamas-test's media record names attachments the live shop replaced (R260).
- An animation whose width condition intake cannot decide applies at every width (needs a handoff schema field or an intake notice); a stagger in a variable named `delay` and an unnamed easing are kept raw.
- `lib/fill-centred-line.mjs` answers every read width, including ones the resolver did not judge; `textLines` counts a clipped screen-reader span as a line; `tests/resolve-nearest.test.mjs` is flaky in parallel.
- `decisionsProblems` does not check that a `loopCopyTextParts` slot is a declared part; the accordion eyebrow pairs only through a sibling copy; Eye Care lens-flow re-read costs about 11 minutes (`settleAnimations` should settle once); decide rest-open hover gap rows row by row (R191); test that glyph placement without upload credentials fails clearly; fluid heights other than `min()`/`clamp()` if a rerun shows a gap; a hooks-style sending label if a draft uses one.
- `media-upload.mjs --apply` never calls `assertUnprotected`, and usage lines give the protected `indus-test` as the example; the three sweeps' apply paths do not restore a post when their post-write proof throws.
- `sweep` comparison matches fault lines by text; the missing-look line (`lib/paint-gate.mjs::missingPaintLine`) drops the builder's reason; `sgs/card-grid`'s allowedBlocks constant is invisible to the DB scrape; 82 stale `content-setting:` rows in `data/clone-coverage.json`.

**By group, beyond the register**

- Checkout: one Eye Care trial to confirm the `sgsSummary*` card settings are written.
- Product: the Add button's draft hover (3px diagonal plus shadow) needs a block change (`addToCartHoverLiftDistance` lifts straight up); idea: padding, text size and minimum height stay the button's own while it takes a saved style; the pack tile's look goes on the tile, not the whole picker box; FAQ icons' look and animation have no register item.
- Shop: before any new filter setting, measure the draft against the existing shop settings (`sgs-shop-filters-plain`, `sgs-shop-price-thin`, `sgs-shop-active-pills`, `sgsShopOptionSize`, `sgs-shop-list-hover`, `sgs-shop-toggle-outlined`) and check the clone writes them.
- Home: read Mama's slider dots with the slider held still; Eye Care's three hero labels must not become `sgs/trust-bar` (`rules.trustBar` needs a negative control).
- Footer: the Indus footer's coloured bar is the footer block's own top border (not built). Skip line height where the block paints 0px and the draft element has no words; write footer layer placement (`lib/skeleton-footer-slots.mjs::buildFooterRows`) and the step title cut-out and negative margin; Mama's photo strip draws 45px slivers on phones (not in the register).

## Open: framework, gates and tools

- **Editor preview** (10b item 2): `wiring-fingerprint-baseline.json` accepted 315 settings the canvas does not show; work by shared kit first, never copy render logic (FP-9); done when only unpreviewable ones remain, each with why.
- **Gates:** a `scratchDir` helper in the route's test library plus a detector moving temp-leaving tests onto it (not built; was Task 1); `inspector-scan` rules 18 and 21 fail their self-test; advisory ceilings `03-dense-panel-candidate` and `31-golden-colour-control` were raised and 10 settings accepted as dead without proof; media-kit blocks should name their picture part; stale entries in the mutation lists (`tests/fix-R151.mutations.json` among them); regenerate `.claude/catalogues/tooling.md` (misses `ledger-states`, `ledger-noise`, `register-agree`).
- **Setting record:** `check.py --changed` reports one false finding on `sgs/site-header` (keyframe name holds a settings hash); `browser/prove_script_parts.py` defaults `--records-dir` to a dead scratch folder; `setting-record/diff.py::compiled_scss` caches by file name and own source, so a partial edit reuses stale CSS (fix with a record regeneration); stamp resting verdicts by the CSS with state rules stripped, so a hover-only change does not re-measure them.
- **Deploy:** `deploy_ship.py` silently skips a missing `node_modules` link source (fall back to the main checkout or stop with a message).
- **Found, not fixed (unverified):** `ContainerWrapperTest::test_base_margin_is_important_and_base_padding_is_not` fails alone (core's `margin-block: 0` may cancel a full-width container's desktop margin); `sgs/timeline` `dateRingShadowColour` has no `css:box-shadow-color` entry; post-grid `borderColourHoverGradient` is never read; `featuredRadius` `1rem` prints as `1px`; quote `max-width` and card grid gap preview as `[object Object]`; testimonial slider track clips card corners and shadows sideways (Bean: overflow visible by default) and `slideBleed` should be the default; Pick a set mode draws an empty preview circle for a product with no groups.
- **Proof and review owed (unverified):** unproven setting-record entries (choice-flow 23, timeline 12, nav-drawer 4, gift-order 2, nav-drawer-menu 2, wishlist-panel 2; re-prove google-reviews `:focus-within`); 44 border settings; Mama's trust ticker 'boost your milk' overprints at 375 with reduced motion; `/code-review` of the 9 to 10 December merges and of the 4 December settings, plus the 17-block hover colour-row batch.

## Editor clean-up: W8 and W9 (was Task 30 and Task 13; shop, choice-flow, product card, menus, header, footer and logo are done)

**Blocks, one owner per folder.** W8: card-grid, feature-grid, post-grid, info-box, team-member, testimonial, testimonial-slider, google-reviews, google-rating-badge, trustpilot-reviews, star-rating, gallery, brand-strip, image-sequence, media, before-after, trust-bar, process-steps, timeline, counter, pricing-table, countdown-timer, decorative-image, audio, physics-canvas, measured-diagram, diagram-dimension, local-time. W9: heading, text, quote, label, icon-list, business-info, button, multi-button, container, hero, separator, accordion, accordion-item, tabs, tab, table-of-contents, collapsible-text, modal, notice-banner, notice-message, message-preview, message-preview-line, form, form-step, form-review, every `form-field-*`. W9 also owns `components/motion/TargetPicker.js`, `components/TypographyControls.js`, `includes/variations/` for heading, text and quote, and the three documents below.

**Rules every owner follows**

- Run the editor census first. **The census runner was a scratch script that no longer exists: rebuild it before anything** (`scripts/check-editor-census.py` and `check-editor-census-e3.py` read its JSON; each owner needs a `scripts/data/e3-register-<owner>.json`).
- Work only in your own blocks' folders and report changes needed in other shared files. Move lone controls into their proper panel (Spec 35 placement rule); create no new panel and no "Behaviour" panel; keep group leads, repeaters and kept cases. No two panels in a tab share a title.
- Use the shared pieces where they fit: element switcher, `SeparatorsPanel`, shape-divider previews, shared Spacing and Border panels, `containerWrapperPreview`.
- Two passes: Bean sees the list of every moved stored value, removed control and rename before it is applied, with saved-instance counts on every mirror and in the repo. A moved control keeps its attribute. A removed or renamed one gets a WP-CLI sweep (FP-14) and a matching route-writer change, proven by render-check with `--step`. A change in more than 3 files builds its detector first.
- Before reusing the tools: `move-control.js::scopeCheck` accepts any name the target already binds (add a self-test, refuse it); `check-editor-census-e3.py::has_label` matches substrings (make it exact); add a census gate for `check-nav-panels`.

**Named cases**

- Gallery (Bean, 25 November): the Styles "Layout" panel dissolves into the shared Spacing panel (with Max width and Content width) and Border; the Settings "Layout" panel stays.
- Google reviews (25 November): the light, dark, transparent theme choice gets its own "Style" panel above Colour; layout choice into "Display Options"; "Add review" not into "Slider Settings"; dots keep their panel (unverified).
- Brand strip "Image effect" into "Overlay and filters"; counter "Accent underline stroke" into "Counter Settings"; timeline "Scroll reveal" renamed "Scroll motion"; testimonial "Layout variant" renamed "Testimonial"; image-sequence "Responsive frame sources" renamed "Frame sources" and frame-folder panels merged; link underline into Colour (label, icon-list included); heading levels into the title element's panel (card-grid, timeline); card-grid keeps "Card spacing"; process-steps and timeline "Lift on hover" stay in "Shadow on hover".
- Canvas preview missing on google-reviews, post-grid, trustpilot-reviews and tab.
- Container "Section ground" into Colour beside Background colour (row `after` node). Button focus style rows ("Effects") into a collapsed inner section inside "Border", behaviour unchanged (25 November). Heading "Effects" into "Border"; text "Effects" into "Background". Hero "Hover" panel: move only if the motion Hover panel's state timing already drives hero's colour hover, else list it. Accordion FAQ schema toggle into the main panel; tabs' accessible label panel; message-preview's repeated "Boxes".
- Switchers (25 November): the motion Target picker and Typography "Editing" switcher use the shared element switcher: list a part with a setting in that family that is drawn now; keep an undrawn part holding a value, marked "not shown here"; drop alias parts. Typography derives its list from `supports.sgs.elements`; remove a block's hand-written `targets` prop only where the derived list covers it (W9 may edit any block's `edit.js` for this), and list the rest.
- Retire heading styles `section`, `card` and quote styles `pullquote`, `testimonial`, `plain` (text's are done); count saved uses first.
- Documents: Spec 32 native-supports rule, replace "never drop the support" with: "Where a block keeps a WordPress spacing or border support, it keeps it with `__experimentalSkipSerialization` and scoped output rather than dropping it to avoid inline styles. SGS may replace a native support with its own control through a migration (border, container padding, colour and aspect ratio are done); after it, the block no longer declares the support." Bump `spec_version`. `plugins/sgs-blocks/CLAUDE.md` rule 1 still says wrapper controls are native `supports`: state what is true. Spec 35A Part G: update block styles when heading and quote are retired.

**Colours and the rest (deferred by Bean, 26 November):** on every block over 12 base colours, each part's colours go in that part's panel and the main Colour panel keeps only whole-block ones, done once across all of them, kit "Colour" panels included (`check-colour-count.py --check --stage whole-block` lists 151 findings; 27 blocks). Same pass: the two menus' hover colour choices (`nav-menu-panels/ColourRowExtras.js`) leave the default Colour view, to the Hover panel or folded away. Also: product card "Buttons" count (`ctaButtons`, sweep, route writer) with one "Button style" panel and switcher; choice-flow picture size as default plus override (Eye Care value sweep); "Size in row" (`extensions/child-sizing.js`) folded into each block's layout panel; product card padding and shadow onto the shared Spacing and Shadow panels in one saved-card sweep (real resting-shadow attributes replace `showShadow`; 11 cards on the live shop: backup, render-check, live basket check); buybox "Show each variation" to Styles; one-control "Shadow" panels on mega-aside, social-icons, whatsapp-cta to Styles, and site-header's "Layout"; the buybox "Add to cart button" panel's three lift controls (keep the one that drives the front end); repair the chrome style choices (elevated, boxed, borderless) on 9 blocks so each writes real settings.

**Done when:** census shows 0 single-control panels outside kept cases, 0 repeated titles in a tab, 0 order changes after a tab switch, only each tab's first panel open; detectors and self-tests pass; no covered hand `targets` prop remains; render-check shows no front-end change except listed fixes; 1440 screenshots of new panels for Bean.

## Parked and later

- **Conditions and "show when"** (was Task 29): store each setting's conditions in the DB (`instances.py::preconditions` computes and discards them); one shared rule hides controls with nothing to affect; the hand-built-panel and dead-control detectors and panel census become gates, allowlisting the 10 intentionally different panels.
- **Site look speed** (was Task 31; parts 1 and 2 are on `main`): trial building state and discover looks once with placeholder tokens, substituting each client's values. Done when a cold build of one client is under 8 minutes with identical Fill output.
- **Font files** (was Task 37 A, not started): split each self-hosted font into an everyday file and a rest file by `unicodeRange`, where fonts enter the framework (saves about 28 KB a page on Mama's); a per-client weights-used check (pin a one-weight variable file; flag out-of-range and unused faces; Mama's Caveat stays variable); merge the two fallback insertions in `theme/sgs-theme/inc/font-fallback.php`. Done when an unaccented Mama's page loads only everyday files, an accented gift message still draws in Caveat, the check runs for every client and the editor shows fallbacks. Then release with `--page-weight`, snapshot pushes, PageSpeed on the twelve pages. The live shop's gift promo also needs "Load later" set in the Site Editor. Spec 32 FR-32-34 (shared CSS) is Bean's next speed task.
- **Sign in from a panel** (Spec 02 FR-2-62): after this plan's pipeline fixes (was Task 30).
- **Blog from a handoff** (FR-48-118, was Task 10b item 20, and item 22 `sgs/post-grid` listing the page's own results, off by default): trigger in the FR.
- **Custom CSS or settings for account looks** (FR-48-121, was Task 10 item 23): Bean looks once all three clients clone fully (recommended: real settings for the order status badge, progress bar and chat panel).
- **Finished sites' hand CSS** (`E:/sgs-tmp/css-census-1219/report.md`): Mama's 46 rules held exactly by a setting, 81 partly; Indus 5 and 23. Bean has not decided and it waits until cloning is accurate (21 December); prove each swap on a local copy.
- **Checker coverage** (Bean, 11 December, parked): teach the ledger the items it cannot read; trigger: Bean's review load becomes the bottleneck.

## SGS and MIC

Both run as placeholder sites until their clones (Bean, 28 November); the clones follow once Mama's clone faults are fixed and Bean has signed them off by eye.

Both sites (`sgs-test`, `mic-test`, mirrors 8085 and 8086) are set up; the live SGS site and MIC placeholder are static. To clone: drafts into `sites/<client>/handoff/`, clear MIC's static site as `sites/mic/CLAUDE.md` says, first `build-deploy.py --target sgs-test,mic-test`, `sync-build.sh` each mirror, MIC's own mailbox when it exists. The `sgs-test` and `mic-test` targets carry `snapshot_pending` until their clone writes `sites/<client>/theme-snapshot.json`: delete the flag then (the deploy self-test fails on a stale one).

## For Bean

- Turn auto-updates on for the `mamasmunches.com` entry in hPanel (only you can; Claude does not update the live shop's plugins by hand). On 13 December six plugins were still waiting (FluentSMTP, Google Listings and Ads, GTM4WP, Slim SEO, LiteSpeed Cache, WooCommerce Stripe).
- Phone checks (unverified as done): the Follow along button above Mama's footer gallery at 375px on a real iPhone; scrolling rows (scrollbar drag, wheel over gaps, swipe from a gap, keyboard focus); the footer credit link on Mama's and Indus.
- Indus logo badge: its sun speeding up on hover lives in the draft's own drawing script and cannot be held by a setting.
- Mark the new motion review rows when convenient (they block nothing): Indus J-05, J-06, J-07, J-08, J-10, J-12, J-13, J-31, J-45 (glare), A-02, A-12; Eye Care J-15, TR-001, TR-005, TR-006.
- Check the signed-in account menu, basket and checkout on eye-care-test (unverified as done).
- Look at a post-grid carousel, a Trustpilot carousel and a wishlist strip on a site that has one (their sizing changed in `fix/bleed-size`; no mirror page holds them) (unverified as done).
