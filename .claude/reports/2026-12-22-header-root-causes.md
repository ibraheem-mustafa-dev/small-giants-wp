# Header set: root causes of Bean's register points (22 December 2026)

Working record for Front H, surface 2 (the header group on Indus, Eye Care and Mama's). It serves one task: propose one universal fix per root cause to Bean, then build only what Bean approves. Nothing here is built. "Proven" means shown in the clone's own stage records or by a test on the page; anything else is marked unproven.

## Bean's points D to H on IN-H10, rewritten by Bean on 22 December after the register cut them (verbatim)

- D. About and trade mega menus - The hover on the card with the image which should be mega aside is missing the arrow hover effect where it moves to the right of its circle. (Same effect that the bottom CTA button's arrow has working on the clone.)
- E. About and trade mega menus - The bit that's supposed to be a mega group under the photo card, the list is supposed to have the move right effect on each item's text like the menu items have it when hovered and the arrow is supposed to turn black when hovered but the clone is missing both.
- F. Sectors mega menu - The manufacturing card's text turns white on hover when it shouldn't change like the other 3 cards.
- G. Sectors mega menu - The 4 cards all have the same issue with their arrows as is described in point D
- H. The bg decorative circle on the 'own brands' card, (what should be the mega aside) is missing its natural motion. Draft's circle has same sort of motion as the bg circles in the nav drawer's bg too.

EC-H9 has no point 4 (Bean confirmed). Bean's other rulings that day: leave out the brand name on photo-less bag items; drop "1.5" and keep "Your prescription: Send it later" in Eye Care's bag details, copying how the hand-built site feeds the text; every fix is proposed to Bean before it is built.

## Proven causes

Stages in order: intake, inventory, propose, Fill (reads the draft, writes settings), build, Solve (compares and corrects), Apply (movement, states, families). Records: `sites/<client>/build/qa/{fill,solve,apply}/` in the run copies `E:/sgs-tmp/wt-in3` (Indus), `wt-ec-base` (Eye Care), `wt-mm2` (Mama's, folder `mamas-munches-redesign`). Tracers: `E:/sgs-tmp/r6inv/tr.py <in|ec|mm> <surface> <node> <regex>` and `stages.py`.

1. **Apply skips every drawer version of the mega menus.** `lib/apply-targets.mjs::loadSurfaces` needs a walker config per surface; `site-run.mjs` ends a drawer copy's run at Fill, so no pairs load, and `apply.mjs` marks its blocks `unpaired`, "a saved block no pair reaches". Counted in the Indus plans: 127 rows (About 49, Sectors 26, Brands 9, Trade 43). The copies do have origin files (`mega-*-drawer.origin.json`), so the pairing data exists. Apply is where the card-driven arrow (`source: 'group'`, `lib/apply-chrome-cards.mjs::arrowSource`) and the staggered reveals are written. Fill saved the arrow's 4px move with no driver (`mega-sectors-drawer` nodes 8, 14, 20, 26; `mega-about-drawer` node 12).
2. **Apply deletes a hover colour equal to the resting colour.** `lib/apply-stray.mjs::strayHovers` calls it a no-op. Fill wrote `colourTextHover` on the four Sectors buttons, Solve kept it, the plan removed it ("stray hover"), and the block's own gold hover then shows. Removed settings: Indus 1,062 (24 on buttons), Eye Care 267 (3 on buttons). Mama's has no apply plan files, so it is uncounted.
3. **Apply writes a shadow without its colour.** `lib/apply-chrome-cards.mjs::itemCardHover` builds the companion name as `shadowColourHover`; `sgs/gallery` alone names it `shadowHoverColour`. Fill's `rgba(0, 0, 0, 0.3) 0px 12px 24px -12px` was overwritten by `0 12px 24px -12px`. `lib/part-look-resolve.mjs::shadowColourAttr` already knows both names.
4. **A click overrides the saved menu colour (block CSS).** `.sgs-nav-drawer-menu__link:focus:not(:focus-visible) { color: inherit }`, and the same rule in `nav-bar-menu/style.css`, beats the saved `itemColour`. Fill saved white correctly. Setting the menu's own colour white on the page cures it.
5. **The drawer's middle does not scroll itself.** `lib/apply-drawer-pin.mjs` turns the draft's scrolling middle into "the whole body scrolls and the bar sticks". Page test (`pin.mjs`, phone): as built the bar goes 759 to 359 with 11 items behind it; with the middle set to `overflow-y: auto` it stays at 759 with 0 behind. `sgs/container` already has an `overflow` setting.
6. **A colour that follows the text colour is written again as Custom CSS.** The burger's bars paint `currentColor`. `lib/fill-colour-echo.mjs::colourEcho` skips when both colours agree and records nothing, so the residual CSS step writes the resting blue on the bars and blocks the saved white hover. Reach at rest: 1 (Indus header).
7. **The current page is read from `aria-current` alone.** `lib/nav-current-item.mjs::headerLinksIn`. The Indus draft marks About by colour (checked on /our-story, /about, /careers) with no `aria-current`. `nav-current.json` holds 0 pages on all three clones (Mama's 5 products); on Indus 6 of 29 targets also timed out.
8. **A list's hover colour is read from its first item.** Eye Care "WhatsApp me" is item 3, saved green, but the list-wide `textColourHover: acc-ink` came from item 1. `sgs/icon-list` has no per-item hover colour. Reach: Eye Care help mega menu and footer (node 18).
9. **Eye Care's bag wording option was never made.** The hand-built site stores `sgs_cart_line_summary` (`leadWithAddons` "Prescription", `labelSeparator` " ", `pa_frame-size` renamed "Size") and add-on `short` labels ("Standard"). The clone has no such option and every `short` is empty, which gives the missing lead word, the colons and the "1.5".
10. **No open state for the menu underline (block).** `includes/nav-menu-css.php` has `itemColourOpen` and `itemBgOpen`, nothing for the border.
11. **The basket's first open waits for downloads in a row, the slow part being the server.** See below.

## The basket's slow first open (live Mama's shop, read only, empty basket)

`cart/view.js::lazyPanel` downloads `cart-panel.js` on the first touch, only then asks for the basket (`/wp-json/wc/store/v1/cart`), only then loads the logo. The page had already asked for the same basket at load for the badge. Measured: `cart-panel.js` 0.8 s, 3.1 s and 7.1 s when Cloudflare did not hold it, 0.7 s when it did; the basket request 0.4 to 5.2 s; content after the tap 0.4 to 3.7 s. Server load average 31, no object cache. The lazy loading came in `353335b58`. Not tested: a filled basket.

## Not yet proven

- Points E, F and H: the rows' text move and black arrow, the Manufacturing card's white text (Fill wrote `textColourHover: surface-white` on `mega-sectors-drawer` node 9, state `fill-state`, read at 1440), the still circle. Cause 1 may cover E and H.
- Whether Apply, once it loads the drawer copies, writes the right values. Needs a dry run.
- Indus menu underline width and arrow colour; Eye Care's unfilled `freeDeliveryMessage`; the prescription flow not opening from the bag.
- Mama's: `panelBodyPadding` top 20px and `panelBodyGap` 33px (written by `part-look-mode`), the 1.5px dashed border saved as 1px, `autoOpenDrawerOnAdd` never written (no route code mentions it), the separate gift box, the badge centring by line height, the circle 2px high.
- The drawer versions built from plain containers instead of mega-group and mega-aside.
