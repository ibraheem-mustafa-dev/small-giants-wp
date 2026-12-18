# Register regrouped by cause, 18 December 2026 (after the first and second waves)

- Done: 38 items pass by script or measurement (builders' own words) and are the ones to close in `reviewed.json` after the consolidated rebuild.
- Fixed in code, awaiting the consolidated measure: 33 items (25 fixed in code, 8 needing only a re-measure).
- Bean's page (judged by eye, grouped by surface in section 2c): 39 items.
- Still open: 145 items, regrouped into 53 new groups N1 to N53 (N49 is the 10 items awaiting Builder 16); 119 of them are in groups a builder can start now.
- Sources: 255 live items in `reviewed.json` (253 open, 2 check), the 17 December grouping, builder reports 1 to 15 (12 has no report, 16 is still building), the controller's log and the two wave 2 scope files. Nothing but this file was written.

## 1. How the lists were made

- An item is done when a builder says it passes by script or measurement (a Fill report read, a Playwright probe at 375/768/1440, or a states-ledger row marked fixed). Done items are still `open` in `reviewed.json` because nobody has recorded them yet.
- Fixed in code but not measured on a rebuilt page: the commit is on main with unit tests, and the builder says the live page is pending. Re-measure items need no fix, only a fresh measure.
- Bean's page: the builder sent the item to Bean's review page. EC-256 and MM-228 were sent there and also blocked on a missing setting, so they are counted once, in group N1.
- Everything else is regrouped by the cause now known, with the four cause kinds at the top level: (1) no setting exists, (2) a setting exists but nothing writes it, (3) a finder or pairing gap, (4) Solve overwrites Fill. A fifth section holds items with no code cause (data, a ruling for Bean, or not yet traced) because they fit none of the four.

## 2. Done and awaiting the consolidated measure

### 2a. Done (38)

| Item | Builder | Evidence |
|---|---|---|
| IN-218 | 2 | careers buttons now write colourBackgroundHover, colourTextHover and iconColourHover (Fill report; arrow colour also on Bean's eye) |
| IN-219 | 2 | retail buttons 9 and 74 hold their own hover looks (Fill report) |
| IN-217 | 2 | Apply Continue hover text is surface-white on blue (Fill report) |
| IN-222 | 2 | FAQ plus icon hover is brand-blue (Fill report) |
| IN-234 | 2 | footer credit link writes attributionHoverColour (Fill report) |
| IN-207 | 2 | current-page underline written as the nav's border settings, commit dfd4c5fe3 (Fill report) |
| EC-233 | 4 | sign-in panels 496.5, 662, 333px match the draft at 1440, 768, 375 (probe) |
| EC-288 | 4 | dashboard tab hidden, signed-in landing is Orders (probe) |
| EC-289 | 4 | menu has no Dashboard; the Subscriptions tab is the recorded D-18 difference (probe) |
| MM-230 | 4 | Mama's signed-in page lands on Your orders (probe) |
| MM-209 | 4 | sign-in button rests yellow, hover goes paper with cocoa text and 7px shadow (probe) |
| EC-235 | 4 | address card 1px, white, 22px padding, details form 640px at three widths (probe) |
| EC-230 | 4 | no hero or signed-out text on signed-in account pages (probe) |
| EC-190 | 4 | privacy line 13px at three widths (probe) |
| EC-185 | 4 | create-account heading margin 18px at three widths (probe) |
| EC-282 | 4 | one site-wide order number prefix prints once (probe and PHP tests) |
| EC-285 | 4 | hide-strength class and rule written; live typing not watched |
| IN-164 | 5 | tile label 16px/700/22px at three widths (live read) |
| IN-185 | 5 | contact topic tiles 17px/700 (live read) |
| MM-096 | 5 | Mama's tile label 15px/700/18px (live read) |
| IN-161 | 5 | consent message one 21px line inside the card (live read) |
| IN-197 | 5 | home hero media 549x366, align-items centre (live read) |
| IN-158 | 5 | CV field uses the native input (live read) |
| IN-166 | 5 | Continue button carries its icon (live read) |
| IN-165 | 5 | half-width fields pair at 1440 and 768 (live read) |
| IN-170 | 5 | certifications hero columns 613/555, gap 72 (live read) |
| MM-091 | 5 | contact logo keeps its ratio at three widths (live read) |
| MM-032 | 8 | footer middle row 296/236/357px equals the draft (probe on rebuilt copy) |
| MM-168 | 8 | footer heading x=100 at 1440 (probe) |
| MM-177 | 8 | 13 sub-headings write letterSpacing 0 (the big-heading half is a tail, section 2d) |
| EC-248 | 8 | drawer phone card pinned with margin-top auto (probe) |
| EC-010 | 10 | states ledger row fixed: burger 38x44 at 375 |
| EC-001 | 10 | states ledger row fixed (the min-width 44 half is a tail, section 2d) |
| IN-033 | 11 | footer logo x 87.5 at 375, 264 at 768 (measured on Indus) |
| IN-231 | 13 | Reply by pills 15px/21px at three widths (DOM read) |
| MM-018 | 13 | drawer buttons fill the row (register-status fixed) |
| MM-171 | 13 | same fix, register-status fixed |
| IN-098 | 14 | pinned timeline unwrapped, register-status fixed (2 rows gone) |

### 2b. Fixed in code, awaiting the consolidated measure (25)

| Item | Surface | Commit or builder | What is pending |
|---|---|---|---|
| MM-207 | mm footer | Builder 2, 3bccdd248 | unit-tested only; Mama's footer not run |
| MM-195 | mm header | Builder 2, a84988617 and c5f9c638e | unit-tested; no Mama's header run |
| ALL-003 | ec google-reviews, mm links | Builder 2, a84988617 | buttonHoverLift written 0 (unit-tested); the Pay now half is N9 |
| IN-183 | in header | Builder 3, 727a938ab | nav colours read from the right copy; live check |
| IN-206 | in header | Builder 3, 727a938ab | hover pill needs a live hover check |
| IN-210 | in contact | Builder 3, 727a938ab | Reply by heading; live check |
| IN-174 | in faqs, delivery | Builder 3, 727a938ab | answers now in the tree (9 of 9 and 3 of 3); live check |
| MM-061 | mm home reviews | Builder 3, e1c435f14 | card slot read; live check |
| MM-161 | mm product reviews | Builder 3, e1c435f14 | same |
| MM-178 | mm home reviews | Builder 3, e1c435f14 | same |
| IN-079 | in home reviews dots | Builder 3, 727a938ab | dot spacing; the arrow shape half is a tail |
| EC-238 | ec header cart drawer | Builder 1, c66740276 | six drawer parts named; header Fill not rerun on Eye Care |
| EC-241 | ec header cart drawer | Builder 1, c66740276 | same |
| EC-193 | ec checkout | Builder 1, 3d77291c7 | check: needs the Eye Care checkout part-look rerun (`site-run.mjs eye-care-ward-end --site local-mediatest-ec-base --only template-checkout --stages fill`) |
| EC-202 | ec checkout | Builder 1, 3d77291c7 | same rerun; proves sgsFieldInputPadding and kin are written |
| EC-204 | ec checkout | Builder 1, 3d77291c7 | check: same rerun |
| EC-271 | ec checkout | Builder 1, 3d77291c7 | same rerun |
| EC-273 | ec checkout | Builder 1, 3d77291c7 | same rerun |
| EC-274 | ec checkout | Builder 1, 3d77291c7 | same rerun |
| EC-276 | ec checkout | Builder 1, 3d77291c7 | same rerun |
| EC-280 | ec checkout | Builder 1, 3d77291c7 | same rerun |
| MM-016 | mm drawer-menu | Builder 9, f07761963 and 5d7a7389a | caret and trailing-icon slots at propose and Fill; render waits |
| MM-169 | mm footer | Builder 9, 595130247; Builder 8, 0cdeb7d28 | link padding held apart from the list root; render waits; tail in 2d |
| IN-228 | in header at 768 | Builder 10, 968c34eff | wrapper move landed on Bean's yes; not rendered |
| ALL-001 | ec contact, about, footer; in floating button; mm footer | Builder 11, 4432fc666 and 0ae8203d2 | ink and button inset proved on Eye Care only; Indus and Mama's not re-measured |

Re-measure only (8, no fix expected, the cause did not reproduce or the 17 December reading predates later builds):

| Item | Why |
|---|---|
| MM-151 | Builder 2: crumb is Home / Shop / Zookies and Zookies is not a link on the run copy; not run |
| MM-143 | controller list: the option marks are written; Bean's round 4 says the stock fault is gone |
| MM-142 | cannot-tell: the clone's checkout showed an empty cart on 17 December; re-measure with a basket (N4 holds the width gap if it stays) |
| EC-297 | Builder 2: crumb hover colour is written; the 6.2 delta E from the draft needs a fresh read |
| EC-277 | answer sheet: the tree equals the hand-built; the register reading may predate it |
| IN-127 | 17 December helper: both All articles buttons hover to blue on all six pages; not reproduced |
| IN-038 | 17 December helper: the separator is present at three widths; only a row-gap measure was flagged |
| IN-132 | Builder 5's hero fold (IN-170, IN-197) may have moved it; nobody re-read it |

### 2c. Bean's page, by surface (39)

| Surface | Items | Look at |
|---|---|---|
| Mama's basket (`/cart/` on the copy) | MM-182, MM-183, MM-186, MM-211, MM-210, MM-214 | heading reads SUMMARY, total line, item cards and gaps, free-delivery card, Checkout securely label with its two lines (Builder 1) |
| Mama's checkout (`/checkout/` with a basket) | MM-193, MM-199, MM-200, MM-217, MM-218, MM-219, MM-225, MM-139, MM-187, MM-223, MM-190 | gift and who-for steps, notes, guest line, summary padding and option line wrap, discount box title (Builder 1) |
| Mama's product (`/product/taster-trio/`) | MM-152, MM-154, MM-156, MM-157 | photo frame, pack-size panel, option pills and picked text (Builder 1) |
| Mama's basket drawer (open it on the home page) | MM-174, MM-197, MM-215, MM-216 | checkout button hover, empty-state button, row heights and lines, subtotal block (Builder 1) |
| Mama's order-received page | MM-148 | Paid label and thumbnail border (Builder 1) |
| Mama's sign-in and account (`/sign-in/`, `/my-account/`) | MM-123, MM-227, MM-229 | card chrome and tilt, forgotten link position, pill menu 240 against 260 and the badge counts (Builder 4) |
| Mama's header | MM-007 | burger now matches; the basket button is 44 against 48 high (Builder 10) |
| Mama's drawer | MM-196 | line under the top row (Builder 6) |
| Mama's yellow strip | MM-028 | 1 to 2px from a fallback glyph font: accept or fix is Bean's call (Builder 8) |
| Indus apply, step 3 | IN-184 | the Optional word's colour, size and weight (Builder 5) |
| Indus header logo | IN-227 | markup check; unconfirmed on a real Indus header Fill (Builder 7) |
| Indus blog at 1440 | IN-137 | 4 columns is the hand-built's design choice, not the draft's (Builder 9) |
| Indus footer | IN-019 | open-status pill 14px/700, Sunday row Closed (Builder 15) |
| Indus home and about timeline | IN-074, IN-075 | draw-in on scroll and hidden at 768 and 375; the draft squeezes where the clone wipes (Builder 14) |
| Eye Care header at 1040 | EC-006 | button matches; sits 8px right of the draft's because the margin is a tablet-tier value (Builder 10) |

### 2d. Open causes still carried inside done, awaiting and Bean's-page items (tails)

| Item | List | Cause still open | Where it is tracked |
|---|---|---|---|
| MM-177 | done | the big headings' fluid-fit letter spacing is -1.736px against -2px at 1440 | not yet in a group (cosmetic, 0.3px); add to N20 if Bean wants it |
| EC-001 | done | the min-width 44 half of triggerSize is the resolver's generic tiers write | cart trigger floor, with MM-007 below (lib/resolve.mjs) |
| MM-007 | Bean's page | the basket button is 44 against 48 high and 2px narrow: the cart block's calibrated min-height floor, written by lib/resolve.mjs | next resolver change (N13's file) |
| IN-184 | Bean's page | the Optional word's look is unwritten because its leaf sits in a step the draft never renders when Fill reads | N44 (a state the pipeline never reads) |
| MM-169 | awaiting | reviews header 32 against 18px at 375 and Trustpilot items 10 against 20px at 1440 were not located; the nav's 2px gap is carried by no setting | N43 for the gap, N53-style trace for the other two |
| IN-079 | awaiting | the arrow shape (arrowIconPrev and arrowIconNext) has no placement and no writer | N41 (testimonial arrows) |
| ALL-001 | awaiting | the Indus floating button (50.5 against 54px) and Mama's footer were not re-measured after the inset | consolidated measure |
| MM-229 | Bean's page | badge counts and the 260 against 240px pill size | Builder 4's view; decide after Bean looks |
| IN-009, IN-014 | in N21 | Builder 3 built the icon unit slots and the scrim; logo box, sticky, close size, desktop label look, ornaments and caret box are open | N21 |
| IN-118 | in N19 | tile slots now read the right copy (awaits measure); the picked tile's look is open | N19 |

## 3. Still open: new groups by cause (145 items in 53 groups)

Confidence words: proven (a builder reproduced or measured the cause), part proven, likely (the 17 December helpers, the hand-built answer sheets or a code read agree), guess. The `Old groups` column names the 17 December group ids so the history can be followed.

### Kind 1 No setting exists (11 groups, 20 items)

| Group | Cause | Confidence | Items (surface) | Old groups | Likely files | Known by | Rebuild to prove |
|---|---|---|---|---|---|---|---|
| N1 | The sign-in surface lacks two settings: the colour behind the 1px gap between the two sign-in cards, and the underline thickness and offset of the draft's own guest link. | proven (Builder 4) | EC-256 (ec my-account signed out); MM-228 (mm sign-in) | G24, G29 | plugins/sgs-blocks/src/blocks/account (block.json, render.php, edit.js), plugins/sgs-blocks/includes/account; the sgs/text link | Builder 4 | ec my-account; mm sign-in (page 628) |
| N2 | Mama's checkout and product carry looks the hand-built shop reaches only with Custom CSS: the step legend cut into the box border, the picked thumbnail's ring and shadow, and the hidden per-unit price list. | proven (Builder 1, controller note, answer sheet) | MM-140 (mm checkout); MM-153 (mm product); MM-155 (mm product) | G10, G59 | woocommerce/checkout and sgs/buybox extension attributes (block.json, new settings), then scripts/computed-route/data/part-look-modes.json to write them | Builder 1 | mm template-checkout, product |
| N3 | WooCommerce's delivery rows are plugin data, not content: no setting renames the "Shipping" row, hides its Royal Mail sub-line or the gift-card row, or sets the arrival line and price at the right edge. | likely (Builder 1 for MM-220; 17 December helper for MM-213); needs Bean's call | MM-220 (mm checkout); MM-213 (mm checkout) | G36, G154 | the checkout strings extension (sgsCheckoutStrings) in plugins/sgs-blocks; lib/site-build-checkout-content.mjs | Builder 1 (MM-220) | mm template-checkout |
| N4 | The coupon and gift-card Apply button and input have no width setting, so the panel stretches Apply to 88px. | likely (answer sheet: height, colour and radius settings exist, width does not) | MM-188 (mm checkout) | G45 | checkout extension block.json; scripts/computed-route/data/selectors.json (coupon_input) | nobody | mm template-checkout |
| N5 | The icon-list block cannot paint what the draft draws: the bullet indent (markerOffset has no CSS mapping), the marker dot drawn outside the item, and no inline padding setting. | proven for markerOffset (17 December group G37), likely for the other two | IN-190 (in footer and list pages); IN-199 (in footer quick links); EC-226 (ec brands mega menu) | G37, G100, G128 | plugins/sgs-blocks/src/blocks/icon-list (block.json, style.css, the CSS mapping) | nobody | in footer; ec header (brands mega menu) |
| N6 | sgs/marquee has no edge-fade attribute; the hand-built page's `edgeFade` is not an attribute in the framework DB. | proven by query (settings-exist scope); the stop-short width and cut-off shadow not traced | IN-062 (in home brand slider) | G168 | plugins/sgs-blocks/src/blocks/marquee | nobody | in home |
| N7 | Eye Care shop filter: no setting found that paints the unselected gender buttons' ground or the gap between the count and the chevron. | guess (answer sheet found no setting) | EC-249 (ec shop); EC-253 (ec shop) | G44 | plugins/sgs-blocks shop filter blocks; scripts/computed-route/lib/fill-shop-parts.mjs | nobody | ec shop |
| N8 | The size-guide modal draws its own title bar and close position; no setting seen that moves them. | guess | EC-146 (ec size-guide modal) | G78 | the modal block in plugins/sgs-blocks | nobody | ec (the modal's surface) |
| N9 | The WooCommerce Pay now button has no lift lever, so the site button preset's 3px lift cannot be switched off for it (Bean's round 13 and 14 rulings keep the lift on the hand-built site). | proven (Builder 2); needs Bean's call | EC-278 (ec checkout) | G38 | woocommerce/checkout extension attributes | Builder 2 | ec template-checkout |
| N10 | Two Indus blocks draw something the draft does not: the footer hours rows have no row-separator choice, and the round arrow's hover stacks two growth rules (a fixed 1.05 and the motion 1.1). | proven (17 December helper, live-measured) | IN-017 (in footer); IN-225 (in home and about arrows) | G61, G163 | plugins/sgs-blocks/src/blocks/business-info; the slider arrow CSS | nobody | in footer, home |
| N11 | Form validation looks: the valid-field green border and tick have no off switch, and the draft's red or pink invalid tint is not drawn. The hand-built site also differs from the draft here. | likely; needs Bean's call | IN-153 (in contact form); IN-215 (in contact and careers forms) | G89, G156 | plugins/sgs-blocks/src/blocks/form | Builder 5 (D-03 context) | in form-enquiry |

### Kind 2 A setting exists, nothing writes it (29 groups, 68 items)

| Group | Cause | Confidence | Items (surface) | Old groups | Likely files | Known by | Rebuild to prove |
|---|---|---|---|---|---|---|---|
| N12 | Restyle-only switches (pickerPillHoverStill, addToCartHoverLift, pickerDotTickInside) are listed as presence settings, so they can never get a reading and Fill never writes them. | proven (Builders 2 and 7) | MM-160 (mm product); MM-205 (mm product); EC-298 (ec product) | G05 | plugins/sgs-blocks/scripts/site-look/site_look.py (record inert switches beside presence), lib/fill-unread.mjs, setting-record/fixtures.json | Builders 2 and 7 | mm product; ec product |
| N13 | The resolver offers only state-less settings for a rest value, so a setting keyed to the current state (the breadcrumb's currentColour) is never a candidate for the current crumb's colour. | proven (Builder 2) | IN-111 (in wholesale, retail); IN-122 (in apply) | G19 | scripts/computed-route/lib/resolve.mjs (the state comparison); the breadcrumbs block.json change is already on main | Builder 2 | in wholesale, retail, apply |
| N14 | Where the draft's hover paints a ground on an icon or pill, Fill writes the hover colour but not the resting shape or background it paints on (showBackground, shape, pillBgColour). | likely (answer sheet; Builder 2 diagnosed MM-202) | MM-202 (mm header icons, basket drawer close); MM-203 (mm header basket pill) | G03, G150 | lib/fill-state.mjs, lib/fill-hover-cover.mjs, lib/fill-icon.mjs | Builder 2 | mm header (and drawer) |
| N15 | The pill hover lift (2px up and left) is written for the buy-box picker only; Shop and Gifts chips and filter pills get no write. | likely (17 December group G151, answer sheet) | MM-204 (mm shop, gifts) | G151 | lib/fill-shop-parts.mjs, setting-record/fixtures.json | nobody | mm shop, gifts |
| N16 | The form's submit button never gets its hover motion (the elements.submit-button part exists) or its per-device pill radius. | part proven (17 December group G06; the answer sheet found the motion part exists) | IN-159 (in careers, catalogue); IN-211 (in contact); MM-208 (mm form-send) | G06 | scripts/computed-route/lib/fill-form-buttons.mjs | Builder 5 (blocked list) | in careers, contact; mm form-send |
| N17 | Form settings that exist are never written: character counter, step bar and pills, field minimum height and border, tile label font family, contact form gap and textarea height, multi-select on the chips. | proven for IN-201 (Builder 7) and IN-120; likely for the rest | IN-120 (in contact); IN-149 (in contact); IN-162 (in apply); IN-209 (in contact); IN-201 (in contact); EC-220 (ec contact) | G88, G91, G99, G129, G170, G176 | lib/fill-form.mjs, lib/fill-text-home.mjs, lib/apply-family-tiles.mjs | Builders 5 and 7 | in form-enquiry, form-trade-application; ec contact |
| N18 | Lens flow: the Back button's radius and style are written as the wrong kind of value, the stage note's logo colour is unwritten, and the file field's hidden label and zone style are not written (number fields are also forced to full width). | likely (answer sheet, settings-exist scope) | EC-LF-03 (ec lens flow); EC-LF-11 (ec lens flow) | G80, G81 | lib/skeleton-choice-flow.mjs, lib/fill-form.mjs | nobody | ec flow-choice-flow surfaces |
| N19 | The picked tile's look (tileSelected*) and its default value are the Apply probes' job, and nothing writes them. | proven (Builder 3) | MM-095 (mm contact, what's it about); IN-118 (in contact, Reply by chips) | G02, G57 | lib/apply-family-tiles.mjs, lib/apply-probes.mjs::tilePlan | Builder 3 | mm contact; in contact |
| N20 | Fill writes a look as Custom CSS that beats, or stands in for, a setting that exists: the Indus burger's hover colour, the Mama's gift card's fit: contain. | likely (settings-exist scope, code read) | IN-001 (in header); MM-049 (mm gifts) | G50, G60 | lib/fill-residual-css.mjs, lib/fill-residual-owned.mjs | nobody | in header; mm gifts |
| N21 | Drawer chrome values are read but written at the wrong tier or not at all: close icon size, row padding and height, label look at desktop, logo box, sticky row, drawer alignment, and the drawer body padding. | part proven (Builder 3 for IN-009 and IN-014, Builder 13 for IN-232; settings-exist scope for the rest) | ALL-002 (mm drawer-menu; ec cart drawer); EC-231 (ec drawer); IN-009 (in drawer); IN-014 (in drawer); IN-202 (in drawer); IN-232 (in drawer) | G40, G102, G130, G175, G181 | lib/apply-chrome-closeicon.mjs, lib/fill-drawer-geometry.mjs, lib/apply-drawer-devices.mjs, lib/fill-device-mode.mjs, lib/part-derive.mjs | Builders 3 and 13 | in drawer-site-menu; ec drawer; mm drawer-menu |
| N22 | Motion is written on the wrong part or not at all: the drawer stagger lands on the drawer root, the slide distance is snapped to a token, the close timing is unwritten, and the buy-box entrance has no home. | likely (settings-exist scope); proven for EC-259 (17 December helper) | MM-013 (mm drawer-menu); EC-013 (ec drawer); EC-232 (ec drawer); EC-259 (ec product) | G46, G71, G103, G119 | lib/fill-motion-stagger.mjs, lib/fill-motion-parts.mjs, lib/fill-timing.mjs | nobody | mm drawer-menu; ec drawer, product |
| N23 | Indus mega panels: only the border colour is written; border width, radius, panel padding, shadow and the page scrim are not (the scrim writer is limited to drawers and the basket panel). | likely (settings-exist scope, code read) | IN-048 (in header mega panels); IN-229 (in header mega panels); IN-223 (in header mega panels) | G65, G162, G178 | lib/fill-scrim.mjs::scrimWrites (drawerScrimBlocks), lib/fill-host-holds.mjs, lib/skeleton-panel-rules.mjs | Builder 3 touched backdropLook only | in header |
| N24 | Indus timeline: card layout, card width, entry width, pin length and row spacing need a new Fill read of the draft's entry card and wrappers; the card-width op does not fire when the draft's tablet cards sit in a touch strip. | proven (Builder 14) | IN-176 (in our-story, about); IN-188 (in about); IN-198 (in about, home heritage at 768) | G96, G105, G127 | lib/apply-family-width.mjs, lib/apply-chrome-state.mjs, a new draft read for the entry card | Builder 14 | in about, our-story, home |
| N25 | Eye Care shop filter settings exist (sgsShop*, sgsChip*, the tick box) and the route writes a different family, or paints the wrapper instead of the input. | likely (answer sheet) | EC-089 (ec shop); EC-250 (ec shop); EC-303 (ec shop) | G44, G75, G149 | lib/fill-shop-parts.mjs, data/shop-part-vocab.json | nobody | ec shop |
| N26 | Eye Care product buy box: picker gaps, hairline margins, the WhatsApp card's sizes and the size pills' font and padding exist as settings and are not written. | likely (answer sheet, settings-exist scope) | EC-112 (ec product); EC-114 (ec product); EC-261 (ec product, 375) | G76, G121, G172 | lib/fill-shop-parts.mjs | nobody | ec product |
| N27 | Eye Care product tab panels: the route picks the boxed tab style, builds neither the details grid nor the sizing diagrams, and copies the draft's demo sentences instead of binding core/post-content. | likely (answer sheet: the blocks exist) | EC-122 (ec product); EC-262 (ec product); EC-263 (ec product); EC-264 (ec product) | G35, G77, G122, G123 | lib/skeleton-product-texts.mjs, lib/fill-grid-tracks.mjs, lib/fill-declared.mjs | nobody | ec product |
| N28 | Two site options the route never sets: the checkout mobile-number field (sgs_checkout_mobile_field) and the cart line summary lead (sgs_cart_line_summary). | likely (answer sheet; not traced in code) | EC-269 (ec checkout); EC-275 (ec checkout, bag drawer) | G134, G138 | lib/site-build-checkout-content.mjs | Builder 1 | ec template-checkout, header drawer |
| N29 | The Eye Care toast tokens are patched but never applied to the clone's snapshot, and duration, offset, icon size and action weight are never read. | likely (answer sheet) | EC-027 (ec snapshot, every page) | G72 | lib/draft-toast.mjs; push-theme-snapshot | nobody | ec (snapshot) |
| N30 | Eye Care accordion header: inline padding left and right is judged equal when it is not, iconStrokeWidth has no finder, and the minimum height is written 56 against the draft's 64 and 70. | proven (Builder 7, three separate causes) | EC-125 (ec product); EC-143 (ec help) | G20 | lib/fill-resolve-state.mjs (contextBaseline, heldPainters), lib/part-derive.mjs | Builder 7 | ec product, help |
| N31 | Eye Care account reset page: strings.resetPassword, lostUsernameLabel and the headerLost* settings are never written. | likely (answer sheet: all settings exist) | EC-286 (ec my-account reset page) | G145 | plugins/sgs-blocks/src/blocks/account; the account reader | Builder 9 (not investigated) | ec my-account |
| N32 | Eye Care brand strip: tilePadding, separators and logoMaxWidth exist; the route writes the tile border as CSS and leaves maxHeight unread. | guess | EC-267 (ec home) | G126 | plugins/sgs-blocks/src/blocks/brand-strip | nobody | ec home |
| N33 | Mama's product-card settings (ctaBehaviour, tag*, cardPadding) are written for the shop collection and not for the gifts collection or the You-might-also-like cards. | likely (answer sheet) | MM-080 (mm gifts); MM-162 (mm product) | G54, G82 | data/part-look-modes.json, lib/fill-shop-parts.mjs | nobody | mm gifts, product |
| N34 | The gifts note's position offsets and rotation exist as settings and are not written per device. | likely (17 December helper; answer sheet) | MM-078 (mm gifts) | G167 | the decoration-layer rule in lib/fill-* | nobody | mm gifts |
| N35 | Mama's drawer badge leftovers: badge font family and the 375 and 768 background are not written (the border half now passes), and the draft's second pink badge. | guess (Builder 6 listed the two rows) | MM-017 (mm drawer-menu) | G47 | nav-drawer-menu badge settings; lib/fill-* | Builder 6 | mm drawer-menu |
| N36 | The header's current menu item is not marked: markPageOwnItem is not written for the page that owns its own menu item. | likely (answer sheet, confirmed on the run copy's nav) | MM-165 (mm product header) | G84 | nav-bar-menu markPageOwnItem; lib/skeleton-* | nobody | mm header |
| N37 | Mama's basket and checkout layout pieces: the count badge's line-height rule skips a span inside a heading, and the summary card is placed in the fields' row instead of level with the page label. | likely for MM-181 (17 December helper), guess for MM-192 | MM-181 (mm cart); MM-192 (mm checkout) | G112, G113 | lib/template-piece-woo-layout.mjs; the inline-box line-height rule (R209) | nobody | mm template-cart, template-checkout |
| N38 | The skeleton writes the wrong or no value for two settings: post-grid cardStyle (flat) is never written, and an address line is written into business-info copyrightPrefix with no displayType. | proven (Builder 13 for IN-129; 17 December helper for IN-216) | IN-129 (in article pages); IN-216 (in footer, contact) | G86, G157 | data/skeleton-decisions.json, lib/skeleton-write-content.mjs | Builder 13 | in articles, footer, contact |
| N39 | sgs/button icon parts: iconSize and minHeight are unread, so the arrow's shape shrinks in a narrow flex row. | guess (cause not located) | MM-046 (mm home cards); MM-075 (mm shop build-your-own card) | G49, G166 | lib/fill-icon.mjs and the button icon parts | nobody | mm home, shop |
| N40 | Back-to-top hover: the ring border colour, ground and arrow colour come from CSS variables in the draft that Fill does not read. | likely (17 December helper) | IN-046 (in every page) | G64 | lib/fill-state*.mjs | nobody | in home |

### Kind 3 Finder or pairing gap (8 groups, 30 items)

| Group | Cause | Confidence | Items (surface) | Old groups | Likely files | Known by | Rebuild to prove |
|---|---|---|---|---|---|---|---|
| N41 | A block part that exists only when a switch is on has no record entry or no finder, so its look is never written and the draft's version is cloned as plain blocks: quote mark, avatar fallback, post-grid filter bar, accordion search and chips, container scroll arrows and dots, testimonial arrows, the Google review link and avatar. | proven (Builder 3 for IN-126 and IN-135; Builder 7 for MM-194, MM-085, EC-257), likely for the rest | IN-126 (in article pages); IN-193 (in home reviews slider); IN-213 (in home reviews slider, 768); IN-135 (in blog); MM-085 (mm help); MM-194 (mm home, 375); MM-164 (mm product, 375); MM-062 (mm home reviews); EC-257 (ec home reviews) | G21, G42, G52, G55, G83, G114, G118 | plugins/sgs-blocks/scripts/setting-record (conditional parts), lib/part-derive.mjs, data/part-locators.json, lib/skeleton-current-slide.mjs (controlSlots) | Builders 3, 7, 9 | in home, blog, articles; mm home, help, product; ec home |
| N42 | A hover or line setting lives on a part inside the link or row (the text span, the item's after-line) that no finder or derivation rule reaches; the clone writes a generic motion or per-item borders instead. | proven (Builder 9) | MM-175 (mm drawer-menu); MM-176 (mm drawer-menu); MM-034 (mm footer); IN-027 (in footer) | G37, G48, G109, G110 | lib/part-derive.mjs, lib/fill-item-lines.mjs, a new derivation rule (hover gap growth becomes itemTextShiftHover) | Builder 9 | mm drawer-menu, footer; in footer |
| N43 | A node reads only its root, wrapper or first item, so the settings of the parts inside repeated items are unread: the trust bar's inner grid, the counter's number, the card-grid's parts, the footer list's gap, the brands menu wrapper. | proven for IN-096, EC-283, MM-044, MM-170 (Builders 9, 13); likely for EC-040, EC-073, EC-247 | IN-096 (in about counters); EC-040 (ec brands mega menu); EC-073 (ec home shape tiles); EC-247 (ec brands mega menu); EC-283 (ec footer); MM-044 (mm home trust bar); MM-170 (mm home trust bar) | G32, G68, G73, G74, G115, G143 | lib/part-derive.mjs (calSameBox), lib/skeleton-propose.mjs::itemsHolder, lib/fill-part-pairing.mjs | Builders 9, 13 | mm home; in about; ec header, home, footer |
| N44 | The pipeline reads one state of the draft only and never the others: the empty basket, the signed-in account dot, the form's thank-you card. | proven for MM-185 (Builder 1) and EC-291 (Builder 7); likely for IN-214 | MM-185 (mm cart, empty); EC-291 (ec header, signed in); IN-214 (in forms, sent state) | G43, G146, G177 | the state reader (lib/fill-state*.mjs), the intake inventory | Builders 1, 7 | mm cart; ec header; in forms |
| N45 | The link resolver cannot pair the draft's shop links (All brands, the shape and polarised shortcuts, the phone menu's Brands item) with the clone's shop. | part proven (17 December group G22) | EC-223 (ec footer); EC-228 (ec sunglasses menu); EC-229 (ec phone menu; hand-built is also the plain shop) | G22 | the link resolver in scripts/computed-route/lib | nobody | ec header, footer |
| N46 | The skeleton reads a draft glyph (the yellow strip's sparkle) as text, so its size follows the font and the 32px box has no setting. | likely (fill report line, answer sheet) | MM-029 (mm home strip) | G32 | lib/skeleton-* (glyph reader), trust-bar iconBareSize | nobody | mm home |
| N47 | The checkout's top bar (the template's container header) differs from the draft's: no "← Basket" link at 1440 and not underlined at 375, and no short "Secure" on phones. | likely (17 December helper) | MM-224 (mm checkout top bar); MM-172 (mm checkout top bar, 375) | G108, G155 | trees/template/checkout.json; the skeleton for the top bar | Builder 9 (not investigated) | mm template-checkout |
| N48 | The basket drawer's line parts are read only with the drawer closed, so item line heights fall back to 1.5 instead of the draft's about 1.25. | proven (Builder 1) | EC-245 (ec header drawer) | G08 | lib/part-look-run.mjs and the header part-look read (drawer open) | Builder 1 | ec header |

### Kind 4 Solve overwrites Fill (2 groups, 11 items)

| Group | Cause | Confidence | Items (surface) | Old groups | Likely files | Known by | Rebuild to prove |
|---|---|---|---|---|---|---|---|
| N49 | Awaits Builder 16: the parity pass hovers only links, buttons and toggles, so a hover look on a non-interactive element (a date circle, card, tile, icon, badge, photo, brand strip) is overwritten by Solve. | proven for IN-073 (Builder 14); Builder 16 briefed with the rest as candidates | IN-073 (in home heritage, about: date circle); IN-220 (in about, cards); IN-221 (in about and home, icon tiles; hand-built also differs); IN-233 (in certifications, badges; hand-built also differs); EC-272 (ec checkout, delivery cards; hand-built also differs); EC-300 (ec shop, product cards); EC-301 (ec home, shape tiles); EC-266 (ec home, brand strip); EC-107 (ec shop, card photo; 17 December cause was a Fill home gap); EC-108 (ec product, main photo; same) | G07, G39, G66, G125, G137, G148, G160, G182 | scripts/parity/lib/parts.mjs::listParts | Builder 16 (building now) | in our-story, home (Builder 16's proof); then ec shop, product, checkout, home |
| N50 | Solve writes padding-left 0 onto a native-marker list root, so the markers hang left of the line (the block's own indent is overwritten). | likely (17 December helper) | IN-182 (in terms) | G98 | scripts/computed-route/lib/solve-rows.mjs and the Solve writer (the guard Fill already has) | nobody | in terms |

### Kind 5 No code cause (data, ruling or not yet traced) (3 groups, 16 items)

| Group | Cause | Confidence | Items (surface) | Old groups | Likely files | Known by | Rebuild to prove |
|---|---|---|---|---|---|---|---|
| N51 | Data jobs, no code: rerun the menu build, the Site Info step or the client's seed data, and fix fixture products and variations. | proven (17 December helpers, answer sheet) | EC-015 (ec menu); EC-111 (ec product swatches); IN-181 (in terms: delete the remove entry in decisions.json); IN-195 (in footer: rerun the Site Info step); IN-226 (in footer, contact: Site Info maps URL); MM-212 (mm cart: product attributes in the fixtures) | G33, G34, G35, G97, G153 | main session: menu build, Site Info step, fixtures | main session | ec menu; in footer, terms; mm cart |
| N52 | Bean may rule an exception: the draft's own artefact, a difference Bean already decided on the hand-built site, or what the payment provider draws. | medium (exceptions audit list B and the decided files) | EC-254 (ec contact: draft's sketch-map caption); EC-260 (ec product payment line; hand-built also differs); EC-270 (ec checkout; hand-built also differs); MM-221 (mm checkout: provider's card form, accepted) | G36, G117, G120, G135 | none | Bean | - |
| N53 | Cause not yet traced; each needs a short measured trace before any builder is assigned. | none | IN-172 (in food service, certifications, 375); IN-230 (in blog: 5 cards against 3); EC-265 (ec product, 768); EC-281 (ec checkout: first click on Pay now); MM-058 (mm recipe disclaimer); MM-073 (mm shop filter row) | G51, G53, G124, G141, G173, G179 | unknown | nobody | - |

### What moved from the 17 December grouping

- Split (an old group whose still-open items now have different causes): G32 into N43, N46; G35 into N27, N51; G36 into N3, N52; G37 into N5, N42; G44 into N7, N25.
- Merged (a new group made of two or more old groups): N1 from G24, G29; N2 from G10, G59; N3 from G36, G154; N5 from G37, G100, G128; N10 from G61, G163; N11 from G89, G156; N14 from G03, G150; N17 from G88, G91, G99, G129, G170, G176; N18 from G80, G81; N19 from G02, G57; N20 from G50, G60; N21 from G40, G102, G130, G175, G181; N22 from G46, G71, G103, G119; N23 from G65, G162, G178; N24 from G96, G105, G127; N25 from G44, G75, G149; N26 from G76, G121, G172; N27 from G35, G77, G122, G123; N28 from G134, G138; N33 from G54, G82; N37 from G112, G113; N38 from G86, G157; N39 from G49, G166; N41 from G21, G42, G52, G55, G83, G114, G118; N42 from G37, G48, G109, G110; N43 from G32, G68, G73, G74, G115, G143; N44 from G43, G146, G177; N47 from G108, G155; N49 from G07, G39, G66, G125, G137, G148, G160, G182; N51 from G33, G34, G35, G97, G153; N52 from G36, G117, G120, G135; N53 from G51, G53, G124, G141, G173, G179.
- Contradictions proven today that change a 17 December cause: G19 is a resolver change, not a block.json change (Builder 2); G38 stands but the Pay now button has no lever (Builder 2); G10's MM-155 is a missing presence setting, not a dropped part look (Builder 1); IN-129, MM-044 and MM-170 are skeleton or finder causes, not part pairing (Builder 13); IN-137 is the hand-built's design choice (Builder 9); IN-201 is not a presence row (Builder 7); EC-125 and EC-143's record is not stale (Builder 7).

## 4. Proposed next wave

Rule used: the finder groups (N41 to N48) share `lib/part-derive.mjs`, `data/part-locators.json` and the skeleton files, so one builder owns them across all three clients; the other four builders take the writer, setting and block groups for one client's surfaces each, so no two builders edit the same files. Lock demand is still uneven: the Mama's copy is wanted by W3 and W1, the Indus copy by W4, W5 and W1, the Eye Care copy by W2, W5 and W1. So each builder does its code and offline proof first and queues its rebuilds behind the consolidated measure, which is where the first wave lost its hours.

| Rank | Builder | Items cleared if it works | Groups (items in this bundle) | Surfaces it rebuilds | Locks | Likely files |
|---|---|---|---|---|---|---|
| 1 | W1: Finders and part reads (all three clients, one owner of the finder files) | 30 | N41 (9), N42 (4), N43 (7), N44 (3), N45 (3), N46 (1), N47 (2), N48 (1) | mm home, help, product, drawer-menu, footer, cart, checkout; in home, blog, articles, footer, forms, about; ec home, header, footer, menus, header drawer | all three | `lib/part-derive.mjs`, `data/part-locators.json`, `lib/skeleton-propose.mjs`, `lib/skeleton-current-slide.mjs`, the link resolver, setting-record conditional parts |
| 2 | W2: Eye Care shop, product, checkout, account, contact and lens flow | 25 | N1 (1), N7 (2), N8 (1), N9 (1), N12 (1), N17 (1), N18 (2), N22 (1), N25 (3), N26 (3), N27 (4), N28 (2), N30 (2), N31 (1) | ec product, shop, template-checkout, my-account, contact, flow-choice-flow, help | ec | `lib/fill-shop-parts.mjs`, `lib/skeleton-product-texts.mjs`, `lib/fill-form.mjs`, `lib/site-build-checkout-content.mjs`, the account and shop blocks |
| 3 | W3: Mama's commerce and site content | 25 | N1 (1), N2 (3), N3 (2), N4 (1), N12 (2), N14 (2), N15 (1), N16 (1), N19 (1), N20 (1), N22 (1), N33 (2), N34 (1), N35 (1), N36 (1), N37 (2), N39 (2) | mm template-checkout, template-cart, product, sign-in, header, drawer-menu, home, gifts, shop, contact | mm | `lib/fill-state.mjs`, `lib/fill-hover-cover.mjs`, `lib/fill-shop-parts.mjs`, `lib/template-piece-woo-layout.mjs`, `data/part-look-modes.json`, the checkout and buy-box extension blocks |
| 4 | W4: Indus forms, blog, articles, home, footer and terms | 20 | N5 (2), N6 (1), N10 (1), N11 (2), N13 (2), N16 (2), N17 (5), N19 (1), N38 (2), N40 (1), N50 (1) | in form-enquiry, form-trade-application, careers, catalogue, wholesale, retail, apply, articles, blog, footer, terms, home | in | `lib/fill-form.mjs`, `lib/fill-form-buttons.mjs`, `lib/resolve.mjs`, `lib/apply-family-tiles.mjs`, `data/skeleton-decisions.json`, the icon-list, marquee, business-info and form blocks |
| 5 | W5: Chrome: drawers, header, mega panels, motion and timeline (Indus plus Eye Care) | 19 | N5 (1), N10 (1), N20 (1), N21 (6), N22 (2), N23 (3), N24 (3), N29 (1), N32 (1) | in header, drawer-site-menu, about, our-story, home; ec drawer, header, snapshot | in, ec | `lib/apply-chrome-closeicon.mjs`, `lib/fill-drawer-geometry.mjs`, `lib/fill-motion-*.mjs`, `lib/fill-scrim.mjs`, `lib/apply-chrome-state.mjs`, the toast reader |

Bundles cover 119 of the 145 open items. The other 26 are: N49 (10, Builder 16 is building the fix), N51 (6, data jobs for the main session), N52 (4, Bean's rulings) and N53 (6, a short trace first).

Order of work:

1. Finish Builder 16, then run the consolidated rebuild and measure first: it can close up to 38 done and 33 awaiting items and shows which of N49's candidates it cleared. It is the cheapest clearing step and every builder below rebuilds on top of it.
2. Dispatch the five bundles above together. Ranking is by items cleared, but the finder bundle is the riskiest: on 18 December Builder 9 proved five finder causes and fixed two. If Bean wants a safer first pick, start with the Eye Care shop bundle (W2): its causes are mostly settings that exist and are not written, which the first wave fixed at a good rate.
3. Run the data jobs (N51) in the main session while the builders work; none touches code.
4. Put N52 to Bean as one menu (accept or build), and N53 to a single tracing helper before any builder takes them.

Decisions that stand open for Bean (each also named in its group): N3 how far to bend WooCommerce's delivery rows (MM-220, MM-213); N9 whether Pay now keeps the site's 3px lift (EC-278; Bean ruled yes on the hand-built); N11 whether the clone follows the draft's form validation looks where the hand-built does not; N52's four items; MM-028 accept the 1 to 2px; IN-137 accept the draft's four columns or the hand-built's.

Wave 2 scope batches (`settings-exist-scope.md`) with no report: Mo, D, SL, M2, AF, RC, SK, SC, Ca and Toast. Their items sit in N22, N21, N41, N49, N19, N20, N38 and N27, N23, N49 and N29 respectively. Builder 12 has no report and may hold one of them; check before dispatching W5.

## 5. Items whose status I could not settle from the inputs

- IN-176: Builder 14's report says blocked (no card-width op fires on Indus); the controller's log lists it with IN-074 and IN-075 for Bean's page. I followed the report (N24).
- EC-256 and MM-228: Builder 4 listed both for Bean's page and as blocked on a missing setting. Counted once, in N1.
- IN-132, IN-038, IN-127, MM-142, MM-143, EC-277, EC-297: no 18 December reading; placed in the re-measure list.
- EC-193 and EC-204 are `check` in `reviewed.json`; they wait for the Eye Care checkout rerun. EC-195, EC-200 and EC-214 appear in Builder 1's list but are not live in `reviewed.json`, so they are not counted.
- MM-154 was not separately measured by Builder 1; it is on Bean's page by the report's own listing.
- EC-107 and EC-108: Builder 16's brief names them, but their proven 17 December cause (no home for a background-image photo) is a Fill gap, not the parity overwrite. If Builder 16 does not clear them they move to a finder group (N41's file family).
- EC-301 and IN-220: the 17 December cause (G39: card hover written from the wrong records, border and shadow left out) may be a second cause beside the parity one; Builder 16's measure will show.
- Builder 12 has no report and no events-log line, and Builder 16 has no report yet; whatever either changed is not reflected here.
- Done items with a caveat on level: IN-218 (arrow colour also for Bean's eye), EC-285 (live typing not watched), EC-001 (not proved to be Builder 10's change), IN-207 and the other Builder 2 rows (Fill level, not rendered).

## 6. Calls I made

- Counted a Fill-report pass (Builder 2) and a live-read pass (Builder 5) as done, as the brief's rule says; the caveats are in section 5.
- Put items a builder sent to Bean's page, including partly built ones (MM-007, EC-006, IN-184), on that list; their open tails are in 2d, not double-counted.
- Added a fifth cause section for data, rulings and not-yet-traced items, because they fit none of the four kinds.
- Split by surface when a cause spans clients (N41, N43, N21): the group stays whole in the table and the wave bundles it by owner (finders in one bundle, writers per client).
- Took the hand-built answer sheets' tags as evidence of kind (setting exists or not); where only the 17 December helper spoke I marked the group `likely`, and `guess` where nobody traced it.
- Listed IN-001, MM-049 under N20 and IN-046 under N40 as writer gaps from the 17 December helpers; no 18 December builder touched them.
- Did not edit `reviewed.json` or any other file.
