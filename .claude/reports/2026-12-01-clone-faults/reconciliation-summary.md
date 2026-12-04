# Your three registers, reconciled (3 December 2026)

All 431 of your items, plus 22 lens-flow differences, were measured on the clones and traced to where the pipeline first goes wrong. 428 have a root cause, every one now proven, and they fall into 23 causes: the first 8 explain 303. Nothing is fixed yet. Each cause now has a written design (what produces it, the solution, why it is the widest fix, and the check that stops it returning) in `designs.md` beside this file. Every item, its measurement and its proof is in `reconciliation.md` beside this file.

## (a) Your items by cause

| # | What goes wrong | Items (Mama's / Eye Care / Indus) | Fix | Size |
|---|---|---|---|---|
| 1 | **Shop looks** are worked out, then thrown away or never read: basket, checkout, account, cart drawer, product card, buy box | 67 (9 / 58 / 0) | Keep the looks for shop blocks and make the shop-look step part of every clone run | large ✱ |
| 2 | **Inner parts not matched**: a block's inner pieces (drawer body, timeline line, steps, slider arrows, carets, icons) are never paired with the draft's, so their styling is dropped | 64 (12 / 19 / 33) | Pair every part a block has, automatically; a part with no pairing fails loudly | large ✱ |
| 3 | **Wrong block chosen** or a piece absorbed or cut (hero on a plain two-column page, steps as an icon list, text over 120 characters cut) | 40 (10 / 18 / 12) | One rule fix each, about 30 small rules | medium |
| 4 | **The setting list is wrong** about which setting paints which element, so values are refused (cart hover, burger shape, padding sides) | 36 (17 / 9 / 10) | Correct the list and add a check that catches these errors | medium ✱ |
| 5 | **Block or theme code** needs a change: a missing setting or a hard-coded style | 33 (12 / 11 / 10) | One small block change each; extensions off by default | medium ✱ |
| 6 | **Layout values with no home** are dropped (fit-to-content widths, column splits, fixed heights) | 24 (10 / 7 / 7) | Fix each read | medium |
| 7 | **Vertical spacing vanishes** under headings, labels and rows | 22 (11 / 4 / 7) | Restore the fix lost in the 2 November rewind | medium ✱ |
| 8 | **Leftover CSS on the wrong box** (Mama's cart drawer as a thin strip, Eye Care's white-on-white bag) | 16 (6 / 3 / 7) | Write it on the part it came from and test it matches | medium ✱ |
| 9–22 | Fourteen smaller causes: Eye Care mega menus 13, defaults left on 8, hover and picked states 10, movement 9, text centred 9, per-width values 8, shop filter 8, Indus mega menus 8, tilts 6, dead links and empty pop-ups 6, FAQ open look 5, address and hours 4, Indus page squash 2, site data 10 | 105 | Small each | small |
| 23 | **Lens flow** (your 3 December addition) | 20 | Write prices, pictures and tags as a pipeline step | medium ✱ |

✱ changes a shared mechanism, so it needs your sign-off. The designs are in `designs.md`, numbered as in this table.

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

12 items did not reproduce (the clone measures the same as the draft): MM-009, MM-050, EC-067, EC-084, EC-088, EC-156, EC-158, EC-160, EC-212, IN-010, IN-028, IN-083. Each comes back to you with its pictures. 7 are lead-in lines, match the draft, or are a false positive you withdrew (EC-069). 20 ledger entries are proposed in section 7.

## Your answers of 3 December, applied

- **Phone number (IN-121):** it is Eye Care's header. Measured and proven: between 1160 and 1279 wide the clone's phone button gets 113px where the draft keeps 126px, so the number is cut short. It shares one cause with the narrow bag at 375 (EC-010), in Design 5.
- **Indus footer description at tablet (IN-033) and Mama's footer link hover (MM-034):** the clone follows the draft; rulings made while hand-building a finished site do not bind the pipeline. IN-033 is now a fault (Design 13). On MM-034 the draft has no sweep, so that part is not a fault; the white hover text and the missing underline thickness and gap are real (Design 10).
- **Eye Care "cards are taller" (EC-069):** recorded as a false positive on your word (two screens at different resolutions). The measurement agrees: the clone's cards are shorter, not taller. The real differences on those cards stay under EC-072 (saving badge and crossed-out price), EC-070 (fonts) and the not-raised list (no star rating row).

## Checked again on 3 December, after your questions

- **A second check of every design's rewritten parts** found real problems in most of them; each correction is stated under its design in `designs.md`.
- **An audit of every new setting the designs proposed:** of 63, 25 already exist, 15 are not settings at all, 12 are done another way on the finished site, and 11 are truly missing. Each of those 12 then got a rule that reaches it from the draft alone (your ruling: the finished sites are reference data for the pipeline's logic, not something to copy): 8 need no new setting and 4 are settings after all, so 15 new settings are listed by name in `designs.md` for your approval. The count was 17 until each was compared with how the finished sites build that piece today: the footer heading above a link list goes back to being its own block (the fold of 22 November caused MM-031 and EC-034) and the Indus side panels link through their button, both approved by you on 3 December. The Indus heritage row stays a timeline on your word, and the timeline gains the hover switch the steps block already has. Of the 15, your finished sites already need or sidestep 5, were built without 8, and 2 wait on another fix.
- **Your idea of comparing with the finished sites** settled 9 unproven items and named the missing settings for 9 more, leaving 19 unproven.
- **The Mama's clone's basket and checkout were not built from blank (found 3 December).** Those two pages still hold the finished site's hand-written styling with the clone's settings on top, because the pipeline's shop steps add to what is already on a page. The rule that hides the dashed line above Total (MM-141) is the finished site's own, not the pipeline's, so it moves from "leftover CSS" to "site data". Your 17 Mama's basket and checkout items are measured again on the from-blank reclone before any is fixed, and the run now resets those pages and stops on anything it did not write (Design 0, step 9). Eye Care and Indus hold nothing carried over.
- **The browser read you asked for on those 19:** 18 now have a proven cause and one does not reproduce (MM-009: the account icon clicks at every width; it lands on a signed-out page that needs a second click, where the draft opens sign-in directly). No item is left unproven. Design 5's header fix was measured in the live page and works. Two finds matter beyond the clones: the finished Mama's site has the same basket badge and missing dashed line faults (MM-137, MM-141), and three fixes sit in block code that every site uses (the form's column, the credit line's paint, the slider coping with a zero transition). The table is in `designs.md` under "The 19 unproven items, measured in a browser".
- **Gift card price wording:** you approved "from £10" for the Baby Shower gift card.

## Your answers of 4 December, applied

- **MM-009 (account icon not clickable):** you moved it to the Eye Care register (main header strip, point 10). It reproduces there: Eye Care's clone draws the account icon as a picture with no link. The draft opens sign-in through a script call, so this is most likely Design 18 (script links the clone cannot look up), the same fault that empties the mega-menu links; Design 18's fix is checked against it.
- **MM-017 (drawer menu badges):** left until the drawer's extra layer is fixed (the top strip with the close button cloned as content inside the drawer: EC-014, IN-009, MM-014, under cause 11), then read again; most of its differences are expected to go with that fix.
- **MM-081 (gift step numbers):** your description (step 1's background wraps the number instead of making a circle; steps 2 and 3 are the right size with the number off centre) matches the diagnosis already recorded: step 1 became a different block than steps 2 and 3, and neither centres its number. It is in Design 3, which needs no sign-off.
- **MM-140 is a different item from the step numbers:** it is Mama's checkout, where each section's number and heading ("1 Your details") should sit cut into the box's top border line, as a label on the line; the clone puts them inside the box. It needs a small Checkout look setting (Design 5), still to be approved with Design 5.

## What I need from you

Read `designs.md` and reply with the design numbers you approve, and for any you send back, what to change. "Approve all" works. Your calls are listed at its top, each with a recommendation. Nothing is built before your answer.
