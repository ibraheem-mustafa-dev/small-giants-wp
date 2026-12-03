# Your three registers, reconciled (3 December 2026)

All 431 of your items, plus 22 lens-flow differences, were measured on the clones and traced to where the pipeline first goes wrong. 428 have a root cause, and they fall into 23 causes: the first 8 explain 303. Nothing is fixed yet. Every item, its measurement and its proof is in `reconciliation.md` beside this file.

## (a) Your items by cause

| # | What goes wrong | Items (Mama's / Eye Care / Indus) | Fix | Size |
|---|---|---|---|---|
| 1 | **Shop looks** are worked out, then thrown away or never read: basket, checkout, account, cart drawer, product card, buy box | 67 (9 / 58 / 0) | Keep the looks for shop blocks and make the shop-look step part of every clone run | large ✱ |
| 2 | **Inner parts not matched**: a block's inner pieces (drawer body, timeline line, steps, slider arrows, carets, icons) are never paired with the draft's, so their styling is dropped | 64 (12 / 19 / 33) | Pair every part a block has, automatically; a part with no pairing fails loudly | large ✱ |
| 3 | **Wrong block chosen** or a piece absorbed or cut (hero on a plain two-column page, steps as an icon list, text over 120 characters cut) | 40 (10 / 18 / 12) | One rule fix each, about 30 small rules | medium |
| 4 | **The setting list is wrong** about which setting paints which element, so values are refused (cart hover, burger shape, padding sides) | 35 (16 / 9 / 10) | Correct the list and add a check that catches these errors | medium ✱ |
| 5 | **Block or theme code** needs a change: a missing setting or a hard-coded style | 35 (15 / 11 / 9) | One small block change each; extensions off by default | medium ✱ |
| 6 | **Layout values with no home** are dropped (fit-to-content widths, column splits, fixed heights) | 24 (10 / 7 / 7) | Fix each read | medium |
| 7 | **Vertical spacing vanishes** under headings, labels and rows | 22 (11 / 4 / 7) | Restore the fix lost in the 2 November rewind | medium ✱ |
| 8 | **Leftover CSS on the wrong box** (Mama's cart drawer as a thin strip, Eye Care's white-on-white bag) | 16 (6 / 3 / 7) | Write it on the part it came from and test it matches | medium ✱ |
| 9–22 | Fourteen smaller causes: Eye Care mega menus 13, defaults left on 9, hover and picked states 10, movement 9, text centred 8, per-width values 8, shop filter 8, Indus mega menus 7, tilts 6, dead links and empty pop-ups 6, FAQ open look 5, address and hours 4, Indus page squash 2, site data 9 | 104 | Small each | small |
| 23 | **Lens flow** (your 3 December addition) | 21 | Write prices, pictures and tags as a pipeline step | medium ✱ |

✱ changes a shared mechanism, so it needs your sign-off. I will bring each one back as a concrete design before building it.

**Worked before, then broke:** spacing (7) and script links were fixed on 29 October and lost in the 2 November rewind; the Indus burger was right on 25 October; the Eye Care product grid broke on 25 November; the shop filter breakpoint was a run-order slip on 1 December. Detail in section 3 of the report.

## (b) What you did not raise

- **Mama's clone cannot add anything to the basket** (no flavour picker shows).
- **The lens flow charges nothing for lenses**: the total stays at £139 whatever is picked.
- Pop-ups can open empty (Eye Care's size guide); the WhatsApp button pre-fills the chat with its own link.
- About 30 smaller ones in section 6 of the report.

## (c) Points of interest

- The 1 December reclones skipped the automatic draft-against-clone comparison, so nothing checked whether a fixed fault had returned. I propose it runs on every reclone, with each fault you confirm fixed kept as a permanent check.
- Of the 193 rewound commits still missing, about 70 match a cause above (section 8). Each fix will start from them.

## (d) False alarms and acceptable custom CSS

12 items did not reproduce (the clone measures the same as the draft): MM-050, EC-067, EC-084, EC-088, EC-156, EC-158, EC-160, EC-212, IN-010, IN-028, IN-083, IN-121. Each comes back to you with its pictures. 5 are lead-in lines or match the draft. 20 ledger entries are proposed in section 7.

## What I need from you

1. **Approve the designs:** say "approve all", or name the numbers you want changed.
2. **Phone number item:** it measures identical on Indus; the clipped number is on Eye Care between 1160 and 1279 wide. Treat it as Eye Care?
3. **Indus footer description at tablet (IN-033):** the draft is left-aligned, your earlier ruling says centred. Which?
4. **Mama's footer link hover (MM-034):** the draft draws a plain underline, not a sweep. Follow the draft (my recommendation)?
5. **Eye Care "cards are taller" (EC-069):** the clone's cards measure 30px shorter than the draft's. Which side looked taller to you?
