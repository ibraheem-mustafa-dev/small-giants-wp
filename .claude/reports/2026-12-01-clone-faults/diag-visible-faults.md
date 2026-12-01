# Mama's clone: causes of the visible faults

Diagnosed from files only (run outputs in `E:/sgs-tmp/wt-rehearsal` at code `637bf642f`, live HTML from `http://localhost:8131/`, review sheets `r5`). No repo file, website or database was changed. Paths below that start `lib/` or `data/` are under `scripts/computed-route/`; `build/` means `sites/mamas-munches-redesign/build/`.

## Outcome at a glance

| # | Fault | Cause proven? | Layer | Other clients? | Size |
|---|---|---|---|---|---|
| 6 | FAQ narrow centred pills | Yes | Fill | Yes | Small |
| 7 | Double field borders | Yes | Fill | Yes | Small |
| 1 | Step numbers, two different ways | Yes (two causes) | Intake review save, then Fill and block settings | Yes | Small + medium |
| 8 | Ticker sparkles missing | Yes | Propose (stale rule data) | Yes | Small |
| 2 | Old step-by-step Zookie flow | Yes | Build manifest (stale entry kept and trusted) | Yes | Small |
| 4 | Announcement bar wraps at 375 | Yes (three causes) | Propose, Fill, block | Yes | Medium |
| 3 | Shop chips wrap | Yes | Block setting missing; Fill | Yes | Medium |
| 9 | Gift card "£10 – £100" | Yes | Site data, then plugin PHP. Also on the live shop | Plugin part yes | Small |
| 5 | Headline photo missing | NOT REPRODUCED | - | - | - |

Suggested order: 6, 7, 1a, 8, 2 (each small, each affects any client), then 4, 3, 1b.

---

## Group A: Fill writes a value onto the wrong box

### Fault 6: FAQ questions are narrow centred pills (proven)

Evidence
- Live CSS: `.sgs-container-340dfb8e { display:flex; flex-direction:column; align-items:center; justify-content:space-between }` (the `sgs/accordion`). `align-items:center` in a column shrinks each question to its text and centres it.
- `build/qa/fill/home/2026-12-01T03-38-45/fill-report.json` writes: `alignItems={"desktop":"center"}` on the accordion root, `readSlot ".sgs-container:nth-of-type(2)"` (the second question's card); `justifyContent="space-between"`, `readSlot "... > .sgs-accordion-item__header"` (the question button).
- The same report's `confirm` rows already say `alignItems emitted center, renderedDraft normal, verdict open`. Nothing acts on that verdict.
- The draft wrapper (`Home.dc.html`, the FAQ column) is `display:flex;flex-direction:column;gap:12px` with no alignment.

Two cooperating causes
1. `scripts/parity/lib/paint.mjs::layoutElement` walks down through single-child wrappers to find "the element that lays out the children". A closed FAQ card has one child, the button, so the card is read with the button's `align-items:center` and `justify-content:space-between`. Its guard stops only at another node's element, and the button belongs to the same accordion. Evidence: the report's `settled` rows show `justify-content: space-between` on the card slot, a `display:block` element. The open card (two children) reads `normal`.
2. `lib/fill-part-pairing.mjs::unpairedPart` ends with a "same box" fallback: equal DEFAULT paint on the read element and the setting's part. Card and accordion root both default to `normal`, so a value read on the card is accepted for the root. I ran the function against the accordion's calibration: it returns null (allowed) for `alignItems` and `justifyContent` read from the card, and for `justifyContent` read from the header.

Other clients: yes. Any block part that wraps one flex row (a card around a button, an item around its header) can push that row's alignment onto the parent block.

Root fix: `layoutElement` must not descend into an element that is itself a read target; `unpairedPart` must not use equal-default-paint to prove a same box for child-layout properties (`CHILD_LAYOUT`), leaving `laysOutPart`/`rootIsPart` to prove it. Small. `paint.mjs` is shared with the parity walker, so keep the new stop tied to Fill's target stamps.

### Fault 7: gifts note form has a double border (proven)

Evidence
- The draft paints only the `<input>`/`<textarea>` (`Gifts.dc.html`, the three `<label>` rows).
- Live: the input gets the border correctly from settings (`.sgs-fo-e14dd7a6 .sgs-form-field__input {…border-width:2px…}`), and the field WRAPPER gets it again from Custom CSS: `.sgs-c-ce26132874ab… { background-color…; border-top-width:2px; …; border-radius:14px; padding… }`.
- Textarea wrapper: only `border-*-style: solid` with no width, so the browser draws its 3px default in the text colour (the heavy box round "Your message").

Cause: `lib/fill-residual-css.mjs::residualCssWrites` reads both the block root and `.sgs-form-field__input` from the one draft control. The root has no setting for these properties, so its rows go to Custom CSS. The "written once, on the inner part" dedupe compares only residual rows with each other, so a property already held on the input by a SETTING (or settled there as equal) is not seen, and the root copy is written. The fill report's notes show the dedupe working only where both rows were residual (`cr-ref-gifts-54 … written once, on .sgs-form-field__input`).

Other clients: yes, any `sgs/form-field-*` styled by the draft (also on this clone's `form-send` surface: 4 fields), and any block whose root and inner part share one draft element.

Root fix: the dedupe also counts the node's setting writes and settled rows on an inner part reading the same draft element, and drops the root twin. Small.

---

## Group B: step numbers (fault 1, proven, two separate causes)

### 1a. The three copies became different blocks

- `build/intake/intake.json` rows: `Gifts/51=sgs/label` (1 copy, words "1") and `Gifts/51=sgs/text` (2 copies, "2" and "3"); the same split for the title (`Gifts/52`: heading for step 1, text for steps 2 and 3).
- The finaliser picked once for the whole template element (`build/intake/finalise-picks.json`, `"Gifts/51" -> sgs/label`, `"Gifts/52" -> sgs/heading`).
- `build/skeleton/decisions.json` holds only `Gifts/51#0` and `Gifts/52#0`.
- Cause: `lib/intake-run-finalise.mjs::reviewDecisions`: when copies have different words (`distinctWords > 1`) it saves the decision for `keys.slice(0, 1)` only, because the saved signature is tag + words. The next propose sends copies 2 and 3 back to the 0.25-confidence default.

Other clients: yes, every repeated element whose words differ and whose block came from a finaliser pick or Bean's mark. This clone has FOUR such splits: gifts `51` and `52`, home `139` (gift card titles: first is `sgs/heading`, other three `sgs/text`), sign-in `102`.

Root fix: keep each copy's own words in the collapsed row (today only 3 `otherWords`) and save one decision per copy, each with its own signature. Small. Add a check that fails when one template element ends with two blocks and one of them came from a decision.

### 1b. Neither block can draw a centred number badge

- Step 1 (`sgs/label`): `width/height 52px` refused as `unpaired-part: dotSize paints the dot part (calibrated at "::before")`. The label's only size setting is for its dot, and an `unpaired-part` row never falls through to Custom CSS. Result: yellow hugs the "1".
- Steps 2 and 3 (`sgs/text`): width is a setting and height went to Custom CSS, so they are circles. `display:flex`, `justify-content:center`, `align-items:center` are `no-setting`, and Custom CSS never writes `display` (`lib/fill-residual-css.mjs`, header comment). Result: number sits top left. So 1a alone would NOT fix the look.

Other clients: yes, any round number, initial or tick badge drawn as a flex-centred box of text.

Root fix: give `sgs/text` and `sgs/label` a box size plus content-centring setting (off by default), or have Fill translate "flex-centred box holding only text" into settings the blocks already have (text align centre and a matching line height). Separately, the label needs a root width/height so a refusal on its dot setting does not drop the box. Medium. `sgs/process-steps` was not claimed because the cards are painted (the numbered-steps rule excludes painted steps).

---

## Group C: stale information trusted

### Fault 2: home "Build your Zookie" renders the old step flow (proven)

- The page map now holds it as `{kind: "builder"}` on Home, and there is no `choice-flow` row in `intake.json` `pageMap`.
- `build/surfaces.json` (tracked in git) still holds `flow-choice-flow-build-your-zookie` with `provides: ["sgs/choice-flow:choice-flow-build-your-zookie"]`, `intakeSurface: "build-your-zookie"`.
- Intake still makes a `build-your-zookie` skeleton from the draft's handoff record (kind `form`), so `lib/skeleton-form-link.mjs::formLinksOf` pairs the two and never asks the page map. Home `Root/64` becomes the linked flow (rule `formLink`).
- `manifest.mjs` keeps entries missing from the page map (`stale … (kept)`), computed in `lib/manifest-build.mjs` (`out.stale`).
- Same class of fault as commit `9e9ba5db7` (the stale gift-quiz entry, removed by hand).

Other clients: yes, whenever intake changes its reading of a surface after a manifest was built.

Root fix: `formLinksOf` links only manifest entries whose key the current page map still holds, and `manifest.mjs --apply` removes (or marks dead) stale generated entries, keeping hand-added ones explicitly. Then delete this entry, its walker, origin and tree files. Small. Limit: this restores a static layout only. Intake itself records that no SGS block holds an interactive pick builder (`missing:builder:…` in `build/intake/review.md`), so matching the draft's behaviour is a new block or extension (large).

### Fault 8: ticker lost its ✦ separators (proven)

- The inventory read them: `codeItems[].marks = "✦"` (`build/skeleton/footer.inventory.json`).
- The proposal says: "the trust bar has no separator setting … so the separator is not built" (`slotNotes` in `footer.proposal.json`). That text is `data/skeleton-decisions.json` `rules.marqueeCodeItems.items.marksNote`, used by `lib/skeleton-rules.mjs` (rule `marqueeCodeItems`).
- It is out of date: `sgs/trust-bar` has `textBadgeSeparator` and `textBadgeSeparatorColour` (added by `8b964f0e0`), and the header bar on this same clone uses `textBadgeSeparator`.

Other clients: yes, any code-built ticker with separators.

Root fix: the rule writes `textBadgeSeparator` from `marks`; the mark's colour (`#E86A75` here) is not captured by `codeItems`, so read it too for `textBadgeSeparatorColour`; delete `marksNote`. Small.

### Fault 9: Baby Shower card reads "£10 – £100" (proven; ALSO ON THE LIVE SHOP)

- Product 285 on the clone is type `sgs_gift_card` with `_sgs_gift_card_amounts` 15/25/40, `_sgs_gift_card_custom = yes`, min 1000, max 10000 (pence). The draft offers only 15, 25, 40 (`Product.dc.html`, `amounts: [15,25,40]`; `store.js` `priceLabel: 'from £15'`).
- `plugins/sgs-blocks/includes/gift-card/class-gift-card-product.php::get_price_html` adds the custom min and max to the range, and can only print one price or "a – b", although its docblock promises "From £15.00".
- The public Store API on `mamasmunches.com` returns "£10 – £100" for this product today.

Layer: site data (custom amount switched on, differing from the draft; the plugin's default is off, and who switched it on is NOT proven) plus plugin wording. Turning custom off alone would give "£15 – £40", still not "from £15".

Other clients: the wording yes (every gift card with more than one amount); the range values no.

Root fix: print "From £X" (lowest preset) for a multi-amount gift card, as an option if any site relies on the range. Custom amount on or off is Bean's/the client's call. Small.

---

## Group D: the block or the route cannot carry the layout

### Fault 4: announcement bar wraps at 375 (proven, three causes)

1. The draft hides "With you in 3–5 days" (and its dot) below desktop (`SiteHeader.dc.html`, `sc-if isD`). The inventory records `visible: {375:false, 768:false, 1440:true}`; the `sgs/trust-bar` items have no per-device visibility, and the header proposal drops it with no handover. So 768 also shows one item too many.
2. The draft shortens the copy at 375 ("Baked to order", "Free delivery over £35"). The inventory records `wordsAt`; the item holds one label. The `loneLabel` rule hands this over, the `headerStripBar` rule that built this bar writes no handover (the skeleton node has none).
3. `flex-wrap: nowrap` was refused: "display grid against the draft's flex". `flexWrap` exists, but calibration measured the bar in its default grid style, while the text-only style the route chose renders `display:flex; flex-wrap:wrap` (live `.sgs-trust-bar--text-only`). The Custom CSS `text-wrap:nowrap` stops text wrapping, not items wrapping.

Other clients: yes (any bar with shorter mobile copy; any trust bar in a non-default style loses child-layout writes). Cause 3's mechanism (calibration blind to the chosen style) may reach other blocks: not proven.

Root fix: per-item "hide on device" and short mobile label on `sgs/trust-bar`, written by the route from `visible`/`wordsAt`; judge child layout against the chosen style's paint. Fixing nowrap alone would clip the third item. Medium.

### Fault 3: shop filter chips wrap into three rows (proven)

- Draft row: `display:flex; overflow-x:auto; scrollbar-width:none` (`Shop.dc.html`, `role="group"`).
- The skeleton maps that row to `woocommerce/product-filter-taxonomy`; its only fill row is `uncalibrated: woocommerce/product-filter-taxonomy has no calibration file`, so nothing from the row is written (no unmapped row for `overflow-x` or `flex-wrap` either, so it is silent).
- The chips' part-look settings (`build/qa/fill/shop/…/part-look/report.md`, `shop-chips`) cover chip look and gap only; no setting makes the WooCommerce chip list one scrolling row.
- Live: `.is-layout-flex { flex-wrap: wrap }`.

Other clients: yes, any shop whose draft scrolls its category chips.

Root fix: a per-device "wrap / one scrolling row" setting on the chips extension, off by default, plus a part-look reading of the list's `flex-wrap`/`overflow-x`. `includes/accordion-filter.php::sgs_accordion_filter_tier_css` already has this behaviour (`filterChipsWrap`) to reuse. Medium.

---

## Fault 5: headline inline photo (NOT REPRODUCED)

The photo is there. Live HTML has `<img class="sgs-inline-photo …photo-pair-love-3.jpg">` inside the `<h1>`; the image and its AVIF return 200; the content and filled trees carry it; the pill shows in the r5 sheets at 375, 768 and 1440 and in the r4 375 screenshot. To prove a fault: the screenshot, URL and browser where it was missing (for example a different site, the editor canvas, or a lazy-load moment).

## Seen on the way, not diagnosed

- Home greeting "up for a night feed?" renders in yellow on pink (hard to read) at all three widths; the draft is maroon.
- The footer ticker's skeleton node also carries an inner `sgs/text` holding the whole strip's words; whether it renders or is dead weight was not checked.

## Calls I made

- Treated fault 5 as not reproduced rather than inventing a cause.
- Made two public read-only requests to `mamasmunches.com`'s Store API to see whether fault 9 reaches the live shop.
- Ran one small read-only Node script (`E:/sgs-tmp/tmp-review/diag-html/up.mjs`) calling `unpairedPart` against saved calibration, and read product meta on the local scratch site with WP-CLI.
- Scratch files are in `E:/sgs-tmp/tmp-review/diag-html/`.

## Correction (main session, 2026-12-01), fault 9

The custom amount is deliberate: Bean ruled "gift card custom amount on, £10 to £100" on 2026-11-17 (commit 8935d7c05, applied to product 285 on local-mamas and shipped to the live shop). Do not switch it off. The only open point is the card price wording: the plugin prints the range "£10 – £100"; the draft says "from £15", which no longer matches a £10 minimum.
