# Header set: checked root causes and proposals (22 December 2026)

Working record for Front H, surface 2 (the header group on Indus, Eye Care and Mama's). **What is built is stated above the first table.** Each cause was traced by an investigator against the draft, the finished site and the clone, then re-checked by a separate checker. Evidence, scripts and screenshots: `E:/sgs-tmp/r6inv/so/` (investigators `A` to `E`, their checkers `VA` to `VE`, my own tests `me`); Bean's notes verbatim: `E:/sgs-tmp/r6inv/so/notes.md`.

Terms: **Fill** reads the draft and writes settings; **Solve** compares and corrects; **Apply** writes movement, hover states and shared looks. The clone must be opened at `http://localhost:8179` (Indus), not `127.0.0.1`, or inner pages lose fonts and scripts.

## Causes and fixes that bind (23 December)

Evidence: `E:/sgs-tmp/r7/q*/report.md`, my checks in `E:/sgs-tmp/r7/CHECKED.md`. Built and not deployed (`5c032afeb`), not yet seen on a clone: item 14 (the `swap` line treatment only) and item 17's "own line for every item" switch. Nothing else here is built.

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

## 1. Why Bean found these and the checks did not

| Check | Fault | What it let through |
|---|---|---|
| Header sweep (`tools/sweep-matrix.mjs`) | `--check` fails only on an unread cell, never on a difference | Eye Care's WhatsApp hover was already listed |
| Sweep runs | Indus and Mama's stopped partway (reason unknown), so neither has a `MATRIX.md`; later runs were skipped by my `nosweep` switch | everything in the drawer and the baskets |
| Picture check | reads the page's pixels at a round button's corners as its lines | burger lines |
| Motion compare (`scripts/parity/lib/entrances.mjs::compareEntrances`) | drops anything that moves in the draft and not on the clone | missing entrances |
| Drawer bar check (`lib/apply-drawer-pin.mjs::footerPinItem`) | asks "is it sticky", not "is it still at the bottom after scrolling" | bottom bar |
| All of them | imitate a sharp screen with Playwright's `deviceScaleFactor`, which does not change how Chrome rounds borders | 1.5px borders |
| None | clicks "add to basket", or times the first open | basket opening, basket speed |

## 2. What was measured, by point (the first table holds the causes and fixes)

| Point | Difference, measured | Finished site | Cause and stage |
|---|---|---|---|
| IN-H10 A, generic containers | Drawer copies: 0 mega-group, 0 mega-aside | One menu per item serves bar and drawer. About and Trade: mega-group and mega-aside. Brands: mega-aside. Sectors: containers | Propose. `lib/skeleton-record.mjs::surfaceContext` marks only surfaces whose parent is the header, and the drawer copy is registered as an `accordion`, so no mega rule runs. A second barrier (the painted, stacked card) keeps containers even with that corrected (replayed) |
| IN-H10 1, bottom bar | Bar top at scroll 0, half, full: draft and approved 727/727/727, clone 727/447/167 | No `minHeight` on the list; solid `#064E6B` bar | Fill copied `min-height: 0` and `rgba(5,60,84,.5)` from the draft's scrolling middle, while Apply made the whole drawer body the scroller. The list box stops at 651px with 1,296px of content, so the bar scrolls; the half-transparent fill shows items. Removing `min-height` holds the bar; the solid fill hides the items |
| IN-H10 B, text dark after closing | Rows white on draft and approved, `rgb(30,42,60)` on the clone | Same CSS rule, but `navColour` is white | Block CSS `.sgs-nav-drawer-menu__link:focus:not(:focus-visible){color:inherit}` beats the saved item colour; the route never writes `navColour`. The same rule is in `nav-bar-menu/style.css` |
| IN-H10 C, no entrance | Draft 520ms, from 80ms in 45ms steps; clone none | Entrance settings on rows, cards and tiles (not on its feature cards, where the draft does animate) | Fill refuses all 19 rows because the drawer copy is filled without its mega panel, the thing that opens (`lib/fill-motion.mjs::opensFor`). Timings were measured correctly |
| IN-H10 D, E, G, arrows and list text | Draft and approved move 4px on card hover, clone 0 | `source: 'group'` on the icon; the panel's `drawerLink…` settings for rows | Fill (`lib/fill-motion-element.mjs::finishedHover`) records that the card drives the move, but knows only one kind of parent, a block's own list item (`item`); for a card that is a link it falls back to the arrow's own hover. `lib/apply-chrome-cards.mjs::arrowSource` already has the missing whole-card case (`group`). Changing only that trigger moves every arrow. E's arrow also has a resting opacity of 0.4 pinned as Custom CSS |
| IN-H10 F, white text | Manufacturing `rgb(44,62,80)` to white | Hover colour equals resting colour | Intake stores the loop's colours without repeats (`lib/read-logic.mjs`), Fill then reads them by card number (`lib/fill-state-defect.mjs::holeValue`) |
| IN-H10 H, still circle | Draft floats, 7 to 13s at random | Has no circle: the draft is the only guide | Fill takes the 1440px sample as its reference, where no drawer exists (`elementEffects`); with the 768 sample it writes `ambient-float` |
| IN-H1, underline width | Home 32.9px against 42.9 from 1024 to 1199px; equal from 1200 | Matches | The draft switches the link padding at 1200px (`navPad: w < 1200 ? '10px' : '15px'`), which is not one of the three device sizes, so the route saves 15px and writes 10px as Custom CSS for 1024 to 1199px. The underline is inset by variables that still say 15px. The same rule misses the items with an arrow (90px wide against 80) |
| IN-H1, items with an arrow | Underline 43.1 against 60.1; arrow stays dark | Same fault: the draft is the guide | Block. Link and arrow are two elements and only the link takes the underline and the current, open and hover colours |
| IN-H2, burger lines | Stay blue on hover and touch | Colour settings only | Fill's leftover-CSS step (`lib/fill-residual-css.mjs`) asks only whether a setting paints `background-color` on the lines. None does: they draw their ground from the button's text colour. The saved record lists the lines under `burgerColour`'s `reaches`, and `lib/fill-colour-echo.mjs::echoFollowers` already uses that list when the setting is chosen; the leftover step never asks it, so it writes a fixed blue that beats the hover colour |
| IN-H5, gold card text | Gold on all four cards | `sgs/button` (`visualOnly`) with hover colour equal to resting | Fill wrote the same value; Apply (`lib/apply-stray.mjs::strayHovers`) deleted it, and the button's gold preset shows. In the draft it is a plain `div` holding the words and an arrow icon. `sgs/text` and `sgs/heading` have no icon setting, so the button stays |
| IN-H7, brand shadow | 0.1 strength instead of 0.3 in the bar; right in the drawer | Shape plus `shadowHoverColour` | Fill wrote both right. Apply (`lib/apply-chrome-cards.mjs::itemCardHover`) rewrote the bar's and sent the colour to a name `sgs/gallery` does not have. Apply never runs on the drawer copy |
| EC-H1, underline and open menu | Draft keeps the line while the panel is open; clone loses it as the pointer enters the panel | No underline | Block has open settings for text and fill, not the border, so the route saves the open look as hover (`lib/fill-state-script.mjs::openAsHover`) |
| EC-H6, WhatsApp | Green to brown on hover; the footer address has the same fault | Three `sgs/button` links, no hover colour on WhatsApp | `sgs/icon-list` has a hover colour for the whole list only; Fill reads item 1. The earlier per-item work covers the resting colour |
| EC-H9.1, delivery wording | "Add £16 more for free UK delivery" against the block's default | Saved wording | The bag is read only at £428, above the £75 threshold, although intake already holds the other wording (`build/intake/facts.json`: "Add £75 more for free UK delivery"). Nothing compares the draft's known wordings with what was saved. Mama's has the reverse gap |
| EC-H9.3, add prescription | Draft opens the flow full-screen over the product page; clone opens the product page only | Flow exists on its product page (`#lens-configurator`); the bag link is missing | Block. `sgs/modal::openOnHashLoad` exists and is off; the bag link carries no flow address; add-to-bag cannot replace the line |
| EC-H9.5, details line | No lead word, colons, "1.5" | `sgs_cart_line_summary` (lead words, separator a space, "Size", S/M/L bands) and add-on `short` labels | No route stage writes either. `wp sgs addon-prices seed` already writes both from the client's `woo-seed/addon-prices.json` |
| EC-H8 and MM-H4, slow basket | Clone 0.3 to 0.8s; live 0.4 to 1.7s, with single server replies up to 3.8s | Same | Block. The page already holds the basket (`shared/cart-live`), but `cart/panel-render.js::refresh` always asks again; the panel script loads on first touch (`353335b58`); the logo waits inside a template |
| MM-H1, badge | Digit 3px from the top, 9 from the bottom below 1024px; draft 6 and 6 | No line height saved | The block centres by making line height equal the circle; the route wrote the draft's `normal` (1.167) over it. Bean's 11px and 18px are the live shop's values below 1024px; the draft's code says 12px |
| MM-H5, spacing | List padding and a 33px gap; gift card 32px too low | Gap only | The rows' 16px is written twice (`lib/part-look-item-spacing.mjs::itemSpacing`, then `lib/fill-part-css.mjs`): the first write came with `fed45458f`, the second with `82dca36a5` |
| MM-H5, dashed or dotted | At 150% scale the draft draws 1.33px dashes, the clone 0.67px dots | | Fill reads border width from the browser's rounded value. 39 such borders in the drafts (Mama's 11, Eye Care 2, Indus 26). `E:/sgs-tmp/r6inv/so/me/dash2.mjs` |
| MM-H5, gift box | Two square labelled boxes, no counter; draft one rounded box with a counter | The right one is the product page's `sgs/gift-order` | Spec 27 FR-30-17 (a drawer area that holds a real block) was never built; a second, simpler box was written in `sgs/cart` (`f5d81e93c`). `sgs/gift-order` prints its product look only on a product page, so hosting it in the drawer needs a render change too. The ticked note box is never read, so its text is 16px Karla instead of 22px Caveat |
| MM-H4, opens on add | Draft opens the drawer (except the basket page's own suggestions); clone shows a toast | `autoOpenDrawerOnAdd` on | No stage clicks "add" in the draft |
| Basket headings | Line height 25.2 against 34 (Mama's), 23.1 against 33 (Eye Care) | | One heading's typography is filed under two part names in the DB, and the route can find only one. Ignoring the `displayMode` switch would not cure it. No font size differs in 291 texts read with empty baskets; the gift note's does (22px against 16px) |

Mega blocks alone cure none of B to H; each needs its own fix.

## 3. Not proven

- Bean's 5-second basket open was not reproduced; the slowest first open timed was 1.7s.
- Touch on the drawer arrows was not tested.
- The drawer bar's button eases differently on hover (approved `easing.spring`, clone `easing.default`); not yet compared with the draft.
- Whether one logo of a gallery can be hidden per device.
- The underline, burger and bag-line designs are read from the code, not tried in a build.
- Why the Indus and Mama's sweeps stopped.
- Mama's basket page is still to be compared after the reclone.
