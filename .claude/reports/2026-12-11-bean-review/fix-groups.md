# Open items grouped by the change that fixes them

## Close: already matches the draft

Checked on 11 December on the clone at localhost: nothing to build.

### X1. Lens flow steps already match the draft (4 items: EC-LF-14, EC-LF-10, EC-LF-18, EC-LF-17)

- **What is wrong:** The lens flow advances on pick with Continue only after Back (your ruling, already built), shows both option tags, uses the short step name with the long question as heading, and its last step at 375 shows Back and Add to bag only, as the draft does.
- **The change:** Close these four.
- **Where:** checked on localhost:8189 /frames/emporio-armani-ea4033/
- **Kind and reach:** No build
- **Start:** Close; size none
- **EC-LF-17:** The screen after Add to bag was not walked: reopen only if you saw the difference there.

### X2. Mama's basket badge, gift tick and Help arrow already match (3 items: MM-128, MM-132, MM-090)

- **What is wrong:** The basket heading badge is the same yellow (249,207,110) as the draft; the gift tick is centred on its label; the Help page arrow ring is 48px with a 20px glyph on both sides.
- **The change:** Close these three.
- **Where:** checked on localhost:8141 /cart/ and /help/
- **Kind and reach:** No build
- **Start:** Close; size none
- **MM-128:** The badge ring is 7px smaller than the draft's (36 against 43px); not what the item says, so not reopened.

### X3. Indus brand strip shows the draft's placeholders (1 items: IN-065)

- **What is wrong:** The brand strip shows the same five 'Partner brand' placeholder slots the draft shows, which your ruling on placeholders covers.
- **The change:** Close it.
- **Where:** checked on localhost:8179
- **Kind and reach:** No build
- **Start:** Close; size none
- **IN-065:** The draft also draws a small picture glyph inside each slot, which the clone lacks. Keep it open only if you want that glyph.

## Your call

Each needs a yes or no from you before it is built or closed.

### Q1. Brand pages: the empty logo frame (1 items: IN-180)

- **What is wrong:** The draft shows a framed panel holding a 'Sanam logo' placeholder; the finished site shows the frame with the real logo; the clone draws no frame, so the banner's right half is empty and the banner is taller.
- **The change:** Recommended: keep it open and build the frame from the draft's image slot even when no picture is supplied, so a client's logo drops in later. Alternative: close it under your placeholder ruling.
- **Where:** pipeline: the image-slot write on sgs/hero (no change to the block)
- **Kind and reach:** Your call Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Your answer; size S

### Q2. Eye Care colour photos and the no-photo tile (2 items: EC-110, EC-LF-21)

- **What is wrong:** The draft fakes a photo per colour by tinting its one photo with a CSS filter, and draws a brand-name tile when a product has no photo. The clone shows the real catalogue's single placeholder photo.
- **The change:** Recommended: close both as design-tool tricks; real per-colour photos replace them when the client supplies them (not tested: whether the clone could tint on a colour click). Alternative: build the no-photo tile into the lens flow summary (reusing the product card's no-photo tile).
- **Where:** site data (EC-110); sgs/choice-flow summary (EC-LF-21)
- **Kind and reach:** Your call
- **Start:** Your answer; size S

### Q3. Google reviews card: G icon or full Google logo (0 items: shared EC-076)

- **What is wrong:** The draft shows the small G icon; the clone and the finished site both show the full Google wordmark, because the block has no G-icon option. (The buttons sitting beside the score is a separate, real fault, in group B5.)
- **The change:** Recommended: accept the wordmark, as the finished site does: the block's own code notes that Google's display rules require the full wordmark on every review widget, so a G-only option would need Google's terms checked first. Alternative: check the terms, then add a 'G icon' option (off by default).
- **Where:** block sgs/google-reviews render-interior.php + block.json
- **Kind and reach:** Your call An extension: off unless a site turns it on, so no existing site changes.
- **Start:** Your answer; size S

### Q5. Eye Care's 'Glasses (soon)' menu item (0 items: shared )

- **What is wrong:** The draft's header has a fourth item, 'GLASSES' with a 'SOON' tag, and the footer says 'Glasses, arriving soon'. Neither the clone nor the finished site shows them, and no register item covers it.
- **The change:** Recommended: add it as an item, because the clone should match the draft; if you left it off the finished site on purpose, take the alternative and it stays out.
- **Kind and reach:** Your call
- **Start:** Your answer; size S

### Q4. Parked by you until the end of the round (1 items: IN-101)

- **What is wrong:** IN-101, as you asked.
- **The change:** Stays parked.
- **Kind and reach:** Parked
- **Start:** End of round; size none

## Block fixes (framework code, one block each)

Small changes inside one block's own code. Each can run alongside the others.

### A1. Colour names WordPress rewrites fall back to the text colour (3 items: IN-168, IN-139, IN-152)

- **What is wrong:** A palette colour named like custom-0a6e93 is defined by WordPress as custom-0-a-6-e-93, but SGS prints the unconverted name, so the colour silently falls back (teal pill labels, brand card text, form text on Indus).
- **The change:** Every place SGS builds a palette colour name uses WordPress's own naming function: the shared colour helper and the nine other builders that bypass it (PHP and JS). A small detector proves none is left.
- **Where:** plugins/sgs-blocks/includes/helpers-tokens.php::sgs_colour_value, src/utils/tokens.js, and the 9 emitters listed in D-verified F3
- **Kind and reach:** Fix A fix: lands on every site that uses it. The pages whose output changes are listed (render-scope) and checked before each site's next deploy. Output changes only where a colour is broken today; only the Indus clone has such names.
- **Start:** Build; size S

### A2. Icon list: bullet sits high and the row divider vanishes (3 items: IN-115, IN-116, IN-156)

- **What is wrong:** The list's bullet and its row divider both use the same hidden drawing slot, so the divider disappears, and the bullet's position ignores the row's padding.
- **The change:** The icon list draws its divider in the second slot (the option already exists; the pricing table uses it), and the bullet's offset adds the row padding.
- **Where:** block sgs/icon-list render.php + style.css (helpers-separators-line-css.php 'pseudo' option)
- **Kind and reach:** Fix A fix: lands on every site that uses it. The pages whose output changes are listed (render-scope) and checked before each site's next deploy. Today only one list (Indus clone home) uses the dot bullet.
- **Start:** Build; size S
- **IN-156:** The missing phone and email icons on the side card are checked after this lands; they may be a separate write.

### A3. Menu marks the wrong item as the current page (1 items: MM-165)

- **What is wrong:** On a product page the header highlights 'Subscribe & save', because its link differs only by ?sub=1 and the current-page test ignores the query.
- **The change:** The query is compared only when the menu link itself carries one, so tracking parameters never break the highlight. Same change in all three copies of the test (header menu, drawer menu, icon list). Whether the menu should hold that link at all is checked against the draft.
- **Where:** nav-bar-menu/view.js, nav-drawer-menu/view.js, icon-list/view.js ::markCurrentPage
- **Kind and reach:** Fix A fix: lands on every site that uses it. The pages whose output changes are listed (render-scope) and checked before each site's next deploy.
- **Start:** Build; size S

### A4. Form errors and the 'Sending...' label (3 items: IN-153, IN-154, IN-160)

- **What is wrong:** On error the browser's own popup shows together with the inline message, and the send button shows no 'Sending...' label while it sends.
- **The change:** Two new form settings, off by default: hide the browser popup (the inline message, its link to the field and focus on the first wrong field always stay), and a sending label (empty prints nothing).
- **Where:** block sgs/form view.js + block.json
- **Kind and reach:** Extension An extension: off unless a site turns it on, so no existing site changes.
- **Start:** Build; size M

### A5. Checkout terms line is bold (1 items: MM-138)

- **What is wrong:** The tick-box label weight leaks into the terms line.
- **The change:** The terms line's own settings win over the tick-box label weight.
- **Where:** extensions/commerce-look (sgsTerms* settings)
- **Kind and reach:** Fix A fix: lands on every site that uses it. The pages whose output changes are listed (render-scope) and checked before each site's next deploy. It reaches the live shop's checkout: its saved settings are read first.
- **Start:** Read the live checkout's saved settings, then build; size S

### A6. Mega panel opened from a link outside the menu (your ruling: every width) (1 items: EC-223)

- **What is wrong:** The footer's 'All brands' is plain unlinked text on the clone; the draft opens the brands panel from it at every width, even where the menu bar is hidden.
- **The change:** A link anywhere on the page can open a named mega panel, with the usual open/close behaviour (Escape closes, focus returns). The pipeline writes it where the draft has one.
- **Where:** block sgs/nav-bar-menu (shared/nav-interactivity) + pipeline
- **Kind and reach:** Extension An extension: off unless a site turns it on, so no existing site changes.
- **Start:** Build; size L
- **EC-223:** Corrected: the clone's footer 'All brands' is plain text, not a /shop/ link (the finished site has the /shop/ link).

### A7. Size guide pop-up title and padding (1 items: EC-146)

- **What is wrong:** The pop-up's title sits below the close button and its content padding is doubled.
- **The change:** Write the modal's title row and padding from the draft; the block change only if no setting exists.
- **Where:** pipeline:apply (modal chrome), block only if needed
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause first (setting or block); size S

### A8. Sign-in tick and forgotten-password link line up (1 items: EC-188)

- **What is wrong:** The 'Keep me signed in' tick and the Forgotten-password link do not line up; the link has no underline at rest.
- **The change:** Re-check on a fresh clone first: a fix for this row landed on 9 December (fabd50a29). Build only what remains; an underline option would be new and off by default.
- **Where:** includes/account/helpers-account-look-css.php
- **Kind and reach:** Fix A fix: lands on every site that uses it. The pages whose output changes are listed (render-scope) and checked before each site's next deploy.
- **Start:** Re-check first; size S

### A9. Brand list 'Show N more' on top of a scrolling list (1 items: EC-093)

- **What is wrong:** WooCommerce's 'Show N more' button appears over the brand list.
- **The change:** Check first whether the clone's calibration fixture brands (hidden products) are what make the list long; if so remove them from the clone's catalogue, else hide the button when the list scrolls.
- **Where:** clone catalogue data, or block sgs/filter-brands
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause first; size S

### A10. Cursor reveal on the ingredient cards (1 items: IN-113)

- **What is wrong:** The draft reveals each ingredient card under the cursor; the clone does not, and its cards are taller.
- **The change:** Check whether the existing cursor effect can drive the reveal; if not, a new effect (vanilla, off by default, with a reduced-motion rule and touch showing the card revealed).
- **Where:** motion effects (Spec 38)
- **Kind and reach:** Extension An extension: off unless a site turns it on, so no existing site changes.
- **Start:** Prove first; size M

## Fill: settings the pipeline writes on the wrong part or not at all

One owner, because these share the same pipeline files.

### B1. A part's look is written on the whole block, or as custom CSS, although the block has a setting for it (21 items: IN-017, IN-018, IN-019, IN-022, IN-023, IN-041, IN-032, IN-036, IN-033, MM-030, MM-061, MM-062, MM-046, MM-075, IN-012, IN-147, IN-164, IN-155, IN-158, IN-161, EC-089)

- **What is wrong:** The opening-hours card, map filter (applied twice), logo alignment, testimonial slider, arrow circles, form tile text, consent tick boxes, the brand search box (drawn twice) and the footer's gradient border (clipped by a written overflow rule) all get their look on the wrong element.
- **The change:** The leftover-CSS pass routes each such value to the block's own setting for that part, and never writes overflow:hidden on a block whose own setting paints outside it. First run the existing 'custom CSS a setting already holds' census on each clone: it lists every case.
- **Where:** scripts/computed-route/lib/fill-residual-css.mjs + fill-resolve.mjs; scripts/render-check/census/check-custom-css-has-setting.py
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Run the census, then build; size M
- **EC-089:** The clone's input already gets the same look from the theme; the copy on the wrapper is the duplicate, so no new block setting is needed.

### B2. Forms: the whole form in bold heading font, required stars, counter, step header, field pairs (12 items: IN-146, IN-151, IN-117, IN-120, MM-144, IN-148, IN-157, IN-149, IN-162, IN-166, IN-165, EC-220)

- **What is wrong:** The form root carries the tile label's bold heading font, so all text is bold and wider; the required star shows on every label (no stage ever writes it); the counter sits in a bold strip; the multi-step header and footer are not written; Apply fields stack instead of pairing; Eye Care's message box is about 68px taller.
- **The change:** One owner for the form writes, as separate changes: find and stop the font lift (neither file named so far writes it), write the required mark from the draft, the counter's place, the step chrome, the field pairing and the textarea spacing.
- **Where:** scripts/computed-route/lib/apply-family-form.mjs, fill-form.mjs, fill-form-buttons.mjs, apply-form-width.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove which writer lifts the font, then build; size M; after A1

### B3. The theme's default padding stays where the draft has none (5 items: EC-128, EC-132, MM-150, IN-059, MM-032)

- **What is wrong:** Sections keep the theme's 104px section padding or side gutter where the draft has zero (large gaps on the product pages, the Indus form section).
- **The change:** Two settings: the section's vertical padding and its full-width setting. First trace one wrapper to see whether the zero is read and dropped or never read; then write zero or full width where the draft has it.
- **Where:** scripts/computed-route/lib/fill-band.mjs, fill-resolve.mjs; SGS_Container_Wrapper adds the default
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause on one wrapper; size M

### B4. Gaps the draft shrinks at tablet and mobile stay at desktop size (4 items: IN-175, IN-093, IN-172, MM-073)

- **What is wrong:** Gaps, paddings, margins and grids the draft steps down at smaller widths keep the desktop value (for example a 72px gap where the draft has 16px at 375).
- **The change:** Trace IN-175 (gap 72 to 16) through the per-device writer to prove why the smaller value is not written, then fix that step.
- **Where:** scripts/computed-route/lib/fill-values.mjs (per-device write)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause on IN-175; size M

### B5. Single settings the block already has that Fill did not write (15 items: EC-148, IN-079, IN-141, IN-169, IN-170, IN-132, IN-060, IN-078, IN-096, MM-145, MM-146, EC-122, IN-056, MM-029, EC-076)

- **What is wrong:** Each item names one setting that exists but was not written: button text weight, slider arrows and dots, map pin, split banner widths, heading shrink-to-text, counter slots, order-confirmation link alignment, product tabs underline, brand tile hover tint, the marquee's sparkle, the Google reviews card's layout.
- **The change:** One pass, one builder: each row's setting is written from the draft.
- **Where:** pipeline:fill (each row names its setting)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build (check each row's setting first); size M
- **MM-029:** Re-aimed: the draft's pink sparkle sits between the phrases of the yellow marquee strip, and the clone prints none. The trust bar is fine; setting its separator to a sparkle (the earlier proposal) would add one the draft does not have.
- **EC-076:** This group fixes the buttons sitting beside the score: the score panel inside the reviews block is a shrink-to-fit flex box 619px wide (finished site 1282px), so the buttons sit beside it. The logo is question Q3.
- **EC-148:** The button text is weight 600 against the draft's 500; the drawn glyph is also bigger than the draft's (the finished site shares that).
- **IN-056:** The brand tile's blue hover tint is the gallery block's default overlay colour, written by nothing.

### B6. Layouts that change at the draft's own widths, not the standard 768 and 1024 (6 items: IN-137, IN-140, EC-095, IN-076, EC-006, EC-008)

- **What is wrong:** Column counts that change at the draft's own widths are rounded to the nearest device width (the Indus timeline is 2x2 at tablet in the draft, 4 across on the clone). On Eye Care, the header collapses to the burger at 1060px but the burger's look is written only below 1024px, so between 1024 and 1059 the burger is unstyled.
- **The change:** Two changes, designed together: column counts keep the draft's own width (fill-step-rungs), and the burger's look is written for every width the header is collapsed. Changing the shared device widths is not an option: it would move every header on every site.
- **Where:** scripts/computed-route/lib/fill-step-rungs.mjs; the per-device writer for the burger look
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Design first (largest change: do last); size L
- **IN-076:** Confirmed as worded: the draft's timeline is 2x2 at tablet; the clone stays 4 across.
- **EC-006:** Corrected cause: the 1060 collapse point is written exactly; the burger look lands below 1024 because the per-device writer uses the fixed device widths.

### B7. Icons: an arrow typed into the label, a brand glyph too thick, a lost gradient, the quote mark (6 items: MM-040, MM-035, EC-018, MM-149, IN-080, IN-126)

- **What is wrong:** A trailing arrow is typed into the button text instead of built as the button's arrow circle; the Instagram glyph is filled and given an extra stroke, so it looks thick; the Instagram card lost its gradient background; the quote mark above quotes is not set.
- **The change:** The icon writer builds the arrow as the button's own icon, writes brand glyphs without the stroke, keeps a custom icon's gradient background, and sets the quote glyph from the draft. Re-check EC-018 first: a brand-glyph colour fix landed on 10 December.
- **Where:** scripts/computed-route/lib/fill-icon.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

## Shop pages: the parts the pipeline cannot pair

Product, basket, checkout and sign-in. One owner (same data files).

### C1. Product page parts the pipeline has no name for (6 items: MM-154, MM-156, MM-157, MM-148, MM-155, MM-166)

- **What is wrong:** Pick a set's pack tiles, option pills, group box and picked colours, the order-confirmation item thumbnail and 'Paid' label, and the buy box's price list and cookie preview switches are not written, because the pipeline has no entry for those parts.
- **The change:** Add the missing part entries and the two buy-box switches (showLadder, pickHidePreview) to the part data files; the writer is unchanged.
- **Where:** scripts/computed-route/data/part-locators.json, part-look-modes.json
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

### C2. Parts the pipeline does know but did not pair with the draft (5 items: MM-139, MM-142, MM-143, MM-152, MM-160)

- **What is wrong:** The allergy note, coupon form, chosen delivery option, product photo frame, 'baked with love' tag and the add button's price and hover are listed parts, yet their look was not written.
- **The change:** Trace why the pairing failed for one of them, fix the pairing, then re-measure the rest. No new entries (they exist).
- **Where:** scripts/computed-route/lib/fill-part-look.mjs, fill-part-pairing.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause first; size M; after C1

### C3. Basket, checkout, cart drawer and sign-in values (13 items: MM-129, MM-134, EC-214, MM-140, MM-137, EC-213, EC-193, EC-195, EC-200, EC-185, EC-190, MM-024, EC-028)

- **What is wrong:** Vertical gaps, the step headings cut into the card's border, the quantity badge, the mobile 'Show order summary' bar, Eye Care checkout text values, sign-in sizes, the cart drawer's basket icon and empty state, and stray borders on the cart drawer.
- **The change:** Run the part-look comparison on each surface, then write the missing values. Eye Care's checkout (EC-193, 195, 200) is split by cause after the comparison.
- **Where:** pipeline:part-look checkout, cart, drawer and my-account surfaces
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Compare first, then build; size L; after C1, C2

### C4. Eye Care product page values (8 items: EC-107, EC-108, EC-131, EC-111, EC-114, EC-120, EC-121, EC-130)

- **What is wrong:** Image zoom on hover, the main photo shrunk to 38px by a wrongly written resting width, buy-box row spacing and the missing star row, call-out text sizes, and the related cards (bigger serif title, no star row, stacked price).
- **The change:** Five separate writes, one owner: image hover, resting width, buy-box spacing, sizes and related-card values.
- **Where:** fill-rest-width.mjs::restWidthWrites, motion writes, part-look-modes.mjs, template-piece-related.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M; after C2
- **EC-108:** This is also why the product page's main image area looks empty at 1440: the gallery column is 38px tall.
- **EC-130:** The finished site's related cards are worse than the clone's (wider, no star row), so the draft is the model here.

## Motion and hover

One owner for the motion writer.

### D1. Hover bound to the whole list or panel instead of each item (6 items: MM-034, IN-027, EC-023, IN-052, IN-069, IN-073)

- **What is wrong:** Footer link lists move as a whole list and per row as well as per link; cards and panels change as a whole where the draft changes one part.
- **The change:** The hover writer binds the effect to the element the draft binds it to.
- **Where:** scripts/computed-route/lib/fill-motion-parts.mjs, fill-motion-element.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build (proven on Mama's; check one Indus case first); size M

### D2. Hover colours and shadows not carried (7 items: MM-087, IN-085, MM-153, MM-163, IN-127, IN-001, MM-037)

- **What is wrong:** One item of a repeated set carries different colours from its siblings; offset-shadow hovers on product cards; link and icon hover colours (article link, burger lines, Instagram outline).
- **The change:** Three writes: per-item colours for repeated sets, the offset shadow at rest and hover, the hover colour per element.
- **Where:** pipeline:fill hover writers
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove the cause for the 'likely' ones; size M

### D3. Button movement and one-off effects (6 items: IN-159, EC-222, IN-067, MM-041, IN-072, EC-221)

- **What is wrong:** Button hover lift, grow or magnet differs; a float loop, an overshoot and a scale pop the draft plays are missing.
- **The change:** Diagnose each against the draft's motion, then write it through the existing motion presets.
- **Where:** scripts/computed-route/lib/fill-motion-element.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove first; size M

### D4. FAQ +/x icon: size, colour, spin and padding (5 items: MM-066, MM-098, EC-124, EC-125, EC-143)

- **What is wrong:** Mama's FAQ icon is 36px (finished site 18px), grey and off-centre; Eye Care's is the default chevron with no +/x spin; Eye Care Help answers are indented further than the heading.
- **The change:** Write the toggle's size and colour, the +/x turn for Eye Care, and the item padding.
- **Where:** scripts/computed-route/lib/fill-motion-carried-turn.mjs + accordion part settings
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M
- **EC-124:** Also: the draft puts the 'Good to know' block in the right column of a two-column layout (the finished site too); the clone stacks it full width.

### D5. Brand strips: pause on hover, edge fade, width (2 items: EC-066, IN-062)

- **What is wrong:** The Indus brand slider is capped narrow and does not move; Eye Care's does not pause on hover.
- **The change:** Write the marquee's settings from each draft (speed, hover pause rate, edge fade, width).
- **Where:** scripts/computed-route/lib/fill-motion.mjs (marquee)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

### D6. Drawer slide-in and the menu's staggered entrance (3 items: MM-013, MM-023, EC-013)

- **What is wrong:** Mama's drawer does not slide in and its items have no staggered entrance; Eye Care's small buttons enter as blocks.
- **The change:** Write the drawer's entrance and the item stagger.
- **Where:** scripts/computed-route/lib/fill-motion-stagger.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M

### D7. Header menu chevron (3 items: IN-005, IN-006, IN-007)

- **What is wrong:** The chevron does not spin when the menu opens (clone animates the wrong property in 0s), its weight differs, and its hover area is unsettled.
- **The change:** Write the caret's turn and weight; test the hover area on both sites before changing it.
- **Where:** pipeline:fill nav caret motion
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build (IN-006: test first); size S

### D8. Back to top button (3 items: IN-043, IN-045, IN-046)

- **What is wrong:** The arrow points right, has no hover turn or lift, and a stray line sits above it.
- **The change:** Write the icon's direction and hover, and drop the footer row border above it.
- **Where:** pipeline:fill icon part + footer row border
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

### D9. Timeline (4 items: IN-074, IN-098, IN-176, IN-177)

- **What is wrong:** The progress line does not draw on entrance and has no gradient; the media sits in the wrong place and the per-device layout differs.
- **The change:** Write the timeline's variant, progress line and tiers.
- **Where:** pipeline:fill timeline
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove IN-074 first; size M

### D10. Eye Care home hero: parallax and tint (3 items: EC-218, EC-219, EC-217)

- **What is wrong:** The parallax moves the whole hero (text and buttons included) and the image peeks out below the brand slider; the tint is a band over the lower part instead of the draft's whole-image gradient.
- **The change:** The parallax targets the background image only; the tint is written as the hero's overlay gradient.
- **Where:** pipeline:fill motion target + hero overlay
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

### D11. Contact tiles all show the picked look (1 items: MM-095)

- **What is wrong:** Every contact tile is yellow; the draft shows only the picked one yellow.
- **The change:** The selected-state writer tells the picked tile from the others.
- **Where:** pipeline:fill selected-state writer
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

## Wrong block chosen, or small inline pieces dropped

The stage that picks which block builds each part of the draft.

### E1. Small inline pieces dropped from text (9 items: MM-147, MM-058, IN-181, IN-182, EC-216, MM-081, IN-038, IN-125, IN-163)

- **What is wrong:** Bold words, a link at the end of a note (the allergens link), number prefixes, separator glyphs and a tick beside list items are lost.
- **The change:** The text writer keeps inline runs with their own look.
- **Where:** scripts/computed-route/skeleton.mjs (inline runs)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M

### E2. The wrong block is chosen for a part (16 items: EC-215, MM-018, IN-150, IN-118, IN-142, MM-042, MM-043, MM-039, MM-161, MM-162, MM-080, MM-085, MM-130, MM-131, MM-135, MM-078)

- **What is wrong:** A phone number built as a button that truncates; drawer buttons that shrink; 'Reply by' as loose buttons; a pill that is not a link; badges rebuilt as bare text; the wrong review style; product card pill and button; Help chips built as form pills instead of the FAQ's own filter chips; the basket and checkout page wrapper built as a hero, which clips the summary card's shadow; the Gifts note placed with fixed offsets.
- **The change:** Separate rules in the block-choice data, one per row, each checked against the block the finished site uses (the existing block-choice tool compares them). The page wrapper becomes sgs/container (it already allows overflow). Out-of-flow corner pieces use sgs/decorative-image with its position settings, as the finished Mama's site does (your ruling of 10 December: no new setting).
- **Where:** scripts/computed-route/data/skeleton-decisions.json; tools/block-choice.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build, one rule at a time; size L
- **MM-085:** Moved here: the finished site builds the Help chips with the FAQ block's own filter chips; the clone uses form option pills.
- **MM-130:** The wrapper choice comes from the skeleton's block rules, not the template-piece builder.

### E3. Lens flow: buttons and the prescription step (2 items: EC-LF-03, EC-LF-11)

- **What is wrong:** Back, Close and the WhatsApp note copy the draft's measured values wrongly; the prescription step's photo box and number grid are built as plain fields.
- **The change:** Two changes: the button values, and the prescription step's block choice.
- **Where:** skeleton-choice-flow.mjs + fill
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M

### E4. Checkout summary card and header pieces (3 items: MM-136, MM-141, MM-133)

- **What is wrong:** The 'Baked fresh for you' line sits outside the summary card, the dashed rule above Subtotal is missing, and 'Secure checkout' sits next to the logo and runs as a marquee.
- **The change:** Place the note and the totals wrapper inside the card, and lay out the checkout header from the draft.
- **Where:** scripts/computed-route/lib/template-piece-woo-layout.mjs, checkout header piece
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M
- **MM-141:** Reworded: the clone has the dashed rule above Total; the one above Subtotal is missing.

## Templates, menus, data and intake

Site-wide pieces: templates, breadcrumbs, menus, catalogue data.

### F1. Indus blog and article pages use the theme's default templates (5 items: IN-124, IN-131, IN-133, IN-135, IN-138)

- **What is wrong:** Each article prints a second default header (title, date, author, full photo) above its own banner, so the real banner starts about 2,400px down; the blog page is the theme's default list.
- **The change:** The site's own article and blog templates are built from the clone's own page tree. Two code paths could be at fault: prove which, then fix that one.
- **Where:** scripts/computed-route/lib/template-copies.mjs (PAGE_CONTENT) or site-build-plan.mjs::planBuild ('shell' branch)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove which path, then build; size M

### F2. Post cards use the block's defaults (3 items: IN-129, IN-130, IN-136)

- **What is wrong:** 'More from the blog' and the blog cards are a carousel with the block's default card look.
- **The change:** Write the post grid's layout and card settings from the draft. Measured after F1, because these cards sit in the replaced templates.
- **Where:** pipeline:fill post-grid writes
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** After F1; size S; after F1

### F3. Breadcrumbs: colours, weight and the middle step (6 items: IN-167, IN-111, IN-134, IN-122, IN-178, MM-151)

- **What is wrong:** Breadcrumb links are grey instead of navy and the current page is bolder than the draft's; the middle step repeats the page title ('Home / Apply / Apply') instead of the draft's section name; the product breadcrumb says 'Products' and underlines the whole trail.
- **The change:** Page breadcrumbs: the skeleton's breadcrumb rule writes the colours, weight and middle step (find why it did not). Product breadcrumb: the template piece writes the middle step. The block already has every setting.
- **Where:** skeleton-child-slots.mjs::trailSlots + skeleton-decisions.json; template-piece-breadcrumbs.mjs (product)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove why the colours were not written; size S; after F1

### F4. Menus, hours and links built from the wrong data (5 items: EC-015, MM-017, EC-152, EC-202, EC-048)

- **What is wrong:** Eye Care's drawer menu has the wrong names and no Size guide; Mama's drawer lists 5 rows where the draft has 7; the hours block swallows a label; the checkout shows shipping below the address; brand cards open the shop with no brand filter.
- **The change:** Five separate one-offs in the menus, hours, checkout order and link writers.
- **Where:** pipeline:site-build (menus step), skeleton hoursRows, flow-links
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M
- **MM-017:** Reworded: the clone drawer lists 5 rows (Shop, Gifts, Subscribe & save, Help, Contact); the draft has 7 (Shop all, Zookies, Taster Trio with '3 for £5', Gifts, Subscribe & save with '10% off', Help & FAQs, Contact).

### F5. Pages the intake read wrongly (2 items: MM-123, IN-174)

- **What is wrong:** Mama's account page was cloned as two pages instead of one sign-in-aware page; Indus FAQ answers (behind a click) were never read, so the page has no accordion.
- **The change:** The page map treats the account as one page, and intake reads content behind a click.
- **Where:** pipeline:intake (page map, closed-state read)
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M

### F6. Eye Care size measurements (1 items: EC-117)

- **What is wrong:** Size options lack the measurements under each letter: the catalogue has no per-size data.
- **The change:** The catalogue builder writes each size's measurements under a generic key and sets the buy box's existing sub-label setting to it (no eyewear names in framework code).
- **Where:** site data: lib/site-build-catalogue*.mjs; buybox pickerSubLabelMetaKey
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

### F7. Mega panels (7 items: IN-053, IN-054, IN-049, IN-048, IN-055, EC-040, IN-014)

- **What is wrong:** Two Indus panels are as wide as the others, the Brands panel has no border, the About panel stacks its picture card, the aside label stretches; Eye Care's brand cards have too much padding; the Indus drawer's mega panels differ (row labels, close button side, logo strip, picture tiles).
- **The change:** The Indus width, border and About fixes are already built (the resolve fixes are on main; 912fad185 is held): run a fresh intake of the four Indus mega surfaces, rerun, then re-measure. Write the aside pill and Eye Care's card padding.
- **Where:** intake.mjs --surfaces (Indus), held commit 912fad185; pipeline:apply mega family
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Fresh Indus mega intake first; size M
- **IN-049:** Re-check after the width fix: the extra height is the stacked picture card.
- **IN-014:** Now named: row labels small and numbered instead of large and white, the close button on the left, logo and contact icons in the body, no picture tiles under Sectors. Overlaps IN-009.

## Header and drawer chrome

Close icons, drawer strips, header row alignment.

### G1. Close cross drawn too big (3 items: MM-014, EC-022, EC-092)

- **What is wrong:** The close cross is 28px on both clones' drawers (finished sites 16 and 20px) and too big on the cart panel and filter.
- **The change:** The close-icon writer, which already tries this for the nav drawer, reaches the draft's size for all three.
- **Where:** scripts/computed-route/lib/apply-chrome-closeicon.mjs
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Prove why it misses, then build; size S

### G2. Drawer arrow circles and the top strip (2 items: MM-016, IN-009)

- **What is wrong:** Mama's drawer rows lack the white circle with an arrow; the Indus drawer's logo and contact icons sit in the body instead of the top strip.
- **The change:** Write the rows' trailing arrow circles and place the logo and icons in the drawer's top strip.
- **Where:** pipeline:fill + apply drawer
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size M

### G3. Header groups not pushed to their edges (3 items: MM-007, EC-010, EC-001)

- **What is wrong:** The header's side groups do not reach their edges: on Eye Care at 1440 the bag ends 105px short of the draft's and each left link is 24px wider.
- **The change:** Write the header row's spacing (justify-content) and link widths from the draft.
- **Where:** pipeline:apply header chrome
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S
- **EC-001:** Reworded: the main row stops short of the right edge (the Bag ends 105px before the draft's at 1440), and each left link is 24px wider. The left edge matches.

### G4. Indus drawer at tablet (1 items: IN-008)

- **What is wrong:** The drawer is full width at tablet with the panel pinned left.
- **The change:** Write the drawer's tablet width and anchor.
- **Where:** pipeline:fill nav-drawer tablet tier
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Build; size S

## Eye Care's own design tokens

The clone's snapshot only.

### H1. Eye Care's small text is 9.5px (1 items: EC-085)

- **What is wrong:** The extractor picked the wrong size scale (small 9.5px; the finished site has 14px). Mama's redesign snapshot shows the same pattern.
- **The change:** Fix the extractor's size-scale pick, re-extract Eye Care's clone snapshot and compare it with the current one before replacing it. Mama's live snapshot is never regenerated.
- **Where:** extract.py; sites/eye-care-ward-end/theme-snapshot.json
- **Kind and reach:** Fix This client's clone snapshot only; the finished and live sites keep theirs.
- **Start:** Build; size S

### H2. Add-to-basket toast has the plugin's default look (1 items: EC-027)

- **What is wrong:** The client's toast look was never read: the toast step is not built into the site run.
- **The change:** Build the toast step into the site run, guarded against protected sites, writing only the clone's snapshot. Mama's stays out of the first run (its live shop has no toast tokens).
- **Where:** scripts/computed-route/toast-read.mjs, site-run.mjs (Spec 48 FR-48-87)
- **Kind and reach:** Fix This client's clone snapshot only; the finished and live sites keep theirs.
- **Start:** Build; size S

### H3. Eye Care checkout tick boxes (1 items: EC-204)

- **What is wrong:** The tick boxes differ from the draft's.
- **The change:** Re-measure first: a fix for this item landed on 9 December. If a gap remains, write it through the checkout's tick-box settings. The site-wide tick-box token stays off for Eye Care, because it opens four known faults there.
- **Where:** part-look sgsCheckboxInput* settings
- **Kind and reach:** Fix Changes what the pipeline writes into future clones only; no live or finished site changes.
- **Start:** Re-measure first; size S

## Cause not found yet: measure first

No builder until one comparison of the finished site against the clone names the setting.

### Z1. Cause not found yet (16 items: MM-049, MM-091, MM-051, MM-096, MM-028, MM-044, MM-063, MM-164, IN-128, IN-171, IN-173, IN-145, IN-179, IN-183, EC-073, EC-075)

- **What is wrong:** Image ratio and fit, flex alignment, strip heights, link weight, Mama's product cards that should scroll sideways at 375, the Indus 'All articles' link position, three Indus spacing one-offs, the Indus range cards' height, the Indus header links all blue, and Eye Care's home card grid.
- **The change:** Run the finished-site-against-clone comparison (tools/hand-vs-clone.mjs) on each, which names the setting that differs; each then joins the group its cause belongs to.
- **Where:** scripts/computed-route/tools/hand-vs-clone.mjs
- **Kind and reach:** Diagnose
- **Start:** Compare first; size S
- **IN-179:** Kept open: the clone's range cards are 387x389 and 226x305 at 1440 against the draft's 403x138 and 235x162 (an earlier check measured the inner element). The finished site shares the fault.
- **IN-183:** New, found by the panel: the clone's menu links are rgb(10,126,168).
- **MM-164:** The finished site's card row scrolls sideways at 375; it is the model.
- **IN-145:** The finished site shares this fault; the draft is the model.
