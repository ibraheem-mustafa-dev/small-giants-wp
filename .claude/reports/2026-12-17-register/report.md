# Clone-fault register: where each open item stands, 17 December

For the builders who take the register's open items next, and for Bean's decision on which groups go first. Every item, its class, its cause and its proposed fix is in [appendix-items-by-group.md](appendix-items-by-group.md); the evidence for each is in `E:/sgs-tmp/manual-check-1217/<mm|in|ec>/` (`results.json` for the live check, `results-gaps.json` for the cause).

## Why the measurement did not move after the shop work

The measurement reads each client's register map (`sites/<client>/build/qa/register-map.json`), which says which rows of the clone difference ledger are each item. All three maps were judged on the 10 December run, before the 16 and 17 December shop fixes. They marked 43 of Mama's 72 items, 37 of Indus's 88 and 86 of Eye Care's 119 "not in the ledger" with reasons judged on that older run, and the measurement never looks at those items again. Some rows also named another element than the item's own. So the counts stayed at the 14 December numbers whatever the route changed.

Both are fixed:

- `register-status` now says when a map is older than the run it reads, and lists the not-in-ledger items a row of the run now holds both measured values of (`6bf549578`). An item a live check found fixed counts as `fixed-live` (`6f6b89e7b`).
- The three maps were rebuilt on the 17 December runs from that day's live checks (`49784acae`, `b784b33df`). A row is mapped only when it holds the item's draft and clone values on the item's own element.

| Client | Run | Fixed (row gone) | Fixed live | Still | Not in the ledger | Items |
|---|---|---|---|---|---|---|
| Mama's | `E:/sgs-tmp/ledger-mm/states-1217-1534` | 5 | 9 | 22 | 113 | 149 |
| Indus | `E:/sgs-tmp/ledger-in/states-1217-1606` | 30 | 45 | 27 | 74 | 176 |
| Eye Care | `E:/sgs-tmp/ledger-ec/states-1217-1734` | 20 | 20 | 9 | 148 | 197 |

The table counts every item in the maps, but 143 of them are already settled in Bean's register (E:/sgs-tmp/checklist/reviewed.json: 117 closed, 24 merged into another item, 2 closed as not a fault), because `register-status` does not read the register's outcomes. Leaving those out, the open items are Mama's 99, Indus 71 and Eye Care 85 (255, eight of them not yet in a map), and 59 items still open in the register were found fixed on the live copies (Mama's 7, Indus 37, Eye Care 15).

## What the live checks found

Three helpers checked every open item logged after 10 December live at 1440, 768 and 375 on the rebuilt copies (Mama's `local-mediatest-full-mm` 8141, Indus `local-mediatest-in3` 8179, Eye Care `local-mediatest-ec-base` 8189), then traced each item still open to the fix built for it.

| Class | Items | What it means |
|---|---|---|
| a | 45 | A fix landed but never reaches the item |
| b | 60 | A fix landed and reaches it, but is wrong or incomplete |
| c | 49 | No fix was built |
| d | 7 | Already fixed; only the measurement was stale |
| e | 45 | A different cause no fix card named |

These are the 206 traced items still open in the register; the appendix also lists 31 traced items the register had already closed or merged. The helpers traced the items logged after 10 December; 48 older open items were not traced (listed under "Still open outside the groups"), each with its board card.

Every fix commit is in the code the copies were built from (`a5a8238f3`, Mama's `eb734244a`), so no gap comes from a fix that had not landed.

## Builder groups, biggest first

Each group spans the three clients, so one builder owns it across all of them (`.claude/rules/cloning-pipeline.md`, "Fixing register items"). "Verified" marks a cause the main session re-checked in the code or on the page.

1. **C. Product page, cards, tiles and reviews (41: Mama's 20, Eye Care 11, Indus 9, one new).** Part-look plans 110 buy-box settings for Mama's and 89 are written: `modeWrites` drops part-look's value for any setting Fill claims, and Fill never read those parts. Review cards never choose `cardStyle`, so the default preset draws only the quote and name. Post-grid card settings (columns, date format, read-more) are not written. Eye Care's buy-box entrance (K-13) is recorded but nothing recognises it, and no card covers the shop filter rail and toolbar. New: Indus's home review slide 2 renders its quote at 60px Montserrat 800 blue against the draft's 18px Source Sans navy (verified at 768 and 1440).
2. **A1. Checkout and account pages (37: Eye Care 28, Mama's 9).** Mama's checkout reader (`lib/site-build-checkout-content.mjs::checkoutDraft`) matches the draft's root by tag name, but Mama's root is a selector (`[data-dc-tpl="6"]:has(> [data-dc-tpl="16"])`), so it reads no words, steps, gift step or pay label (verified; Indus and Eye Care roots are `main`). Eye Care's 50 checkout draft elements are absorbed by the WooCommerce block and 18 settings are written, because the checkout part locators were never derived. The account Fill runs only on the signed-out sign-in page: R172 built the words and paint half, never the cards, the order page or the Subscriptions tab.
3. **F. Boxes, spacing, layout and block defaults (45: Indus 26, Mama's 13, Eye Care 5, R067).** Mostly single causes. Indus's FAQ answer panels are empty because the nested-loop fix never reached `skeleton-widgets.mjs::closedPanel` (IN-174). Mama's footer row holds a 1240px content width plus 40px padding (MM-168). Solve cannot reach the h2 inside the form block (MM-177). Eye Care's apply-stage item hover adds the image's 1.07 scale to the whole tile (EC-301, `lib/apply-chrome-cards.mjs`).
4. **D. Menus, drawers and header chrome (25: Eye Care 12, Mama's 6, Indus 6, one new).** New on 17 December: Eye Care's header showed the whole menu in both halves from 1140px, because the header was built at 09:37 while the copy's menu record held no items, so neither half carried its split point. Rebuilding the header fixed it (verified live). The build only notes a missing split point: making it stop the build is the durable fix. What emptied the record is not proven. Eye Care's drawer menu was built on 10 December before R155 and never rebuilt (EC-015). Its drawer fades out over 300ms on close because R180's `withClose` acts only on entrances the apply stage places (EC-232). `itemPaddingInline` is never written (EC-226). Indus reads the current nav item by logic, not ARIA.
5. **A2. Basket page and basket drawer (24: Mama's 21, Eye Care 3).** Part-look wrote `sgsItemNameLineHeight` 22.8 and `sgsShippingViaLineHeight` 19.6 with no unit, so the block reads them as multipliers and Mama's basket rows are about 500px tall (verified in the tree). R210 lets the cart block take the draft's wording, but `planCartContent` writes only the gift switch and the empty state. The header Fill never reads the basket drawer's parts. Eye Care's `itemTextGap` exists and nothing writes it (EC-245).
6. **B. Hover end states (23: Mama's 12, Eye Care 6, Indus 5).** Hover colours resolve to the wrong token: Eye Care's breadcrumb hover is written `text-muted-shade` (#6B655E, the resting grey) where the draft's is #6F6152 (verified in the snapshot). The header's "rest-open" guard blocks the nav hover write. `addToCartHoverLift` has no presence reading. `sgs/text` has no hover transform setting. Indus's form button hover label colour is copied from the step counter (IN-217).
7. **H. Already fixed (20).** Recorded as `fixed-live` in the rebuilt maps; nothing to build.
8. **G. Data, content and decisions, no framework code (12).** Test brands and products, Indus's opening hours and Maps link (rerun the Site Info step: IN-195, IN-226), and Mama's items WooCommerce cannot draw as the draft does: the wallet buttons (MM-214) and the card fields (MM-221) come from the payment provider, and the postcode finder (MM-220) from a plugin. The rest of those items is ours to build: MM-212's item name and option line come from the plugin's cart item renderer, MM-214's "Checkout securely" label, delivery line and Keep shopping link are cart plan nodes, MM-220's arrival line and price alignment are settings, and MM-221's broken card icon and second payment option are the copy's payment-method settings.
9. **E. Forms (10, Indus).** Solve overwrote the step counter's look by comparing it with the wrong draft element (IN-162). The applier took the pink error tint back as "no effect" because the first wrong field takes focus and its white focus colour hides the tint (IN-153). The form block draws defaults the draft does not have.

## Still open outside the groups

- **Live tests (open cards):** R015, Mama's burger at 136px against 20 at 768 and 38 against 8 at 375. R067, Indus's Our Story timeline card radius 0 against 24px at 375 and 768. R150, Eye Care's lens-flow Back border 2px against 1px.
- **Open, not yet traced to their fix (48):** Mama's MM-007, 016, 017, 028, 029, 032, 035, 039, 049, 058, 085, 091, 123, 139, 140, 141, 142; Indus IN-001, 006, 014, 019, 033, 041, 073, 074, 079, 111, 118; Eye Care EC-006, 013, 027, 040, 048, 073, 075, 089, 107, 108, 111, 114, 122, 125, 143, 146, 190, 202, EC-LF-03, EC-LF-11. MM-028, 032, 141, IN-033, EC-048, 146, EC-LF-03 and EC-LF-11 are not in a map yet.
- **Cannot be read yet:** Mama's signed-in account pages (MM-179, MM-229 to 234), because the test shopper's password in `seed-mm.args.json` is refused on 8141. The ledger run never opens the basket drawer (MM-174, 197, 215, 216).
- **Settled from the draft's code:** the draft's only brown hover is its global `a:hover{color:var(--accInk,#6F6152)}`, and it reaches links only. The checkout "Sign in" (EC-279) and "Forgotten your password?" (EC-287) are `<button>` elements with no `style-hover`, so the draft does not change on hover and the clone matches: not faults. EC-272 is real but misdescribed: the draft's delivery card hover is `border-color:#141414` only, and an unselected card rests at `#E6E1DA` (the `#F3F0EB` fill is the selected state). The clone writes `sgsOptionBorderColourHover: ink`, but every option rests at rgb(20,20,20), so hover shows no change: the route took the selected card's border as every option's rest border (live on 8189, 1440).
- **Causes not proven:** 42 Mama's items and about 15 Indus items. Each has a likely cause and the named check that settles it in `results-gaps.json`.
