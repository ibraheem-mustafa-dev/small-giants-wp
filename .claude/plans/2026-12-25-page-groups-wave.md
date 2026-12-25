---
doc_type: plan
status: active
created: 2026-12-25
---

# The other eight page groups: one wave of fixes by root cause

## Where it stands

- **2026-12-25, 10:40.** The three sites were recloned this morning and all 170 open register points are hand-checked against the fresh clones: 48 are cured, 121 still differ or changed, 1 cannot be checked (MM-221, the payment provider's own fields). Nothing is built or deployed.
- **Next step:** four independent checkers are trying to break each cause (brief `A:/sgs-tmp/reg24/VERIFY.md`); correct the causes with their results, then show Bean one list of causes and fixes. The build waits for Bean's yes.
- **Needed from Bean:** nothing yet; the choices to put with the list are under "For Bean".

Reports, one per checker: `A:/sgs-tmp/reg24/<name>.json` (brief `BRIEF.md`, lists `lists/`, printer `show.py <name> <width>`). Every cause below is a checker's finding until "Proved by hand" names it.

## Bean's rulings for this wave

"if we have the full list of issues for a group, we should be able to clear all of them in one wave plus fix a few issues from other groups indirectly through them sharing a root cause"; fixes are universal, never spot fixes; new settings go through the shared helpers; causes and fixes are shown once before building; nothing is deployed.

## Causes found

### Reading the draft

1. **Read while something moves.** All four Indus testimonials are invisible at 1024px and wider: Fill read the card as it faded in and `lib/fill-residual-css.mjs` saved `opacity:0`. Fix: stop the draft's timers and finish its animations before a read, and never write a value that differs between two reads at one width. **First to fix.**
2. **Only the state on screen at load is read.** Steps 2 to 5 of Indus's Apply form (IN-184, the blank Back button), the first FAQ item read open as its resting look, the opening-hours pill's other state, an accordion's answer and turning icon (EC-125, MM-066), a product photo's hover because the first product has no photo (EC-107, EC-108), a form's sent view (IN-214). Fix: the reader opens each state before reading.
3. **A small child's colour read as its parent's.** `scripts/parity/lib/paint.mjs::paintElement` steps down to an only child even past the parent's own words, so an arrow circle becomes a solid bar with invisible words (MM-075, MM-046). Fix: stop at an element with its own text.
4. **Underline read from an ancestor that cannot pass it on** (MM-080), or saved on the whole trail and not its links (MM-151).
5. **Two ways of writing a layout are not understood:** `minmax(0,1fr) 400px` (`fill-part-look-page.mjs::trackWidth`: EC-273, EC-276, EC-193) and a width function such as `bpOf()` (`template-piece-related.mjs::holdsAt`: MM-164).
6. **A hover the parent row hands down by a variable** is missed (IN-218 gold on gold; the back-to-top circle IN-046).

### Matching draft elements to block parts

7. **An element a block draws itself loses its pointer to the draft**, so its look is never read: form counter, group heading and progress bar (IN-149, 162, 210), the WhatsApp card's second line and note icon (EC-112, 120, LF-03), the shop filters (EC-250, 303), the gift step (MM-193, 225).
8. **One draft element read as two parts**, so its look is painted twice: link lists (MM-032, 034, IN-017, 027, 190, 199), the order summary's list and card (MM-187, 148), the sidebar padding (EC-280), the FAQ icon's second ring (MM-066), the search box (EC-089), the note's logo (MM-078).
9. **A wrapper the block replaces takes its layout or movement with it:** the promise strip's band (MM-044, 170), a form's field gaps (IN-165), a tab's grid (EC-263), entrances (EC-259), the contact picture's tilt, the form's button row (IN-166).
10. **A form button matched by position, not by its role:** hover lift lost (IN-159, 211, 217).

### Values lost to a default

11. **A browser default beats what the draft states:** gallery shape `auto` (Mama's Instagram photos), button height (MM-194), a link's underline `none` skipped (EC-274).
12. **A block's own look in a state is never overridden** where the draft keeps its resting look (MM-095, the gifts pill, EC-278, IN-215, MM-219's zero shadow over the chosen tile).
13. **The testimonial layout is chosen only for items Fill makes itself** (`lib/fill-list-content.mjs`: MM-178, 061, 161). Card headline and date are saved but not shown.
14. **One device's setting switches the layout at every width** (the gallery's tile mode, media "match its space": MM-046).
15. **A stated height turned into padding as if the control held one line** (`fill-part-look.mjs::heightPadded`: MM-154), and the pack tile's padding rule reaching every pill (MM-156).

### The shop's own options and words

16. **The clone never sets the shop options a checkout draft implies** (`lib/site-build-checkout-content.mjs`): collection as its own choice, the mobile field, hidden phone and flat lines, delivery and collection words, each delivery option's second line (EC-193, 202, 269, 271, MM-143).
17. **Only one words setting per block follows the product** (EC-262): lists and mixed sentences show the first product's words on every product.

### Moving timeline, article lists and other finds of the last two reports

18. **A pinned full-width block shrinks to its column** (`fx-horizontal-panel.js::pin`: IN-098, IN-176): the pin freezes the width after the negative margins are zeroed. Fix: hold the laid-out width before pinning.
19. **The draft's tall scroll wrapper is unwrapped and nothing reads what it stated:** pin length, tail and where the travel ends stay empty, and its centring turns into a 218px gap under the heading (`lib/fill-spacing.mjs::carriedGaps`). The inset is written as padding instead of the block's content width and gutter pair.
20. **A look all copies share is written on the first copy only** (`lib/fill-width-ladder.mjs` calls `copyClassSlot` without the part's paint: photos on cards 2 to 5).
21. **A box side equal to the block's default is not written at a narrower width though a wider value now reaches it** (timeline card photo inset at phone and tablet).
22. **A root rule carries a part's look** (the outlined year's font on the timeline root makes every description bold).
23. **A dynamic article list's own choices are never read:** link words, date format, card border, tag, filter chips, number shown (IN-129, 135, 136, 230); and `gridTemplateColumns` on `sgs/post-grid` paints the outer wrapper, not the grid (IN-137).
24. **Custom CSS written as `& .sgs-<block>` never matches where the block is its own root** (IN-182, Delivery list): search every saved page for it.
25. **One line drawn by two owners** (the list's separator setting and a Custom CSS border: Delivery; two settings claiming one border: EC-301).
26. **The skeleton reads a variant's settings without the variant** (EC-073 picture tiles), and an overlay part it cannot see until it is set (Eye Care's hero has no visible fade).
27. **A draft link of `#` is left as an empty or dead control** (EC-223).
28. **A picture's hover scale is folded into its tile** (`apply-chrome-cards.mjs::itemCardHover`), and review stars and initials are matched as pictures (EC-257).
29. **The site button's lift has no off switch on some blocks** (ALL-003, EC-305).

### Block faults and missing settings

Buy box line spacing (EC-114), pill looks only passed on in one layout (EC-298, 117), size columns (EC-261), tablet photo 32px low (EC-265); brand strip width (IN-062); carousel's active dot overlapping (IN-079, Mama's home); timeline spacing (IN-198); separator size (MM-029); quote margin (IN-213); floating label start (IN-209); coupon and gift card Apply width and shadow (MM-142, 188); two order summaries on a tablet (extra-B); note after the summary (EC-277); first press on Pay lost after typing an address (EC-281); step title patch (MM-140); pay button gap (MM-200); footer address lines (`site_info_intake.py`); the rest in the reports.

## Proved by hand

Read in the code or the saved records: 1 (`opacity: 0` four times in the saved home page; `fill-read.mjs` stops no timer), 3, 5, 11 (`INITIAL`), 13, 14, 15, the per-layout pill looks, and the footer address lines (`site_info_intake.py::_value_for` ignores `row.lines`). The fixes have not been tried on four cases except where a report's `tried` says so.

## For Bean

Recommended answers in brackets: "Pick flavours" on boxes that need a flavour (keep); the colour in Eye Care's order line (keep); "Use same address for billing" (keep); postcode lookup, a paid service (leave out); Eye Care's zero-review strip; the brand strip's hover shadow, which the draft clips (IN-062). "Subscribe & save" is already decided as a post-launch build (Spec 27, open question 2) and is no fault.
