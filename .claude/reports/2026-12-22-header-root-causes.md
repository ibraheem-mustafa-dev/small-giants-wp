# Header set: checked root causes and proposals (22 December 2026)

Working record for Front H, surface 2 (the header group on Indus, Eye Care and Mama's). **Nothing here is built and nothing is approved.** Bean decides; then only what Bean approves is built. Each cause was traced by an investigator against the draft, the finished site and the clone, then re-checked by a separate checker. Evidence, scripts and screenshots: `E:/sgs-tmp/r6inv/so/` (investigators `A` to `E`, their checkers `VA` to `VE`, my own tests `me`); Bean's notes verbatim: `E:/sgs-tmp/r6inv/so/notes.md`.

Terms: **Fill** reads the draft and writes settings; **Solve** compares and corrects; **Apply** writes movement, hover states and shared looks. The clone must be opened at `http://localhost:8179` (Indus), not `127.0.0.1`, or inner pages lose fonts and scripts.

## Corrections after Bean's questions (22 December, 23:15; these replace the rows below where they differ)

Evidence: `E:/sgs-tmp/r7/q*/report.md`, my checks in `E:/sgs-tmp/r7/CHECKED.md`. Nothing here is built.

| Item | Corrected cause | Corrected fix | Tried |
|---|---|---|---|
| 1 | `mega-drawer-copy.mjs::separateCode` and `mega-drawer-version.mjs::drawerCopyVersion` ask whether the draft wrote separate code, and `markVersions` copies the whole panel | Pair bar and drawer parts by link, text and image; copy only a part no setting can restyle; all four menus together, plus generated menus and a rename test. Sectors title beside arrow: per-device `gridTemplateColumns` | Grid only |
| 3 | `:focus:not(:focus-visible)` reset (`09399f6da`) outlived the theme style it cancelled (removed in `8aa7274ef`) | Delete it in both menu blocks and `sgs/button` | Yes |
| 5, 6 | `ancestorHover` drops the driving card; about ten places decide a hover's trigger; the hover layer has no resting opacity | One `hover-driver` function for Fill and Apply, a check refusing a second copy, `restOpacity` | Driver yes, opacity no |
| 7 | `read-logic.mjs::resolveInPage` keeps distinct values only, at most 8; `holeValue` reads them by card number | Record positions; refuse a record without them. Not cured: Eye Care's repeated product card, read from its first copy only | Reader and pick rule |
| 9 | The underline measures from a copied variable; the step rule reaches only items with no arrow | One box per item owns the padding, the line copies it, the route's rule targets that box | Yes, click area on arrow items not tried |
| 10 | Each part has its own state list | State decided once per item; a part may still take its own colour (item 14 needs it); generated state matrix check. Changes approved Indus | Desktop bar only |
| 12 | `apply-stray.mjs::strayHovers` removes the hold Fill wrote on purpose, taking "unset" to mean "inherit" | Remove only where the block paints nothing on hover. The approved site saves the same `colourTextHover` on all four buttons. No Link style | Replayed |
| 13 | `itemCardHover` rewrote a shadow Fill had saved whole, guessed `shadowColourHover` (gallery: `shadowHoverColour`) and dropped the colour | Leave a whole saved shadow alone; use `shadowColourAttr` where one must be written | No |
| 14 | In the draft the line means "open", not "hover" | An open colour for the line (new setting) | Yes |
| 16 | Only the shown wording is recorded | List every wording condition, force both sides (intake already forces draft states: `intake-defects-force.mjs`, `intake-defects-keys.mjs`), report what has no setting | Both sentences on two shops; their look still needed a per-shop recipe |
| 17 | The add route only knows "add" | Replace in one request, one pair set aside first | In memory |
| 19 | `normalKeywords` and `fill-part-look-page.mjs::normalRatio` write the browser's "normal" over a line height the block derives from the badge size | The block marks the badge's line height as its own (`ownsCss` exists) and both writers respect it, whether or not a size is saved | No |
| 20 | `itemSpacing` folds the row padding into 20px and 33px (right); `partCssWrites` writes the padding again | A used value is marked and skipped | Effect only |
| 21 | Part-look saves computed values outside 21 size properties | Use Fill's declared-value reader | No |
| 22 | No base rule for text boxes | `:where(textarea)` rule in `utilities.css` plus a check; the drawer takes `sgs/gift-order` in the planned extras area (Spec 27 FR-30-17) with its own help text and limit 200 | Rule yes |
| 23 | Toast requested on every shop with no switch; the route finds add buttons by function name | Press the draft's button; write `autoOpenDrawerOnAdd` and a new message switch | Press yes |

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

## 2. Causes, by point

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

## 3. Proposals, in order

1. **Checks that behave like Bean.** Every wording intake holds for a surface, in every state, is matched to a saved setting or reported. Every copy of a repeated part is compared in every state for any difference, not for one property. Every difference is fixed, excused by a written reason, or fails. Open every menu, hover at every width, scroll the drawer, click "add", time the first open, and use a real screen scale.
2. **One mega menu per item, built from the mega blocks.** As the approved site does: one tree restyled by the `drawer*` settings, with per-device settings and per-device visibility for parts that differ or appear in one place only (Sectors description, tenth logo, circle, row arrows). `sgsShowIn` is only for a site whose drawer also opens on the desktop tier (Eye Care, 1024 to 1059px). FR-36-34 already says parts drawn the same stay one version; the route copies the whole tree as soon as any markup differs (`lib/mega-drawer-version.mjs::drawerCopyVersion`). The restyling rules still exist (`lib/apply-chrome-drawer-*.mjs`). Trial on About first: it must match the draft in both places before the other three. The draft's drawer adds no words, images or link targets.
3. **A later stage may not undo a saved value unless the draft agrees.** Covers gold text (keep the button and its saved colour, as approved) and the shadow (reuse `lib/part-look-resolve.mjs::shadowColourAttr`). About 2,017 planned removals exist; visible harm is shown only on buttons (24 Indus, 2 Eye Care).
4. **Movement and state reading in Fill:** card-driven hovers get `source: 'group'`; loop values are kept per copy; the reference width is the widest at which the part exists; a colour that follows the text is never written as CSS; border widths are read as written.
5. **Drawer bottom bar:** when scrolling moves to the drawer body, drop the old scroller's `min-height`; a pinned bar takes the solid colour the draft shows.
6. **Menu block:** underline spans text and arrow through the split-item rule the hover fill already uses (`$sgs_nm_split_root`); the arrow takes the current, open and hover colours; the underline follows the real padding; the existing "keep the hover look while the pointer or keyboard is in the child menu" rules cover mega items as well as ordinary dropdowns, so no new setting is needed; the click rule stops overriding a saved colour (`:where()`, tested on the clone). The approved Indus site changes slightly, towards the draft.
7. **Basket block:** draw from the basket the page holds, then refresh quietly; load the script when idle; have the logo ready. Centre the badge with flex so no line height can move it.
8. **Basket reading in the route:** read the bag below and above the free-delivery amount, click "add", stop writing row padding twice, and write the bag wording through the existing seed command.
9. **WhatsApp:** a per-item text hover colour on `sgs/icon-list`, beside the per-item resting colour and matching the per-item icon hover colour it already has; Fill reads every item in every state and writes any difference to the item's setting, or to Custom CSS on that item where no setting exists. It also fixes the footer address; splitting into buttons was tried and reverted because the address lost its link to Site Info.
10. **Gift box:** let the basket drawer hold `sgs/gift-order` (FR-30-17), with the draft's full help text and an up-and-down-only drag corner.
11. **Add prescription:** see section 4. The draft passes the bag line's position through the flow and swaps that line at the end (`addToBag(p, lens, replaceIndex)`). Ours carries WooCommerce's key for the line in the link; on finish the cart route adds the version with lenses, then removes the old line only if the add succeeded, keeping its quantity and place. The route has no such replace step today.
12. **DB:** one part name per typography group, with a gate.

Each has a check that fails today; the scripts are in the investigators' folders.

13. **Drawer editor crash (found by Bean on the approved Indus site, not a cloning fault).** Opening the editor's List View on any post holding `sgs/nav-drawer` crashes it (React error 31). The block saves its panel position as an object in an attribute named `anchor`; WordPress prints `attributes.anchor` as text in List View for every block, whatever `supports.anchor` says. Reproduced on `local-mediatest-in3` post 2223 with saves blocked: as saved and with the default `{}` it crashes, with a text value it does not, and with List View closed it does not (`E:/sgs-tmp/r6inv/so/me/listview.mjs`). It is the only block whose `anchor` is not text. Proposal: rename the attribute (for example `panelPosition`), update saved drawers on each site in the same step as its deploy (no fallback, FP-14), open List View in `editor-crash/check-editor-loads.mjs`, and add a gate that refuses a WordPress-reserved attribute name with another type. Awaiting Bean.

## 4. For Bean to decide

- **Mega menus:** proposal 2 replaces the two whole copies built on 21 December. Bean suggested per-device settings and visibility for the differences (22 December); proposal 2 now uses them.
- **Add prescription:** (a) the bag link opens the product page with the flow already open and replaces the bag line, which is what the draft does; or (b) the flow opens over whatever page the visitor is on, a larger build.

## 5. Not proven

- The one-menu trial has not been run.
- Bean's 5-second basket open was not reproduced; the slowest first open timed was 1.7s.
- Touch on the drawer arrows was not tested.
- The drawer bar's button eases differently on hover (approved `easing.spring`, clone `easing.default`); not yet compared with the draft.
- Whether one logo of a gallery can be hidden per device.
- The underline, burger and bag-line designs are read from the code, not tried in a build.
- Why the Indus and Mama's sweeps stopped.
- Mama's basket page is still to be compared after the reclone.
