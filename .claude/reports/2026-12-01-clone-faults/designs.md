# Clone fault designs: one per cause (3 December 2026)

For each of the 23 causes in `reconciliation.md` this gives what actually produces the fault, the designed solution, why it is the widest fix and not a patch, and the automatic check that stops that kind of fault returning. Nothing is built yet.

**How these were made, and how far to trust them.** A helper read the code for each cause and drafted the design (Opus for the shared mechanisms, Sonnet for the lists of small rules). A separate checker re-opened every factual claim against the code and the clone outputs, and the author rewrote what it faulted. A second checker then checked only those rewrites, because the first check never saw them. The second check found real problems in most designs. Its corrections were not sent back for another rewrite, since that text would again be unchecked: they are stated under each heading as "Corrected after the second check", and in the builder's file the second check is printed in full under each design and wins wherever it disagrees with the design's text. I read every design, spot-checked the checkers' findings that change what you decide, and wrote Design 0 myself.

**Where the evidence per item is.** `reconciliation.md` section 2 lists every item with its measured draft-against-clone values and its proof. `designs-technical.md` beside this file holds each design's builder part: the mechanism traced through the code, a table of every sub-cause with its evidence, the other instances found by searching, the tests, the claims that were checked, and the second check.

**How to answer.** Reply with the design numbers you approve, and for any you send back, what to change. "Approve all" works. Each of your calls below carries a recommendation.

**Sizes.** Each design gives a size in hours and commits. The hours are the helpers' cautious figures; this kind of work has been running several times faster than such figures, so read the commit counts as the real measure.

## Your calls

Each is explained in its design. A recommendation is given with every one; "approve all" accepts the recommendations.

- **New settings (all designs):** approve the settings that truly do not exist, listed in "New settings proposed" below; each is off by default. There are 15: 5 your finished sites already need or sidestep (Custom CSS today, or a different block), 8 your finished sites were built without (small; built last), 2 that wait on another fix. Settled on 3 December: the footer heading above a link list goes back to being its own block; the Indus side panels link through their button; the Indus heritage row stays a timeline and the timeline block gains the hover switch the steps block has, with the circle's hover ground as a setting (both approved). Recommend: approve the other 13.
- **Design 0:** may a reclone be called finished without the comparison (recommend no), and the split of the 41 earlier "Bean's choice" rulings (recommend as sorted).
- **Design 2 (Inner parts not matched):** when the draft draws an inner part (an arrow, an icon, a badge) and the pipeline cannot find it on the clone, should the whole run stop, or only that page fail its sign-off? Recommend: stop the run when a client's count of these rises above today's frozen count (through Design 0's stop list), so a new miss is never quiet and the misses already known do not block work while they are cleared.
- **Design 3 (Wrong block chosen, or a piece absorbed or cut):** the Indus footer's gradient top line and glow (IN-015, IN-036): let the footer block accept decorative layers, as the hero does (a block change, no new setting, so no other site changes), or write them as Custom CSS as the finished site does? Recommend: decorative layers, because the draft holds real elements and that is the route that works for any draft.
- **Design 4 (The setting list is wrong or incomplete):** Mama's taller strip (MM-001 to MM-003, and MM-028): a badge the draft draws as plain words becomes the bare-icon badge style, which has no fixed height (recommended; no new setting), or a new "badge minimum height" setting?
- **Design 6 (Layout values with no home):** one left. EC-155: when a draft dropdown's first option is a prompt ("What can I help with?") treat it as the placeholder, not a real choice, and record each use. Recommend: yes. The other two are settled by the audit: "Secure checkout" on the right (MM-133) uses a layout setting that already exists, and the pinned pieces (MM-078, MM-082, EC-162) are part of the settings rule above.
- **Design 8 (Leftover CSS on the wrong box):** 185 values that change with screen width were written as leftover CSS on blocks that have a per-device setting for that property; that silent route is what broke IN-057 and IN-108. The second check found that for 155 of them the setting sits on a different part from the one the CSS paints, so it is no home for the value. Refuse the 30 whose setting is on the same part (those runs stop until the per-device route writes them), or keep writing all of them as CSS for now? Recommend: refuse the 30.
- **Design 12 (Movement missing or wrong):** Mama's draft keeps its trust bar on one row and hides the claims that do not fit; the clone wraps them onto more rows; the finished Mama's site scrolls them. Follow the draft exactly (the claims that do not fit are not shown), or scroll them so all are seen? Recommend: follow the draft, and put "scroll" on Mama's polish list if you prefer it.
- **Design 14 (Values that change with width):** Eye Care's shop grid changes its cards per row at different widths from the draft (EC-095). One "minimum card width" value (small; the gap cannot change per width), or a new per-width columns setting (larger, exact)? Recommend: minimum card width, and the run refuses when no single value fits the draft.
- **Design 16 (Indus mega menus):** reading Indus's mega menus from their outer box fixes your seven items but also turns the Sectors panel from a plain container into a proper mega panel. Your earlier approval of Sectors covered its background, which is kept; the second check found its gradient and padding most likely stay where they are, so mainly its width moves to the panel's settings. Re-root Sectors too? Recommend: yes, with a before and after picture for you.
- **Design 22 (Lens flow):** should the pipeline ever write a lens price list onto a live client site? Recommend: no. It writes prices on clone and test sites only; a live shop's prices come from the client.
- **Design 23 (Site data and catalogue):** two. (1) IN-003, the WhatsApp button: you remembered a shine sweep on hover, but the draft's own code darkens the green and lifts the button 3px, and the clone does the same (both measured going from rgb(37,211,102) to rgb(30,190,90)). The shine comes from an earlier hand-build ruling (D-37). Recommend: leave the clone as the draft has it and move D-37 to the Indus polish list (Design 0). (2) EC-190, the privacy line under the register form: the draft has none; your earlier ruling was one short line with a link. Recommend: the site build writes the client's own line when one has been decided, and lists it for you when it has not.

## Bean's answers of 4 December (the eight designs that change a shared mechanism)

All eight are approved.

Bean's answers on the other calls (4 December):

- **Design 0:** approved (a reclone is not finished without the comparison; the 41 earlier rulings sorted as proposed). The design stays parked until it is picked up.
- **Design 3:** Bean asked how the finished Indus site draws the footer's gradient line and glow. Read on `local-indus` (footer post 205, `sgs/site-footer`): both are the footer's Custom CSS (`sgsCustomCss`): the line is a 5px `::before` strip with the draft's four-stop gradient, and the glow is a radial-gradient `background-image` on the footer itself (a 368px circle 80px in from the top right, the draft's colour). No setting or layer is used. Recommendation unchanged: the footer accepts decorative layers, so the clone writes the draft's two real elements as layers a client can edit in the inspector; Custom CSS gives the same pixels but no control (the rule that every customisable property has one). Waiting on Bean.
- **Design 6:** approved (a dropdown's prompt first option is its placeholder).
- **Design 12:** Bean's rule is that every trust bar, whatever the draft, scrolls as a ticker once its claims no longer fit. The block already does this: a trust bar inserted in the editor starts with the "Ticker" overflow choice, a marquee layer that runs only when the claims overflow (`belowBreakpoint: overflow`, `includes/motion/data/trust-bar-default-ticker.json`, `src/blocks/trust-bar/overflow-choice.js`), and the finished Mama's header bar has it. The clone builds blocks from code, not through the editor, so its Mama's header bar (`local-mediatest-rc-mm` post 6179) has no marquee layer and wraps. Fix: the clone writes the same default ticker layer on every trust bar it builds, unless the draft runs its own marquee. This replaces the recommendation to follow the draft's hidden overflow.
- **Design 14:** Bean asked whether one minimum card width can match each draft, and how the finished shops match the draft's cards per row without new settings. Measured in Chromium at 15 widths from 375 to 1920 on both drafts, the live shop and eye-care-test (read-only; `E:/sgs-tmp/probe-d14/`). The minimum card width is the existing Customizer setting `sgs_shop_card_min_width` (theme `inc/shop-filters-layout-settings.php`; the grid is `repeat(auto-fill, minmax(min, 1fr))`). **Mama's:** the draft is fixed counts (2 columns below 768, 3 from 768, gaps 14, 22 and 28px). The finished shop matches at every width only through Custom CSS on its shop template (`archive-product`, id `shop-grid-tiers`: `repeat(2|3, minmax(0,1fr))` per width); no single minimum width can give 3 columns both at a 704px row and a 1240px row (the best, about 290px, shows 2 from 768 to 989), and the gap is one value. **Eye Care:** the draft is auto-fill itself (150px minimum and 10px gap below 768, 250px and 18px from 768) with the filter rail from 1060. eye-care-test sets 250px, 18px and the narrow-screen grid (the earlier note here that the setting was unset read the local copy of eye-care-clone-test, `local-eye-care`, by mistake) and matches except at 890 to 1059 (its filter rail shows from the default 782, the draft's from 1060: the existing `sgs_shop_filter_drawer_breakpoint` setting fixes it) and 510 to 767 (the draft's 150px minimum gives 3 or 4 narrow cards there; one minimum cannot hold two values). **Revised recommendation:** the shop grid's settings become per device: a column count (a fixed number, or unset for auto-fill), a minimum card width and a gap, each for desktop, tablet and mobile, unset by default so every site renders as today. The clone writes fixed counts where the draft fixes them (Mama's) and per-device minimums where the draft uses auto-fill (Eye Care), and sets the filter drawer breakpoint from the draft. This replaces both earlier options. Waiting on Bean; changing eye-care-test's drawer breakpoint is also Bean's call (a protected site).
- **Design 16:** Bean asked how the finished Indus site builds the Sectors mega menu. Read on `local-indus` (post 157): it is already an `sgs/mega-panel`, with its width (`maxWidth` 1080px), gradient (`panelBgGradient`), padding (`panelPadding` 28px), border, radius and shadow all as panel settings and a four-column card grid in an inner container; no Custom CSS. The other three panels (About, Brands, Trade) are built the same way. So the design matches the finished site, and the second check's note that the gradient and padding stay on the inner grid is wrong: they move to the panel too. Recommendation: re-root Sectors with width, gradient and padding on the panel, as the finished site has, with before and after pictures. Waiting on Bean.
- **Design 23:** approved (the WhatsApp hover follows the draft, the shine goes to the Indus polish list; the register form's privacy line is written when decided, listed when not).

Bean's second answers (4 December, later), with what the code showed:

- **Design 12:** approved: every trust bar the clone builds gets the default ticker unless the draft runs its own scrolling.
- **Design 16:** approved: Sectors is re-rooted as the finished site builds it (width, gradient and padding on the panel), with before-and-after pictures.
- **Design 14:** approved as a responsive object like the other settings: column count (a number, or unset for auto-fill), minimum card width and gap, each per device, unset by default. With a mobile minimum of 150px and a 10px gap, Eye Care's 510 to 767 band also matches (one value could not).
- **Design 3, revised by Bean:** the line is the footer's own top border with a gradient, and the glow is an `sgs/decorative-image` with no picture: its fill (`layerBackground`, `backgroundColourGradient` holding the radial gradient), its shape and its edge positions draw the disc, and a layer with no media renders when a fill gives it something to draw (`block.json::_comment_box`). Two block changes come with it. (a) A fix, built on `main` in `32608d2a5` (5 December, Spec 02 FR-2-52), not deployed: `includes/helpers-tokens.php::sgs_border_gradient_css` takes a `{top,right,bottom,left}` width and pads the ring by each side's own width (an unset side is 0), so a top-only gradient border paints only the top (read in a browser on the local canary copy at 375, 768 and 1440). It applies to every block with a gradient border and uneven sides; render-scope lists those pages before each site's next deploy. (b) `sgs/site-footer` accepts `sgs/decorative-image` beside its rows (its `allowedBlocks` is rows only). A border adds its width to the box where the draft's strip sits over the padding, so Fill takes the strip's height off the top padding.
- **Drawer breakpoint:** Bean is right that the snap rule (Spec 48 FR-48-50) applies: the draft's 1060 is 36px from the 1024 tier, so the clone writes 1024 to `sgs_shop_filter_drawer_breakpoint` with a `breakpoint-snap` ledger entry (the earlier note here said 1060). The theme default 782 is not a draft value (WordPress's admin width), 14px from the 768 tier; whether the default becomes 768 and whether eye-care-test is set to 1024 are Bean's calls (below). Read on the local mirrors: no site sets the option, so the live shop and eye-care-test both switch at 782.

Built 4 December (not deployed; merged to main, browser-checked on the local canary copy): EC-194, MM-143 and MM-140 (the checkout's step connector, radio circle and step title fill), EC-007 (the cart pill's icon and word per device), EC-LF-16 (the choice flow '?' toggle hover and ground; the clone's applier half stays for Solve), EC-092 (the shop filter drawer's close icon size and thickness, and the menu drawer's thickness), IN-073 (the timeline date's hover trigger and the year ring's hover ground), D14 / EC-095 (the shop grid's columns, minimum card width and gaps per device, as separate number settings per device because the Customizer has no per-device control) and the D3 footer layer (the footer accepts `sgs/decorative-image` layers; the clone half waits for Solve)). Two things the browser check showed, both fixed the same day and not deployed: a cart pill device with both its icon and its word off now shows its count, zero included, instead of an empty pill; and a footer holding a layer clips sideways overflow (`overflow-x: clip`), so a layer placed past the footer's edge no longer widens the page.

The proposed settings, Bean's answers:

- **EC-007:** no new style value. The cart already sets its trigger style per device (`triggerStyle`, `triggerStyleTablet`, `triggerStyleMobile`) and the pill can show its icon (`pillShowIcon`, one value for every device). The pill's icon and its word each become per-device, so a pill with its icon and no word on phones is the pill style with the word hidden there.
- **EC-LF-16:** Bean asked why the hover was not there already. It should be: the shared colour row (`src/components/colour-variants/textRow.js`) takes `hover` and `gradient` attributes, and `src/blocks/choice-flow/colour-rows.js` passes only `base` for the '?' toggle and its border. The block gains the hover and gradient attributes and passes them; a sweep finds every colour row on an element with a hover state that passes only `base` (detector first, `.claude/skills/migration-method/SKILL.md`). The pipeline half (hover written onto the whole step) stays a fix in the applier.
- **EC-092:** the size control Bean remembers is the menu drawer's (`sgs/nav-drawer` `closeIconSize`). The shop filter drawer's close button is drawn by the theme (`shop-filters-first-paint.php::shop_filters_icon`, a fixed 20px icon with stroke 2) and has neither. It gains a size and a thickness, the thickness on the shared single-value unit control; the menu drawer gains the same thickness setting so both close buttons offer the same controls.
- **EC-194, MM-143, MM-140:** approved as proposed.
- **MM-017:** waits for the drawer extra-layer fix (Bean). **MM-136, EC-089:** come back once the fix each waits on lands (the note's placement; Design 2's pairing).

Bean's answers (4 December): the drawer default becomes 768 (built) and eye-care-test is set to 1024 (done on the site). Bean then asked that every shared border setting work per side and per device with a hover colour and the nine styles; that work is `plans/archive/2026-12-04-border-settings-responsive.md` and includes the Design 3 ring fix.

- **Design 1, shop looks:** approved.
- **Design 2, inner parts:** approved, with a change: a part the clone cannot pair is logged and the run carries on; it never stops the run. Because a log nothing reads is how 2,633 such misses went unnoticed (Design 0, which would have counted them, is parked), each run's summary prints the count of unpaired parts per client and its rise or fall since the previous run, so a new miss is seen without stopping anything (added in the main session, 4 December; Bean can drop it).
- **Design 4, setting list:** approved apart from Mama's top strip, where Bean asked what the badge styles mean and why the finished site's strip is right. Answered from the finished site (local-mamas, header post 178): its trust bar uses the existing `badgeStyle: "icon-bare"` (claims as small icons and words, no box) with `minHeight` 0; the clone chose `text-only`, which gives every claim its own box with a 36px floor. So the recommendation stands with no new setting: where the draft's claims have no box, the proposal picks `icon-bare`. Approved by Bean, 4 December.
- **Design 5, block code:** Bean noted that most of these were found to need no new setting. That is right: the header phone (IN-121, EC-010) uses settings the header row already has, and the change is in the row's stylesheet, which lets every child shrink below its content. The hide rule itself carried over (draft and clone both hide the number below 1160px); the fault is between 1160 and 1279px, where the draft shows the whole number and the clone cuts it to an ellipsis. Approved by Bean, 4 December.
- **Design 7, spacing:** approved (Bean confirmed his second "5 - Yes" meant 7).
- **Design 8, leftover CSS:** Bean asked whether the per-device rule is failing. It is tried first (`lib/fill-width-ladder.mjs`, rung 2: a per-device setting on the same part, with a threshold within 5% of 768 or 1024 snapping to the tier); in 30 places it misses a setting that is on the same part and falls back to a Custom CSS width rule without a word, and that rule then beats the block's own layout (IN-057, IN-108: the hero's gutters). Revised recommendation, in line with Bean's Design 2 answer: for those 30, write no Custom CSS, log each miss and let the run carry on, so the per-device route is fixed instead of hidden. Approved by Bean, 4 December.
- **Design 11, defaults left on:** approved.
- **Design 22, lens flow:** approved. Prices and pictures are cloned as placeholders for the testing and design phases; nothing is ever cloned to a live site, so no live-site rule is needed beyond the existing protected-site guard.

## The designs at a glance

| # | Design | Your items | Size | Second check (of the rewritten parts) |
|---|---|---|---|---|
| 0 | Keep fixed things fixed (the comparison on every reclone) | all | 6 commits | written by the main session |
| 1 | Shop looks thrown away or never read | 67 | about 5 hours of an AI coding session; 12 commits. | 7 of 10 rewritten points hold; 3 corrected |
| 2 | Inner parts not matched | 64 | about 4 hours of AI coding session (smallest plausible), 7… | 6 of 8 rewritten points hold; 2 corrected |
| 3 | Wrong block chosen, or a piece absorbed or cut | 40 | about 10 hours, 33 commits. | 7 of 15 rewritten points hold across Designs 3, 18 and 20; the rest corrected, most of them wording |
| 4 | The setting list is wrong or incomplete | 36 | 13 hours, 10 commits. | 19 of 25 rewritten points hold across Designs 4 and 13; 6 corrected |
| 5 | Block or theme code needs a change | 33 | about 12 hours, 16 commits. | 23 of 27 rewritten points hold across Designs 5 and 11; 4 corrected |
| 6 | Layout values with no home | 24 | about 16 hours, 18 commits. | 6 of 13 rewritten points hold across Designs 6 and 23; 7 corrected |
| 7 | Vertical spacing vanishes | 22 | 2 hours, 3 commits. | 12 of 17 rewritten points hold across Designs 7 and 8; the count of 561 lost gaps on 199 boxes was reproduced |
| 8 | Leftover CSS on the wrong box | 16 | 12 hours, 9 commits (the rule test alone about 4). | checked with Design 7 (12 of 17 hold across both); 3 parts corrected |
| 9 | Eye Care mega menus | 13 | 2 hours, 5 commits. | checked with Design 12; counts reproduced |
| 10 | Hover and picked states | 10 | 10 hours, 7 commits. | 21 of 28 rewritten points hold across Designs 10, 14, 17 and 19; 7 corrected |
| 11 | Defaults left on | 8 | about 7 hours, 5 commits. | checked with Design 5 (23 of 27 hold across both); 1 corrected |
| 12 | Movement missing or wrong | 9 | 3 hours, 8 commits. | 14 of 23 rewritten points hold across Designs 9, 12, 16 and 21; 9 corrected |
| 13 | Left-aligned text centred | 9 | 4 hours, 3 commits. | checked with Design 4 (19 of 25 hold across both) |
| 14 | Values that change with width | 8 | 15 hours, 8 commits. | checked with Design 10; 2 corrected |
| 15 | Shop filter wording, breakpoint, looks | 8 | about 4 hours, 6 commits. | checked with Design 22 (7 of 12 hold across both); 4 corrected |
| 16 | Indus mega menus | 8 | 3 hours, 6 commits. | checked with Design 12; 3 corrected |
| 17 | Tilts sit straight | 6 | 3 hours, 3 commits. | checked with Design 10; 3 corrected |
| 18 | Dead links and empty pop-ups | 6 | about 2.5 hours, 4 commits. | checked with Design 3; 1 corrected |
| 19 | FAQ open look | 5 | 4 hours, 4 commits (the contrast read is counted in the… | checked with Design 10; 3 corrected |
| 20 | Address, hours, social icons | 4 | about 1.5 hours, 3 commits. | checked with Design 3; 3 corrected |
| 21 | Indus pages squash on scroll | 2 | 1 hour, 3 commits. | checked with Design 12; the fix as written would not have worked |
| 22 | Lens flow | 20 | about 15 hours, 16 commits. | 7 of 12 rewritten points hold across Designs 15 and 22; 5 corrected |
| 23 | Site data and catalogue | 10 | about 11 hours, 10 commits. | checked with Design 6; 3 corrected |

## The order I would build them in

Your items first, most items explained first, except where one design is the ground another stands on:

1. **Design 0** (the comparison and the checks file), so every later fix is measured red before and green after.
2. **Design 7, spacing** (22 items): the smallest large win, a lost fix brought back.
3. **Design 4, the setting list** (35 items) and **Design 2, inner parts** (64 items): Fill can only write what the list describes and can only read parts that are matched, so designs 1, 8, 11 and 6 lean on these two.
4. **Design 1, shop looks** (67 items), then **Design 22, lens flow**, because both end in the shop working: a product can be added to the basket and the lens price is charged.
5. **Design 8, leftover CSS**, **Design 11, defaults left on** and **Design 13, left-aligned text**.
6. **Design 3, wrong block chosen** and **Design 6, layout values**: many small rules, each its own commit.
7. **Design 5, block and theme code**: each change is checked on the other sites before their next deploy, and the shop ones reach the live shop.
8. The remaining small designs (9, 10, 12, 14 to 21, 23), then a from-blank reclone of all three clients through the complete route with the comparison, then your eye check.

## New settings proposed: the audit you asked for

You asked on 3 December how many items are still labelled as a settings gap, and whether each was checked against the finished site, the block code and the database. They had not all been, so one audit re-opened every proposal in the ten design drafts that adds something to a block or the theme. Each was checked in four places: the framework database, the block's own code, the theme, and how the finished site gets the look. I re-read a sample of its findings in the database and the saved blocks myself, and they held. Full table: `E:/sgs-tmp/tmp-review/reconcile/designs/new-setting-audit.md`.

**The audit's result: of 63 proposals, 11 are settings that truly do not exist.** Writing the from-the-draft rule for the twelve looks the finished site builds another way (below) added six more. Then, on your question of 3 December, every one of the 17 was compared with how the finished sites build that piece today, and two fell away (the list heading and the drawer-only link, both approved by you on 3 December): **15 new settings**. The timeline keeps its block, on your word, and gains the hover switch the steps block already has. The comparison is the last table of this section.

| Verdict | Proposals | What happens to them |
|---|---|---|
| The setting already exists | 25 | The proposal is withdrawn. The pipeline writes the existing setting. |
| Not a setting at all | 15 | A fault in a block's stylesheet or code (a fixed value, two rules colliding). Fixed there; no new control. |
| The finished site uses a different block or layout | 6 | A from-the-draft rule each, below. |
| The finished site uses Custom CSS | 6 | A from-the-draft rule each, below. |
| Genuinely missing | 11 | Listed below for your approval by name. |

Where this section and a design's own text disagree, this section wins: the designs were written before the audit.

**Withdrawn because the setting exists (25).** The ones you would recognise: the header's column setting (IN-121, EC-010); the product card's tag pill and button shadow (MM-074); the gap between burger bars (EC-008, where the clone wrote a different setting by mistake); the mega menu's alignment (EC-037); the resting tilt (MM-025, MM-055, MM-070: the setting exists and the finished Mama's site uses it); sideways scrolling on phones (MM-056); the round arrow on a button (MM-040, MM-075); the trust bar's padding (MM-028); "Secure checkout" on the right (MM-133: the bar's existing layout setting does it, so the new alignment setting planned for 91 blocks is dropped); the shop's toggle and price slider looks (EC-081, EC-090: existing presets cover them); the cart's four hover settings (EC-023); list columns, opening status, the map filter and column separators (IN-019, IN-029, IN-032, IN-038, MM-029).

**Genuinely missing (11): each is off by default, so no other site changes.**

| Item | The new setting | Note |
|---|---|---|
| EC-007 | Cart button on phones: a "pill with icon" style | The finished site fakes it with Custom CSS |
| MM-017 | Drawer menu badge: font family | |
| Lens flow (EC-LF-16) | Info toggle: hover colour and hover ground | |
| EC-092 | Drawer close icon: size and line weight (theme) | The finished site has the same fixed look |
| EC-194 | Checkout steps: show or hide the connecting line, and its colour | |
| MM-143 | Checkout radio circles: their look | |
| MM-129 | Gift order block: outer margin | |
| MM-132 | Gift order block: vertical alignment of the switch row | |
| MM-140 | Checkout step title: background | Smaller than designed; an existing margin setting holds the offset |
| MM-136 | Commerce note: a plain variant | Open until it is checked whether the note can sit inside the totals block as plain text |
| EC-089 | Shop filter search box: padding and font size | Decide after Design 2 is built; the clone currently puts the box's border on the wrong element |

**The twelve looks the finished site builds another way: the rule that reaches each from the draft.** The audit found six looks where the finished site uses Custom CSS and six where it uses a different block or layout. On 3 December you ruled that the finished sites are the reference data for working out the pipeline's logic, not a thing to copy. So each look was re-opened in the draft, the finished site and the clone's run output, and given a rule of the form "when the draft shows this, this stage writes that", which must work for a client with no finished site. I checked the findings that change a recommendation against the code and saved blocks. **The result: eight need no new setting, and four are settings after all** (six at first; the comparison with the finished sites took out the list heading and the drawer-only link), which takes the genuinely missing settings from 11 to 15. Three of my earlier recommendations are reversed and marked.

| Item | What the draft shows | The rule (what the pipeline does) | New setting? |
|---|---|---|---|
| MM-001 to MM-003, MM-028 trust strip height | Badges that are plain words: no ground, border or radius | A badge with no box paint in the draft is a bare badge, so the proposal picks the bare-icon badge style, which has no fixed height. Today it picks the pill style and writes zeros to cancel the pill. | No |
| MM-130 hero shadow cut off | A card with a hard shadow; nothing in the draft clips it | Fill reads whether the draft clips, for any block that clips by default, and writes "do not clip" when the draft does not. Today it reads this only when the draft declares it. | No |
| MM-078, MM-082, EC-162 pinned pieces | An image placed on a corner with no description text; a bar pinned to the bottom of the map | Three gaps. A corner-placed image with no description is a decorative layer, which already has position settings (the file name "logo-round" made the proposal call it a logo). A pinned position is written together with its offsets or not at all (today the offsets were written without it). The tilt follows Design 17. | No |
| MM-042 words centred over a sticker | A sticker that centres its own two lines of text | A decorative layer whose draft element centres its children gets one inner container carrying that layout and height. | No |
| IN-059 hero labels start further in | A row of labels with no side padding, flush with the heading | A nested container whose draft box fills its parent with no side padding is written as full width. Why Fill's existing gutter logic stayed silent here is not yet traced. | No |
| IN-015, IN-036 footer gradient line and glow | Two empty elements placed on the footer's top edge and corner | They stay on the footer as decorative layers. Today the footer step moves every placed element into the bottom row, which is right for a floating button and wrong for these. The footer block must accept such layers, as the hero already does. **Reversed:** I recommended Custom CSS; the draft holds real elements and the layer mechanism exists, so layers are the general route. | No (a small block change) |
| IN-052 whole side panel is the hover surface | The whole card is one link in the drawer only; on desktop only the button is a link | The step that builds the side panel writes the drawer card's whole-card link on the shared panel, which also shows on desktop. It stops, and the button carries the link in both places. The finished Indus site has the same whole-panel link on About and Trade, so it shares this fault. The cost of no setting: in the drawer the tap area is the button, not the whole card. **Reversed again:** a drawer-only link setting would be exact, but nothing else needs it, so it is left out until you ask for it. | No (approved 3 December) |
| IN-085 number ring and shadow | A 4px white border and a shadow on each number | First the number is matched to the draft's number (Design 2; today it is left unmatched). Then the border and shadow need a home. **Reversed:** I recommended Custom CSS, but Design 5's own safeguard stops a run that writes leftover CSS for a border, so the two clashed. | Yes: number border and number shadow on the steps block |
| MM-031 list heading colour | A heading with its own colour above a list of links | The heading stays its own block above the list, as it did until 22 November and as the Indus clone still builds it (where the heading's gold and capitals cloned correctly). The rule that folds a footer heading into the list is switched off: the list's heading part has no colour setting, so by the fold-or-keep-separate rule the fold was never safe. This also restores Eye Care's footer headings (EC-034), which were right on 28 October. **Reversed again, on your suggestion; approved 3 December.** | No |
| IN-073 timeline date hover | Circles holding a year, each with its own hover (enlarge, ground, text colour) | The timeline stays a timeline (your word, 3 December). Two of the three hover looks already follow the circle on the clone: the enlarge (a motion setting on the date) and the ground (leftover CSS on the date). Only the text colour follows the whole block, because the block's code wires every text hover colour to the whole block. Measured: with the pointer anywhere on the timeline all four years turn white, on white. The fix is the switch the steps block already has (hover follows the whole block, as today, or the date itself), and the pipeline writes "the date itself" when the draft's hover sits on the circle. The circle's hover ground becomes a setting beside it, so it stops riding in leftover CSS. The line (IN-074) needs no new setting: colour and gradient settings exist and were never read. | Yes (approved 3 December): the date's hover surface, and the circle's hover ground |
| EC-203 checkout radio circles | Options with no circle | An option with no indicator in the draft writes "hidden". Custom CSS is not possible: no pipeline stage writes Custom CSS on the checkout page. | Yes: show or hide the indicator |
| EC-211, EC-213 summary placement when stacked | The summary follows the pay button when stacked | The draft's stacked order is read and written as a placement. Same reason as above. | Yes: summary placement when stacked |

Two findings from this pass that correct the audit: the finished Mama's site places the gift note logo with the decorative image's own position settings, not Custom CSS; and the finished Eye Care site has no directions link at all (its map is the live map), so EC-162 has no finished-site evidence and rests on the draft alone.

**Facts recorded earlier that the audit found wrong** (corrected in the item rows): the finished Eye Care header's cart is an icon on phones, not a pill at every width (EC-007); the finished Eye Care checkout numbers its steps (EC-194) and hides its radio circles with Custom CSS (EC-203).

**So this cannot recur.** Design 0 gains a check (step 8): a commit that adds a setting to any block or to the theme is refused unless that setting is on an approved list, and each entry on the list must record the four places checked and what each showed. The settings above become the first entries once you approve them.

## Each proposed setting against the finished sites

You asked on 3 December whether the new settings had been compared with how the test and live sites build each piece today. The first audit asked "does the finished site get this look, and how". It did not ask "is there a simpler build that needs no setting". This table asks both, from the finished sites' saved blocks (`ref-settings-check.py` in the working folder prints them).

**Falls away (2, both approved 3 December).**

| Item | How the finished site builds it | What the pipeline does instead of a new setting |
|---|---|---|
| MM-031 list heading colour | Indus and Eye Care: a separate heading block above the list. Mama's: the list's built-in heading inside a wrapping container that lends it its colour | The heading stays its own block. The fold was added on 22 November to match Mama's finished footer |
| IN-052 drawer-only link | The same whole-panel link the clone has | The button carries the link |

**Stays, and the finished site already needs it: it does this with Custom CSS today (4).** A fifth, the timeline's hover switch (IN-073), stays because you keep the timeline block: the finished site sidesteps it by using the steps block. Each setting would also let that Custom CSS come off the finished site.

| Item | The finished site's Custom CSS |
|---|---|
| EC-007 phone bag button border | "Phone widths: the bag button keeps a 1px pill border" on the Eye Care cart block |
| IN-085 step number border and shadow | On both Indus steps blocks, noted "no settings for these" |
| EC-203 checkout option circles hidden | "The stretched radio input" on the Eye Care checkout |
| EC-211, EC-213 summary placed after the pay button when stacked | A reorder rule on the Eye Care checkout |

**Stays, and the finished site does not have the look at all (8).** These are places where the draft asks for something your finished site was built without. Each is a small block change. None blocks a reclone, so they are built last.

| Item | On the finished site |
|---|---|
| MM-017 drawer badge font | The badge takes the menu item's font |
| Lens flow info button hover (EC-LF-16) | The block's fixed dark hover |
| EC-092 filter close icon size | The theme's fixed 20px icon |
| EC-194 line under checkout step numbers | Step numbers are on and nothing hides the line; not yet looked at on screen |
| MM-143 delivery option dot | WooCommerce's own circle (you noted the test site differs too) |
| MM-129 gift box outer margin | No margin setting; the gap comes from the block above |
| MM-132 gift tick row centred | Not centred |
| MM-140 step title cut into the border | Titles sit inside the box |

**Waits on another fix (2).** EC-089 (shop filter search box): the finished site writes nothing and takes the block's defaults; the clone's border comes from a matching fault, so decide after Design 2. MM-136 (plain note in the checkout summary): the finished checkout has no such line; decide once it is checked whether plain text can sit inside the summary.

**The footer faults you linked to the list.** Folding the heading into the list (22 November) caused two: the heading colour (MM-031) and Eye Care's lost capitals (EC-034). The other three have their own causes and stay in their designs: the gap between list items (MM-033, and Indus IN-034) is the item padding recorded as "all four sides" where the block means top and bottom, so the draft's value was refused; the doubled space to the dashed lines (MM-032) is the footer row's default 48px gap left on; Eye Care's missing links (EC-033) come from the intake step not following the draft's click handlers, and were already missing on 28 October. The Indus links (IN-028) are present and work. The links as one list block is what all three finished sites use, so that part stays.

## What comparing with the finished sites settled

Your suggestion of 3 December: for each fault still unproven, read which block and settings the finished site uses, read what the clone holds, and name the difference. Two helpers did this for about 30 items from saved blocks, drafts, block code and the run logs (no browser). I checked a sample of their findings against the saved blocks myself (MM-034, MM-046, EC-005, the lens flow counter). The full write-ups are `reference-compare-mamas-indus.md` and `reference-compare-eye-care.md` in `E:/sgs-tmp/tmp-review/reconcile/designs/`.

**Settled.** The difference fully explains the fault and the draft supplies the value.

| Item | What the clone must end up with |
|---|---|
| MM-034 footer links | Underline thickness 2px and gap 4px, text colour and hover text colour (both cocoa). The clone chose the right kind of underline and lost these four values. Which line of Fill skipped the two colours still needs one logged run. |
| MM-046 cards shorter than the draft (445px against 304px) | The height the photo's own shape gives the card. The finished site pins it as a minimum height (445px desktop, 257px mobile); the clone tells the photo to fill a row that has no height of its own. |
| EC-005 bag hover | Both of the cart's rival hover-ground settings written with the draft's colour, as the finished site does, and the hover text colour from the draft. The clone refused the ground as ambiguous and fell back to Custom CSS on the wrong box. |
| EC-108 gallery photo hover | The buy box's own motion setting on the main photo (scale 1.04 over 900ms), which the finished site uses. No block change is needed. |
| EC-146 size guide pop-up empty | The footer's pop-up block pointed at the size guide post (it has no post set). The close button's cross matches the draft; the only difference is the disc behind it, which the pop-up block draws by default in the border colour. The draft's close has no ground, and nothing told the block so, because the pop-up was never matched to the draft's (your own inspection, 3 December). |
| EC-150 footer phone number | Padding 0 on the phone button, or the business-info block the finished site uses. |
| EC-186 label gap on the account form | The account block's label gap (6px) and four sibling values, all existing settings. |
| Lens flow opener label (EC-LF-20) | The opener's words on the flow. The step that writes them ran and refused because one saved record was stale: the same cause as Design 15. |
| Lens flow step counter (EC-LF-22) | Nothing: it sits at the same place in the draft and the clone. Now recorded as not a fault. |

**Narrowed here, then settled by the browser read (next section).** The comparison named the missing settings for MM-028, MM-061, MM-075, IN-014, IN-046, IN-049, IN-062, EC-053, EC-154, EC-157 and EC-159; the browser read then proved each cause. One correction: the 8px gap thought to be rounded to 16px on EC-053 is 8px on both sides, and the real cause is an inherited line height.

**Not a settings matter (each since measured in the browser, next section).** MM-009 (the account icon clicks everywhere: not reproduced), MM-137 and MM-141 (basket badge and dashed total line: the same rules are on both sites, and both sites show the fault), IN-040 (block code), IN-067 (a leftover rule on the grid around the tilting cards), EC-015 (drawer menu wording: the finished site types the words into buttons), EC-071 (the product has a real photo file named "photo to come", so the block's own no-photo box never shows), EC-082 (follows EC-080 and EC-081), EC-122 (the tabs come from a proposal rule, Design 3).

**The header (IN-121, EC-010).** The finished Eye Care header uses a business-info block for the phone and holds neither of the two settings Design 5 proposed. The cause is confirmed in the block's stylesheet: every child of a header row is told it may shrink to nothing, which the draft's children are not. A second, smaller cause was found: a leftover rule removes the 8px gap inside the clone's phone button between 1024 and 1167px wide. Design 5's column fix is now measured in the live page and works (next section).

**Finished site differs from the draft on purpose (the draft wins).** The finished Contact page runs its form full width; the draft puts it in the left column, where the clone has it.

## The 19 unproven items, measured in a browser

On 3 December you asked for the browser read on the 19 items whose cause the files could not prove. Three helpers, one per client, measured the draft, the clone and the finished site with a real pointer, then tested each suspected cause by changing it in the live page and measuring again. I re-read the findings that change what gets built against the saved blocks and the block code (the slider's zero transition, the checkout's leftover rule, the trust bar's 44px rule, the hidden drawer panels, the grid's perspective, the form's column). Evidence: `E:/sgs-tmp/tmp-review/reconcile/browser-read/<client>/`, indexed in `browser-read/RESULTS.md`.

**Result: 18 of the 19 now have a proven cause, and one does not reproduce.** No item is left unproven.

| Item | What the browser showed | The fix |
|---|---|---|
| MM-009 account icon "not clickable" | **Does not reproduce.** The icon clicks at every width on six pages; nothing covers it. One real difference: it lands on a signed-out My account page that needs a second click, where the draft opens sign-in directly. | If that is what you meant, the link goes to the sign-in page (Design 18). |
| MM-028 footer strip taller, bigger gap below | On phones the trust bar's pill badges have a 44px minimum height, which leaves 10px under the words (16px above, 26px below). Removing it in the page gives equal gaps. | Write the bare-icon badge style, which has no fixed height: the same answer as MM-001 to MM-003. |
| MM-061 slider, "half the entries are empty" | Every slide has its text. The clone wrote a transition length of zero, and the slider's script only jumps back from its copied end slides when a transition finishes, so after six clicks it sits among the copies. Giving it a length in the page fixes it at both widths. | The pipeline never writes a zero length, and the slider's script copes with zero so no site can hit this. |
| MM-075 arrow circle | The circle is an oval (28.8 by 34): its size setting was never written and a leftover rule forces only the height. Writing the size in the page gives a 34px circle. | Write the circle size and drop the leftover rule. |
| MM-137 basket count badge | WooCommerce moves the badge by half its own size, and the position written for it never cancels that, so it sits 20px out where the draft sits 6px out. **The finished Mama's site has the same fault.** | The block cancels WooCommerce's shift whenever a badge position is set. |
| MM-141 dashed line above Total | The line's setting is written and correct. One rule on the checkout block (no top border on any totals row) outranks it, and deleting that rule in the page paints the draft's dashed line. **Corrected 3 December: the pipeline did not write that rule.** It is the finished Mama's site's own hand-written CSS, carried onto the clone's Checkout page with older content; the finished site has the same rule and no line. | Not Design 8. The clone run starts its shop pages from blank and stops when a page holds anything the run did not write (Design 0, step 9). Nothing changes on the finished site: it is approved and is only read (your word, 3 December). |
| EC-015 drawer menu names | Three causes: the first item was saved with no title of its own, so it prints the page's title "Shop"; Size guide is a button, and the drawer menu prints only menu items; the draft's "Glasses, soon" line is also missing. | The menu step saves the draft's words on each item and carries button and plain-text entries. |
| EC-053 mega menu text | The menu's leftover styling (20.25px line height, uppercase) sits on the menu's root, so the panel inside inherits it. Overriding it in the page gives the draft's 39px and 21px lines and its spacing. | Leftover type values land on the menu's links, not its root (Design 8). |
| EC-071 "Photo to come" hard to read | Twelve products have an uploaded picture with the words baked in, so on a phone the words are about 5px high. The draft and the finished site print live text at 10.5px. | The catalogue step leaves those products without a picture, and the card's no-photo label settings are written. |
| EC-082 sort wraps early | Your reading is right: with the draft's count wording and Filter button width set in the page, the sort wraps at the same width as the draft. | None of its own: it follows EC-080 and EC-081. |
| EC-154, EC-157, EC-159 contact form | The form's fields are 1210px wide inside a 474px column: the form's single column cannot shrink below its content, and the clone built the fields in a nested five-column grid. Nothing white covers them; the hero cuts them off. The resize handle exists but lies outside the cut. One change in the page brings every field into its column. | The form block's column may shrink (a fix for every site's forms), and the pipeline builds two-per-row fields the form's own way, as the finished site does. |
| IN-014 drawer and its mega menus | Each mega panel is set to hide on phones and tablets, so the copy inside the drawer is hidden and opening a parent shows an empty white strip. Tapping a parent's words leaves the page, where the draft opens the panel. The drawer menu's own look was never written. | Never hide a panel the drawer also shows; a parent row opens its panel; write the drawer menu's settings (Design 16). |
| IN-040 attribution text thinner | Same font, weight and size as the draft. The link is painted through a gradient clipped to the letters, which lays down 10.8% less ink. Painting it solid in the page matches the draft exactly. | The block paints the link solid at rest and uses the gradient only during the hover sweep. Reaches every site's credit line. |
| IN-046 back-to-top hover | Four gaps, each measured. (1) The proposal folded the words and the ring into one button, and a button's icon cannot hold a ring border, a resting turn, or a circle that moves on hover (its hover slide moves the arrow inside the circle by design). (2) The step that writes an arrow's hover always says "follow the hover group" without checking one exists; nothing around this button is one, so the motion never switches on. (3) The ring's hover colours were read with the ring hovered, but the draft changes them when the button is hovered, so the resting colours were saved as hover colours. (4) The ring's 40px width was written on the words, squeezing the ring into an oval. | A general rule, not a copy: a draft piece is folded into a block's part only when that part has a setting for every look the piece has; otherwise it stays its own block (here an icon) beside the words, inside a linked container that becomes the hover group. A part's hover follows whichever block the draft's hovered element maps to, or the write is refused. A built page with a hover that follows a group that does not exist stops the run (the Indus clone has two: this button and one in the drawer). |
| IN-049 mega panel padding | **No extra padding:** top and bottom match the draft to the pixel. What reads as loose is the missing shell: no white ground, border or shadow, 1120px wide where the draft is 620, and touching the header. | The shell fix already in Design 16. |
| IN-062 brand slider | The strip is capped at 1298px (the block's own tile sum) and has no edge fade anywhere. Lifting the cap and adding the draft's fade in the page gives the draft's look. | Write "no cap" and the edge fade setting. |
| IN-067 card button hover offset | The cards tilt in 3D toward the pointer, and a leftover rule adds a second 3D depth on the grid around them. The doubled depth moves the clickable area 10 to 22px below the painted button. Removing the grid's rule in the page fixes it. | Do not write that leftover rule on the parent of a tilting block (the finished site has none). |

**Design 5's header fix is measured too.** With the fix applied in the live page, the phone number is no longer cut off between 1160 and 1240 wide (125.6px, the draft's width), and at 375 the columns are 63, 170 and 102px against the draft's 63, 170 and 94. The 8px left at 1160 is the leftover gap rule already named.

**What this changes for you.**

- **The live Mama's shop has two of these faults today** (the badge 20px out, no dashed line above Total). Both fixes are in block or pipeline code, so the live shop gets them at its next deploy, after the usual page check.
- **Three block fixes reach every site** and are checked on each site's pages before its next deploy: the form's column, the credit line's paint, and the slider coping with a zero transition.
- **One small choice:** the draft draws "Start building" with a thin text arrow; both WordPress builds draw the icon arrow. I recommend keeping the icon, as the finished site does.
- **MM-009, answered 4 December:** it was an Eye Care item written in the Mama's register; on Eye Care's clone the account icon has no link at all, filed under Design 18 (see `reconciliation.md`).

**Also seen, not in a register:** the Indus clone's credit reads "Website by Small Giants Studio" where the draft says "Website by Ibraheem Mustafa"; the Indus drawer shows a stray second close button; the Mama's slider prints six dots where the draft has four; the Eye Care mega panel lays its four cards out two by two where the draft has four in a row. These are added to section 6 of `reconciliation.md`.

## The Mama's clone's basket and checkout were not built from blank

Found on 3 December while checking a side note on MM-141. The Mama's clone serves a Cart page and a Checkout page that still hold the finished site's hand-written styling, byte for byte, with the pipeline's settings added on top. On the checkout, 140 of the finished site's 159 settings are unchanged on the clone. The Eye Care and Indus clones hold nothing carried over (checked across every block with Custom CSS: 0 of 103 and 0 of 417).

**How it happened.** The pipeline's shop steps add settings to whatever block is already on the page and keep what they find. That rule exists so a person's edits on a real site survive. On a scratch copy that started as a copy of the finished site, it kept the finished site's work.

**What it means.** Your 17 Mama's basket and checkout items were raised against pages that are part finished site, part clone. Where a look is right there, the pipeline may not have produced it. A blank clone could show more faults than your register holds, as Eye Care's checkout does (it was built from blank and you raised 22 items on it).

**The fix.** A clone run on a scratch copy owns every page it builds: it resets the basket, checkout and account pages to blank first, and it stops when a page it builds holds a setting or styling it did not write. That is now step 9 of Design 0. The Mama's basket and checkout items are measured again on the from-blank reclone before any of them is fixed.

## Raised in chat on 3 December: the hovered year circle is cut off (Indus home, desktop)

Measured on the clone at 1440: the enlarged circle reaches 3.4px past the top and left edge of the timeline's own row, and the row cuts it off. The row is a sideways scroller, and a sideways scroller clips all four edges.

You are right that this needs no new mechanism. The framework already reserves room around a scrolling row for shadows, lifts and enlargements, sized from each block's own shadow and motion settings (Spec 02 FR-2-18). The gallery, the post grid, the reviews row and the wishlist row declare that room. The timeline's row never did. The fix is one rule in the timeline's stylesheet declaring the same room; layout does not move, because the room is padding cancelled by an equal negative margin. It is a fix, so it applies to every site with a sideways timeline, and render-scope runs before each site's next deploy.

## Design 0. Keep fixed things fixed: the comparison runs on every reclone

**Parked on 3 December (your steer: cloning first, the checker is optional).** Nothing in this design is built now. The pipeline's own comparison and repair loop (the walk and Solve) are switched back on for the clones instead, and your items are read again after them. One correction to step 9: the reset of the basket, checkout and account pages already exists (`scripts/local-wp/scratch-mirror.sh reset-shop-pages`); it is run by hand, the route does not call it, and it was not run on the Mama's copy. The approved settings list of step 8 is dropped: the framework database already holds every built setting, and a claim that one is missing shows the query by property and part.

Covers no single item: it is what stops any of the 431 coming back unseen. Written by the main session, not a helper; steps 7 and 8 were added after the second check and the settings audit.

**What happens today:** the pipeline has its own draft-against-clone comparison, called the walk: it opens the draft and the clone side by side at three widths and measures every matched element. The 1 December reclones used a documented short route that leaves the walk out, because a walk took about 90 minutes a site. So "24 surfaces passed" meant "the run finished", not "the clone matches", and nothing measured whether a fault you had already confirmed fixed had returned. For example, the spacing under headings (MM-045) was fixed on 29 October, lost on 2 November, and no check noticed.

**Why it is built that way:** the short route was written on 28 November to save two hours when a clone is judged by eye from screenshots. Three weaknesses sit beside it. Accepted differences are keyed to an element's position number, so they go stale when a clone renumbers (Eye Care's D-16 now silences every difference on the wrong button). The basket walk compared a full draft basket with an empty clone basket. Form fields are compared at their wrapper, so no input styling was compared.

**The design:**
1. Every register item with something measurable becomes a row in a per-client checks file: the item's id, the page, the draft element (found by its content, not its position number), the property, the state (rest, hover, open) and the widths. The 453 reconciled rows already hold these values, so the file is generated, not typed.
2. A reader of the walk's report gives each row one verdict: matches the draft, differs, or not measured. "Not measured" counts as a failure, because a check that cannot find its element must not pass.
3. A clone run ends with the walk and these checks. A run without them is recorded as "built, not compared" and cannot be reported as passed. The short route stays for work in progress.
4. To keep that affordable, the closing walk covers only the pages and widths that have rows, several pages at a time (the 54 walks behind this reconciliation ran that way on 3 December).
5. Accepted differences are keyed to the element's content, so a renumbered clone cannot move one onto the wrong element. The basket walk starts with the same item in both baskets. Form fields are compared at the input.
6. An item with nothing measurable (how a movement feels) keeps a captured pair of pictures for your eye.
7. One shared "stop list". The second check of these designs found the same weakness in ten of them (Designs 1, 2, 5, 6, 7, 8, 11, 17, 21 and 22): a safeguard that says "the run fails" where today's code only writes a row to a log and carries on (the 1 December About run finished with 669 such rows). So no design builds its own stop. Each design names the kind of row its safeguard produces; one gate at the end of every stage reads the stop list, counts each kind, and ends the run when a count is above that client's frozen number. A frozen number may only go down. A new kind of row starts at the number found on the day it is added, so known faults do not block work while they are cleared, and a new one is never quiet.
8. A check on new settings. The audit of 3 December found that 25 of the 63 block changes these designs proposed duplicated a setting that already exists. So a commit that adds a setting to any block or to the theme is refused unless the setting is on an approved list, and each entry must record the four places checked (the framework database, the block's code, the theme, the finished site) and what each showed. You approve the list; it starts with the 11 in "New settings proposed".
9. **The run starts from blank, and proves it** (added 3 December). On a scratch copy the run owns every page it builds: it resets the basket, checkout and account pages to WooCommerce's default blocks before the shop steps, and after the run it lists every setting and every piece of Custom CSS on a page it builds that its own record of writes does not hold. Any such leftover stops the run. Today the shop steps patch settings into the block already on the page and keep the rest (`lib/part-look-run.mjs::patchBlock`; `lib/site-build-checkout-content.mjs`: "a setting the page already holds with another value is kept"), which is right on a real site and wrong on a scratch copy: the Mama's clone's Cart and Checkout pages still hold the finished site's hand-written Custom CSS (ids `mmbk0001`, `mmco0002`), which produced MM-141. The same habit left Eye Care's drawer menu with a page's title (EC-015: "left as a person's change"). Test: a fixture page holding a setting and a Custom CSS id the run did not write makes the check fail; the same page after the reset passes.

**Why this is the widest fix:** the class is "a fault returns and nothing looks". It covers every item in all three registers, every item you add later, and every future client, because the rows come from the register and not from code. Each design below also carries its own safeguard at the stage where its fault starts; this is the last line behind all of them.

**Safeguard:** this design is the safeguard. Its own test: a made-up walk report with one row missing must fail, and one with a stale accepted difference must fail. The stop list has the same kind of test: a made-up run with one row above its frozen number must end the run, and a design's safeguard counts as built only when its row kind is on the list.

**Other options considered:** run the full walk and the repair loop on every reclone (about two and a quarter hours a site; it was skipped for that reason, so it would be skipped again). Rely on your eye alone (FP-13 says numbers and your eye close a section together).

**What changes elsewhere:** nothing renders differently. A reclone's closing step takes longer.

**How we will know it is fixed:** before any fix, the checks file reports your items as failing (red). After each design is built, its rows turn green, and stay green on every later reclone.

**Size:** 6 commits, built first so every later fix is measured by it.

**Your call:** two.

1. May a reclone be called finished without the comparison? I recommend no.
2. **Settled on 3 December: you had every client's accepted-differences list reset to empty**, with a record of what each held (`sites/<client>/build/qa/divergences-record-2026-12-03.md`). The sorting below is kept as the record of what was proposed. Your ruling of 3 December (the clone follows the draft; rulings from hand-building a finished site do not bind the pipeline) touched 41 accepted differences recorded as "Bean's choice" (Eye Care 23, Indus 18). I have sorted them:
   - **21 are preferences over the draft, and become a per-site polish list the clone does not apply.** Eye Care: D-31 (every button lifts 3px), D-87, D-92 to D-95 and D-98 (menu and contact links keep their colour on hover and take an underline sweep; this is where the "sweep" you remembered comes from), D-133 (review buttons lift). Indus: D-24 and D-44 (footer text centred at tablet), D-26 (button and link side by side at 375), D-28 (mega titles in Montserrat), D-29 (timeline pinned on tablet), D-33 (heading hidden in the drawer), D-34 (gold timeline headings), D-35 (slower accordion), D-36 (blue selected pill), D-37 (WhatsApp keeps its green and gets the shine), D-40 (gentler magnetic buttons), D-41 (button text keeps its colour), D-43 ("Our Brands" label deleted).
   - **20 are not preferences but how the framework behaves, and stay accepted.** Eye Care: D-16 (a live Google Map replaces the draft's sketch), D-52 to D-59 (the form's own empty-field messages), D-126 to D-131 (the Google reviews block follows Google's look). Indus: D-25 (placeholder photo credits not built), D-32 (the repeated middle breadcrumb dropped), D-38, D-39 and D-42 (already equal to the draft, or client content).

   I recommend that split. Say if any of the 21 should move back, or any of the 20 should follow the draft instead.

## Design 1. Shop looks are worked out, then thrown away or never read (basket, checkout, account, cart drawer, product card, buy box)

Your items: 67. First check (of the first draft): 26 of 26 claims confirmed; the check's four notes applied by the author. Second check (of the parts rewritten after the first): 7 of 10 rewritten points hold; 3 corrected.

**Corrected after the second check:** two things. (1) The new shop-look step was written to copy the basket and checkout pages onto the clone itself. As worded, that copy would be refused for Mama's and Indus (their local mirrors point at protected sites), and if someone rebuilt it without the existing guard it could write to the live shop. The step now keeps the guard and the copy stays a separate, guarded command that the run calls and checks. (2) The "loud failures" would not have fired on 1 December: a refused look is only a note nothing reads. They go on Design 0's stop list. The count of 1,129 looks on 11 surfaces was reproduced.

**What happens today:** A reader called part-look works out each shop part's look from your draft. For example, your item EC-021: it read the bag heading as 22px, weight 500. The Fill step (which writes settings) throws it away: the cart has a "setting record" (the framework's map of which setting paints which part), and a rule leaves such blocks to Fill's own matching, which never reached inside the drawer. The account, product card and buy box lose their looks the same way. Basket and checkout are never read: WooCommerce owns those pages, so the run stops early.

**Why it is built that way:** On 26 November part-look was connected for on/off choices only. On 28 November looks were let through, but only for blocks with no record. Nobody checked that Fill reached each part.

**The design:**
1. Fill keeps part-look's value wherever Fill never read that part; where both read it and disagree, Fill wins and the disagreement is listed.
2. Basket and checkout get a stage in every clone run that reads and writes their looks.
3. An unmatched shop page, a refused read, or a look neither written nor listed fails the run.
4. Missing part finders are generated from the setting record, never typed by hand.
5. Smaller read fixes, including the "Pick a set" buy box.

**Why this is the widest fix:** The class is "a value worked out, then dropped by a block-wide flag". The newest Fill reports show 11 surfaces worked out 1,129 looks for 5 blocks and wrote none (a product card read on three pages counts three times), including Mama's order confirmation (30), outside your list. It is the only such gate in Fill.

**Safeguard:** Every run counts looks neither written nor listed and fails above zero (1 December: Eye Care header 117, account 150, buy box 83). A second check fails when a product needing picks shows a plain add button.

**Other options considered:** Running part-look's write by hand: a step to remember, local copies only. Teaching Fill every shop part: far larger.

**What changes elsewhere:** Only new clones. Three new options are off by default.

**How we will know it is fixed:** The shop parts match the draft at 375, 768 and 1440; Mama's clone adds Zookies to the basket; the test asserts no look goes unwritten and unlisted.

**Covers:** all 67; MM-017 and EC-191 are other mechanisms, designed here as small changes.

**Size:** about 5 hours of an AI coding session; 12 commits.

**Your call:** None.

## Design 2. A block's inner parts are not matched to the draft's inner elements

Your items: 64. First check (of the first draft): 27 of 27 claims confirmed, counts recounted independently; the check's six notes applied by the author. Second check (of the parts rewritten after the first): 6 of 8 rewritten points hold; 2 corrected.

**Corrected after the second check:** four things. (1) One rule (a part with no draft element is refused) would have refused about 882 writes that work today, not the two rows it was aimed at; it is narrowed to those. (2) Your slider ruling covers 3 of the 110 rows the design applied it to; the other 107 keep their own verdict. (3) The new part verdicts were stored where Fill does not read; they move to the file it does read. (4) The stop was per page with nothing reading its frozen count; it goes on Design 0's stop list, counted per run. The counts (2,633 refusals, 780 of them first-letter rows) were reproduced.

**What happens today:** Blocks like the drawer, review slider and numbered steps draw their own inner parts. To copy a part's look, the proposal stage (draft into blocks) must name the draft element that is that part, but it searches only elements it "absorbed". Elements marked "remove" in your intake review, elements a rule removed, and the block's own element doubling as the part are never searched; ties are dropped silently. Fill (which writes settings) then reads the outer element, refuses the value and carries on. For example, your item IN-079: the slider arrows and dots were marked "remove" on 19 October, so their look was never read.

**Why it is built that way:** A design pairing every part was built on 29 October and lost in the 2 November rewind; its replacement (21 to 26 November) starts from absorbed elements instead of the block's parts.

**The design:**
1. List each block's parts from the setting record.
2. Search the block's whole draft area for each, removed elements and the block's own words included.
3. Match by kind, then order, then place.
4. Verdict per part: found, not drawn, or drawn but not found.
5. "Not drawn" is quiet and turns that part's show setting off; "drawn but not found" is listed by name, and the run stops when that list grows beyond each client's count frozen on the first run (the count may only shrink).

**Why this is the widest fix:** The class is "a block part with no paired draft element". It is not limited to your 64 items: the 1 December Fill reports list 12,461 unread part slots on 3,280 placed blocks (Mama's 2,407, Eye Care 1,876, Indus 8,178), and 2,633 refusals (738, 838, 1,057), across 104 blocks with 1,308 named parts. Patching one block's finder, as was done for labels' round dots, leaves every other block and shape (the dash) open.

**Safeguard:** Every proposal writes the verdict per part; "drawn but not found" above each client's frozen count stops the run, and the count may only shrink. Tests on made-up drafts, with their mutation lists, fail first and are run with the route's test suite on each change to the pairing files (no commit hook runs them today). On 1 December it would have named the slider arrows, the steps' parts, the labels' dashes and the drawer body (estimate, not computed).

**Other options considered:** A finder per block (a hand list). Letting Fill copy the outer element's look into parts (once put a menu's height on the burger icon).

**What changes elsewhere:** Pipeline only: no block's code or default look changes. A re-cloned site changes where parts are newly read, including show settings turned off for parts the draft does not draw (the Help caret); sites not re-cloned, and the protected sites, take nothing.

**How we will know it is fixed:** The walk matches arrows, drawer spacing, step numbers and label dashes; no "not found" verdicts.

**Covers:** 42 of 64 fully, 18 in part; not EC-018, EC-089, MM-094, IN-062 (Part 2 table says where).

**Size:** about 4 hours of AI coding session (smallest plausible), 7 commits.

**Your call:** Should "drawn but not found" stop the whole run, or only that page's sign-off? I recommend stopping the run when the count rises above each client's frozen count.

## Design 3. The proposal picks the wrong block, or absorbs or drops a piece it should keep

Your items: 40. First check (of the first draft): claims confirmed (27 of 29 across this group, none wrong); corrections applied by the author. Second check (of the parts rewritten after the first): 7 of 15 rewritten points hold across Designs 3, 18 and 20; the rest corrected, most of them wording.

**Corrected after the first check:** the hero fix in the first draft would also have changed Eye Care's and Mama's product pages while saying they were untouched. The test is now right both ways; the product-page result is inferred from the code and needs one rerun to confirm. The tabs cause (EC-122) is narrowed to its likeliest test but not yet run.

**Corrected after the second check:** the hero rule's effect on product pages is now confirmed by reading: neither product template holds a hero, so they do not change. The rewritten test changes six existing rows, not five (Mama's checkout has one the author's script skipped). The tabs cause (EC-122) is certain by reading. One test example cited the wrong element (the stars line is absorbed today and would split).

**What happens today:** Small separate tests pick each block; 32 misfire on your 40 items. Wrong block: Eye Care's About row became a "hero" because the test only asks whether it holds the main heading, so two columns merged (EC-139); steps became a plain list because step 4 has 20 words against a cap of 14. Dropped: the footer's gradient line (IN-015). Cut off: text over 120 characters, so the disclaimer lost its link (MM-058). Misapplied: your step 1 choice covered step 1 only (MM-081).

**Why it is built that way:** Each test checks one signal and nothing checks what it leaves behind.

**The design:** One small change per rule, each proved by a made-up fixture that fails first. A rule that rejects only on a number writes a "near miss" row; one that absorbs something delivers what it carried or stops; a saved decision covers every copy.

**Why this is the widest fix:** The class is "a test decides on one signal and silently loses the rest". Beyond your items: 23 numeric caps, and 49 of 126 text blocks where the first setting wins.

**Safeguard:** A proposal gate on every clone run: near misses need a review mark, dropped looks name the element. On 1 December it would have named 4 caps, 5 hero claims and 3 margins.

**Other options considered:** A rule-engine rewrite: large, and the failures are separate.

**What changes elsewhere:** Five rows lose the hero block: Eye Care's About, Contact, shop heading and both sites' product main rows (gallery beside information; one rerun confirms). Indus is untouched.

**How we will know it is fixed:** About shows cards on the right at 1440; steps are one block; the disclaimer keeps its link.

**Covers:** 40 of 40 rows.

**Size:** about 10 hours, 33 commits.

**Your call:** Footer gradient line and glow: I recommend the footer accepts decorative layers, off by default. Alternative: top border, no glow.

## Design 4. The setting record (the list of which setting paints which element) is wrong or incomplete

Your items: 36. First check (of the first draft): 30 of 33 claims confirmed, none wrong, 3 counts not reproducible; five corrections applied by the author. Second check (of the parts rewritten after the first): 19 of 25 rewritten points hold across Designs 4 and 13; 6 corrected.

**Corrected after the first check:** the first draft said trying each setting's listed choices would fix four settings recorded as painting nothing. The check showed they were already tried; the author then found each one's real reason (two were tried with the wrong kind of value, one was read as a number and became 0, one is read only by a script) and the design now fixes those.

**Corrected after the second check:** three parts change. (1) Telling a burger that sits in the bar from one that is moved out relied on a marker the browser adds only while the page runs, so the check could never see it; it now uses a marker that is in the saved page. (2) The rule that settles two rival settings (cart pill against cart icon; a burger never moved out) worked only where the look changes between screen widths; it must also work where the look is the same at every width, which is the case for MM-006 and IN-001. (3) The property families the check uses must come from the CSS reference data, not a hand-written list. Size is 10 or 11 commits.

**What happens today:** The setting record (which setting paints which part) fails four ways. (1) It drops the condition a setting paints under, so Fill refuses two lookalikes: IN-001, MM-005. (2) Settings tried with the wrong kind of value, without their partner, or read only by a script count as painting nothing: IN-029, EC-037, IN-060. (3) Four-sided paddings are marked as one value: MM-069. (4) Fill checks MM-093's icon border on the wrong element.

**Why it is built that way:** On 23 November the record replaced browser calibration, which kept the conditions the record drops.

**The design:**
1. Entries store the conditions they were proved under.
2. The builder tries partners, own choices and script-read values.
3. Side-holding settings become boxes.
4. Fill judges a look where the record says it paints.

**Why this is the widest fix:** The class is "the record holds less than the code": 118 tied pairs in 20 blocks, 712 settings painting nothing, 25 unmarked boxes.

**Safeguard:** A library-wide record check on every reseed and build; today's 1,750 findings form a shrink-only baseline, so it blocks new faults. On 1 December it would have listed 21 of these items (23 if its code scan names EC-037 and IN-019); the other 12 are Fill faults, a missing setting or other groups' work.

**Other options considered:** Hand fixes: the next block change reopens them.

**What changes elsewhere:** No block renders differently; clones write more settings.

**How we will know it is fixed:** Round burger, pink basket hover, aligned FAQ answers.

**Covers:** 31 of 35. Not: MM-036, MM-073, MM-012, IN-008 (other groups). Partly: EC-143, EC-040, EC-050, EC-037.

**Size:** 13 hours, 10 commits.

**Your call:** Add a trust-bar "Badge minimum height" setting (empty by default, so no site changes) for MM-001 to MM-003? Recommend yes: 36px is hard-coded today.

## Design 5. The block or theme code itself needs a change (a missing setting or a hard-coded style)

Your items: 33. First check (of the first draft): 30 of 32 claims confirmed, none wrong; seven corrections applied by the author. Second check (of the parts rewritten after the first): 23 of 27 rewritten points hold across Designs 5 and 11; 4 corrected.

**Corrected after the first check:** the first draft proposed a new container setting for the phone number and mobile gutters. The check found existing settings already do it, so the new setting is withdrawn and both become pipeline gaps (Fill never reads a minimum width). One change marked a fix would have moved icons on every site; it is now opt-in.

**Corrected after the second check:** the header fix (IN-121, EC-010) holds: both settings exist on the header row's block and accept the values, and working the rule through the 375px measurements gives the draft's own 63, 170 and 94px columns. The fix was then measured in the live page on 3 December: the phone number is no longer cut off from 1160 to 1240 wide, and at 375 the columns are 63, 170 and 102px against the draft's 63, 170 and 94. Corrections: Fill already writes the header's columns (as 1fr auto 1fr), so the change is to write them so a column cannot go below its content, and that same rewrite reaches 19 other grids on Eye Care and 113 on Indus, which need a before and after; reading minimum width must be added as context only, or the comparison would flag nearly every child; the icon change touches the block's render and editor code as well; and the safeguard this design promised had no change behind it, so it goes on Design 0's stop list.

**What happens today:** the block draws something the draft contradicts: a style fixed in its code, a look it has no setting for, or a setting that exists but is never written. For example, your item IN-121 (Eye Care's phone number, measured): SGS lets every row's children shrink below their content (a guard against sideways scrolling); the draft's header columns do not. At 1160px the clone's right column is too narrow, the phone button gets 109px of the 126px it needs, and the number ends in "...". At 375px the same makes the bag shrink and the gutter grow (EC-010). The header row's existing column setting can stop this; the pipeline never writes it.

**Why it is built that way:** each rule fixed something on another site: the shrink rule in July 2026 (headers scrolling sideways on phones), the checkout clip and hidden top summary in November 2026, the hero's hidden overflow in February 2026. None was checked against a draft that does otherwise. Not regressions.

**The design:** one small change each, by what you see: checkout and basket (14 rows: radio circles, step line, step titles on the border, summary placement, gift box, bold terms, cut shadows, allergy link height); header and nav (5: write the existing column setting, "#" links never mark a menu current, the magnet moves the caret); hero and home (4); footer (3); forms and contact (4); product badge (1); timeline hover (1). New looks are off by default (the icon "start" change included); fixes list the pages they change.

**Why this is the widest fix:** the class is "a block paints a value the draft contradicts and nothing writes the right one". The clones hold 635 blocks with Custom CSS marked "no setting holds it"; on 289 it is padding, margin, gap, type, colour or border, which must be settings. Patching your 32 leaves those.

**Safeguard:** each clone run fails when it writes such leftover CSS for one of those properties, naming the block and property. On 1 December it would have named 106 block-and-property pairs; the list starts as a baseline that may only shrink.

**Other options considered:** leave each one as leftover Custom CSS on the clone (it would match the draft, but the client could never change it in the editor, and the 289 stay). A new container setting, "children keep their content width", for the header (withdrawn after the fact-check: settings that already exist do it).

**What changes elsewhere:** fixes change those blocks on every site, each checked before that site's next deploy. Shop and checkout changes reach the live shop.

**How we will know it is fixed:** a fresh clone matches your items at 375, 768 and 1440; each change has a test that fails first.

**Covers:** 32 of 36. EC-036, IN-035, IN-042, IN-045 and EC-003's caret move to the next cause. The eight rows that needed a browser read had it on 3 December (see "The 19 unproven items, measured in a browser"): MM-009 does not reproduce, MM-028 turned out to be a pipeline fault and moved to Design 4, MM-141 is the finished site's own hand-written rule carried onto the clone's Checkout page (site data; Design 0 step 9), and IN-040, IN-067 and the form overflow (EC-154, EC-157, EC-159) are proven. That section's fix wins over this design's text for those rows.

**Size:** about 12 hours, 16 commits.

**Your call:** None.

## Design 6. Fill reads a layout value it has no home for, and drops or misplaces it

Your items: 24. First check (of the first draft): 34 of 34 claims hold across this group; seven corrections applied by the author. Second check (of the parts rewritten after the first): 6 of 13 rewritten points hold across Designs 6 and 23; 7 corrected.

**Corrected after the first check:** the grid fix for the Eye Care product page (EC-123) was reworded so it raises no new refusal; two safeguards that had no concrete mechanism now have one and a test.

**Corrected after the second check:** the Eye Care product grid fix (EC-123) works and keeps the purpose of the earlier commit, with one change to how the shared parent is found; a wrapper spanning cells would raise a new logged row, not behave "as today". The refusal gate as written could not see a value dropped with no row, contradicted itself on when it fails, and stored a hand-written property list; it is replaced by Design 0's stop list. MM-065 is settled: the centring comes from the accordion's header button.

**What happens today:** Fill reads each draft element's look and writes it into a block setting. When a read value does not fit a setting, Fill refuses it and writes a row in a refusal list, and usually nothing else. What you see falls into four groups.
- A box the wrong width. The draft says "as wide as its words" or "100%", Fill refuses a size given as a keyword, and the box stretches or shrinks. For example your item IN-055: the draft's "OWN BRANDS" label is `fit-content` wide, Fill refused it as a measured size, so the label fills the whole panel.
- Columns split wrongly or a gap wrong. A hero's "952px 240px" split, a hero that should stack on tablet, row gaps that Fill read as a conflict. For example IN-058: the draft stacks the hero on tablet, Fill refused the whole column list because it compared pixel widths against a fixed list of presets, so the two columns stayed.
- A fixed height that grows. IN-054: the draft's 130px frame was written as a minimum height, and the picture inside it (given a 3:2 shape by a second write) pushed the frame taller.
- A piece that should float sitting in the flow. EC-162: the draft's address bar is `position: absolute` at the map's bottom. The only position setting on a container is the sticky pin, Fill refused "absolute" and still wrote left, right and bottom, which do nothing without it.

**Why it is built that way:** each rule was added for a real reason (a measured size is not a draft value; a setting should not be fought by Custom CSS), but a refusal ends the row with no second route. The grid-track rewrite on 25 November (item EC-123) was made so a hero's promoted items stack in one track; it counts a container the skeleton added with no draft link as an empty cell.

**The design:** 1. A keyword or percentage width goes to the block's existing child sizing (fit, or fixed with a width) instead of being refused. 2. A refused position or offset is always handled together: the position and its offsets are written together, or neither is, and where the block has a position setting it is used. 3. Each remaining fault gets its own small fix (listed in Part 2). Anything no setting can hold goes to Custom CSS on the part it was read from. 4. A new check stops the run when a refusal of one of the closed classes is still unanswered (described under Safeguard, built as change 13).

**Why this is the widest fix:** the class is "a refusal with no second route". On 1 December the three clones carry 4,440 such refusals across 13 reasons (the largest: 2,633 part-pairing, 549 judged-equal, 310 reach-only, 304 focus, 260 shape, 180 conflict, 86 motion-rest, 75 ambiguous, 21 used-value; the other four total 22). Most are correct refusals; the design closes the classes below. Patching your 22 items would leave the rest, so each class gets one rule and a count. The searches and numbers are in Part 2, "Other instances found".

**Safeguard:** a Fill check that fails the run when a refusal of a named class (keyword width, out-of-flow position, offset without position, gap conflict) has no later answer, plus a baseline count that may only fall. On the 1 December clones it would have reported 21 used-value widths (20 keywords: Indus 18, Eye Care 2; Mama's 1 is a `min()` expression), 17 refused absolute positions and 42 Custom CSS rules holding offsets with no position (an upper bound).

**Other options considered:** adding a new sizing setting to every block (rejected: child sizing already has fit and fixed on 89 blocks); a hand-written list of properties to defer (rejected: the rules are driven from the framework database).

**What changes elsewhere:** blocks with a changed output are those whose draft declared a keyword width, a distributed row or a ref-less wrapper inside a grid. Three small block changes (a column setting on the multi-button, a self-alignment setting, the float-position setting on more blocks) are off by default, so no site changes unless it opts in. The hero comma fix is a fix, not an option, so it applies to every hero. Hero pages that saved a comma in the column list render differently (known from the code only; nothing has been rendered, see Part 2).

**How we will know it is fixed:** at 375, 768 and 1440 the boxes in your items match the draft. The automatic check asserts each fix on a made-up fixture, and the register shows none of the counted refusals left.

**Covers:** all 24 rows sit in a fix. 21 are designed to the end; 2 need one read first (MM-046 is now proven from the finished site's saved blocks: the cards hold a minimum height the clone lacks): MM-065 (which element gave "center" is not confirmed) and EC-001's gap half (which pairing test refused it is not confirmed).

**Size:** about 16 hours, 18 commits.

**Your call:** Three. (1) EC-155: a draft's first select option with no `value` is only a prompt by its words. May I treat a first option that is a question or an instruction ("What can I help with?", "Choose...") and has no explicit selection as the placeholder? I recommend yes, with a ledger entry per use. (2) MM-133: the self-alignment setting is a block change (new, off by default, on the shared child sizing). I recommend yes. (3) MM-078, MM-082, EC-162: the float-position setting is on 2 blocks today (button, label); switching it on for the blocks that can sit in a container is a block change (off by default). I recommend yes, with a coverage script like the child sizing one.

## Design 7. Vertical spacing vanishes between a heading, label or row and what follows

Your items: 22. First check (of the first draft): confirmed except one count; corrected by the author (561 lost gaps on 199 parent boxes, counted by a script beside the design). Second check (of the parts rewritten after the first): 12 of 17 rewritten points hold across Designs 7 and 8; the count of 561 lost gaps on 199 boxes was reproduced.

**Corrected after the first check:** that a lost 29 October fix could not have been what made the 2 November clones worse is a judgement from reading its code; no 2 November page output survives to prove it.

**Corrected after the second check:** the safeguard as worded would have stopped the run on a case the design itself says must pass (Mama's contact hero) and on up to 189 decisions that are not lost gaps. It now stops only when the gap's own box is recorded as painting nothing.

**What happens today:** Fill (the stage that turns the draft's measurements into block settings) looks at the space between a block's children. When every space is equal it decides "the parent's gap holds this" (gap: one setting on a box that spaces all its children) and writes the children's own margins (margin: space a single block keeps around itself) as 0. A later step then checks the parent and finds that in the draft it is a plain box, which cannot draw a gap, so it drops the gap as "paints nothing". Both halves of the space are gone. For example, your item MM-045: the 28px between the home heading and the cards was handed to the parent's gap, the gap was dropped, and the cards' 28px top margin was written as 0.

**Why it is built that way:** the two steps judge the parent by different rules. The "paints nothing" check was added on 23 October; the step that hands margins to the parent never learned it. A fix that taught it (29 October) was removed by the 2 November rewind and never brought back. Whether that fix helped make the 2 November clones worse cannot be checked from what was saved; reading the code, it could only give space back, so it is very unlikely to be one of the reasons for the rewind.

**The design:**
1. The step that decides who owns the space asks the very same question the later check asks: can this parent draw a gap, judged from how the draft lays it out.
2. If not, every child keeps its own margin and the parent gets no gap.
3. Fill stops the run if a gap it decided is later dropped while the children's margins were zeroed, instead of passing silently.

**Why this is the widest fix:** the class is "Fill hands a value to a setting that a later step then refuses, so the value lands nowhere". On 1 December it hit 561 decisions on 199 parent boxes on 44 of the 70 surfaces (Mama's 59 on 20, Eye Care 84 on 28, Indus 418 on 151), against your 22 items. Fixing those 22 by hand would leave about 175 parents still losing space. Making both steps share one rule removes the disagreement everywhere.

**Safeguard:** every clone run, Fill checks that no decided gap was both dropped and taken from the children. On 1 December it would have stopped 44 of the 70 surface runs.

**Other options considered:** switch such parents to a stacked layout so the gap paints. Rejected: the draft spaces these children with margins, and changing the parent's layout alters other children too.

**What changes elsewhere:** only parents whose gap cannot draw in the draft: plain boxes, grids with a single row (or column) in that direction, and, rarely, flex or grid boxes showing fewer than two children. Every other flex and grid parent is untouched. Every client gains back the lost space; no site's saved settings change until it is recloned.

**How we will know it is fixed:** your listed gaps match the draft at 375, 768 and 1440; the walk shows margin 28 against 28 where it showed 28 against 0.

**Covers:** 20 of 22 fully. MM-015 partly (the extra logo container above is another cause). MM-059 partly (the slider's margin is refused for its shape, a setting-record matter).

**Size:** 2 hours, 3 commits.

**Your call:** None.

## Design 8. Leftover styling written as Custom CSS lands on the wrong box or on nothing

Your items: 16. First check (of the first draft): claims confirmed; one design flaw found and corrected by the author. Second check (of the parts rewritten after the first): checked with Design 7 (12 of 17 hold across both); 3 parts corrected.

**Corrected after the first check:** the first draft's guard would also have stopped the drawer's and mega panel's own rules working when open (20 such rules exist today). The guard is now per panel, with a test for both sides. The rule test before saving is new work, not an existing step.

**Corrected after the second check:** three things. (1) The test that each leftover rule actually matches something would have found nothing and passed quietly, because the served page merges all block CSS into one place; it now reads the merged CSS, and runs in the per-page build step, where pages are saved. (2) The guard itself is sound and leaves the drawer's and mega panel's own rules alone, but it makes every plain box rule on every site slightly stronger, which can change which rule wins a tie; the editor's copy changes with it, and that goes in the render check before each site's next deploy. (3) Your call changes: of the 185 width-dependent values, 155 have their per-device setting on a different part from the one the CSS paints, so refusing all 185 would refuse values that have no home. The refusal covers the 30 whose setting is on the same part.

**What happens today:** when Fill cannot place a draft value in a setting, it writes it as Custom CSS (a small style rule saved on the block). Four things go wrong. (1) A rule aimed at the block's outer box also hits any panel that block moves to the page's top level when it opens: your item MM-024, the basket button's "height 48px" rule lands on the opened drawer, which becomes a 400 x 48 strip. (2) Rules for the list block are written as "inside the list, find the list", which never matches when the list is the outer box itself: your IN-116 separator lines. (3) Values the block has a real setting for are written as Custom CSS anyway, sometimes fighting the setting (IN-057's side padding beats the content width). (4) Some rules go on the wrong one of two boxes that show the same draft element (MM-030's logo centring).

**Why it is built that way:** the panel-moving code (3 November) copies the block's style marker onto the panel so rules for the panel's contents keep working; it copies rules for the button too. The list rules are written from a sample list that has a title, so its list sits inside a wrapper. The Custom CSS step trusts a measurement record that misses some settings.

**The design:**
1. When a panel moves, it still takes rules written for its contents, and a drawer or mega panel keeps its own outer-box rules (its width, for example), but rules aimed at the outer box of the button or header around it no longer reach it.
2. A list-style rule matches whether or not the list is the outer box.
3. Right after site-build saves the pages, every rule is tested against each page as the site serves it; a rule that matches nothing is listed and the run fails. This test is new work.
4. A value whose property has a setting on that part goes to the setting or is refused loudly.
5. Placement values (centring, alignment) go on the outer box.

**Why this is the widest fix:** see the counts below: 59 dead list rules (your rows name 19), 183 values a setting owns, 220 width ladders, and moved panels also catching the header's rules.

**Safeguard:** the rule test after every clone run's build; on 1 December it would have failed at least 59 rules on 26 lists.

**Other options considered:** stop Fill writing outer-box rules on blocks with a moving panel. Rejected: misses the header's rules and hand-written CSS.

**What changes elsewhere:** moved panels on every site lose stray rules; listed below.

**How we will know it is fixed:** full-size drawer, readable bag text, separators drawn, logo centred.

**Covers:** 10 of 16 fully; 6 partly (MM-024, EC-121, IN-030, IN-032, IN-057, IN-108), detail in Part 2.

**Size:** 12 hours, 9 commits (the rule test alone about 4).

**Your call:** should a width ladder for a property the block has a per-device setting for (185 on 1 December) be refused now, failing those runs until the per-device route is fixed, or kept until then? Recommend refuse: the silent rule is what broke IN-057 and IN-108.

## Design 9. Eye Care mega menus: panels laid out as cards, with the nav's text styling leaking in

Your items: 13. First check (of the first draft): claims confirmed; two counts recounted by the author. Second check (of the parts rewritten after the first): checked with Design 12; counts reproduced.

**Corrected after the second check:** nothing that changes what is built.

**What happens today:** Fill sees the panel's content as a grid. The panel's "style" choice has one value that paints a grid, "cards", so Fill picks it, though cards is a whole look (bordered tiles, hover lift, hidden headings). Separately, the nav's text styling is saved on its wrapper, so panel lists inherit it; the draft draws the panel outside. For example EC-041: sunglasses is saved as cards, and EC-039: its list text is uppercase.

**Why it is built that way:** Picking a value from what it paints was built for plain settings; nothing checks what else it paints.

**The design:** 1. Before picking a look-switching value, Fill lists what else it paints and refuses it if the draft differs. 2. The panel's grid becomes gap and group widths. 3. Text that links inherit goes on the nav's link settings. 4. The aside image rule yields to the image's own settings.

**Why this is the widest fix:** The class is "a look-switch setting chosen from one property". 44 such settings carry placement records, 29 readable by value; Mama's holds 12 such writes.

**Safeguard:** Fill refuses an unchecked look-switch pick, failing the run. It refuses 3 Eye Care writes.

**Other options considered:** Delete the record row: rejected, it is true.

**What changes elsewhere:** Fixes, so not opt-in. Aside images with their own corner or height change on every site. Re-cloned headers write nav text through link settings. A Mama's re-clone refuses up to 12 picks that may be right: walk it before the live shop.

**How we will know it is fixed:** Sunglasses shows two plain columns, text not capitalised.

**Covers:** 13 of 13 rows. EC-053 was measured on 3 December and is proven: the panel inherits the menu root's leftover 20.25px line height and uppercase.

**Size:** 2 hours, 5 commits.

**Your call:** None.

## Design 10. Hover and picked states come out wrong

Your items: 10. First check (of the first draft): 52 of 57 claims confirmed across this group, 5 wrong and corrected by the author; one cause still unproven. Second check (of the parts rewritten after the first): 21 of 28 rewritten points hold across Designs 10, 14, 17 and 19; 7 corrected.

**Corrected after the first check:** MM-034's underline half is now proven (a link with no line reads its thickness and gap as "none" where the test expects "auto"). Why the text turns white is still not proven: the design covers both possible causes and names the one logged run that settles it, which is done first, before that fix is built.

**Corrected after the second check:** MM-034's underline half is confirmed. Its hover text colour is settled as to what is missing (your comparison with the finished site: the clone lacks text colour, hover text colour, underline thickness and gap); which line of Fill skipped the two colours still needs the one logged run. Two builder corrections: the hover read through a parent needs the parent block's own record, and the tick rule named a role that does not exist.

**What happens today:** Fill's "hold" step writes the draft's resting value into any hover the block has by default. It goes wrong four ways. It sees only the same block, so a card's gold hover is invisible to the text inside it and each text block gets a slate hover that beats it (your item IN-071). It reads a gradient icon as "transparent" and removes the gradient. It skips the footer link's underline thickness and gap, reading "no line" as `none` where the setting expects `auto`. It reads the picked filter pill, the first copy, as the normal look.

**Why it is built that way:** The hold was written on 23 October for one block at a time, the gradient fix was lost in the 2 November rewind, and the picked-item readers miss a pill whose picked look is a bound inline style.

**The design:** 1. The hold looks up through the blocks above. 2. Restore the gradient fix. 3. A no-line link reads as unset, so its resting underline is written. 4. The existing picked-item readers learn the pressed mark. 5. Tiles read their resting look from an unpicked tile. 6. A pill group becomes a choice field. 7. The footer link's white hover text is traced by one named run before any fix.

**Why this is the widest fix:** The class is "the hold decides from a narrower view than the browser has". The 1 December outputs hold 28 text colours under an ancestor's hover (Indus 25, Eye Care 3) and 8 transparent hover grounds (Mama's 5, Indus 3), 2 proven gradients.

**Safeguard:** Fill stops with a named refusal when a hold shadows an ancestor's hover or a ground is transparent over a gradient: it names the 28 colours and the 2 proven grounds (the other 6 for checking).

**Other options considered:** Hand-writing hovers per card: rejected, it recurs on every clone.

**What changes elsewhere:** Text hover colours inside cards change on every client, only where an ancestor sets one.

**How we will know it is fixed:** A hovered card turns its text gold, the Instagram icon keeps its gradient, the footer link underlines 2px thick, and the picked pill shows yellow, dark text and shadow.

**Covers:** 8 of 10 rows outright; MM-034 (its underline half now, its white text once the named run settles the cause) and IN-046 (once its paint half is confirmed) are conditional.

**Size:** 10 hours, 7 commits.

**Your call:** None.

## Design 11. Something the block draws by default stays on when the draft shows none of it

Your items: 8. First check (of the first draft): claims confirmed; the loud refusal given a data-driven test and a count that may only shrink. Second check (of the parts rewritten after the first): checked with Design 5 (23 of 27 hold across both); 1 corrected.

**Corrected after the second check:** the refusal for a default the draft does not draw was described as stopping the run, but would only have added a logged row. It goes on Design 0's stop list.

**What happens today:** Fill compares each draft value with what the block paints "by default", measured on a test page with the block alone. When the draft has nothing (no gap, padding, overlay or caret), Fill sees "equal" and writes nothing, but on the real page the block paints something. For example, your item EC-132: on Eye Care's product page the description section sits straight in the page, where the theme gives every top-level section 104px top and bottom padding. In the test page it sat nested, where it gets none, so Fill judged the draft's 0 "equal" and wrote nothing, and 104px stayed.

**Why it is built that way:** a context check (added 21 November) covers side padding only: not top and bottom, not a parent row that stretches its children, not parts the draft has no element for.

**The design:**
1. Fill judges the draft against what the block paints where it sits: the theme's section padding for a top-level section, a flex row's rules for its children, the block's own gap, overlay or close button.
2. Where that paints something and the draft draws nothing, Fill writes "off" or 0.
3. A setting that is on by default but whose drawing was never measured stops the run with its name, instead of passing as "unread".
4. A hover-only or width-hidden part is switched off only when the draft was read in that state or at that width.

**Why this is the widest fix:** the class is "an absence in the draft is never compared with what the clone paints there". On 1 December: 17 default gaps left on, 9 children stretched by a flex row, 9 top-level sections padded, and 28 default-on settings the setting record says paint, left unmeasured in 2,794 report rows.

**Safeguard:** Fill refuses a default-on setting that paints a part the draft lacks unless it writes it off, starting from a per-client list of today's cases that may only shrink, so day one is not blocked and new cases fail loudly.

**Other options considered:** turning defaults off in the blocks (changes every live site).

**What changes elsewhere:** clones only; blocks are untouched.

**How we will know it is fixed:** EC-132's gap from the assurance list to the tab strip is 110px as in the draft, not 188px (the row's walk measurement); the automatic check asserts every rule above on a made-up page.

**Covers:** 9 rows plus four moved rows (EC-036, IN-035, IN-042, IN-045) and part of EC-003 (its caret). The drawer top row (4 rows) needs the pairing design first.

**Size:** about 7 hours, 5 commits.

**Your call:** None.

## Design 12. Movement is missing or wrong (marquee, drawer slide and stagger, float, image reveal)

Your items: 9. First check (of the first draft): 49 of 53 claims confirmed across this group; corrections applied by the author. Second check (of the parts rewritten after the first): 14 of 23 rewritten points hold across Designs 9, 12, 16 and 21; 9 corrected.

**Corrected after the first check:** the author dropped "every trust bar scrolls by default": Mama's draft clips its bar and does not scroll, so each bar's overflow behaviour follows its own draft. The gallery hover on Eye Care's buy box (EC-108) needs the photo mapped to a part whose hover support is not yet confirmed.

**Corrected after the second check:** context for your call: Eye Care's draft drops claims at tablet and scrolls only on phones; Mama's draft clips to one row; the finished Mama's header scrolls. Following the draft means Mama's clone clips, and scrolling would go on Mama's polish list. Corrections: the gallery hover on Eye Care's buy box (EC-108) had no code that would read the proposed change, so it needs its own small design; the image for the cursor effect is stored as a media id; only Mama's has a float squashed to zero travel.

**What happens today:** Seven movements are read correctly, then lost. The trust bar wraps where the draft keeps one row. The drawer slide and menu stagger are refused, as the draft starts them from a bare state change. Apply squashes a float to zero travel. Three hover and reveal pieces have no owner. For example MM-041: a 10px float became 0px.

**Why it is built that way:** Each shape was handled for one draft only. Apply, written 6 November after the rewind, lacks Fill's float fix.

**The design:** 1. A trust bar's overflow follows the draft: a running marquee gets the stored scroll layer, a clipped single row drops claims that do not fit, wrapping stays. 2. Movement on something that exists only while a drawer is open plays on opening. 3. Siblings with rising delays become one stagger. 4. Apply keeps every float pose and refuses zero travel. 5. The remaining three get owners.

**Why this is the widest fix:** The class is "a movement read correctly is lost later, quietly". Newest runs hold 129 state-transition skips and 148 "no declared part" rows.

**Safeguard:** The draft-against-clone walk fails on any element that moves in the draft but stands still in the clone. It names all nine items.

**Other options considered:** A default ticker on every bar: rejected, the draft decides.

**What changes elsewhere:** Fixes, so not opt-in. Re-cloned trust bars follow their drafts (Mama's goes from wrapping to dropping); floats move on Indus and Eye Care.

**How we will know it is fixed:** Mama's drawer slides in, links rising in turn.

**Covers:** 9 of 9 rows.

**Size:** 3 hours, 8 commits.

**Your call:** Mama's draft clips overflowing claims: drop them whole or scroll them? Recommendation: drop.

## Design 13. Text the draft left-aligns is centred

Your items: 9. First check (of the first draft): 10 of 10 claims confirmed; one missing item (IN-107) added by the author. Second check (of the parts rewritten after the first): checked with Design 4 (19 of 25 hold across both).

**Corrected after the second check:** the design said the text block has no width setting, so a width-capped text in a column would be written as leftover Custom CSS. It has one (`customWidth`), so Fill writes that. It needs one new read: which way the parent lays out its children.

**What happens today:** EC-137's 600px intro sits left in the draft. Fill writes the limit; the text block then centres it unless "Max width position" says otherwise. Fill judged the margins equal to the plain block's, so never set it, and could not: the record lists it as painting nothing, because its test tried lengths without a width limit.

**Why it is built that way:** Centring is long-standing; the setting (3 November) never had a record placement. The clones hold 309 width limits, no positions.

**The design:**
1. The record tries Max width position with its choices and a width limit.
2. After a width limit, Fill re-judges the side margins against the centred result.
3. It writes left, centre or right from the draft; a container gets margin sides.
4. In a stacked column it keeps the box full width.
5. A centred box the draft does not centre, with no setting to undo it, is refused loudly.

**Why this is the widest fix:** The class is "a setting that switches on centring": 66 settings in 38 blocks. Fill judged 243 capped margins against the uncentred look; those not centred in the draft were wrong.

**Safeguard:** A Fill test on a made-up page, and the record check, which lists Max width position today.

**Other options considered:** Stop centring by default: it changes every existing site.

**What changes elsewhere:** No block changes; clones gain the setting or margins only where the draft is not centred.

**How we will know it is fixed:** Paragraphs start at the heading's left edge; the help search bar and FAQ are full width.

**Covers:** all 9, IN-107 included.

**Size:** 4 hours, 3 commits.

**Your call:** None. The text block keeps centring by default: other sites render that now.

## Design 14. A value that changes with screen width is written for one width only, or cut at the wrong width

Your items: 8. First check (of the first draft): claims confirmed; counts corrected by the author. Second check (of the parts rewritten after the first): checked with Design 10; 2 corrected.

**Corrected after the second check:** "all 25 grid ladders cut at 384" was reproduced (Mama's 7, Indus 15, Eye Care 3). The nav collapse step relies on a role that does not exist and needs its own read.

**What happens today:** Eight small faults share one habit: a per-width fact is read at one width and written for all. The main one is the width ladder, which cuts a value that differs by width at the first change in a 16-pixel sweep. A fluid grid changes at every step, so every grid is cut at 384, not the draft's 768 and 1024. For example, your item IN-076: the Indus timeline is 2x2 on the draft's tablet and four thin columns on the clone. All 25 grid ladders on the three clones cut at 384.

**Why it is built that way:** The ladder (23 October) compares raw sweep values; a step in the same run already tells a fluid ramp from a real step but the ladder never used it. The other seven are readers never written.

**The design:** 1. The ladder cuts only at a real step and writes equal columns as such. 2. A desktop-only value also pins narrower tiers where the draft does not draw the element (MM-007). 3. The nav collapse width reads the draft's width variable (EC-006). 4. Words that change by width become two text blocks hidden on each other's widths (MM-038). 5. A phone slider uses the container's scroll settings (MM-056). 6. A rail that becomes a drawer stops hiding its headings, and a block with its own narrow form is never hidden (EC-093, IN-099). 7. Shop columns become a minimum card width, or are refused (EC-095).

**Why this is the widest fix:** The class is "a width decision made from a narrower view than the draft has". 25 of 25 grid ladders cut at 384 and Mama's holds 29 single-tier `justifyContent` writes (of 31; only MM-007's is shown to hit an undrawn element).

**Safeguard:** Fill stops when a ladder cut is not a real step or a tier write names fewer widths than the element is drawn at; it would have refused all 25 ladders.

**Other options considered:** A per-width shop column setting: larger, and the minimum card width gives the same counts.

**What changes elsewhere:** Every grid ladder changes (25 on these clones); some hide flags go.

**How we will know it is fixed:** The timeline is 2x2 at 768 and four across at 1024, Eye Care switches to the burger at 1060, the Mama's burger sits left.

**Covers:** 8 of 8 rows.

**Size:** 15 hours, 8 commits.

**Your call:** EC-095: one minimum card width (small, no per-width gaps) or a new per-width column setting (larger, exact)? Recommendation: minimum card width, refusing when no value fits.

## Design 15. Shop filter wording, breakpoint and looks

Your items: 8. First check (of the first draft): claims confirmed; the freshness check redesigned on stamps recorded inside the files, not file times (counts restated: Eye Care 1 broken chain, Mama's 2). Second check (of the parts rewritten after the first): checked with Design 22 (7 of 12 hold across both); 4 corrected.

**Corrected after the second check:** the freshness check works for the chain it was built for (it would have caught Eye Care's checkout and Mama's basket and checkout), with three changes: Fill reads a file that carries no stamp today, so one must be added; the finish pass cannot sit before the comparison without splitting the run's closing step; and requiring the new stamp refuses most saved page inventories (14 of 22 on Eye Care, 27 of 36 on Indus, 15 of 18 on Mama's) until they are regenerated, which a from-blank reclone does anyway. The finish pass runs when a run touched a page it reads, not on every run.

**What happens today:** A clone is built in two halves: the "foundation" makes the pages and then writes site-wide shop settings (when the filter becomes a pop-up, the count's words); the "site run" then reads each page of the draft. The shop settings are decided from the site run's files but written before it. For example, your item EC-094: on 1 December the settings were written at 11:47 from older files; the shop read finished at 12:06 with "switch at 1060px" and nothing wrote it. EC-080's "Showing all 19 results" is the same. Separately, the close icon has no setting, and the list size, title size and button and slider style readers were never written.

**Why it is built that way:** The shop settings step was added on 22 November to the end of the page-building command, which the foundation runs before any page is read. A lost fix from 30 October did the same kind of guarding one stage earlier.

**The design:**
  1. Move every step that reads a page's results to a "finish" pass at the end of each site run.
  2. Each page's files carry stamps of what they were built from; the finish pass refuses a broken chain and names the stage to rerun.
  3. Add readers that pick the existing button and slider styles, read list and title sizes, and add a close icon size and weight setting.

**Why this is the widest fix:** The class is "a site step reading another stage's files with no check that they belong together". Four steps do it today; the search found broken chains on Eye Care (1) and Mama's (2) that can be shown today; the Fill half of the chain cannot be checked until Fill records what it read.

**Safeguard:** The finish pass stops with the stale file named, on every clone run. On 1 December it would have written 1060 and the count wording; run alone at 11:47 it would have refused.

**Other options considered:** Rerun the whole foundation after pages: slow and still unordered.

**What changes elsewhere:** Every client's shop, account and checkout settings now come from the latest page reads; Mama's and Indus gain the same order.

**How we will know it is fixed:** Between 1060 and 768 the clone shows the Filter button, as the draft does.

**Covers:** all 8.

**Size:** about 4 hours, 6 commits.

**Your call:** None.

## Design 16. Indus mega menus: the panel's outer shell is never read, and the drawer cannot open them

Your items: 8. First check (of the first draft): claims confirmed; one consequence found and now put to you. Second check (of the parts rewritten after the first): checked with Design 12; 3 corrected.

**Corrected after the first check:** reading the panel from its outer box turns the Sectors panel from a plain container into a mega panel, which moves its gradient, padding and width. Your earlier approval of Sectors covered its background only, so this is now one of your calls.

**Corrected after the second check:** three things. (1) A proposed new hover-shadow setting duplicates one the side panel already has; it is dropped and the existing one is written. (2) The change to the side panel's image would reach the approved Indus site's About and Trade panels, and cannot work as designed; it is held back until it has its own design. (3) For your Sectors call: the gradient and 28px padding most likely stay on the inner grid, so less moves than the design said.

**What happens today:** Intake reads a mega panel from its inner content, so the outer box (ground, border, corners, shadows, width, 12px gap) is never read. Separately, Fill hides the panel on phone and tablet, but the drawer draws it in each accordion row, so the row opens onto nothing. For example IN-048: About draws 1120px wide, not 618.

**Why it is built that way:** Reading from the last marker dates from 12 October 2026; the width rule from 22 October.

**The design:** 1. Intake roots a header-opened panel at its outer box. 2. Fill reads its columns and aside. 3. No hiding is written on it. 4. The 12px gap and blur go to the nav. 5. The drawer card link applies to the drawer only, via a new off-by-default setting.

**Why this is the widest fix:** The class is "a surface's outer box or visibility is decided from its inner content". Nine more surfaces name several markers.

**Safeguard:** Intake and Fill fail on a painting box above a root, or a hide flag on a header-opened panel. It fails 4 Indus surfaces.

**Other options considered:** Climb to the wrapper at Fill time: rejected, it misses width.

**What changes elsewhere:** Four Indus panels gain a shell. Sectors changes block: its container becomes a mega panel with border, radius, shadow and 1080 width; its gradient and padding move to panel settings.

**How we will know it is fixed:** Panels open 618 and 1078px wide; drawer rows open.

**Covers:** 8 of 8 rows (IN-014 joined after the browser read of 3 December: the drawer's copy of each panel is hidden by the panel's own phone and tablet hide). IN-049 was measured: no extra padding, the missing shell is what reads as loose.

**Size:** 3 hours, 6 commits.

**Your call:** Re-root Sectors too? Your approval covers its background, which is kept. Recommendation: yes, after a before and after render.

## Design 17. Tilted labels, notes and cards sit straight

Your items: 6. First check (of the first draft): claims confirmed; one clash found and handled (Indus's footer has a label turned 90 degrees that the new stop would have failed). Second check (of the parts rewritten after the first): checked with Design 10; 3 corrected.

**Corrected after the second check:** the stop for a lost tilt was written as failing the run in its tests but as a logged row in the change; it goes on Design 0's stop list. Two gaps in it: a tilt written through a CSS variable slips past, and Indus's footer icon, which already turns on hover, looks like a lost resting turn. Mama's tilt rows sit on 7 pages (contact, footer, gifts, home, my account, shop, order confirmation).

**What happens today:** A plain `rotate(-2deg)` in the draft is refused as "no setting for transform", because no block has a tilt setting. The framework does hold a resting rotation in the motion layer for any block, but Fill writes it only into a hover layer that already exists, and not for repeated parts. For example, your item MM-025: the footer label "fresh out the oven" is tilted -2 degrees, pivot left; the clone has neither.

**Why it is built that way:** The resting tilt was added on 30 November (commit `7a5a14f23`) for cards that tilt and move on hover, so it rides on the hover layer.

**The design:** 1. A still tilt on any element is written as the resting rotation, with the pivot as its origin, creating the motion layer where none exists. 2. Repeated parts such as gallery items get the shortest repeating list of their angles, as loop cards do. 3. A tilt the framework cannot hold is refused with a named reason.

**Why this is the widest fix:** The class is "a static transform no setting holds, refused as no-setting". The 1 December Mama's runs raised 22 such rows on 19 nodes in 7 of its 15 surfaces; Indus raised 2 rows on 1 node (the footer's "Back to top" arrow, which the draft turns on hover and which is handled with IN-046, not as a plain tilt); Eye Care none.

**Safeguard:** A pure-rotation transform row on a block part the pass can place, refused as "no setting", stops the run; it would have named the 19 Mama's nodes. A rotation driven by a parent's hover variable is raised as a named gap instead of stopping the run, so Indus's footer still builds.

**Other options considered:** A tilt setting on every block: the motion layer already holds it.

**What changes elsewhere:** Tilted elements on Mama's home, shop, gifts and footer start tilting.

**How we will know it is fixed:** Labels, notes, recipe card and gallery tiles show the draft's tilt and pivot at three widths.

**Covers:** 6 of 6 rows.

**Size:** 3 hours, 3 commits.

**Your call:** None.

## Design 18. Links and pop-ups that go nowhere

Your items: 6. First check (of the first draft): claims confirmed. Second check (of the parts rewritten after the first): checked with Design 3; 1 corrected.

**Corrected after the second check:** the change that gives each list its own loop needs a change to the draft scanner as well, which keeps no record of enclosing loops today.

**What happens today:** Eye Care's draft links pages by a script call, not an address. The first stage reads these correctly. The proposal stage then looks each link up under the draft file's name, but calls this single-file draft "Root", so nothing matches and every mega-menu link is empty (EC-038). The footer pop-up (size guide, EC-146) opens empty because the proposal reads a page list without page numbers.

**Why it is built that way:** A fix for the single-file name existed (29 October) and the 2 November rewind removed it. The pop-up number code reads the wrong copy of the list.

**The design:** Restore the single-file mapping; match a loop's links per list, not pooled; turn a draft filter into the shop address's filter; read the page list that has numbers, and refuse where one is unknown.

**Why this is the widest fix:** The class is "a lookup finds nothing because its key spells one thing two ways". All 22 Eye Care inventories contain "Root", 19 only that; 8 link positions on 4 handlers reach several routes; the intake copy lacks page numbers on all three clients.

**Safeguard:** A gate on every clone run: a link with a recorded route must end with an address or fail; a pop-up naming a listed page must carry its number. On 1 December it would have reported all six rows.

**Other options considered:** Writing links by hand: refused.

**What changes elsewhere:** Mama's and Indus links are unchanged apart from pop-ups gaining a number. Other single-file drafts gain addresses.

**How we will know it is fixed:** Header and mega-menu links carry addresses; the size guide opens with content.

**Covers:** 6 of 6 rows.

**Size:** about 2.5 hours, 4 commits.

**Your call:** None.

## Design 19. FAQ items look wrong when open

Your items: 5. First check (of the first draft): claims confirmed; the open-state check given a count that may only shrink (473 settings lack a recorded state today). Second check (of the parts rewritten after the first): checked with Design 10; 3 corrected.

**Corrected after the first check:** the design now builds on three readers that already compare a picked or open copy with a plain one, instead of adding a new one beside them.

**Corrected after the second check:** one thing you should know: extending the open-state read reaches the nav drawer and nav bar blocks on every client as well, not accordions only, including Mama's header and drawer. It is a change to what a clone writes, not to a saved page, so the live shop changes only if it is re-cloned; those menus are added to the before and after. The record fix moves to the overrides file, and the contrast read cannot reuse the reader the design named.

**What happens today:** Fill reads the FAQ as it loads, item 1 open, and writes item 1's open look (yellow, shadow) as its normal look. It never reads an opened item, so the block's open defaults stay: bold titles, an "x" swapped in for a turning plus, no open ground on the others. For example, your item MM-067: item 1 is always yellow and the others stay paper when opened. All six FAQ blocks (Mama's 4, Eye Care 2) turn bold when opened.

**Why it is built that way:** Open is read only from CSS rules marked "open", and this draft opens by script. It is the picked-pill gap again: the flagged copy is read as the normal look.

**The design:** 1. The contrast read from the first cause (the existing picked-item readers, extended) compares the open item with a closed one. 2. The difference goes to the open settings (weight, ground, shadow, icon turn), never the normal ones. 3. The open icon is the part that turns, so the plus is kept and rotated. 4. Where nothing is open, the open weight equals the closed one. 5. A recording gap in the setting record is closed by a check that can only shrink: the open ground and icon turn today have no recorded state.

**Why this is the widest fix:** The class is "a state shown only through script is never read, so the block's default shows". 6 of 6 accordions lack an open weight, and the pattern covers 3 pill groups, 9 tile fields, tabs and current items.

**Safeguard:** A block with a setting that has an open twin, written closed and unwritten open, stops the run as "open twin unread"; it would have named all 6 accordions. A draft that shows no open item and cannot be opened (the setting is not entered by any `states` reach) passes and the run report says so.

**Other options considered:** Writing only the open weight: fixes bold titles but not ground, shadow or icon; kept as the fallback.

**What changes elsewhere:** Every accordion's open look changes on all clients.

**How we will know it is fixed:** An opened Mama's item shows yellow, a 4px shadow, a plus turning 45 degrees and a normal-weight title.

**Covers:** 5 of 5 rows.

**Size:** 4 hours, 4 commits (the contrast read is counted in the first cause).

**Your call:** None.

## Design 20. Address, opening hours and social icons missing or generic

Your items: 4. First check (of the first draft): claims confirmed; one design flaw found and corrected by the author. Second check (of the parts rewritten after the first): checked with Design 3; 3 corrected.

**Corrected after the first check:** the first draft's rule for joining two spellings of an address would not have joined Indus's ("St N" against "Street North, Sparkbrook") and would have stopped Indus's run. It now joins on postcode, house number and the street with abbreviations spelled out, checked on paper against all three clients.

**Corrected after the second check:** the address rule is now checked against the real data of all three clients: Eye Care and Indus join, Mama's has nothing to join, and no run stops. Three corrections: Indus's address was already written on 1 December (your earlier "drop" on the duplicate had settled it), so the design's Indus sentences were wrong; a joined address gets a new row with no review mark, so Eye Care's and Indus's review must be re-marked once; and "fail when skipped" must apply only to conflicting addresses, or Mama's routine run would fail. The social icon change reaches 8 icons across all three clients and breaks 4 existing tests, which the design had not said.

**What happens today:** Intake finds your address and hours twice, in two spellings, and keeps both: Eye Care's hours as "9.30-17.30" and "09:30-17:30", Indus's address as "St N" and "Street North, Sparkbrook". The storing step skips both, so the business block prints nothing (EC-035, 152, 163). Separately, on Mama's the footer's social icons use the stored brand picture, not the draft's thinner outline (MM-035).

**Why it is built that way:** The skip is a safety rule against saving a wrong value; it cannot tell two spellings from two values.

**The design:** Join day spellings; store hours tidily; join two addresses when postcode and house number match and the street matches once standard abbreviations are spelled out (St is Street, a final N is North), extra place names ignored. Anything else still stops: a different postcode, number or street, an unlisted abbreviation, other phone digits or hours. A differently drawn brand mark uses the draft's drawing.

**Why this is the widest fix:** The class is "one value found twice is treated as two". Eye Care has 14 rows for 7 values; Indus one doubled address; Mama's none.

**Safeguard:** After settling, a key with two values fails the run naming both. On 1 December it would have stopped Eye Care's hours and address and Indus's address.

**Other options considered:** Dropping duplicates by hand in review: no repeatability.

**What changes elsewhere:** Mama's is unchanged. Eye Care's business block prints hours and address. Indus gains its address only on a foundation run you name, as it is protected.

**How we will know it is fixed:** Each client ends with one value per key; Eye Care's footer and contact show address and hours.

**Covers:** 4 of 4 rows.

**Size:** about 1.5 hours, 3 commits.

**Your call:** None.

## Design 21. Indus inner pages: every section squashes as you scroll

Your items: 2. First check (of the first draft): claims confirmed; one design flaw found and corrected by the author. Second check (of the parts rewritten after the first): checked with Design 12; the fix as written would not have worked.

**Corrected after the first check:** the first draft changed the shared script, which would also have switched off the real timeline's progress bar, including on the client-approved Indus site. The design now writes the bar as the timeline block's own progress-bar setting, as the finished About page does, and leaves the script alone. No saved page changes until Indus is re-cloned.

**Corrected after the second check:** the block setting exists and the finished About page uses it, but as written the progress bar would have been refused, exactly as the counter beside it is refused today (it lands on the section's container, not on the timeline). It needs a placement map that sends it to the timeline, which also fixes the counter. A second part of the change would have dropped the magnetic effect on Indus's menu labels; that part is removed. Nothing in the change can alter a page already saved on any site.

**What happens today:** The draft's timeline bar fills as its pinned section scrolls. The route reads that write once from a template every inner page shares and attaches it to the nearest section container on every page, as an effect that needs a pinned section above it. None exists, so the container follows page scroll and starts squeezed to nothing. For example IN-100: a 1240px container on Certifications measures 0, 310, 620, 930, 1240px.

**Why it is built that way:** The "nearest container" rule was added 23 October 2026 for the nav label's magnet and applied to every behaviour.

**The design:** 1. A pin-driven bar becomes the timeline's own progress-bar setting, as on the finished About page, never an effect on a container. 2. A behaviour attaches above only if that block has settings for it and the page draws the element. 3. The script stays as it is.

**Why this is the widest fix:** The class is "a behaviour read from a shared template lands on the wrong element". It ran on 24 of 35 Indus surfaces.

**Safeguard:** Fill refuses a behaviour whose element is not drawn on the page, as a failing row. On 1 December it refuses 24 surface writes (63 effects, 22 pages).

**Other options considered:** Make the script idle without a pin: rejected, it changes saved pages unasked.

**What changes elsewhere:** No deploy changes any site. On re-clone the 22 Indus clone pages lose 63 effects, and About and Our Story gain the timeline's bar. indus-test holds none.

**How we will know it is fixed:** Indus sections keep full width.

**Covers:** 2 of 2 rows. IN-098's other parts go to the timeline design.

**Size:** 1 hour, 3 commits.

**Your call:** None.

## Design 22. Eye Care lens flow (added by Bean on 3 December)

Your items: 20. First check (of the first draft): 38 of 40 claims confirmed; five corrections applied by the author. Second check (of the parts rewritten after the first): 7 of 12 rewritten points hold across Designs 15 and 22; 5 corrected.

**Corrected after the first check:** the first commit now also restores the flag that tells "picks a product variation" from "adds an extra", so Mama's "How many" can never be priced as an extra.

**Corrected after the second check:** three things you should know. (1) Restoring the lost catalogue step changes Mama's Zookies on the next clone from 24 variations (pack, base and chip) to 3 (pack only), with base, chip and flavour becoming choices inside the flow. That was the lost fix's own intent, but the design did not say it. It never touches the live shop (protected). (2) Two "loud" refusals were not loud; they go on Design 0's stop list. (3) The site list has no "live" marker to read; the existing "protected" guard already refuses every write to the live shop and both approved sites, so the price-list rule uses that. Size is about 18 commits, not 16.

**What happens today:** The propose stage (the step that decides which blocks build a page) reads the lens chooser and sees each option's price, picture and tag, but writes a note for a person instead of the values. Nobody acted on the notes, so no question is linked to a price list and the site has none. For example, your item EC-LF-03: the total stays at £139 and "Lenses: not chosen yet" never clears. A few other settings (move on when picked, Buy now, "Your order") keep factory defaults because no step reads them.

**Why it is built that way:** Prices were a deliberate hand-off from 27 October (they are commercial data). The 29 October rule telling "picks a product variation" from "adds an extra" was lost in the 2 November rewind.

**The design:**
  1. Restore that lost rule.
  2. Read every option's price, picture, tag and pre-chosen state from the draft's code, option by option.
  3. The fill step picks each option in the draft and reads the total, to confirm each price.
  4. A site step writes the price list on the clone's site after the pages are built.
  5. A check picks options on draft and clone and compares totals. It refuses an option that shows a price but gets no price list entry.

**Why this is the widest fix:** The class is "a per-option fact handed to a person instead of written". The search found 10 such notes on the two choosers, and 87 word settings on 31 blocks whose default prints words a draft may lack. The reader serves every chooser and Mama's flavour picks.

**Safeguard:** A chooser fails its run when a priced option gets no price entry; the totals check runs on every closing check. On 1 December: "3 priced questions, 0 price groups"; "draft £198, clone £139".

**Other options considered:** A reminder to enter prices: still a step to remember. Prices inside the block: the framework forbids it (FR-43-17: the price shown is read from the list, never typed into the block; FR-43-18: the list is the only price authority).

**What changes elsewhere:** Mama's "How many" stays the product's own price. Mama's flavour picks come from the draft, which starts on Strawberry, not the hand script's Vanilla. Two shared slips (the 767 band, a hover written on a whole step) get their own fixes.

**How we will know it is fixed:** Picking Distance shows £198, as in the draft.

**Covers:** 20 of 20. EC-LF-22 was checked in the saved captures and is not a fault (the counter sits in the same place on both).

**Size:** about 15 hours, 16 commits.

**Your call:** Should the route ever write a price list on a live client site? Recommendation: no, clone and test sites only; a live shop's prices come from the client.

## Design 23. Site data and catalogue, not code

Your items: 10. First check (of the first draft): claims hold; corrections applied by the author. Second check (of the parts rewritten after the first): checked with Design 6; 3 corrected.

**Corrected after the first check:** the hero column finding (a saved column list holding a comma is dropped) is proven from the code only; nothing was rendered to confirm it.

**Corrected after the second check:** the WhatsApp finding holds exactly as stated (the draft lifts 3px and darkens the green, with no shine). If you do want the shine, the route is the ledger's existing "apply" field, which two of the 41 rulings already use. The Indus form fix must be made in the overrides file, not in a generated one. The hero column finding (a column list holding a comma is dropped) is not established: a second writer prints the same list, so one local render settles it before anything is built.

**What happens today:** each of the nine is a value that no step of the clone run writes, or writes under another name. For example your item IN-070: the Indus label asks for the colour `custom-0a6e93`, while WordPress defines the same colour as `custom-0-a-6-e-93`, so the label falls back to the wrong colour on rest and hover. Another, IN-094: the animated hero SVG file exists but the apply step never loads it.

**Why it is built that way:** these were never regressions. The palette name is made in one place without WordPress's own spelling rule. The hero SVG loader was added on 6 November (`efd66bab5`) and its data loader was never given the hero file. The product catalogue was written to match the draft's words and prices, not its order or its filtered photos. There is no step that writes the register privacy line or the placeholder picture.

**The design:** 1. Palette: name new colours the way WordPress prints them, so one spelling exists, and refuse a mismatch. 2. Apply step: load the hero SVG file and check every client data file against a roster; stop the form's "linked" switch being written as a look by classing it as behaviour, not as a part's presence. 3. Catalogue: order each product's options as the draft draws them, make the "photo to come" picture the shop's placeholder, and render one filtered photo per colour when the draft fakes colours with a filter. 4. Menu: use the draft's words and keep a size-guide button (not confirmed which step loses them: first one read). 5. Privacy line and the hover ruling: your call.

**Why this is the widest fix:** the classes are "a value written in one spelling and read in another" (3 Indus palette colours are the only mismatches found in 9 snapshots), "a data file the apply step does not load" (one loader, so every client file added later is covered), "a switch read as a look" (3 of 108 presence entries hide the whole block: `business-info` description variant, `cart` hide-when-empty, `form` linked; only the form one is a known false write), and "a catalogue field no step reads". Patching the items would leave each class open.

**Safeguard:** (1) a gate on every palette slug in a snapshot: `slug` must equal WordPress's own spelling, run before each snapshot push; on 1 December it would have flagged 3 Indus colours. (2) the apply step keeps a roster of the client data files it knows (logo, inventory, hero SVG parts) and fails when a `build/*svg*parts*.json` file is present that is not on the roster, so a new data file cannot sit unread; on 1 December it would have flagged the Indus hero file. (3) a test pins the set of presence entries that hide a whole block to the two reviewed ones (`business-info` description variant, `cart` hide-when-empty); the `form` entry is fixed at its source by re-classing the setting, so the set can only grow with a review. (4) the catalogue step checks attribute order and the placeholder option after writing.

**Other options considered:** for the palette, changing the plugin's CSS variable builder instead (rejected: WordPress's own classes already use its spelling, so changing the minting side leaves one spelling everywhere); for the privacy line, always emptying the option (rejected: it removes a legal notice).

**What changes elsewhere:** the palette change alters Indus's saved slugs (a re-clone rewrites them); the form change only stops writing a switch; the placeholder option is site-wide for each clone.

**How we will know it is fixed:** the Indus label shows blue (10,110,147) at rest and hover; the About hero SVG animates; the Apply form renders; Eye Care's buy box draws Colour then Size; "photo to come" cards show the no-photo box. The checks assert each on a made-up fixture.

**Covers:** 9 of 9 rows, with two needing Bean (IN-003, EC-190) and two not proven (EC-015, EC-071).

**Size:** about 11 hours, 10 commits.

**Your call:** Two. (1) IN-003: your words say the draft applies the shine sweep on hover, but the draft's own code gives the WhatsApp link a 3px lift and a darker green on hover (#25D366 to #1EBE5A) and runs the shine only on elements marked `data-mag`, which this link is not (measured: both sides go from rgb(37,211,102) to rgb(30,190,90)). The ruling D-37 (2026-11-06, made while hand-building) keeps the green and adds the shine. The draft is the truth, and D-37 can never be matched to a row anyway (its node is a label, "floating WhatsApp button", not a node reference, and its property is a comma list, "background-color, translate, shine"), so the pipeline does not apply it and there is no code fault; I recommend leaving the clone as drafted and retiring D-37, unless you want the shine added on purpose (then D-37 is rewritten with the node reference `cr-ref-footer-47`, one entry per property, and a value for each, and Fill applies it). 41 such "Bean chose" rulings exist (Indus 18, Eye Care 23) with no values, so none can be applied. (2) EC-190: the draft has no privacy line under the register form; your round-11 ruling is one short line with a link. I recommend the site build writes the client's decided line when one exists and lists a missing one for you, rather than emptying the option.
