---
doc_type: plan
status: active
created: 2026-12-22
---

# Headers, menus and basket drawers: the fix set of 22 and 23 December

## Where it stands

- **2026-12-23.** The 27 entries measured on 22 December are answered by Bean; the fixes are partly joined and partly building. None is pushed or seen on a page. Mama's basket page is the one surface never measured.
- **Next step:** join the builds, then the checks under "At the join" and "Proof owed".
- **Needed from Bean:** nothing until the three clones are rebuilt for review.

The page-group method, decisions, traps and run copies are in `2026-11-25-land-fixes-and-editor-cleanup.md`.

## Register and state of the builds

Bean (23 December): the 27 entries measured on 22 December are the register for headers and basket drawers (`E:/sgs-tmp/checklist/r6/entries.json`, answers `E:/sgs-tmp/checklist/r6-answers.json`, Bean's words `E:/sgs-tmp/r6inv/so/notes.md`, page `http://127.0.0.1:5397/review` served by `E:/sgs-tmp/checklist/serve.py`, drafts on 5390, 5392, 5393). Only Mama's basket page (`template-cart`) was never measured.

**Joined in `E:/sgs-tmp/wt-push-1219`** (318 commits ahead of `origin/main` on 23 December, unpushed; keep that worktree): rows (the table below) 1 (mega, menu, drawer and modal content enters as opened content; a part is read at the widest width it exists at), 3, 7, 9, 10, 12, 13, 14, 16, 17 (the shop "own line for every item" switch only), 19, 20, 21, 22, 23 (the block's message switch), the drawer bottom bar, the slow basket, burger lines, one owner per property and part, 1.5px borders, a header with a basket control read with the basket filled.

**Built in side worktrees** (one each under `E:/sgs-tmp`, brief `E:/sgs-tmp/tmp/fix-brief-23dec.md`; some of their commits are in `wt-push-1219`, so compare `git log` before joining):

- `wt-f-hvr`: rows 5 and 6 (one hover-driver decision, `lib/hover-driver.mjs`; `restOpacity`).
- `wt-f-bag`: row 17 read from the draft (`data/shop-options.json`, `SITE_OPTIONS`), row 23 route side (press the draft's Add button: drawer on add, added message), bag line wording and short cart words, "Add my prescription" replaces the line (Spec 43 FR-43-31), one part name per typography group with a gate (basket headings).
- `wt-f-chk`: the sweep fails on a difference not on the accepted list and says when it stopped partway; act-check (drawer foot bar after scrolling, first basket open, Add to basket, control paint inside its shape, line widths on a sharp screen); entrance rows. The Indus and Mama's header sweeps did not fail: a session stopped them.
- Three site checkers' reports, `E:/sgs-tmp/r8/<client>/report.md` (brief `E:/sgs-tmp/r8/brief.md`): older items against the 27 entries, unread run logs, uncovered causes, and Mama's basket page in full.

**At the join:** `setting-record-changed` is unproved for the hover, menu and basket builds; `check-nav-state-matrix.mjs` is not in `gates.json`; the basket script now loads when the page is idle, so measure page weight before the deploy; draft wordings no setting or block holds (Mama's 104, Eye Care 120, Indus 37) are listed in `E:/sgs-tmp/tmp-wt-f-rdr/words-<client>.md`, to check group by group on the recloned pages.

**Proof owed on the rebuilt clones:**

- Mega entrances on a live clone and page at 375 and 1440 (Indus bar and drawer menus, Eye Care mega panels and lens choice flow step entrances); the own-line switch; the basket panel announcing that it is open (unverified as built).
- Row 1: the drawer copy knows it sits in a mega panel that opens, so its ring and rows enter and its rules make `sgs/mega-group` and `sgs/mega-aside`, not generic containers (Bean wants the child blocks).
- Menu button hover and scrolled look at 768 and 375 on all three; Mama's drawer button words to one side and its "for me zookies" and "whatsapp email instagram" rows; Indus drawer social icons, footer button, logo, brand tile hover and trade account button hover; Eye Care basket button (44px on phones) and "Write a review" hover.

**Seen and not in the root-cause table (check against the 27 entries):** Eye Care "WhatsApp me" turns brown on hover where the draft stays green (`sgs/icon-list` items have no per-item text hover colour); Mama's gift tick box sits at the top where the draft centres it (unverified); Mama's trust bar may need an inner holder, a block feature to put to Bean as options (unverified); `sgs/nav-drawer-menu` holds one stagger, so links inside an opened row keep the rows' movement; two Fill inheritance passes (`fill-inherit-pin.mjs`, `fill-part-inherit.mjs`) are worth merging; Fill writes part values the clone already shows (mostly the body font); `pickerPillFontWeight` is filed under the part `pick-pill-look`, not `picker-pill`.

**Drawer editor crash: built, deploys with this group (Bean, 23 December).** Also standalone as `470f8bce4` in `E:/sgs-tmp/wt-drawer-base` (not pushed, database `E:/sgs-tmp/reseed-1219h/fw-drawer.db`) if it must go alone. See "Before any deploy".

**After the group:** whole route suite and gates on frozen code, PHPUnit (a helper's full run stalled at 31%), `check-mutation-lists`, three checks in `tests/intake-committed-current.test.mjs` fail where `facts.json` exists (stale committed `effect-template.json` and two Indus `effect:J-45:glare` rows) so refresh the committed inventories from the run copies, push, code review, shared DB reseed, live tests on the header items.

**Also agreed (23 December):** once these builds are joined, cut the live specs (Spec 48 first) and `dev-setup.md` to rules and unbuilt work.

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
