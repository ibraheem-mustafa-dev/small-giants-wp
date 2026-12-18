# Clone-fault register: where each open item stands, 17 December

**Current grouping (18 December):** the open items are regrouped by the cause known after the first wave of 16 builders in [regroup-18-december.md](regroup-18-december.md): use it, not the grouping below, to pick what a builder takes next. This report is the 17 December state.

For the builders who take the register's open items next, and for Bean's decision on which groups go first. The 256 open items grouped by root cause, with each group's kind of work, size and proof and a proposed first wave, are in [groups-by-cause.md](groups-by-cause.md) (data: `E:/sgs-tmp/manual-check-1217/regroup.json`). Each item's class, cause and proposed fix from the first round is in [appendix-items-by-group.md](appendix-items-by-group.md), grouped by page area; the evidence for each is in `E:/sgs-tmp/manual-check-1217/<mm|in|ec>/` (`results.json` and `results-older.json` for the live checks, `results-gaps.json` for the cause, `work-tags.json` for each open item's mechanism, kind of work and size).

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

The table counts every item in the maps, 143 of which the register (`E:/sgs-tmp/checklist/reviewed.json`) had already closed, merged or ruled not a fault, and eight open items were in no map. `register-status --register <reviewed.json>` (`348859db2`) now reads the register's outcomes: a settled item reads `closed`, and an open item a map lacks is named; `E:/sgs-tmp/full-runs/measure.sh` passes it. Every open item is now in a map (`d4dce72f8`).

**The 17 December close-out** (record scripts `E:/sgs-tmp/checklist/record-r6.py` to `record-r8.py`, each with a backup `reviewed.before-r<n>.json`; git's copy of the outcomes is [`../2026-12-01-clone-faults/reviewed.json`](../2026-12-01-clone-faults/reviewed.json)):

- 59 items found fixed live were closed. An independent verifier re-measured 23 of the first 59 candidates (all 15 that rested only on a map note, and 8 of the 44 a helper had checked): 21 confirmed; IN-132 and IN-209 are still open, their earlier fixed readings wrong. IN-006 and IN-041 closed on the round-2 live check.
- MM-141, EC-048 and EC-075 closed on the round-2 live check.
- Not faults (4): EC-279 and EC-287 (see below), MM-035 (the draft's WhatsApp icon also links to Contact) and MM-039 (draft and clone run the same keyframes).
- Ten signed-in account items closed under Bean's ruling D-18 (12 December: what `sgs/account` cannot draw is an accepted recorded difference): EC-292 to EC-296, MM-179, MM-231 to MM-234.
- Six differences seen while re-measuring were added: IN-229 to IN-234.

Open now: 256 (Mama's 93, Indus 81, Eye Care 79, cross-client 3).

## What the live checks found

Three helpers checked every open item logged after 10 December live at 1440, 768 and 375 on the rebuilt copies (Mama's `local-mediatest-full-mm` 8141, Indus `local-mediatest-in3` 8179, Eye Care `local-mediatest-ec-base` 8189), then traced each item still open to the fix built for it.

| Class | Items | What it means |
|---|---|---|
| a | 45 | A fix landed but never reaches the item |
| b | 60 | A fix landed and reaches it, but is wrong or incomplete |
| c | 49 | No fix was built |
| d | 7 | Already fixed; only the measurement was stale |
| e | 45 | A different cause no fix card named |

These are the first round's 206 traced items still open in the register; the appendix also lists 31 traced items the register had already closed or merged. A second round traced the 48 older open items the same way (`results-older.json`): 7 were fixed or not faults and the rest have their cause and class. Every open item then got a code-level mechanism, a kind of work and a size (`work-tags.json`).

Every fix commit is in the code the copies were built from (`a5a8238f3`, Mama's `eb734244a`), so no gap comes from a fix that had not landed.

## Grouped by root cause

[groups-by-cause.md](groups-by-cause.md) puts the 256 open items in 179 groups: two items share a group only when one code change fixes both, checked in the function both name. 41 groups hold two or more items (118 items); 138 are single causes. Sized as one change per group (S an hour, M half a day, L more; weights 1, 4 and 10), the work is 458 units against 679 if each item were fixed alone.

| Work | Groups | Items |
|---|---|---|
| extend (an existing fix is right but does not reach these cases) | 77 | 115 |
| correct (an existing fix is wrong) | 35 | 43 |
| new-fix (a new reader, setting, locator or mechanism) | 60 | 84 |
| data (no code: rerun a step, fix test data) | 5 | 9 |
| decision (Bean chooses) | 2 | 5 |

By size: S 92 groups (129 items), M 84 (120), L 3 (7).

The groups that clear most for least: Mama's checkout reader (`lib/site-build-checkout-content.mjs::checkoutDraft` matches the root by tag; 8 items, S), buy-box part looks dropped by `lib/fill-part-look.mjs::modeWrites` (6, S), the buy-box hover switches' presence reading (3, S), the basket's own words (3, S), a tile's text look written on its root (3, S), the breadcrumb's current crumb (3, S), the draft's shop links (3, S), clone test data (3, data), the merged header's tablet and phone burger values (R015: MM-007, EC-010; S) and a hover colour refused as reach-only (2, S). Cross-client causes include the basket drawer the header build never reads (7 items, Mama's and Eye Care), missing part finders (6), account settings never written (5) and the selected copy read as every sibling's rest look (Indus; EC-272 and IN-079 are the same fault in other functions).

**Proposed first wave** (five builders on separate files, 102 items): commerce reader (33), hover and state holds (20), skeleton readers (17), account block and part finders (17), forms, tiles and the hero fold (15); the groups each owns are in groups-by-cause.md. Alongside them the main session takes the no-code groups (9 items: rerun the menu build and the Site Info step, clone test data). Unproven groups carry the check that settles them, to run before anyone builds.

**For Bean to decide:** G36, how far to bend WooCommerce's checkout to the draft (EC-202 local pickup and the address block, MM-214 wallet buttons and the label, delivery line and Keep shopping link, MM-220 the postcode finder and the arrival line, MM-221 the card form, its broken card icon and second payment option); and EC-282, the order-number prefix.

## Still open outside the groups

- **Live tests (open cards):** R015, Mama's burger 116px right of the draft at 768 and 30px at 375 (group G01). R067, Indus's Our Story timeline card radius 0 against 24px at 375 and 768. R150, Eye Care's lens-flow Back border 2px against 1px.
- **Cannot be read yet:** Mama's signed-in account pages (MM-229, MM-230), because the test shopper's password in `seed-mm.args.json` is refused on 8141. The ledger run never opens the basket drawer (MM-174, 197, 215, 216).
- **Settled from the draft's code:** the draft's only brown hover is its global `a:hover{color:var(--accInk,#6F6152)}`, and it reaches links only. The checkout "Sign in" (EC-279) and "Forgotten your password?" (EC-287) are `<button>` elements with no `style-hover`, so they are not faults. EC-272 is real but was misdescribed: the draft's delivery card hover is `border-color:#141414` only, and an unselected card rests at `#E6E1DA` (the `#F3F0EB` fill is the selected state); the clone writes `sgsOptionBorderColourHover: ink`, but every option rests at rgb(20,20,20), so the route took the selected card's border as every option's rest border.
- **Test fixture:** `tests/skeleton-commerce-checkout-entry.test.mjs` pairs a saved Eye Care inventory with the checkout's local `facts.json`, so it fails wherever Eye Care's intake was retaken (plan item 22 (e)).
