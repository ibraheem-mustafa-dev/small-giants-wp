---
doc_type: plan
status: active
created: 2026-12-22
---

# Headers, menus and basket drawers: the fix set of 22 and 23 December

## Where it stands

- **2026-12-24, 10:25.** Every fix below is joined and pushed, and all three sites are recloned on their practice copies from `547fe6876` or just before it (`A:/sgs-tmp/run-mm` port 8141, `run-ec` 8189, `run-in` 8179). Headers, mega menus, drawers and empty baskets match the drafts by eye at 375, 768 and 1440 (`A:/sgs-tmp/hdr/c1`). Nothing is deployed.
- **Next step:** the header comparison has read all three sites (`A:/sgs-tmp/full-runs/sweep-mm-c1`, `sweep-ec-c1`, `sweep-in-c1`: 22, 145 and 213 differences, most of them false rows). The real ones and their causes are in "Left on the recloned pages"; try each fix on four cases, have a `verifier` test the list, put it to Bean with a new register, then build.
- **Approved (23 December):** causes in `A:/sgs-tmp/r8/list/new-causes.md`; Mama's phone checkout button stays pinned as the draft has it. **Needed from Bean:** nothing yet.

The page-group method, decisions, traps and run copies are in `2026-11-25-land-fixes-and-editor-cleanup.md`.

## Register and state of the builds

Bean (23 December): the 27 entries measured on 22 December are the register for headers and basket drawers (`E:/sgs-tmp/checklist/r6/entries.json`, answers `E:/sgs-tmp/checklist/r6-answers.json`, Bean's words `E:/sgs-tmp/r6inv/so/notes.md`, page `http://127.0.0.1:5397/review` served by `E:/sgs-tmp/checklist/serve.py`, drafts on 5390, 5392, 5393). Only Mama's basket page (`template-cart`) was never measured.

**Joined in `E:/sgs-tmp/wt-push-1219`** (unpushed on 23 December; keep that worktree; compare `git log` for the current state): opened content (mega, menu, drawer and modal content enters as it opens; a part is read at the widest width it exists at), late writes and one owner per property and part, all of the draft reading, the menu blocks (`check-nav-state-matrix.mjs`), the basket block and the gift note inside it, one hover-driver decision (`lib/hover-driver.mjs`) and `restOpacity` (rows 5 and 6), the bag routes (pressing the draft's Add button: drawer on add, added message; bag line wording and short cart words; "Add my prescription" replaces the line, Spec 43 FR-43-31), one part name per typography family (basket headings), the sweep failing on a difference off the accepted list and saying when it stopped partway, act-check and the entrance rows, the faster group sweep that compares hover, focus and press at every width (`15e5dfd0d` to `240177944`; a full Eye Care header and basket group takes about 22 minutes, and its `--check` cannot pass while 10 `cart-filled` and `signed-in` header cells have no reading), each list item's own text hover colour (`2f2276636`; its 8 tests fail until the reseed adds the `icon-list` field), and rows 1, 3, 7, 9, 10, 12, 13, 14, 16, 17 (the shop "own line for every item" switch), 19 to 23, the drawer bottom bar, the slow basket, burger lines, 1.5px borders and a header read with its basket filled. The Indus and Mama's header sweeps did not fail: a session stopped them.

**Site checkers** (brief `E:/sgs-tmp/r8/brief.md`): their reports, `E:/sgs-tmp/r8/<client>/report.md`, cover older items against the 27 entries, unread run logs, uncovered causes and Mama's basket page in full.

**At the join:** `setting-record-changed` is unproved for the hover, menu and basket builds; the basket script now loads when the page is idle, so measure page weight before the deploy; draft wordings no setting or block holds (Mama's 104, Eye Care 120, Indus 37) are listed in `E:/sgs-tmp/tmp-wt-f-rdr/words-<client>.md`, to check group by group on the recloned pages.

**Proof owed on the rebuilt clones:**

- Mega entrances on a live clone and page at 375 and 1440 (Indus bar and drawer menus, Eye Care mega panels and lens choice flow step entrances); the own-line switch; the basket panel announcing that it is open (unverified as built).
- Row 1: the drawer copy knows it sits in a mega panel that opens, so its ring and rows enter and its rules make `sgs/mega-group` and `sgs/mega-aside`, not generic containers (Bean wants the child blocks).
- Menu button hover and scrolled look at 768 and 375 on all three; Mama's drawer button words to one side and its "for me zookies" and "whatsapp email instagram" rows; Indus drawer social icons, footer button, logo, brand tile hover and trade account button hover; Eye Care basket button (44px on phones) and "Write a review" hover.
- MM-017, Mama's drawer labels: "'3 for £5' and '10% off' are Young Serif, unbordered and both yellow". A two-colour fix was built on 20 December and never checked on a page.

**Seen and not in the root-cause table (check against the 27 entries):** Mama's gift tick box sits at the top where the draft centres it (unverified); Mama's trust bar may need an inner holder, a block feature to put to Bean as options (unverified); `sgs/nav-drawer-menu` holds one stagger, so links inside an opened row keep the rows' movement; two Fill inheritance passes (`fill-inherit-pin.mjs`, `fill-part-inherit.mjs`) are worth merging; Fill writes part values the clone already shows (mostly the body font); `pickerPillFontWeight` is filed under the part `pick-pill-look`, not `picker-pill`.

**Drawer editor crash: built, deploys with this group (Bean, 23 December).** Also standalone as `470f8bce4` in `E:/sgs-tmp/wt-drawer-base` (not pushed, database `E:/sgs-tmp/reseed-1219h/fw-drawer.db`) if it must go alone. See "Before any deploy".

**After the group:** whole route suite and gates on frozen code, PHPUnit (a helper's full run stalled at 31%), `check-mutation-lists`, three checks in `tests/intake-committed-current.test.mjs` fail where `facts.json` exists (stale committed `effect-template.json` and two Indus `effect:J-45:glare` rows) so refresh the committed inventories from the run copies, push, code review, shared DB reseed, live tests on the header items.

**Also agreed (23 December):** once these builds are joined, cut the live specs (Spec 48 first) and `dev-setup.md` to rules and unbuilt work.

## Left on the recloned pages (24 December, no fix built)

Causes proved in the records and on the page; each fix is a proposal, not tried on four cases, and goes to Bean before it is built.

- **Mama's basket button moves 4px on hover, the draft 2px.** The draft's button is both the `sgs/cart` block itself and its part `trigger` (`Root>SiteHeader@7#0/49#0`). `lib/fill-motion.mjs` writes the move on the block (`sgsMotion` root); `lib/part-hover-motion.mjs::partHoverMotionWrites` returns early because the header holds two cart blocks, and would not look at root anyway, so `lib/fill-part-css.mjs` writes the move again on `.sgs-cart__trigger:hover`. Shadows already have the "same element, read once" rule (`part-held`); movement does not. Fix: a part whose draft element is the node's own counts the node's own motion hover as held (`lib/part-look-hover-css.mjs::heldHover`).
- **Mama's "Add a Taster Trio" button (empty basket) does not change on hover; Eye Care's empty-bag button likewise.** `lib/part-look-run.mjs::readPartsFresh` reads the emptied basket in a pass of its own that never calls `readHover`; the filled pass does. Fix: call it there too.
- **Menu bar links' hover ground changes at once.** The ground is painted on `.sgs-nav-bar-menu__box::before` (`includes/nav-menu-css.php`), and only the box and link carry the transition (`src/blocks/nav-bar-menu/style.css`, and the drawer menu's). Fix: the same `--sgs-nav-item-motion` transition on that `::before`, in both menus.
- **Drawer photo 48px tall, not 84, on every shop, product, category and basket page (Mama's; any site with a fixed-height media block).** `.woocommerce img { height: auto }` (`assets/css/wc-classic-kept.css`, copied from WooCommerce) outranks the media block's one-class rule. Fix: the kept rule at no weight, `:where(.woocommerce, .woocommerce-page) img`.
- **The current page's name is bold (600) in Mama's drawer and Eye Care's bar and drawer; the drafts keep 400, and Eye Care's finished site saves 400.** The menus' default is `itemFontWeightCurrent: "600"`. Fill holds a block's own state look back (`lib/fill-state.mjs::holdDefaults`), but calibration records only the hover and focus properties (`lib/calibrate-instances.mjs::STATE_LOOK_PROPS`, no font weight), and the hold for `current` runs only where the draft marks a current item. The group comparison did not report it (its current-page visit was `/shop/`). Fix: record every property a block's state settings paint, and hold the current look of menu links whether or not the draft marks one.
- **Eye Care's logo touches the menu button on phones narrower than 344px (320: logo at x 32, button ends at 46; draft 54).** `.sgs-site-header-row > .sgs-container__inner > * { min-width: 0 }` lets the burger's grid column shrink to 8px. Fix: a menu showing its burger keeps `min-width: min-content`. Tried by injected CSS on six sites at 320, 345 and 375: Eye Care's clone then equals the draft, nothing else moves.
- **Eye Care's top strip scrolls at 1405 to 1429 wide, where its four items fit.** `src/shared/effects/fx-marquee.js::layout` adds `restingGaps()` (96px) to a set width that already holds the gaps, because the trust bar's running track keeps its 32px gap where other strips drop theirs. Fix: add only the gaps the running set does not hold. Not tried.
- **Eye Care's size guide pop-up is 45px too tall (90vh against the draft's 88%) and its heading row 8px too short.** `sgs/modal` fixes `max-height: 90vh` in `style.css` with no setting; the row's height came from the draft's 44px close button, which the block draws outside the row. Fix: a height limit setting on `sgs/modal` (default 90vh) through the shared length control. The heading row: not designed.
- **Indus's gold line under the current menu item vanishes while that item is hovered; the draft and the finished site keep it.** `lib/fill-current-indicator.mjs` writes `itemBorderColourHover: transparent`, which outranks `itemBorderColourCurrent`. Eye Care's bar shows an extra 1px line under the current item ("LENSES"). Fix not settled: the current item's line should win over hover in `includes/nav-menu-css.php`.
- **"Remove" sits 3.5px high in the filled basket.** The draft puts it at the bottom of the price column; the clone centres it in the quantity row (`.sgs-cart__item-row { align-items: center }`). Fix: that row's alignment follows the draft.
- **An open mega menu dims the floating WhatsApp button in Indus's draft, not on the clone.** The draft's button is z 140 under a dim of 150; ours defaults to 200 over a header of 100 (`src/blocks/whatsapp-cta/style.css`, `google-rating-badge/style.css`). Fix: floating buttons default below the header and what it opens. It reaches the finished sites (only while a menu or drawer is open): tell Bean.
- **A header's or drawer's draft layer number goes to custom CSS** although `sgs/site-header.zIndex` holds it: its database row has no `css_property`, so Fill cannot see it. Fix: map it in the seed.
- **Close crosses sit 1.5 to 2px higher than the draft's typed "×"** (Mama's and Eye Care): same size to the eye. Proposed: accept.
- **Checked and matching, no work:** Eye Care's mega panel width and shadow, bar links' hover, drawer icons; Indus's social icons, buttons, sector cards, brand tiles, drawer rows and opened sections; entrances. Accepted: "Glasses SOON" is left out; `#F7F4EF` snaps to the near palette colour (Spec 48 R-47-7); Eye Care's "Size guide" drawer link is the one the draft forgot a hover on; the draft's black "Menu" word is the browser default.
- **False rows the comparison should stop printing:** movement written as `scale`, `rotate` or `translate` against `transform`, a lift on the parent, focus shadows on overlay links, a menu line's padding counted as width, positions below a left-out item.
- **Not looked at yet:** Eye Care burger bars 1.5px against 2px at 375; brand links in its mega menu press only on the word (54x18) where the draft's press area fills the row (174x31); logo colour on hover; Indus drawer at 320 (wrapped button, larger logo); the drawer's current arrow yellow against white; stars 1 to 2px off at 320 (Mama's); filled baskets were not read by the comparison on Eye Care (its draft basket could not be read).
- **Home group, not new:** Mama's promise strip has no side or top spacing; Eye Care's banner has no dark overlay at 1440.
- Probes: `A:/sgs-tmp/hdr/p1.mjs` to `p20.mjs`, `hv.mjs` (hover, three sites side by side), `rules2.mjs`, `sum.py`; comparison runner `A:/sgs-tmp/tmp/sweep.sh <ec|in|mm> <client> <port> <label>`.

## Causes and fixes that bind

Evidence: `E:/sgs-tmp/r7/q*/report.md`, checks in `E:/sgs-tmp/r7/CHECKED.md`. "Tried" says what was tried before building, not what is built.

| Item | Corrected cause | Corrected fix | Tried |
|---|---|---|---|
| 1 | The two-version drawer menus are right (their screenshots differ from the draft by 2 to 7%, the approved one-menu site by 11 to 35%, `E:/sgs-tmp/r7/r14/all.png`). What is left: the drawer copy is read without its mega panel, so `opensFor` refuses its entrance and `surfaceContext` gives it no mega blocks; the ring is read at 1440, where no drawer exists | Keep two versions (`mega-drawer-version.mjs`). Tell the drawer copy it sits in a mega panel that opens, in both places; read a part at the widest width where it exists | No |
| 3 | `:focus:not(:focus-visible)` reset (`09399f6da`) outlived the theme style it cancelled (removed in `8aa7274ef`) | Delete it in both menu blocks and `sgs/button` | Yes |
| 5, 6 | `ancestorHover` drops the driving card; about ten places decide a hover's trigger; the hover layer has no resting opacity | One `hover-driver` function for Fill and Apply, a check refusing a second copy, `restOpacity` | Driver yes, opacity no |
| 7 | `read-logic.mjs::resolveInPage` keeps distinct values only, at most 8; `holeValue` reads them by card number | Record positions; refuse a record without them. Not cured: Eye Care's repeated product card, read from its first copy only | Reader and pick rule |
| 9 | The underline measures from a copied variable; the step rule reaches only items with no arrow | One box per item owns the padding, the line copies it, the route's rule targets that box | Yes, click area on arrow items not tried |
| 10 | Each part has its own state list | State decided once per item; a part may still take its own colour (item 14 needs it); generated state matrix check. Changes approved Indus | Desktop bar only |
| 12 | `apply-stray.mjs::strayHovers` removes the hold Fill wrote on purpose, taking "unset" to mean "inherit" | Remove only where the block paints nothing on hover. The approved site saves the same `colourTextHover` on all four buttons. No Link style | Replayed |
| 13 | `itemCardHover` rewrote a shadow Fill had saved whole, guessed `shadowColourHover` (gallery: `shadowHoverColour`) and dropped the colour | Leave a whole saved shadow alone; use `shadowColourAttr` where one must be written (move the helper to a module of its own first: importing `part-look-resolve.mjs` there is circular) | No |
| 14 | The rule that keeps an item's hover on while the pointer is in its dropdown (`nav-menu-css.php`, FR-41-13) selects `__submenu-root` only, so mega items were never covered | Extend it to `__mega` for the line and background, mouse and keyboard; the words stay on their own hover, with `itemColourOpen` for a draft that holds them (Indus). No new setting | Yes: all four Eye Care items equal the draft at rest, on hover and in the panel (`E:/sgs-tmp/r7/r14/`) |
| 16 | Only the shown wording is recorded | List every wording condition, force both sides (intake already forces draft states: `intake-defects-force.mjs`, `intake-defects-keys.mjs`), report what has no setting | Both sentences on two shops; their look still needed a per-shop recipe |
| 17 | The add route only knows "add"; WooCommerce merges identical pairs, where the draft gives every pair its own line (`addToBag` always pushes) | Replace in one request, one pair set aside first; separate lines per pair on Eye Care (asked of Bean, 23 December) | Replace in memory |
| 19 | `.sgs-cart__badge` centres its digit only by a line height equal to the circle, yet the block also offers a line-height setting, so any saved value (the route's `normal`, 1.167, or a client's own) breaks the centring | Centre with flex, as the desktop pill count beside it already does; the saved line height then does no harm. Keep the draft's 12px and 20px (11px and 18px are the live shop's). Also check: the clone's circle sits 2px from the top, the draft's 4px | Yes, injected: 3px high becomes 0; line height 2 also 0; the finished site and the desktop pill unchanged |
| 20 | `itemSpacing` folds the row padding into 20px and 33px (right); `partCssWrites` writes the padding again | A used value is marked and skipped | Effect only |
| 21 | Part-look saves computed values outside 21 size properties | Use Fill's declared-value reader | No |
| 22 | No base rule for text boxes | `:where(textarea)` rule in `utilities.css` plus a check; the drawer takes `sgs/gift-order` in the planned extras area (Spec 27 FR-30-17) with its own help text and limit 200 | Rule yes |
| 23 | Toast requested on every shop with no switch; the route finds add buttons by function name | Press the draft's button; write `autoOpenDrawerOnAdd` and a new message switch | Press yes |
| Drawer bottom bar | Fill copied the old scroller's `min-height: 0` and half-transparent fill while Apply made the whole drawer scroll | Drop the old scroller's `min-height` when scrolling moves to the drawer body; a pinned bar takes the solid colour the draft shows | Partly |
| Slow basket | `cart/panel-render.js::refresh` always asks the server again; the script loads on first touch | Draw from the basket the page holds, then refresh quietly; load the script when idle; have the logo ready | No |
| Burger lines | `fill-residual-css.mjs` pins a colour that follows the button's text colour | A colour that follows the text is never written as CSS (`fill-colour-echo.mjs::echoFollowers` has the list) | No |
| Bag details line | No stage writes the line wording | Write it through `wp sgs addon-prices seed`, which already does; drop "1.5", keep "Your prescription: Send it later", dots between parts | No |
| Basket headings | One heading's typography is filed under two part names in the database | One part name per typography group, with a gate | No |

Shared cause of 12, 13, 19 and 20: a step writes without reading what an earlier step recorded or what the block already does, and 2,883 of 3,209 late writes have no page check. Rule: a late change to an existing value reads why it was written and passes a before-and-after check, or is refused.

Also open: live test R015 fails (Mama's burger at x136 against 20 at 768, 38 against 8 at 375).

## Not proven

- Bean's 5-second basket open was not reproduced; the slowest first open timed was 1.7s.
- Touch on the drawer arrows was not tested.
- The drawer bar's button eases differently on hover (approved `easing.spring`, clone `easing.default`); not yet compared with the draft.
- Whether one logo of a gallery can be hidden per device.
- The underline, burger and bag-line designs are read from the code, not tried in a build.
- Mama's basket page is still to be compared after the reclone.
