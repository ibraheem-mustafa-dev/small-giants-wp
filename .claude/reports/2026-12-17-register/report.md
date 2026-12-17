# Clone-fault register: where each open item stands, 17 December

For the builders who take the register's open items next, and for Bean's decision on which groups go first. Every item, its class, its cause and its proposed fix is in [appendix-items-by-group.md](appendix-items-by-group.md); the evidence for each is in `E:/sgs-tmp/manual-check-1217/<mm|in|ec>/` (`results.json` for the live check, `results-gaps.json` for the cause).

## Why the measurement did not move after the shop work

The measurement reads each client's register map (`sites/<client>/build/qa/register-map.json`), which says which rows of the clone difference ledger are each item. All three maps were judged on the 10 December run, before the 16 and 17 December shop fixes. They marked 43 of Mama's 72 items, 37 of Indus's 88 and 86 of Eye Care's 119 "not in the ledger" with reasons judged on that older run, and the measurement never looks at those items again. Some rows also named another element than the item's own. So the counts stayed at the 14 December numbers whatever the route changed.

Both are fixed:

- `register-status` now says when a map is older than the run it reads, and lists the not-in-ledger items a row of the run now holds both measured values of (`6bf549578`). An item a live check found fixed counts as `fixed-live` (`6f6b89e7b`).
- The three maps were rebuilt on the 17 December runs from that day's live checks of every open item (`49784acae`, `b784b33df`). A row is mapped only when it holds the item's draft and clone values on the item's own element.

| Client | Run | Fixed (row gone) | Fixed live | Still | Not in the ledger | Items |
|---|---|---|---|---|---|---|
| Mama's | `E:/sgs-tmp/ledger-mm/states-1217-1534` | 5 | 9 | 22 | 113 | 149 |
| Indus | `E:/sgs-tmp/ledger-in/states-1217-1606` | 30 | 45 | 27 | 74 | 176 |
| Eye Care | `E:/sgs-tmp/ledger-ec/states-1217-1734` | 20 | 20 | 9 | 148 | 197 |

"Not in the ledger" items were each checked live on 17 December: the table counts what the ledger can see, and the live verdicts below count the rest.

## What the live checks found

Three helpers checked every open item live at 1440, 768 and 375 on the rebuilt copies (Mama's `local-mediatest-full-mm` 8141, Indus `local-mediatest-in3` 8179, Eye Care `local-mediatest-ec-base` 8189), then traced each item still open to the fix built for it.

| Class | Items | What it means |
|---|---|---|
| a | 49 | A fix landed but never reaches the item |
| b | 66 | A fix landed and reaches it, but is wrong or incomplete |
| c | 54 | No fix was built |
| d | 20 | Already fixed; only the measurement was stale |
| e | 48 | A different cause no fix card named |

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
8. **G. Data, content and decisions, no framework code (12).** Test brands and products, Indus's opening hours and Maps link (rerun the Site Info step: IN-195, IN-226), and four Mama's items WooCommerce cannot draw (a decision for Bean).
9. **E. Forms (10, Indus).** Solve overwrote the step counter's look by comparing it with the wrong draft element (IN-162). The applier took the pink error tint back as "no effect" because the first wrong field takes focus and its white focus colour hides the tint (IN-153). The form block draws defaults the draft does not have.

## Still open outside the groups

- **Live tests (open cards):** R015, Mama's burger at 136px against 20 at 768 and 38 against 8 at 375. R067, Indus's Our Story timeline card radius 0 against 24px at 375 and 768. R150, Eye Care's lens-flow Back border 2px against 1px.
- **Not yet checked live:** Indus IN-033, 115, 139, 140, 147, 152, 154, 155, 167, 168, 177, 178, 191; Eye Care EC-048, EC-146, EC-LF-03, EC-LF-11.
- **Cannot be read yet:** Mama's signed-in account pages (MM-179, MM-229 to 234), because the test shopper's password in `seed-mm.args.json` is refused on 8141. The ledger run never opens the basket drawer (MM-174, 197, 215, 216).
- **Readings that disagree:** EC-279, EC-287 and EC-272. The draft's hover did not change on 17 December's checks, while the earlier register reading recorded a brown hover (111,97,82). One look at the draft settles them.
- **Causes not proven:** 42 Mama's items and about 15 Indus items. Each has a likely cause and the named check that settles it in `results-gaps.json`.
