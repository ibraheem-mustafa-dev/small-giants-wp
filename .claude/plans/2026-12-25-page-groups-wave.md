---
doc_type: plan
status: active
created: 2026-12-25
---

# The other eight page groups: one wave of fixes by root cause

## Where it stands

- **2026-12-25, second opinion running (Bean asked for `/second-opinion` on this list).** 48 of 170 points cured (MM-205 is not, so 47), 121 open. Nothing is built or deployed.
- **The list below is NOT ready to build.** Trials showed it fully covers only 57 open points, partly covers 36 and misses 26, and that several fixes are wrong. It is being rewritten with one line per point.
- **Next step:** read the last checks, rewrite this plan from the second-round files, then show Bean the corrected list. The build waits for Bean's yes to that list.

## Second opinion: what changed (evidence in `A:/sgs-tmp/so2/`)

Files: first round `read|match|shop|settings|goal/report.json`, `goal/coverage.json` (point to cause); second round, the source for the rewrite, `round2/{MM,EC,IN,SHOP,READ}.json`. A checker's corrections win over those files:

- **Reading (1):** never stop timers (hides 27 Eye Care elements). Hold finite animations at their end before the collection and again after its SVG fetch; wait for `document.fonts.ready` with a ceiling; never write a looping animation's value. (2) Closed answers: carry text styles only, or padding doubles and a page-load fade appears. (5) `minmax(x, Nfr)` reads as `Nfr` too. (6 and 29) hover minus rest, computed after the transition ends; the state filter changes as well; IN-046 needs a third change. (31) add `transform` to `apply-family-tiles.mjs::SELECTED`. (32) labels agree only with checkbox, radio, consent and floating labels left out.
- **Buttons (9):** the lookup fix cures nothing and adds four wrong matches. Write the draft's lift to `submitLiftHover`, `nextLiftHover`, `prevLiftHover` (needs its CSS property and a transform to translate mapping); Contact's 1.04 scale goes to the button's motion hover.
- **Dead Custom CSS (22):** 129 of 204 rules would start to match and some paint wrongly (Mama's product icons, Indus terms list and catalogue phone icon): judge each against the draft.
- **Records (26):** `vocab.py::subject_part` must also exclude parentheses; 1,199 entries without values become 5. (21) the fixtures lack a timeline "side" layout. One regeneration and reseed for 21, 23 and 26.
- **Pay press (35, EC-281):** WooCommerce's own behaviour. Never replay a press (a trial sent an order after delivery switched to Collect): show a message to press Pay again.
- **Order picture (33):** add the block class once to each selector in `order-items/render.php`; do not delete the `str_replace`. **"20 Strawberry" (34):** drop the number when the pack size comes from a variation. **Filled address fields:** floating labels only, and finished Eye Care's saved 18px/6px must stay.
- **Settings that already exist, no new one:** price slider (`sgsShopSliderLook: thin`; `data/shop-options.json` says not to write it), tablet summary placement (`part-look-modes.json` samples 375 only), brand tile padding (`tilePadding`), review spacing (`gap` is mapped to the wrong element). `pickerGroupGap` paints the wrong element.
- **Indus:** IN-017 has a 2px double line under Sunday (drop the wrapper border, add the 1px pitch); IN-027/190/199 need a whole-row alignment setting; IN-198 falls back to 0 per unset side; IN-079 uses `fill-icon.mjs::lucideNearest(svg, 1, undefined, 2)`; IN-153: only the first box of a group writes and clears the message; IN-215: every form keeps an error after the field is corrected (re-check on input, all radios of a name).
- **Eye Care:** extra-write-review-hover is no fault; EC-264 drops labelled drawings (`skeleton-model.mjs::isPart`) and its labels lose `position: absolute`; EC-107 is the route never reading the photo's zoom, plus the card link covering it; EC-298 forwards `pillTextColour` and `pillTextColourHover`.
- **Two checks to build before the reclone:** a short list of missing, extra, unreadable and wrong-font words (extend `parity/lib/glyph-contrast.mjs` to text), and on hover record everything that moves.

Reports, one per checker: `A:/sgs-tmp/reg24/<name>.json` (brief `BRIEF.md`, lists `lists/`, printer `show.py <name> <width>`). 

## Bean's rulings for this wave

"if we have the full list of issues for a group, we should be able to clear all of them in one wave plus fix a few issues from other groups indirectly through them sharing a root cause"; fixes are universal, never spot fixes; new settings go through the shared helpers; causes and fixes are shown once before building; nothing is deployed.

## Causes and fixes, checked by a second reader

Each cause was measured by one checker and attacked by another; corrections are folded in. "Trial" says where the fix was tried; everything else is not tried and gets the four-case trial before its build. Per-point detail: `A:/sgs-tmp/reg24/<report>.json` with `verified-*.md` and `trace-*.json`.

### A. Reading the draft

1. **Read while something moves.** Indus's six testimonial cards are saved at opacity 0 from 1024px up, because Fill read them mid-fade. Fix: stop the draft's timers and finish its animations before a read, and never write a value that two reads at one width disagree on. First to build.
2. **Only the state on screen at load is read.** Form steps 2 onwards (IN-184, back button), a sent form (IN-214), an accordion's answer and turning icon (EC-125, EC-143, MM-066, Indus FAQs), a product photo's hover when the first product has none (EC-107, 108), the picked or resting state of a choice that is not marked for assistive technology (IN-118, MM-095, gifts pill). Fix: extend `lib/fill-open-inner.mjs` and set the draft's state through `lib/intake-state.mjs::logicState`; read `:checked` as chosen.
3. **A value taken from an element that is not the part's.** An only child past the parent's own words (`scripts/parity/lib/paint.mjs::paintElement`: MM-075, MM-046), a card price font, a sticker's width (`lib/solve-carrier.mjs::outerTextWidths`), the star's trailing space read as no gap.
4. **Underline** read from an ancestor that cannot pass it on (MM-080), on the trail and not its links (MM-151), or skipped because "none" counts as a default (EC-274: `keepInitial` in `data/part-locators.json`).
5. **Two ways of writing a layout are not understood:** `minmax(0px, 1fr) 400px` must be split around its brackets (`fill-part-look-page.mjs::trackWidth`; and `summary.php::sgs_commerce_look_layout_css` shrinks the form column only when a gap is set: EC-273, 276, 193), and a width function such as `bpOf()` (`template-piece-related.mjs::holdsAt`: MM-164).
6. **A hover handed down by the parent row** (`lib/fill-state-inherited.mjs` reads movement only: extend it to colour and write through `lib/hover-driver.mjs`: IN-218).
7. **The timeline's scroll wrapper states values nothing reads:** pin length, tail, travel end, content width and gutter (`pinnedTimelineOf`, from the draft's own formula), the 218px gap (`lib/fill-spacing.mjs::carriedGaps`), 12px of row spacing (IN-188).
8. **A dynamic article list's own choices are never read:** link words, date format, card border, tag, filter chips, number shown (IN-129, 135, 136, 230).

### B. Matching draft elements to block parts

9. **Buttons are looked up by the wrong key** (`lib/fill-motion.mjs::partForSlot` uses the selector, the calibration is keyed by target name, and the modifier is not stripped): IN-159, 211, 217, MM-208. Trial: run on the saved record, finds Previous, Next and Submit.
10. **An element a block draws itself loses its pointer to the draft:** progress bar and notice (IN-162), WhatsApp card lines (EC-112, 120), shop filters (EC-250, 303), gift step (MM-193, 225). The form counter's two settings carry no property and need their own read (IN-149).
11. **One draft line or box saved twice:** `lib/fill-item-lines.mjs::lineHeld` compares part names exactly (IN-027, 190, 199, MM-032, 034, Delivery, the aside lists); the order summary's list and card (MM-187, 148); the sidebar padding (EC-280); two settings claiming one border (EC-301).
12. **A wrapper the block replaces takes its layout with it:** promise strip band (MM-044, 170), form gaps of 12, 18 and 36px (IN-165), a tab's grid (EC-263), the contact picture's tilt.
13. **A setting that exists is not used:** `padding` on `sgs/media` has no property in the database (MM-049); per-field tile hover border (IN-118); the brand strip's `edgeFade` (IN-062); the hover movement of 0 that cancels the button's lift (ALL-003, EC-305; trial: browser); `accordionStyle: flush` (EC-143, Indus FAQs); Mama's 3px submit lift; `closeIcon`/`openIcon`; the hint text of the upload field (EC-LF-11).
14. **Sticky and ordinary twins of one setting:** the draft's 24px went to the sticky one, which does nothing here (IN-166, the action rows).
15. **A skeleton reads a variant's settings without the variant** (`calSettings(block)` never passes the node: EC-073), and cannot see the hero's overlay until it is set.
16. **A draft link of `#`** is left dead; match the handler and its arguments (EC-223, privacy and terms links).

### C. Values lost to a default or a second writer

17. **One device's setting switches the layout everywhere:** a phone-only tile height turns the gallery's tile mode on at every width (`gallery/render-tile.php::sgs_gallery_tile_mode`; Mama's Instagram photos), and the picture's "match its space" (MM-046). Fix: per device. Trial: browser, 195 by 194px.
18. **A stated height written twice,** as Custom CSS and again as padding (`fill-part-look.mjs::heightPadded`: MM-154), and the pack tile's padding rule reaching every pill (MM-156; trial: browser, 46px).
19. **The testimonial layout is chosen only for items Fill makes itself** (`lib/fill-list-content.mjs`: MM-178, 061, 161).
20. **A narrower width equal to the block's default is not written though a wider value now reaches it** (timeline card photo inset).
21. **A look all copies share is written on the first copy only** (timeline photos on cards 2 to 5): check why calibration never saw `entryWidth` paint the entry's grid before adding a rule.
22. **Custom CSS written as `& .sgs-<block>` never matches where the block is its own root** (IN-182, Delivery): search every saved page.
23. **Fill refuses two border colours though the block takes one per side** (IN-126).

### D. The shop's own options and words

24. **The clone never sets the shop options a checkout draft implies** (extend `lib/site-build-shop-options.mjs`): collection as its own choice, the mobile field (`sgs_checkout_mobile_field`, MM-218), hidden phone and flat lines, delivery and collection words (EC-193, 269, 271, MM-143). The billing town field needs its token in the draft export.
25. **Only one words setting per block follows the product** (EC-262). **The shop page's title** is known in `page-map.json` and not applied.

### E. Block faults and settings that really are missing

- **Faults, fixed everywhere:** a pinned full-width block shrinks to its column (`fx-horizontal-panel.js::pin` and `fx-pin-scrub.js`: IN-098, 176); `gridTemplateColumns` on `sgs/post-grid` paints the wrapper, not the grid (IN-137; trial: browser; list saved values first); footer address lines ignored (`site_info_intake.py::_value_for`: IN, EC-283); filled address fields overlap their label (`sgsFieldInputPadding`: EC-202); the button row loses its margin when the summary note moves (EC-277); the first press on Pay lost (EC-281); the chosen tile's look beaten by the resting rule (MM-219); pill looks forwarded in one layout only (EC-298, 117); 32px push on tablet photos (EC-265); segmented filter row's colour (EC-249); step title split (MM-140); subscribe form keeps its page (exclude WordPress's own query names).
- **New settings, through the shared helpers, off or unchanged by default:** group heading colour in forms (IN-210); coupon field ground (MM-142); order picture padding (MM-187); delivery options' border removal (MM-220); summary note as a child of the order summary (MM-199); label row spacing in the buy box (EC-114); price slider look (EC-250); testimonial mark placement (MM-061); one dot per page on the slider; number suffix on numbered lists (IN-182); quote top margin and organisation type (IN-213); summary placement on tablets (MM-192, extra-B); brand strip width (IN-062); four-sided brand tile padding (EC-267); business address bar (EC-254); review summary spacing (EC-257); columns at 480px and below (EC-261).

### Not faults

Eye Care's checkout keeps pennies (Spec 27 FR-30-19B); order summary spacing has settings; "Subscribe & save" is a post-launch build (Spec 27, open question 2); `dateMargin` and the timeline's own padding exist (IN-198).

### F. Causes traced last (`A:/sgs-tmp/reg24/trace-indus.json`, `trace-shop.json`), with the second reader's corrections

26. **A setting's record misses its part when the class is not an `sgs-` one** (`plugins/sgs-blocks/scripts/setting-record/check.py` renames the entries of every block but the pairs only under `is_host`): the quote mark (IN-126) and about 1,194 other entries. Fix: one condition for both, regenerate, reseed. Border colours are never test-valued per side, so Fill refuses two: value them as a box.
27. **`block_attributes` lacks what `setting_placements` measured:** the consent inset (`boxMargin`) and the chosen form tile (MM-095). Fix: the `block.json` attrMap entries, `css_state: current` through the overrides, and a gate; never a wider lookup, which would admit 611 wrong settings.
28. **Below 1024px the timeline root takes the outlined year's type** (`lib/fill-read-alternates.mjs::alternateJobs` lacks the `hasPartBelow` clause of `lib/fill-read.mjs::jobsFor`: IN-098). One shared predicate.
29. **A hover variable is followed for movement only** (`lib/fill-state-inherited.mjs`: IN-046, IN-218), and the arrow's hover colour is pinned by its resting one: write it only where the draft's hovered arrow really changes. `sgs/button` has `iconBackgroundHover`; the icon's border colour is the missing setting.
30. **The opening-hours pill is not in the origin map** (`lib/fill-skeleton.mjs::originMap`), and "open" is read on the real clock. Keep slot-only entries separate, for `openStatus` alone (`pairs.mjs::identityPass` would pair them to the root), and take an open and a closed time from the draft's own hours.
31. **The chosen gift tile:** a translation is not handed to the state's offset settings, a border that follows the fill is never written, and the default pick is not written (gifts pills). Compare stated movement exactly (`tolerance.mjs::exactPaint`).
32. **The form label's look is removed with its span** in the skeleton (`skeleton-rules.mjs` formControl): record it as absorbed by the form. Pairing not tried.
33. **`order-items/render.php` rewrites its picture rule into one that matches nothing** (MM-148): the emitter already doubles the class, so delete the `str_replace` and correct `OrderItemsRenderTest`. Baseline and label weight with it.
34. **"20 Strawberry"** (`sgs_picks_check`, MM-212): drop the number for a single pick only where the item's name already gives the pack size. Reverses wording two tests assert, live shop included.
35. **The first press on Pay is lost** while WooCommerce recalculates delivery (EC-281). Replay the press when the button returns only if the total is unchanged, the release was over the same spot and nothing cancelled it; detect it by position.
36. **Eye Care's product page:** `iconBoxSize` measured without its ring (circles), the phone-only bar never read (sticky bar), a fixed 12px group gap and phone gap tiers printed inside the desktop query (move only tablet and mobile out). Mama's: a switch for the price line under the pack sizes, one price-line gap setting on the product card, the chip count gap.

Not proved: the yellow hover border on Mama's form tiles (MM-095); trace it first in the build. "Pick flavours" (MM-162) is Bean's decision of 17 November.

### Changes other sites will see (check with render-scope before each deploy)

Mama's live shop: order picture size and total row, "20 Strawberry", phone gap in the buy box, the Pay press, the theme's coupon field width. Any site: `sgs/post-grid` columns saved but dead until now, pinned full-width blocks, filled address fields, footer address lines.

### Order

Narrow-card spacing (20) before the timeline's phone layout; timeline inset with row spacing (7); 17 before any gallery value; the database rows (13) before a reclone.

## Decided without asking

"Pick flavours" stays (Bean, 17 November); the colour stays in Eye Care's order line; "Use same address for billing" stays; no postcode lookup (a paid service); Eye Care's zero-review strip stays off while reviews are off.
