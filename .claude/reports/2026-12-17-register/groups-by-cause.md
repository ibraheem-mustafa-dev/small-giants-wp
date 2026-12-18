# Register regrouped by root cause (17 December 2026)

**Superseded for open work (18 December):** [regroup-18-december.md](regroup-18-december.md) holds the current grouping (38 done, 33 fixed awaiting measure, 39 for Bean's page, 145 open in groups N1 to N53). The G-numbers below stay as the builders' reference; the settling checks recorded here are still the proof for them.

179 groups cover all 256 open items, each item in exactly one group. 41 groups hold two or more items (together 118 items); 138 are single-cause items. Size weights for the ranking: S = 1, M = 4, L = 10 (an hour, half a day, more); the ranking column is items cleared divided by that weight, so it is a rough guide, not an estimate. 31 items had no helper trace; they are marked not traced in the data and tagged from their wording, board cards and the code.

Reading the table: work is extend (an existing fix is right but does not reach these cases), correct (an existing fix is wrong), new-fix (a new reader, setting, locator or mechanism), data (no code) or decision (Bean chooses). Proof is proven, part proven (some items proven, others flagged with the check that settles them) or unproven (the group record names the check). Full cause, shared piece and check for every group are in regroup.json; the multi-item groups are written out in the section after the table.

## Groups, most items cleared per unit of work first

| Rank | Group | Title | Items | Clients | Work | Size | Layer | Items per unit | Proof | Needs |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | G09 | Mama's checkout reader matches the page root by tag, so no checkout words, steps, gift step or notes are written | MM-193, MM-199, MM-200, MM-217, MM-218, MM-219, MM-225, MM-139 | MM | extend | S | route | 8.0 | part proven |  |
| 2 | G10 | Buy-box part looks the part-look reader plans are dropped when the fill report names the slot as read | MM-152, MM-153, MM-154, MM-155, MM-156, MM-157 | MM | correct | S | route | 6.0 | proven |  |
| 3 | G05 | Buy-box hover lift and pill hover switches have no presence reading in the setting record | MM-160, MM-205, EC-298 | EC/MM | extend | S | data | 3.0 | part proven |  |
| 4 | G13 | The basket's own words (totals title, total line, coupon title) are never written | MM-182, MM-183, MM-190 | MM | extend | S | route | 3.0 | proven |  |
| 5 | G14 | A tile or chip whose words sit directly in it gets its text look on the root, not on the label part | IN-164, IN-185, MM-096 | IN/MM | extend | S | route | 3.0 | part proven |  |
| 6 | G19 | The breadcrumb's current crumb is not written as its own state (colour never set, others' underline copied) | IN-111, IN-122, MM-151 | IN/MM | extend | S | route | 3.0 | part proven |  |
| 7 | G22 | The link resolver does not resolve the draft's shop links (All brands, shape and polarised shortcuts, phone Brands item) | EC-223, EC-228, EC-229 | EC | extend | S | route | 3.0 | part proven |  |
| 8 | G35 | Clone test data: fixture brands, variation photos and product attributes | EC-111, EC-225, EC-262 | EC | data | S | data | 3.0 | proven |  |
| 9 | G01 | Tablet and phone burger values land on the header row, not on the menu part inside a merged header | MM-007, EC-010 | EC/MM | extend | S | route | 2.0 | part proven |  |
| 10 | G03 | A hover colour is not held because the resting icon colour is refused as reach-only | IN-218, MM-202 | IN/MM | extend | S | route | 2.0 | proven |  |
| 11 | G04 | A hover colour is not held because the resting colour is unpaired to the part the setting paints (nav items, sign-in button) | MM-195, MM-209 | MM | extend | S | route | 2.0 | part proven |  |
| 12 | G11 | A ratio line height is written as px with no unit companion (basket item name lines 433px tall) | MM-186, MM-211 | MM | correct | S | route | 2.0 | proven |  |
| 13 | G12 | The checkout order summary's stacked paddings are never written, so the item name wraps to 5 lines | MM-187, MM-223 | MM | correct | S | route | 2.0 | proven |  |
| 14 | G17 | A split hero's media is stretched to the row where the draft centres it | IN-197, IN-132 | IN | new-fix | S | route | 2.0 | part proven |  |
| 15 | G31 | A container whose draft gap is normal keeps the block default gap (footer content band doubles the spacing) | MM-028, MM-032 | MM | extend | S | route | 2.0 | proven |  |
| 16 | G33 | Menu items stale on the clone: rerun the menu build | MM-016, EC-015 | EC/MM | data | S | data | 2.0 | part proven |  |
| 17 | G34 | Site Info values on the clone are old or take precedence over the draft | IN-195, IN-226 | IN | data | S | data | 2.0 | part proven |  |
| 18 | G37 | icon-list: markerOffset has no CSS mapping, so the bullet indent is never written | IN-027, IN-190 | IN | extend | S | block | 2.0 | part proven |  |
| 19 | G38 | A preset or block default hover lift stays where the draft keeps the element still | EC-278, ALL-003 | EC/IN/MM | extend | S | route | 2.0 | unproven |  |
| 20 | G41 | Menu drawer buttons wrap around their text instead of sharing the width | MM-018, MM-171 | MM | extend | S | route | 2.0 | proven |  |
| 21 | G45 | Coupon and gift-card Apply button and input widths are not written per device | MM-142, MM-188 | MM | extend | S | route | 2.0 | unproven |  |
| 22 | G08 | The header build never reads the basket drawer's parts (checkout button, empty state, rows, note) | MM-174, MM-197, MM-215, MM-216, EC-238, EC-241, EC-245 | EC/MM | extend | M | route | 1.75 | proven |  |
| 23 | G29 | Shop and account parts have no finder in part-locators.json | MM-143, MM-148, MM-227, MM-228, EC-274, EC-185 | EC/MM | new-fix | M | route | 1.5 | part proven |  |
| 24 | G23 | sgs/account settings that exist (hiddenEndpoints, accountFormMaxWidth) are never written from the draft | EC-233, EC-288, EC-289, MM-229, MM-230 | EC/MM | new-fix | M | route | 1.25 | proven |  |
| 25 | G02 | The draft marks the selected or current copy by its own logic, not ARIA, so the route reads it as every sibling's resting look | IN-183, IN-118, IN-210, IN-206 | IN | extend | M | route | 1.0 | part proven |  |
| 26 | G100 | Eye Care Brands menu, 1440: the 'All 40 brands' names still start 12px further right than the draft (Ray-Ban x64 against 52, Gu... | EC-226 | EC | extend | S | route | 1.0 | proven |  |
| 27 | G101 | Eye Care account page, signed in: the clone still prints the signed-out heading 'YOUR ACCOUNT / Sign in or create an account / ... | EC-230 | EC | extend | S | route | 1.0 | proven |  |
| 28 | G102 | Eye Care phone and tablet menu: the close X still sits in the corner (375: x331 y0 against the draft's x307 y20; 768: x724 y0 a... | EC-231 | EC | data | S | data | 1.0 | proven |  |
| 29 | G103 | Eye Care phone menu, closing: the draft's menu vanishes at once; the clone fades out over about a third of a second while its l... | EC-232 | EC | correct | S | route | 1.0 | proven |  |
| 30 | G104 | Indus Apply, Contact step, 'Home postcode': the draft prints a small grey 'Optional' beside the label (14px, medium weight, #87... | IN-184 | IN | new-fix | S | route | 1.0 | proven |  |
| 31 | G105 | Indus About, 1440: the draft leaves about 36px between the counter row and the cards (row ends at 219px, track starts at 255px,... | IN-188 | IN | correct | S | route | 1.0 | proven |  |
| 32 | G106 | Mama's footer, 1440: the whole top row (heading, button, link columns and logo) sits 40px further in from the left than the dra... | MM-168 | MM | correct | S | route | 1.0 | proven |  |
| 33 | G110 | Mama's phone menu: the draft's last row (Contact) has no dashed line under it; the clone draws one. | MM-176 | MM | new-fix | S | block | 1.0 | unproven |  |
| 34 | G112 | Mama's basket, 1440, 768 and 375: the draft's item counter beside the heading is a yellow circle (43x44 at 1440) level with the... | MM-181 | MM | correct | S | route | 1.0 | proven |  |
| 35 | G113 | Mama's checkout, 1440: the draft's summary card starts level with the small label above the page heading (y=114) and stays pinn... | MM-192 | MM | correct | S | route | 1.0 | unproven |  |
| 36 | G114 | Mama's Home, 375: under the gift cards the draft shows small round dots and two round 46px arrow buttons; the clone's dots are ... | MM-194 | MM | extend | S | route | 1.0 | proven |  |
| 37 | G117 | Eye Care contact: the directions link should be in full capitals, and that section's background is darker than the draft's. | EC-254 | EC | extend | S | route | 1.0 | proven |  |
| 38 | G121 | Eye Care product size options, 375: the draft fits all three on one line; the clone puts two on one row and wraps the third, so... | EC-261 | EC | correct | S | route | 1.0 | unproven |  |
| 39 | G124 | Eye Care product, 768: the photo frame starts 32px lower than the draft's (y247 against 215). | EC-265 | EC | correct | S | route | 1.0 | unproven |  |
| 40 | G126 | Eye Care home brand strip: the spacing around 'Dolce & Gabbana' is uneven (it nearly touches the next divider and 'Michael Kors'). | EC-267 | EC | new-fix | S | block | 1.0 | proven |  |
| 41 | G129 | Indus contact form: the draft's options are toggle buttons where several can be chosen ('Choose all that apply'); the clone's a... | IN-201 | IN | extend | S | route | 1.0 | unproven |  |
| 42 | G130 | Indus drawer (Bean: an issue across the board): the inner layer holding the drawer's content cannot grow past 338.567px; the dr... | IN-202 | IN | new-fix | S | route | 1.0 | proven |  |
| 43 | G132 | Mama's drawer: the line between the top row and the drawer's content is missing. | MM-196 | MM | new-fix | S | block | 1.0 | unproven |  |
| 44 | G135 | In the draft 'Already have an account? Sign in' sits under the create-account box, left aligned in grey (107,101,94) with an un... | EC-270 | EC | new-fix | S | block | 1.0 | proven |  |
| 45 | G137 | Eye Care delivery cards: the selected card's border is read as every card's resting border, so hover shows no change | EC-272 | EC | correct | S | route | 1.0 | proven |  |
| 46 | G138 | The summary and the bag drawer line say 'Frame only - Size M' in the draft (no lenses) and 'Colour: Ivory - Size: M' in the clone. | EC-275 | EC | new-fix | S | block | 1.0 | proven |  |
| 47 | G140 | Under the pay bar the draft prints 'Secure payment | EC-277 | EC | correct | S | route | 1.0 | proven |  |
| 48 | G141 | After typing in the last box the first click on Pay now does nothing (a second click places the order); in 3 of 3 runs the firs... | EC-281 | EC | new-fix | S | block | 1.0 | unproven |  |
| 49 | G142 | The clone's heading says 'Thank you - order 1517.' (plain WooCommerce number); the draft says 'order EC-10482.' and the clone's... | EC-282 | EC | decision | S | plugin | 1.0 | proven |  |
| 50 | G143 | Footer link rows are 31px apart in the draft (y1535, 1566, 1597) and 21px apart in the clone (y1666, 1687, 1708); each draft li... | EC-283 | EC | extend | S | route | 1.0 | proven |  |
| 51 | G144 | Eye Care sign-in, create account: typing a password shows a green 'Strong' bar (30px) under the box that the draft does not hav... | EC-285 | EC | new-fix | S | block | 1.0 | proven |  |
| 52 | G146 | The draft shows a small brown dot (7px) on the account icon while signed in; the clone's icon has no dot. | EC-291 | EC | new-fix | S | block | 1.0 | proven |  |
| 53 | G147 | The draft's breadcrumb links ('Home', 'Sunglasses') turn from grey (107,101,94) to brown (111,97,82) on hover; the clone's do n... | EC-297 | EC | correct | S | route | 1.0 | proven |  |
| 54 | G148 | On hover the draft turns the product name on the card brown (111,97,82) and the card rises 4px with a soft shadow; the clone ri... | EC-300 | EC | extend | S | route | 1.0 | proven |  |
| 55 | G150 | The draft basket pill (145x48) turns yellow (#F9CF6E), lifts 2px up and left and its hard shadow grows from 3px to 5px; the clo... | MM-203 | MM | extend | S | route | 1.0 | proven |  |
| 56 | G152 | The draft underlines the credit link on hover; the clone link (227x44) does not underline. | MM-207 | MM | extend | S | route | 1.0 | proven |  |
| 57 | G155 | The draft's '← Basket' link is bold and underlined (15px/700); the clone's is not underlined and is slightly lighter (the clone... | MM-224 | MM | new-fix | S | route | 1.0 | unproven |  |
| 58 | G157 | The clone's Visit card prints the phone number '0121 771 4330' as its bold line; the draft prints the address '55-58 Stratford ... | IN-216 | IN | correct | S | route | 1.0 | proven |  |
| 59 | G158 | Indus Apply page, Continue button on hover: the label turns the same blue as the fill (rgb 10,126,168 on 10,126,168), so the bu... | IN-217 | IN | correct | S | route | 1.0 | proven |  |
| 60 | G159 | On hover the clone flips these buttons to a navy fill (gold 'Open a trade account' and blue 'View our brands' both become rgb 4... | IN-219 | IN | correct | S | route | 1.0 | proven |  |
| 61 | G160 | The draft tilts each icon about 9 degrees, grows it 14% (44px to about 50px), lifts it 3.4px and adds a soft drop shadow | IN-221 | IN | correct | S | block | 1.0 | proven |  |
| 62 | G161 | Hovering a question turns the question text blue in both, but the draft also turns the plus icon blue (rgb 10,126,168); the clo... | IN-222 | IN | correct | S | route | 1.0 | proven |  |
| 63 | G163 | On hover the draft grows each round arrow 10% (42px to 46.2px) and fills it gold; the clone grows it 15.5% (42px to 48.5px) bec... | IN-225 | IN | correct | S | block | 1.0 | proven |  |
| 64 | G164 | The draft's logo link is named 'Indus Foods home' for screen readers; the clone's has no accessible name | IN-227 | IN | correct | S | route | 1.0 | unproven |  |
| 65 | G173 | Indus Food Service and Certifications at 375: gap between the gold button and the Call link too large | IN-172 | IN | extend | S | route | 1.0 | unproven |  |
| 66 | G174 | WhatsApp icons are cloned at the wrong size on every client | ALL-001 | EC/IN/MM | extend | S | route | 1.0 | part proven |  |
| 67 | G175 | Close button icons are bigger and thinner than the draft's (Eye Care bag drawer, Mama's nav drawer) | ALL-002 | EC/IN/MM | extend | S | route | 1.0 | unproven |  |
| 68 | G179 | Indus blog listing shows 5 cards where the draft shows 3 | IN-230 | IN | extend | S | route | 1.0 | unproven |  |
| 69 | G180 | Indus contact pills at 375: the WhatsApp pill wraps and the pills are 44px tall against 41 | IN-231 | IN | extend | S | route | 1.0 | unproven | G14 |
| 70 | G181 | Indus menu drawer at 375: the drawer's button is 290px wide against 335px | IN-232 | IN | extend | S | route | 1.0 | unproven | G130 |
| 71 | G183 | Indus footer credit link: the clone draws a sweeping underline on hover where the draft only turns gold | IN-234 | IN | extend | S | route | 1.0 | unproven |  |
| 72 | G48 | Footer links: the move-right hover acts on the whole list as one area; it should move each link on its own. | MM-034 | MM | correct | S | route | 1.0 | proven |  |
| 73 | G51 | Mama's recipe disclaimer: on hover the draft sweeps in a second underline under 'Allergens'; the clone does not. | MM-058 | MM | extend | S | route | 1.0 | unproven |  |
| 74 | G52 | Testimonial cards' edges are cut off by the side buttons at every width (mobile, tablet and desktop). | MM-062 | MM | extend | S | route | 1.0 | unproven |  |
| 75 | G53 | Vertical between sort button and filters is non-existant on clone | MM-073 | MM | extend | S | route | 1.0 | unproven |  |
| 76 | G54 | Gifts product cards: the label styling is off, and the button does not sit at the bottom of the card (the card's content does n... | MM-080 | MM | extend | S | route | 1.0 | proven |  |
| 77 | G56 | The Contact hero now has the draft's two columns (952px text and 240px logo at 1440, 472px and 200px at tablet) and its heading... | MM-091 | MM | new-fix | S | route | 1.0 | proven |  |
| 78 | G59 | Mama's checkout: the step number and heading should be cut out of the box's top border. | MM-140 | MM | extend | S | route | 1.0 | proven |  |
| 79 | G60 | Indus header burger: on hover the lines stay blue against the blue fill and vanish (the draft turns them white and grows the bu... | IN-001 | IN | extend | S | route | 1.0 | proven |  |
| 80 | G63 | Vertical separator line between copyright and attribution link is missing. | IN-038 | IN | extend | S | route | 1.0 | proven |  |
| 81 | G65 | Mega menus: the border is fixed on all except the brands dropdown; the extra side, top and bottom padding remains | IN-048 | IN | correct | S | route | 1.0 | proven |  |
| 82 | G69 | Footer logo is left-aligned; the draft centres it (the text under it is now correctly left-aligned). | IN-033 | IN | correct | S | block | 1.0 | proven |  |
| 83 | G70 | Eye Care header between 1024 and 1060px: the burger's two lines do not match the draft's width or thickness, and the MENU word ... | EC-006 | EC | extend | S | route | 1.0 | proven |  |
| 84 | G77 | Eye Care product tabs: the selected tab looks like a white button; in the draft its text turns black with a 2px black underline | EC-122 | EC | correct | S | route | 1.0 | proven |  |
| 85 | G79 | The privacy line on the create-account form is still not the size of the form labels | EC-190 | EC | new-fix | S | block | 1.0 | proven |  |
| 86 | G80 | Lens flow: the 'Not sure what to pick' card is missing its WhatsApp logo; the Back button is rounded and hugs its word instead ... | EC-LF-03 | EC | correct | S | route | 1.0 | proven |  |
| 87 | G81 | Lens flow: the 'upload a photo' and 'type it in' sections are very different from the draft | EC-LF-11 | EC | new-fix | S | block | 1.0 | proven |  |
| 88 | G84 | Product page, 1440: the header menu highlights Subscribe & save on the clone but Shop in the draft | MM-165 | MM | extend | S | route | 1.0 | proven |  |
| 89 | G85 | All six article pages: hovering the "All articles" link at the end of the article turns its text blue in the draft; on the clon... | IN-127 | IN | extend | S | route | 1.0 | unproven |  |
| 90 | G87 | Blog page: the draft shows 4 cards per row on desktop and 2 on tablet; the clone shows 3 per row on both. | IN-137 | IN | correct | S | route | 1.0 | proven |  |
| 91 | G90 | Careers form, CV field, all widths: the draft shows the browser's own Choose File button; the clone shows a large dashed drag-a... | IN-158 | IN | new-fix | S | route | 1.0 | proven |  |
| 92 | G92 | Apply form, tablet and desktop: the draft pairs fields side by side (Trading name, Registered name; Business structure, VAT) wi... | IN-165 | IN | extend | S | route | 1.0 | proven |  |
| 93 | G93 | Apply form: the draft Continue is a large rounded button with arrow, beside the note Takes about 5 minutes; the clone has a sma... | IN-166 | IN | extend | S | route | 1.0 | proven |  |
| 94 | G94 | Inner pages with a banner photo: at 1440 the clone banner is 16 to 100px taller with a bigger photo and its text starts about 1... | IN-170 | IN | extend | S | route | 1.0 | proven |  |
| 95 | G97 | Terms page: section headings carry a small teal number beside the title in the draft (01 Trade accounts); the clone prints it a... | IN-181 | IN | data | S | data | 1.0 | proven |  |
| 96 | G98 | Terms page: the contents list shows teal 01 to 07 in the draft; the clone shows grey 1 | IN-182 | IN | correct | S | route | 1.0 | proven |  |
| 97 | G06 | A form submit that is not an sgs/button never gets the draft's hover lift written | IN-159, IN-211, MM-208 | IN/MM | new-fix | M | block | 0.75 | part proven |  |
| 98 | G15 | Testimonial slide card: no finder reads the slider's slide card, so the review-card look is never chosen | MM-061, MM-161, MM-178 | MM | new-fix | M | route | 0.75 | proven |  |
| 99 | G32 | Trust-bar: vertical padding not painted, and no row width, band height or separator size setting | MM-044, MM-170, MM-029 | MM | new-fix | M | block | 0.75 | part proven |  |
| 100 | G44 | Shop filter looks (gender buttons, price slider, filter heading gap) have no settings on the block that draws them | EC-249, EC-250, EC-253 | EC | new-fix | M | block | 0.75 | unproven |  |
| 101 | G07 | The photo hover zoom has no home on a background-image photo (product card, product gallery) | EC-107, EC-108 | EC | extend | M | route | 0.5 | proven |  |
| 102 | G16 | The form block has no browser-only validation mode (native popup only) | IN-160, IN-161 | IN | new-fix | M | block | 0.5 | proven |  |
| 103 | G18 | Timeline rail: only the dashed style is written, never the gradient, the draw-in or the per-width on or off | IN-074, IN-075 | IN | new-fix | M | route | 0.5 | part proven |  |
| 104 | G20 | The accordion setting record is not recalibrated, so the typed plus sign and row padding are unmapped | EC-125, EC-143 | EC | extend | M | data | 0.5 | proven |  |
| 105 | G21 | Testimonial avatar fallback and quote glyph have no calibrated part slot | IN-193, IN-213 | IN | new-fix | M | block | 0.5 | proven |  |
| 106 | G24 | sgs/account has no border or padding setting for the card or address frame | EC-235, EC-256 | EC | new-fix | M | block | 0.5 | proven |  |
| 107 | G30 | woocommerce/checkout-totals has no padded card setting | EC-273, EC-280 | EC | new-fix | M | block | 0.5 | proven |  |
| 108 | G39 | A card's hover look is written from the wrong records and leaves out the border colour and shadow | EC-301, IN-220 | EC/IN | correct | M | route | 0.5 | part proven |  |
| 109 | G42 | A removed draft element has no consumer: the block setting that draws it is never written (quote mark, post-grid filter chips) | IN-126, IN-135 | IN | extend | M | route | 0.5 | proven |  |
| 110 | G43 | The basket page adds no free-delivery card or empty-state card | MM-185, MM-210 | MM | extend | M | route | 0.5 | proven | G13 |
| 111 | G36 | Decision: how far to bend the WooCommerce checkout to the draft's design mock | EC-202, MM-214, MM-220, MM-221 | EC/MM | decision | L | plugin | 0.4 | decision |  |
| 112 | G107 | Mama's home, contact and gifts, mostly at 375: several gaps are about double the draft's (heading to link 24px against 12px, th... | MM-169 | MM | correct | M | route | 0.25 | unproven |  |
| 113 | G108 | Mama's checkout, 375: the draft's top bar says 'Secure' on phones; the clone keeps the long 'Secure checkout' | MM-172 | MM | new-fix | M | block | 0.25 | proven |  |
| 114 | G109 | Mama's phone menu, hover on a row: in the draft the row's text slides 8px to the right and turns red; in the clone the text onl... | MM-175 | MM | new-fix | M | block | 0.25 | proven |  |
| 115 | G111 | Mama's Contact, Gifts, Help, Product and footer, 1440: 13 sub-headings (for example 'Send a message', 'How gifting works', 'Del... | MM-177 | MM | extend | M | theme | 0.25 | proven |  |
| 116 | G115 | Eye Care Brands menu, 1440: the draft fills the empty card slots after Ferrari Scuderia with a stone-grey block; the clone leav... | EC-247 | EC | new-fix | M | block | 0.25 | proven |  |
| 117 | G116 | Eye Care drawer, 768 and 375: the draft pins the phone card and the social row to the bottom of the drawer; the clone puts them... | EC-248 | EC | new-fix | M | block | 0.25 | proven |  |
| 118 | G118 | Eye Care home reviews, 1440: the clone's cards show square blue 40px avatars with no stars or date under the name and '2 years ... | EC-257 | EC | new-fix | M | block | 0.25 | proven |  |
| 119 | G119 | Eye Care product page: the entrance animation is missing for almost everything above the fold (the whole buy box). | EC-259 | EC | extend | M | route | 0.25 | proven |  |
| 120 | G120 | Eye Care product payment line: the draft treats the Klarna text and the three pay types as separate pieces that stack on a phon... | EC-260 | EC | new-fix | M | block | 0.25 | proven |  |
| 121 | G122 | Eye Care product Details tab: the draft's grid is responsive, up to 4 columns depending on space; the clone stacks it in 1 column. | EC-263 | EC | new-fix | M | block | 0.25 | proven |  |
| 122 | G123 | Eye Care product Sizing tab: the two frame diagrams are missing, so the measurements float on their own and run off the page's ... | EC-264 | EC | new-fix | M | block | 0.25 | proven |  |
| 123 | G125 | Eye Care home brand strip, hover: the draft greys out the brands you are not pointing at and darkens the one you are; the clone... | EC-266 | EC | new-fix | M | block | 0.25 | proven |  |
| 124 | G127 | Indus heritage timeline: at 768 the grid is inset 14px (x46 against 32, 676 wide against 704) and the rows are 164px apart agai... | IN-198 | IN | new-fix | M | block | 0.25 | proven |  |
| 125 | G128 | Indus footer Quick links, 1440: the draft centres each link in its row and starts each divider under the bullet; the clone top-... | IN-199 | IN | new-fix | M | block | 0.25 | proven |  |
| 126 | G131 | Indus header nav: the gold underline under the current page's menu item is missing. | IN-207 | IN | extend | M | route | 0.25 | proven |  |
| 127 | G133 | The draft opens with a row of four pay buttons (Apple Pay black, G Pay white, PayPal yellow, Klarna pink, each 156x48 at 1440, ... | EC-268 | EC | new-fix | M | route | 0.25 | proven | G36 |
| 128 | G134 | The draft's Contact section is Email plus a 'Mobile - so I can WhatsApp you updates' box, a 'Create an account' tick with the g... | EC-269 | EC | new-fix | M | block | 0.25 | proven |  |
| 129 | G136 | Draft: two cards side by side (320x80 each at x172 and x500), the chosen one filled warm grey with a thin dark border, 'Free' i... | EC-271 | EC | new-fix | M | block | 0.25 | proven |  |
| 130 | G139 | Draft pay bar is 648x56 with 'PAY NOW' pinned left (x194) and the price pinned right ('£289'); the clone's bar is 615x56 with '... | EC-276 | EC | new-fix | M | block | 0.25 | proven |  |
| 131 | G145 | The draft's reset page has a small 'FORGOTTEN PASSWORD' label, the heading 'Reset your password', a short friendly line, one Em... | EC-286 | EC | new-fix | M | block | 0.25 | proven |  |
| 132 | G149 | The draft's sort and filter group toggles (Featured / Price, Gender, All, Size) turn brown (111,97,82) on hover and 'Men' darke... | EC-303 | EC | new-fix | M | block | 0.25 | proven |  |
| 133 | G151 | In the draft every pill lifts 2px up and left on hover | MM-204 | MM | new-fix | M | block | 0.25 | proven |  |
| 134 | G153 | The draft names an item 'Zookies · 20 pack' with the line 'Oat · Milk choc · Strawberry' (and 'Taster Trio' / '3 Classic Zookie... | MM-212 | MM | new-fix | M | plugin | 0.25 | proven |  |
| 135 | G154 | The clone summary calls the delivery row 'Shipping' with a small 'Royal Mail Tracked 48' line under it (draft: 'Delivery', no s... | MM-213 | MM | new-fix | M | block | 0.25 | proven | G13 |
| 136 | G156 | Once a field holds a valid value the clone turns its border green (rgb 46,125,79), adds a green tick inside the right edge and ... | IN-215 | IN | new-fix | M | block | 0.25 | proven |  |
| 137 | G162 | When a mega menu opens the draft blurs and dims the whole page behind it | IN-223 | IN | extend | M | route | 0.25 | proven |  |
| 138 | G165 | Indus header, 768: the draft puts the 'Register For A Trade Account' button right beside the burger, both at the right edge; th... | IN-228 | IN | extend | M | route | 0.25 | proven |  |
| 139 | G166 | Mama's Build your own box card: Start building bar has an invisible label, its own hover, and the page is 88px taller | MM-075 | MM | extend | M | route | 0.25 | unproven |  |
| 140 | G167 | Mama's gifts note: position does not adapt to the screen width and the logo sits above the text | MM-078 | MM | extend | M | route | 0.25 | unproven |  |
| 141 | G168 | Indus brand slider: not full width at desktop and tablet and the hover shadow is cut off | IN-062 | IN | extend | M | route | 0.25 | unproven |  |
| 142 | G169 | Indus About timeline: photo crop, filled next year, pin overlap and clipped first-card shadow | IN-098 | IN | extend | M | route | 0.25 | unproven |  |
| 143 | G170 | Indus contact form: topic description lines bold Montserrat, Send 15px/600 and field pitch 547 against 570 (carries IN-147) | IN-120 | IN | extend | M | route | 0.25 | unproven |  |
| 144 | G171 | Eye Care header: the Bag pill is narrower than the draft's, and the phone burger lines sit left with the thicker line on top | EC-001 | EC | extend | M | route | 0.25 | unproven |  |
| 145 | G172 | Eye Care product page: 8 small text items still differ in font (carries EC-120, EC-121) | EC-112 | EC | extend | M | route | 0.25 | unproven |  |
| 146 | G176 | Indus contact form: each input sits inside a second box | IN-209 | IN | extend | M | route | 0.25 | unproven |  |
| 147 | G177 | Indus forms: the draft swaps the form for a thank-you card (tick tile, heading, sentence, Send another); the clone keeps the form and adds a green bar | IN-214 | IN | new-fix | M | block | 0.25 | unproven |  |
| 148 | G178 | Indus About and Trade mega panels are about 90px taller than the draft's | IN-229 | IN | extend | M | route | 0.25 | unproven | G65 |
| 149 | G182 | Indus certification badges: the draft's hover rotate and grow is not written | IN-233 | IN | new-fix | M | route | 0.25 | unproven |  |
| 150 | G46 | Draft's drawer slides in from left side, clone doesn't | MM-013 | MM | new-fix | M | block | 0.25 | unproven |  |
| 151 | G47 | Mama's drawer labels: '3 for £5' and '10% off' are Young Serif, unbordered and both yellow; the draft's are Karla with a 2px da... | MM-017 | MM | extend | M | route | 0.25 | proven |  |
| 152 | G49 | Homepage cards: now shorter than the draft, and the arrow's background is a pill filling its container instead of a circle. | MM-046 | MM | extend | M | route | 0.25 | unproven |  |
| 153 | G50 | The gift card's logo is still zoomed in: the clone fills the whole pink tile with the picture (cropped), where the draft shows ... | MM-049 | MM | extend | M | route | 0.25 | proven |  |
| 154 | G55 | The Help filter pills now work and wrap onto new lines when there is no room (they overlap no more): tapping 'Subscriptions' cu... | MM-085 | MM | new-fix | M | block | 0.25 | proven |  |
| 155 | G57 | What's it about options have wrong hover states | MM-095 | MM | extend | M | route | 0.25 | unproven |  |
| 156 | G58 | Mama's sign-in: the label above the title has lost its tilt; the Sign in and Create account buttons' styles are wrong (draft ye... | MM-123 | MM | extend | M | route | 0.25 | proven |  |
| 157 | G61 | Indus footer opening hours card: 306px tall against 296 (rows 38.8 against 39.8, extra padding at the bottom). | IN-017 | IN | new-fix | M | block | 0.25 | proven |  |
| 158 | G62 | Indus footer open or closed pill: the text is 17px regular where the draft's is small and bold, and 'closed' should start with ... | IN-019 | IN | new-fix | M | block | 0.25 | proven |  |
| 159 | G64 | When hovered the arrow icon and its circle around it need an expand effect and up motion and the icon bg colour is supposed to ge… | IN-046 | IN | extend | M | route | 0.25 | proven |  |
| 160 | G66 | Indus heritage timeline circles: on hover the year stays blue and vanishes against the blue fill (the draft turns it white), an... | IN-073 | IN | extend | M | route | 0.25 | proven |  |
| 161 | G67 | Indus slider dots: the dot button box is read at the active dot (28px) and written for every dot | IN-079 | IN | correct | M | route | 0.25 | proven |  |
| 162 | G68 | Starting year stat was weirdly cloned | IN-096 | IN | correct | M | route | 0.25 | proven |  |
| 163 | G71 | Eye Care drawer entrance: the top group (Sunglasses to Lenses) does not stagger in as the draft's does | EC-013 | EC | extend | M | block | 0.25 | proven |  |
| 164 | G72 | Eye Care add-to-bag toast: still completely different from the draft's in look, colours and movement | EC-027 | EC | extend | M | route | 0.25 | proven |  |
| 165 | G73 | Eye Care Brands mega menu cards: 65px tall against 84, rows 66px apart against 85, card text 13.5px against 16, no padding agai... | EC-040 | EC | extend | M | route | 0.25 | proven |  |
| 166 | G75 | Eye Care shop filter, brand search: the box sits in a second bordered container (sidebar and pop-up), and the brand tick boxes ... | EC-089 | EC | extend | M | route | 0.25 | proven |  |
| 167 | G76 | Eye Care product buy box, vertical spacing, at every width: stock line to Colour 21px against 47; swatches to Size 20 against 7... | EC-114 | EC | new-fix | M | block | 0.25 | proven |  |
| 168 | G78 | Size guide modal: the title sits on a lower row than the close button, and the padding around the content is too big. | EC-146 | EC | new-fix | M | block | 0.25 | proven |  |
| 169 | G82 | Product page, all widths: in You might also like, buttons say Pick flavours on the clone, not Add to basket, and corner labels ... | MM-162 | MM | extend | M | route | 0.25 | unproven |  |
| 170 | G83 | Product page, 375: the three You might also like cards scroll sideways in the draft; the clone squeezes them small and wraps th... | MM-164 | MM | new-fix | M | block | 0.25 | proven |  |
| 171 | G86 | Article pages, More from the blog cards: the draft has white rounded cards, yellow tag, short date, Read article; the clone has... | IN-129 | IN | new-fix | M | route | 0.25 | proven |  |
| 172 | G88 | Contact form message box: the character counter's weight is fixed, but the clone draws it 13px grey-brown in a strip 28 to 30px... | IN-149 | IN | extend | M | route | 0.25 | proven |  |
| 173 | G89 | Contact form, Send with everything empty: the draft flags topics in red and tints empty fields pink; the clone adds the browser... | IN-153 | IN | correct | M | route | 0.25 | proven |  |
| 174 | G91 | Apply form: the draft shows STEP 1 OF 5, a full-width bar and pills in a row; the clone drops that line, has a short bar and sh... | IN-162 | IN | correct | M | route | 0.25 | proven |  |
| 175 | G95 | FAQs and Delivery: clicking a question opens its answer in the draft; on the clone nothing opens and the answer text is not on ... | IN-174 | IN | extend | M | route | 0.25 | proven |  |
| 176 | G96 | Our Story, 1440: the Our heritage timeline shows one wide card per year in the draft, with the photo beside the text; the clone... | IN-176 | IN | correct | M | route | 0.25 | proven |  |
| 177 | G99 | Contact page, all widths: the Or send me a message form is about 68px taller on the clone: more space under the intro, a taller... | EC-220 | EC | correct | M | route | 0.25 | unproven |  |
| 178 | G40 | The nav drawer's top row (icons, logo, label look, pill, blur) is never handed to the drawer slot | IN-009, IN-014 | IN | new-fix | L | route | 0.2 | proven |  |
| 179 | G74 | The homepage 'Start with a shape' grid is now a real row of six tiles at the draft's size (208x260 at 1440, 209x262 at 768, 163... | EC-073 | EC | new-fix | L | block | 0.1 | proven |  |

## Totals

By work type (groups, items):

| Work | Groups | Items |
|---|---|---|
| extend | 77 | 115 |
| correct | 35 | 43 |
| new-fix | 60 | 84 |
| data | 5 | 9 |
| decision | 2 | 5 |
| total | 179 | 256 |

By size of the one change (groups, items):

| Size | Groups | Items |
|---|---|---|
| S | 92 | 129 |
| M | 84 | 120 |
| L | 3 | 7 |
| total | 179 | 256 |

Work type by size (groups / items):

| Work | S | M | L |
|---|---|---|---|
| extend | 43 / 68 | 34 / 47 | 0 / 0 |
| correct | 27 / 34 | 8 / 9 | 0 / 0 |
| new-fix | 16 / 17 | 42 / 64 | 2 / 3 |
| data | 5 / 9 | 0 / 0 | 0 / 0 |
| decision | 1 / 1 | 0 / 0 | 1 / 4 |

By layer (groups / items):

| Layer | Groups | Items |
|---|---|---|
| block | 50 | 61 |
| data | 7 | 14 |
| plugin | 3 | 6 |
| route | 118 | 174 |
| theme | 1 | 1 |

Total weight if every group were built: 458 units (S = 1, M = 4, L = 10), against 679 units if each item were fixed on its own at its group's size, so merging cuts the counted work by about 33 per cent.

## First wave: five builders on different files (settled 18 December)

Each builder owns groups that touch different files from every other builder, so all five can run at once. The groups inside one builder share files and run in the order listed. Group ids point to the table above. Every group below has a proven cause: two read-only checks on 18 December (code and live readings on the 17 December run copies; scratch `E:/sgs-tmp/settle-1217/a/` and `b/`) proved the part-proven and unproven ones, and changed or removed those whose stated cause did not hold.

Bean's decisions (17 and 18 December) that shape the wave: build our own missing checkout parts and accept what the payment provider draws (G36: wallet buttons appear when a client's payment account turns them on, the card form is the provider's own, no postcode lookup); one site-wide order-number prefix, off by default (EC-282); Mama's blog canvases stay out of the runs until Spec 48 FR-48-118 is built (they hold no register items).

### Builder 1: commerce reader (part-look reader, cart and checkout content plans)

Items: 34 in 9 groups plus G36's own parts. Files: lib/site-build-checkout-content.mjs, lib/site-build-cart-content.mjs, lib/fill-part-look.mjs, lib/fill-shop-parts.mjs, data/shop-part-vocab.json, data/part-look-modes.json.

- G09 (S, extend, 8 items): `lib/site-build-checkout-content.mjs::checkoutDraft` finds the page root by `e.tag === inventory.root`, but Mama's inventory root is a selector (`[data-dc-tpl="6"]:has(...)`), so nothing matches and no checkout words, steps, gift step or notes are written; with the root found the reader takes 4 steps, the gift step and 7 strings, and MM-139's allergen note lands in `notesBefore` [MM-193, MM-199, MM-200, MM-217, MM-218, MM-219, MM-225, MM-139]
- G10 (S, correct, 6 items): buy-box part looks the part-look reader plans are dropped when the fill report names the slot as read [MM-152 to MM-157]
- G11 (S, correct, 2 items): a ratio line height is written as px with no unit companion [MM-186, MM-211]
- G12 (S, correct, 2 items): the checkout order summary's stacked paddings are never written [MM-187, MM-223]
- G13 (S, extend, 3 items): the basket's own words are never written [MM-182, MM-183, MM-190]
- G43 (M, extend, 2 items): the basket page adds no free-delivery card or empty-state card [MM-185, MM-210]
- G08 (M, extend, 7 items): the header build never reads the basket drawer's parts [MM-174, MM-197, MM-215, MM-216, EC-238, EC-241, EC-245]
- G59 (S, extend, 1 item): the checkout step number and heading cut out of the box's top border [MM-140]
- MM-148 (from G29): the product thumbnails are located and written; only `thumbBorderColour` is skipped as `atDefault`.
- G36, our parts: the basket's "Checkout securely →" label, "Baked fresh for you" line and "Keep shopping" link need nodes in `planCartContent` (MM-214; the hand-finished live shop has all three); the delivery options' arrival line and the price at the right edge with its £ sign (MM-220); Eye Care's labels overlapping typed text once a delivery option is picked (EC-202: cause unproven, WooCommerce floats the label by design and no `woocommerce/checkout` field setting is written; prove it on the run copy with a basket first). EC-202's order needs no build: WooCommerce allows the post-or-collect choice above the address and the copy's template already has that order.

### Builder 2: hover and state holds (Fill state pass, the preset lift, the breadcrumb's current part)

Items: 18 in 13 groups. Files: lib/fill-state.mjs, lib/fill-resolve-element.mjs, lib/fill-hover-cover.mjs, lib/fill-preset.mjs, setting record fixtures.json, plugins/sgs-blocks/src/blocks/breadcrumbs/block.json.

- G03 (S, extend, 2 items) [IN-218, MM-202]
- G04 (S, extend, 1 item): the nav items' hover colour [MM-195]. MM-209 moved to Builder 4 (the sign-in page it was judged on is not a clone surface).
- G19 (M, extend, 2 items): the breadcrumb's `current` part maps no resting colour (`breadcrumbs/block.json` attrMap holds `css:color` only under its hover state; the DB's `currentColour` row is on `item`), so Fill cannot write the current crumb's colour: add `css:color` and `css:color-gradient` to the part, reseed (announce in `E:/sgs-tmp/full-runs/events.log`, never during a measurement), then Fill writes it [IN-111, IN-122]. MM-151 does not reproduce (Home/Shop/Zookies, current crumb not a link): re-measure.
- G38 (S, extend, 2 items): Eye Care's `buttonPresets` hover lift (`translate(0,-3px)`) reaches google-reviews' write-review link; write `buttonHoverLift` 0 where the draft stays still [EC-278, ALL-003]
- G05 (S, extend, 3 items): `pickerPillHoverStill`, `addToCartHoverLift` and `pickerDotTickInside` have no presence reading in `setting-record/fixtures.json` [MM-160, MM-205, EC-298]
- G158, G159, G161, G150, G152, G147, G148 (S, 1 item each) [IN-217, IN-219, IN-222, MM-203, MM-207, EC-297, EC-300]
- G183 (S, extend, 1 item), cause changed: both draft and clone sweep a 1px underline on hover; the clone's colour is the block default `#d4a73c` against the draft's `#D8CA50` because Fill never writes `business-info` `attributionHoverColour` (it exists and paints). Write it; do not hold off the sweep [IN-234]

### Builder 3: skeleton readers (selected-copy reads, sliders, drawer slot, removed elements)

Items: 15 in 8 groups. Files: lib/skeleton-state-copies.mjs, lib/skeleton-rules.mjs, lib/fill-current-item.mjs, lib/skeleton-current-slide.mjs, lib/skeleton-propose.mjs, lib/skeleton-widgets.mjs.

- G02 (M, extend, 4 items): proven for IN-206 too (draft nav navy at rest, current item blue, hover blue with a pale pill; the clone paints every item blue at rest) [IN-183, IN-118, IN-210, IN-206]
- G15 (M, new-fix, 3 items) [MM-061, MM-161, MM-178]
- G40 (L, new-fix, 2 items) [IN-009, IN-014]
- G42 (M, extend, 2 items) [IN-126, IN-135]
- G67, G131, G165, G95 (M, 1 item each) [IN-079, IN-207, IN-228, IN-174]

### Builder 4: account block, the sign-in surface and the order number

Items: 16. Files: data/part-locators.json, lib/part-derive.mjs, lib/template-piece-account.mjs, lib/part-look-signed-in.mjs, the intake page-map to surfaces step, plugins/sgs-blocks/src/blocks/account, plugins/sgs-blocks/includes/account, plugins/sgs-blocks/includes/class-order-binding.php.

- New group, first: Mama's sign-in draft (`SignIn.dc.html`) is in the page map as its own page (`sign-in`, static, its three forms owned by WooCommerce) but never becomes a surface in `build/surfaces.json`, so the clone's `/sign-in/` is a hand-made page from 18 November (page 628) that no run builds. Prove why the page-map row has no surface (and whether Eye Care's and Indus's sign-in routes are affected the same way), then build it [MM-209, MM-227, MM-228; check whether MM-123 (G58) sits on the same page]
- G23 (M, new-fix, 5 items) [EC-233, EC-288, EC-289, MM-229, MM-230]
- G24 (M, new-fix, 2 items) [EC-235, EC-256]
- G101, G58, G79, G144 (1 item each) [EC-230, MM-123, EC-190, EC-285]
- EC-185 (from G29): the create-account heading has 4px margin where the draft's form `gap:14px` gives 18px; part-look does not add the draft's gap to a heading WooCommerce puts outside the form.
- EC-282: one site-wide order-number prefix, off by default, applied to WooCommerce's own order number so the thank-you page, account, emails and admin agree; the account block's `ordersNumberPrefix` reads it; the route writes the draft's prefix there. Check what the live shop saves in `ordersNumberPrefix` first, so no prefix prints twice.

### Builder 5: forms, tiles and the hero grid fold

Items: 13 in 10 groups. Files: lib/fill-form.mjs, lib/fill-form-buttons.mjs, lib/fill-form-inset.mjs, lib/fill-text-home.mjs, lib/fill-host-wrappers.mjs, plugins/sgs-blocks/src/blocks/form.

- G14 (S, extend, 3 items) with G180: `lib/fill-text-home.mjs::textHome` returns null when the chip's words sit directly in its root or the attribute is unset, so the look lands as custom CSS on `.sgs-form-tile` that the label's own rule beats (live: label 13px/500 against the draft's 16px/700 on Indus Apply, 13 against 15px on Mama's). The fix must write the label's font size and line height: with 15px/21px Indus's contact pills at 375 match the draft exactly (41px, one row), which clears G180 [IN-164, IN-185, MM-096, IN-231]. MM-096's "sits at the top of the pill" does not reproduce.
- G16 (M, new-fix, 2 items) [IN-160, IN-161]
- G17 (S, new-fix, 1 item): the home hero's media is stretched (549x399 against 549x366); the hero tree writes no `alignItems` [IN-197]
- G90, G104, G93, G92, G94, G56 (1 item each) [IN-158, IN-184, IN-166, IN-165, IN-170, MM-091]

### The main session, alongside the builders

- Data groups (no code): G33, G34, G35, G97, G102 [MM-016, EC-015, IN-195, IN-226, EC-111, EC-225, EC-262, IN-181, EC-231]: rerun the menu build, the Site Info step and the clone clean-up, after the builders' rebuild turns allow.
- MM-221: the broken "Credit Cards" icon and the "Popular payment methods" option are payment-plugin settings the copy carries from the live shop (the icon points at an upload that returns 404; the option is the plugin's `stripe_upm` method). The live shop's fixes are with the checkout session (18 December); the run copy follows them.
- Re-measure only: MM-143 (the option marks are written), MM-096, MM-151, EC-274 (the 17 December Eye Care checkout part-look stopped on a 60-second page load, so nothing was decided).

### Moved out of the first wave

- G45 (MM-142, MM-188): the coupon input and Apply button widths have no block setting (`selectors.json` gives `coupon_input` no columns); a new setting, not an extension.
- G129 (IN-201): `fill-form.mjs`'s multi-choice path cannot fire (the enquiry form's topics are component state, not a schema field) and the plan holds no `multiSelect`; the cause is open until `multiRead` is logged on an apply run.
- G01 (MM-007, EC-010): Mama's header skeleton already carries `widthAlternatives` on the menu node, so the stated mechanism is wrong and MM-007's cause is unproven; EC-010's wording no longer reproduces, and what differs at 375 is the burger 38 against 44 wide and the cart 44 against 48 (Eye Care's header has no `widthAlternatives` at all).
- IN-132 (from G17): the clone's media is not stretched; the differences are structural (the breadcrumb inside the content column, top padding 44 against 107, columns 651/589 against 613/555).
- G36's provider parts: wallet buttons, the card form and the postcode lookup are accepted as different (Bean, 17 and 18 December).

## What the hand-built sites show (answer sheets, 18 December)

Three read-only helpers exported the saved blocks of each hand-built site (the live Mama's shop, indus-test, eye-care-test) and compared each open item's element with the clone's Fill tree (`tools/hand-vs-clone.mjs`). The per-item findings are in [hand-built/](hand-built/) (`mm-findings.md`, `in-findings.md`, `ec-findings.md`); the saved blocks stayed in `E:/sgs-tmp/hvc/<client>/`. Of 263 open items, 186 have a named cause, 25 are items where the hand-built site also differs from the draft, and 52 are not settled. The findings on first-wave items went to the five builders while they ran.

Patterns for the next wave, most items first:

1. **A setting exists and the hand-built site uses it, but Fill writes a state or part's look as the rest look, as custom CSS, or not at all** (about 50 items across the three). Indus: `itemColourOpen`, `itemBgOpen`, `itemBorder*Current`, breadcrumbs `currentColour`, `arrowIconPrev/Next`, `iconColourHover`, `nextColourTextHover`, `tileSelected*`, `defaultValue`, `multiSelect`. Mama's: `itemPaddingShiftHover`, `itemTextShiftHover`, `separators` with `edges: between`, `caretBox*`, `widthType`, `scrollArrows/Dots`, `arrowPlacement`, `variant: review-card`, `filter*`, `fit: contain`, `closeIconSize`. Eye Care: `addressCard*` (written as zeros), `sgsSummaryPadding`, `sgsShopSliderLook`, `avatarBorderRadius`, `showSignedInDot`, `imageRatio`, `glyphColour`, `overlayGradient`. Several groups that say "no setting" are wrong about it (Eye Care G24, G30, G44, G118, G122, G123, G126, G138, G145, G146).
2. **Basket and checkout looks** (about 34 items): Mama's page 101 and 102 settings (`sgsNotice*`, `sgsOptionChosen*`, `sgsCheckoutStrings`, `sgs/free-delivery-bar`, `sgs/commerce-note`, the drawer cart's `checkout*`) and Eye Care's checkout, whose 17 December part-look read stopped on a 60-second page load (`fill/template-checkout/2026-12-17T10-36-41/part-look/report.md`), so the clone's `woocommerce/checkout` holds 3 settings where eye-care-test saves 229. Builder 1 holds both.
3. **Form settings at the wrong level** (Indus, 14 items): field `width: half`, `optionalTag`, `zoneStyle: native`, `navIcon`, `counterPlacement`, `fieldMinHeight`, consent `boxSize` and form-level `tileLabelFontSize`/`tileLabelFontWeight`, where Fill writes per-field or per-tile custom CSS. Builder 5 holds the first-wave part.
4. **Values at the wrong tier or of the wrong measure** (about 17 items): drawer and burger values written only at tablet and phone (Indus IN-009, IN-014; Eye Care EC-001, 006, 010, 231, 232, 248); `iconSize` written as the glyph's ink size instead of the box (ALL-001, EC-255: 18.5 against 22); `contentWidth` written as the inner width where the setting is the box including padding (Mama's MM-168: 1240 against 1320).
5. **Object settings given a bare word** (Mama's MM-196, MM-017, proven): `sgs/nav-drawer.chromeRowBorder` and `sgs/nav-drawer-menu.badgeBorder` hold `{width, style, colour}` per device (their `block.json` descriptions), but the width ladder (`lib/fill-width-ladder.mjs`, rung 2) writes `{"desktop":"solid","tablet":"solid","mobile":"solid"}`, which replaces the width and colour writes, so the border never paints. Its box-setting guard (`isBoxRow`) has no match for a border object. Worth checking on every object setting painted by `css:border-*`.
6. **Indus timeline** (8 items): the hand-built site uses `sgs/process-steps` where the clone writes `sgs/timeline`. Bean, 18 December: the clone keeps `sgs/timeline`, whose missing settings were already built; the gap is Fill writing only the dashed rail style and not the gradient, the per-device hide or the panel pin and card layout settings (`lib/apply-chrome-state.mjs::timelineRail`).

Contradictions the sheets found in first-wave causes, sent to the builders: Builder 1 MM-155 (the live shop hides the per-unit list with custom CSS, so it needs a presence setting) and EC-202 (the order is already the same; the overlap is the unwritten `sgsFieldInputPadding`); Builder 2 MM-202 (the hover colour is written; the circle it paints on, `showBackground` and `shape`, is not), MM-203 and EC-297 (the tree already holds the hover; re-measure); Builder 3 G42 (IN-126, IN-135: the hand-built site draws neither through settings); Builder 4 G23 (EC-233: `accountFormMaxWidth` is the account-details form) and G24 (the `addressCard*` settings exist). G38 stands: eye-care-test lifts its buttons by Bean's finishing rulings, but a ruling made while hand-finishing a site does not change the clone's target, which is the draft (Bean, 3 December). Out of the wave: G06 (MM-208: `sgs/form` does declare a `submit-button` motion element), G33 (MM-016: a menu rerun gives the arrow names, not `caretBox*`) and G45 (MM-188: the coupon height, colour, radius and padding settings exist and are written).

## Multi-item groups in full

### G01 Tablet and phone burger values land on the header row, not on the menu part inside a merged header

- Items: MM-007, EC-010 (EC/MM); work extend, size S, layer route.
- Cause: scripts/computed-route/lib/fill-read-alternates.mjs::mergeAlternates and alternateJobs: the width alternative is read only for the node that carries widthAlternatives (the header row) and the slots it names, so the nav-bar-menu node never gets its burger part read at tablet and phone (justifyContent flex-start for MM-007, the 38px burger width for EC-010). I read the function: it moves reads onto a node only for the root or the slots listed in widthAlternatives[].slots.
- Shared piece it would extend: lib/fill-read-alternates.mjs::mergeAlternates (list the nav-bar-menu burger slots in widthAlternatives[].slots)
- Cards: R015, R029. Needs: nothing.
- Confidence: proven for MM-007 (helper read it live); EC-010 unproven: check the header read at 768 holds the burger part under the alternative (its width 38 against 44)
- Family: header-R015

### G02 The draft marks the selected or current copy by its own logic, not ARIA, so the route reads it as every sibling's resting look

- Items: IN-183, IN-118, IN-210, IN-206 (IN); work extend, size M, layer route.
- Cause: lib/skeleton-state-copies.mjs::stateOf sees only ARIA states, so restingCopyIndex (lib/resting-copy.mjs) returns copy 0 when the draft marks the current item by an sc-if on item.current (IN-183, lib/fill-current-item.mjs::currentItemGroups) or the chosen chip by component state pref === p (IN-118, IN-210; these two also share lib/skeleton-rules.mjs optionSetForm, where the leading Reply by text is never made the label). The applier already has the right rule in lib/apply-probes.mjs::tilePlan. IN-206 (the hover pill on the nav) is the same read: the R022 test names itemBgOpen and itemColourOpen as the fix.
- Shared piece it would extend: lib/skeleton-state-copies.mjs::stateOf and stateCopySlots, lib/resting-copy.mjs::restingCopyIndex, lib/fill-current-item.mjs::currentItemGroups, lib/apply-probes.mjs::tilePlan
- Cards: R022, R074. Needs: nothing.
- Confidence: proven for IN-183, IN-118, IN-210 (I read stateOf: it matches ARIA only); IN-206 unproven: after the fix, hover Contact and About on the Indus header and check the pill and link colours
- Family: selected-read-as-rest

### G03 A hover colour is not held because the resting icon colour is refused as reach-only

- Items: IN-218, MM-202 (IN/MM); work extend, size S, layer route.
- Cause: lib/fill-resolve-element.mjs (reach-only refusal: iconColour is calibrated on another element and only reaches its own slot) leaves the resting icon colour open, so lib/fill-state.mjs::holdDefaults loneHold turns the hover hold into a rest-open gap and no iconColourHover or backgroundColourHover is written.
- Shared piece it would extend: lib/fill-state.mjs::holdDefaults, lib/fill-resolve-element.mjs reach-only rule
- Cards: R243. Needs: nothing.
- Confidence: proven (both helpers quote the same reach-only text in the fill report)
- Family: hover-hold

### G04 A hover colour is not held because the resting colour is unpaired to the part the setting paints (nav items, sign-in button)

- Items: MM-195, MM-209 (MM); work extend, size S, layer route.
- Cause: lib/fill-state.mjs::holdDefaults loneHold: the resting colour row is refused as unpaired-part (itemColour paints the item part, the read is on the root), so the hold is a rest-open gap and the block default hover (yellow text, pink border; cream on cream) stays.
- Shared piece it would extend: lib/fill-state.mjs::holdDefaults, lib/fill-hover-cover.mjs
- Cards: R243. Needs: nothing.
- Confidence: proven for MM-195; MM-209 unproven: list the sign-in button hover settings in the my-account tree against the draft pair
- Family: hover-hold

### G05 Buy-box hover lift and pill hover switches have no presence reading in the setting record

- Items: MM-160, MM-205, EC-298 (EC/MM); work extend, size S, layer data.
- Cause: Setting record fixtures.json: addToCartHoverLift and the picker pill lift switches carry no precondition, so the product fill reports no presence reading and R243 never writes them.
- Shared piece it would extend: setting record fixtures.json preconditions (add rows, rerun the record)
- Cards: R136, R137, R243. Needs: nothing.
- Confidence: proven for MM-160 and MM-205; EC-298 unproven: check the Eye Care product report Not read table names the same switches
- Family: hover-hold

### G06 A form submit that is not an sgs/button never gets the draft's hover lift written

- Items: IN-159, IN-211, MM-208 (IN/MM); work new-fix, size M, layer block.
- Cause: lib/fill-motion-account.mjs: the draft's hover lift on the form submit is skipped (no declared part of sgs/form is this element) and sgs/form has no submit hover-lift setting, so presetWrites never writes it. MM-208 also needs the submit text and hover colour written (R253 landed the slot).
- Shared piece it would extend: lib/fill-motion-account.mjs and the sgsMotion extension: declare the submit as a motion part of sgs/form
- Cards: R130, R177, R243, R253, R254. Needs: nothing.
- Confidence: proven for IN-159 and IN-211 (same text); MM-208 unproven for the colour half
- Family: hover-motion

### G07 The photo hover zoom has no home on a background-image photo (product card, product gallery)

- Items: EC-107, EC-108 (EC); work extend, size M, layer route.
- Cause: lib/fill-motion-account.mjs::makeHomeOf finds no target for a record whose element is a background-image photo div (lib/fill-shop-targets.mjs::partElement), so the zoom is dropped before the writer.
- Shared piece it would extend: lib/fill-motion-account.mjs::makeHomeOf, lib/fill-shop-targets.mjs::partElement
- Cards: R023, R173. Needs: nothing.
- Confidence: proven (helper: same homing gap)
- Family: hover-motion

### G08 The header build never reads the basket drawer's parts (checkout button, empty state, rows, note)

- Items: MM-174, MM-197, MM-215, MM-216, EC-238, EC-241, EC-245 (EC/MM); work extend, size M, layer route.
- Cause: The shop-part names drawer-checkout, drawer-view-basket, drawer-empty-message, drawer-empty-cta, drawer-count and drawer-quantity (data/shop-part-vocab.json, read by lib/fill-shop-parts.mjs and lib/fill-part-look.mjs) resolve to no part id of sgs/cart, so the header Fill never names the cart panel parts as draft slots; the drawer-line parts also have no fact-record instance because the draft is read with the drawer closed.
- Shared piece it would extend: lib/fill-part-look.mjs, lib/fill-shop-parts.mjs, data/shop-part-vocab.json (map the names to sgs/cart part ids panel-checkout, panel-view, panel-empty), lib/part-look-instances.mjs
- Cards: R012, R227, R228, R230, R244. Needs: nothing.
- Confidence: proven for MM (fill-report notes) and EC-238, EC-241 (their own mechanism text); EC-245 and the row parts need the draft read with the drawer open (one extra step)
- Family: drawer-parts

### G09 Mama's checkout reader matches the page root by tag, so no checkout words, steps, gift step or notes are written

- Items: MM-193, MM-199, MM-200, MM-217, MM-218, MM-219, MM-225, MM-139 (MM); work extend, size S, layer route.
- Cause: lib/site-build-checkout-content.mjs::checkoutDraft: rootEl = els.find(e => e.tag === inventory.root ...) but the checkout template's inventory root is a CSS selector, so it returns nothing of the checkout is read. The same function plans commerce-note placement (notesBefore, notesAfter, summaryNotes), which is where MM-139's allergen note would come from.
- Shared piece it would extend: lib/site-build-checkout-content.mjs::checkoutDraft (match the root by selector or by key)
- Cards: R156, R212. Needs: nothing.
- Confidence: proven for the seven (helper probe plan-probe3 returns the plan with the root set; I read the e.tag === inventory.root line); MM-139 unproven: after the fix check notesBefore holds the allergen note, else it needs a skeleton rule
- Family: checkout

### G10 Buy-box part looks the part-look reader plans are dropped when the fill report names the slot as read

- Items: MM-152, MM-153, MM-154, MM-155, MM-156, MM-157 (MM); work correct, size S, layer route.
- Cause: lib/fill-part-look.mjs::modeWrites drops a part-look value when the fill report names its slot as read: 34 of 110 planned settings (mainBackground, mainBorderColour, mainRadius, thumb*, picker*) are never written.
- Shared piece it would extend: lib/fill-part-look.mjs::modeWrites
- Cards: R092, R121, R133, R134, R157. Needs: nothing.
- Confidence: proven (helper counted 34 of 110; one fix for all six)
- Family: part-look

### G11 A ratio line height is written as px with no unit companion (basket item name lines 433px tall)

- Items: MM-186, MM-211 (MM); work correct, size S, layer route.
- Cause: lib/fill-part-look.mjs value converter writes sgsItemNameLineHeight 22.8 (a ratio) as px; both items carry the same text.
- Shared piece it would extend: lib/fill-part-look.mjs value converter
- Cards: R212, R213. Needs: nothing.
- Confidence: proven (identical mechanism)
- Family: part-look

### G12 The checkout order summary's stacked paddings are never written, so the item name wraps to 5 lines

- Items: MM-187, MM-223 (MM); work correct, size S, layer route.
- Cause: woocommerce/checkout order summary: sidebar 24, card 0 16 and item description 4/12/12/24 stack to a 100px description column; R211 dropped the frame but wrote none of these paddings.
- Shared piece it would extend: lib/fill-part-look.mjs (order-summary part paddings)
- Cards: R211. Needs: nothing.
- Confidence: proven (identical mechanism text)
- Family: checkout

### G13 The basket's own words (totals title, total line, coupon title) are never written

- Items: MM-182, MM-183, MM-190 (MM); work extend, size S, layer route.
- Cause: lib/site-build-cart-content.mjs::planCartContent returns sets: [] so sgsCheckoutStrings (cartTotalsTitle, totalLabel, couponTitle, R210) is never written; the checkout plan already writes its strings.
- Shared piece it would extend: lib/site-build-cart-content.mjs::planCartContent, lib/site-build-checkout-content.mjs strings
- Cards: R210. Needs: nothing.
- Confidence: proven (three identical mechanisms)
- Family: cart

### G14 A tile or chip whose words sit directly in it gets its text look on the root, not on the label part

- Items: IN-164, IN-185, MM-096 (IN/MM); work extend, size S, layer route.
- Cause: lib/fill-text-home.mjs::textHome writes the tile root text look as Custom CSS on the root while the block paints the words in span.sgs-form-tile__label, whose own rule wins (R008 part 2, never built); settings tileLabelFontSize, tileLabelFontWeight and tileLabelLineHeight exist.
- Shared piece it would extend: lib/fill-text-home.mjs::textHome, card R008
- Cards: R008. Needs: nothing.
- Confidence: proven for IN-164 and IN-185; MM-096 unproven: check the form-send tree writes the label look on the root too
- Family: tiles

### G15 Testimonial slide card: no finder reads the slider's slide card, so the review-card look is never chosen

- Items: MM-061, MM-161, MM-178 (MM); work new-fix, size M, layer route.
- Cause: Home testimonial slide: no draftSlots finder (lib/skeleton-current-slide.mjs::currentSlide and slideParts) reads the slider slide card, so cardStyle (review-card) is never chosen and the card keeps the framework look; the three items carry the same text.
- Shared piece it would extend: lib/skeleton-current-slide.mjs::slideParts and cardMark
- Cards: R027, R054, R066, R083, R205. Needs: nothing.
- Confidence: proven (identical mechanism text)
- Family: slider

### G16 The form block has no browser-only validation mode (native popup only)

- Items: IN-160, IN-161 (IN); work new-fix, size M, layer block.
- Cause: plugins/sgs-blocks/src/blocks/form/block.json::validationDisplay is an enum of both or inline only; a draft that shows only the native popup still gets inline messages.
- Shared piece it would extend: form/block.json::validationDisplay (add a browser value) and the form view script
- Cards: R057, R094. Needs: nothing.
- Confidence: proven (identical)
- Family: form-block

### G17 A split hero's media is stretched to the row where the draft centres it

- Items: IN-197, IN-132 (IN); work new-fix, size S, layer route.
- Cause: plugins/sgs-blocks/src/blocks/hero: .sgs-hero__media is height:100% unless render.php prints sgs-hero--media-aligned, which needs the hero alignItems attribute (I read render.php and style.css); the draft centring sits on the dissolved grid wrapper (align-items:center) and Fill never writes alignItems.
- Shared piece it would extend: lib/fill-host-wrappers.mjs::foldGrid (already folds align-items), hero alignItems
- Cards: R003. Needs: nothing.
- Confidence: proven for IN-197 (helper measured the 16.3px); IN-132 unproven: check the article banner hero tree has no alignItems and the draft wrapper centres
- Family: hero

### G18 Timeline rail: only the dashed style is written, never the gradient, the draw-in or the per-width on or off

- Items: IN-074, IN-075 (IN); work new-fix, size M, layer route.
- Cause: lib/apply-chrome-state.mjs::timelineRail reads the line at TIER_WIDTHS[0] (1440) only and writes only connectorLineStyle (I read it); connectorColourGradient (processSteps writes it) and a per-device hide of the rail at 768 and 375 are never written.
- Shared piece it would extend: lib/apply-chrome-state.mjs::timelineRail and processSteps (gradient write)
- Cards: R178. Needs: nothing.
- Confidence: proven for IN-074; IN-075 unproven: check the draft draws no connector at 768 and 375 and the timeline has a per-device switch (what-paints.py timeline --prop display)
- Family: timeline

### G19 The breadcrumb's current crumb is not written as its own state (colour never set, others' underline copied)

- Items: IN-111, IN-122, MM-151 (IN/MM); work extend, size S, layer route.
- Cause: The current-state pass: lib/fill-resolve-element.mjs::resolveProperty refuses the current crumb colour as unpaired-part, so only currentFontWeight is written and currentColour is never set.
- Shared piece it would extend: lib/fill-resolve-element.mjs::resolveProperty (in-state pass), lib/fill-state.mjs
- Cards: R006, R068, R089. Needs: nothing.
- Confidence: proven for IN-111; IN-122 and MM-151 unproven that they are the same function (same current-crumb read, another page; MM-151 is the opposite fault: the current crumb takes the underline the others have): check the fill reports
- Family: state

### G20 The accordion setting record is not recalibrated, so the typed plus sign and row padding are unmapped

- Items: EC-125, EC-143 (EC); work extend, size M, layer data.
- Cause: The sgs/accordion setting record is stale: the typed plus (icon-open) is unmapped (no setting prints text in icon-open) and the header inline padding is not read; both items carry the same mechanism.
- Shared piece it would extend: setting record recalibration for sgs/accordion (plugins/sgs-blocks/scripts/data/setting-records)
- Cards: R017, R058. Needs: nothing.
- Confidence: proven (identical mechanism)
- Family: record

### G21 Testimonial avatar fallback and quote glyph have no calibrated part slot

- Items: IN-193, IN-213 (IN); work new-fix, size M, layer block.
- Cause: plugins/sgs-blocks/src/blocks/testimonial: the avatar-fallback has no calibrated part slot (lib/setting-record.mjs::conditionalPaths), so imageFallbackSize and imageFallbackColour are never written (48px badge, 60px quote glyph).
- Shared piece it would extend: lib/setting-record.mjs::conditionalPaths, lib/skeleton-current-slide.mjs::avatarBadge
- Cards: R220. Needs: nothing.
- Confidence: proven for IN-193; IN-213 follows it by its own note
- Family: slider

### G22 The link resolver does not resolve the draft's shop links (All brands, shape and polarised shortcuts, phone Brands item)

- Items: EC-223, EC-228, EC-229 (EC); work extend, size S, layer route.
- Cause: The menu and footer link resolver (lib/site-build-menu-links.mjs and the footer link path) lacks the shapes and pol shortcut keys as shop filter groups, does not resolve the All brands link, and the --menus path does not apply it to the phone menu's Brands item.
- Shared piece it would extend: lib/site-build-menu-links.mjs, lib/draft-link.mjs
- Cards: R113, R147, R153. Needs: nothing.
- Confidence: proven for the symptoms (the helper fix names one resolver); unproven that all three sit in one file: grep the resolver once
- Family: links

### G23 sgs/account settings that exist (hiddenEndpoints, accountFormMaxWidth) are never written from the draft

- Items: EC-233, EC-288, EC-289, MM-229, MM-230 (EC/MM); work new-fix, size M, layer route.
- Cause: The Fill only ever ran on the signed-out account surface (qa/fill holds my-account only), so nothing reads the draft's menu or form width and writes hiddenEndpoints (dashboard, saved items, payment methods) or accountFormMaxWidth.
- Shared piece it would extend: lib/fill-part-look.mjs and lib/part-look-signed-in.mjs (signed-in account reader), the existing sgs/account settings
- Cards: R172. Needs: nothing.
- Confidence: proven that the settings exist and are unwritten (EC-288, EC-233); MM-229 and EC-289 are cleared only in part
- Cleared only in part: EC-289 (the Subscriptions tab is not built (D-18 recorded difference)); MM-229 (badge counts and the 260x52 pill look need the G27 and G28 style work)
- Family: account

### G24 sgs/account has no border or padding setting for the card or address frame

- Items: EC-235, EC-256 (EC); work new-fix, size M, layer block.
- Cause: plugins/sgs-blocks/src/blocks/account: no card border, padding or width setting (F5-c2 not built); EC-256 is the same gap (card 480 against 497, padding 25 against 44).
- Shared piece it would extend: sgs/account settings (extend), card R172
- Cards: R172. Needs: nothing.
- Confidence: proven (EC-256 says same as EC-235)
- Family: account

### G29 Shop and account parts have no finder in part-locators.json

- Items: MM-143, MM-148, MM-227, MM-228, EC-274, EC-185 (EC/MM); work new-fix, size M, layer route.
- Cause: data/part-locators.json has no row for the shipping radio's checked state (MM-143), the order-line thumbnail frame (MM-148), the sign-in parts (forgotten link, button row, guest line, Go to the shop link: MM-227, MM-228, EC-185) or the order summary's Edit link (EC-274), so the part-look report counts them noLocator.
- Shared piece it would extend: lib/part-derive.mjs (the one deriver) and data/part-locators.json; card R250 item 5 (derive the locators for Cart's 32 and Checkout's 27 parts)
- Cards: R116, R135, R138. Needs: nothing.
- Confidence: proven that the rows are missing; the selectors themselves are unproven
- Cleared only in part: MM-228 (a setting to hide or empty the guest line is also needed)
- Family: locators

### G30 woocommerce/checkout-totals has no padded card setting

- Items: EC-273, EC-280 (EC); work new-fix, size M, layer block.
- Cause: No card setting (position, width, padding) is written or exists on woocommerce/checkout-totals; EC-280 is the same gap.
- Shared piece it would extend: commerce-look extension (extend)
- Cards: none. Needs: nothing.
- Confidence: proven (EC-280 says same as EC-273)
- Family: checkout

### G31 A container whose draft gap is normal keeps the block default gap (footer content band doubles the spacing)

- Items: MM-028, MM-032 (MM); work extend, size S, layer route.
- Cause: lib/fill-spacing.mjs: no gap row is written for a container whose draft gap is normal, so the sgs/site-footer-row content band keeps its 48px (32 at 375) gap; the fill writes no gap 0.
- Shared piece it would extend: lib/fill-spacing.mjs, lib/fill-prop.mjs::gapPaintsNothing
- Cards: R014, R019, R034. Needs: nothing.
- Confidence: proven (helper measured the excess equals the gap)
- Cleared only in part: MM-028 (the trust-bar vertical padding (G32) is also needed)
- Family: gap

### G32 Trust-bar: vertical padding not painted, and no row width, band height or separator size setting

- Items: MM-044, MM-170, MM-029 (MM); work new-fix, size M, layer block.
- Cause: plugins/sgs-blocks/src/blocks/trust-bar (one block change set): the separator part has no size or width setting (MM-029), padding 14/14 is read but not painted (verdict block-render), and the block has no row width or band height setting to write (draft 1110px row in a 78px band).
- Shared piece it would extend: trust-bar block settings (extend)
- Cards: R014, R053, R079. Needs: nothing.
- Confidence: MM-170 and MM-029 proven; MM-044 unproven for its own page: measure the strip padding on the page it names
- Family: footer

### G33 Menu items stale on the clone: rerun the menu build

- Items: MM-016, EC-015 (EC/MM); work data, size S, layer data.
- Cause: Menu records built before the label and title fixes (R155) were never rebuilt on the clone (EC-015: items without the draft labels; MM-016: menu-map.json holds the old labels so trailingIcons names no icon).
- Shared piece it would extend: site-build.mjs --menus --apply (dry run first)
- Cards: R016, R145, R155. Needs: nothing.
- Confidence: proven for EC-015 (post dates); MM-016 unproven: confirm menu-map.json is regenerated by the same step
- Family: data

### G34 Site Info values on the clone are old or take precedence over the draft

- Items: IN-195, IN-226 (IN); work data, size S, layer data.
- Cause: sgs_site_info.opening_hours was not refreshed after the 13 December intake change (IN-195), and includes/class-sgs-site-info-binding.php::maps_link prefers Site Info over the draft URL (IN-226).
- Shared piece it would extend: the foundation site-info step
- Cards: R222. Needs: nothing.
- Confidence: proven for IN-195; IN-226 unproven that no code change is needed
- Family: data

### G35 Clone test data: fixture brands, variation photos and product attributes

- Items: EC-111, EC-225, EC-262 (EC); work data, size S, layer data.
- Cause: The clone database holds calibration fixtures (CR calibration brands and products), variations with no featured image and product 82 attributes (Pilot, Metal, Gold) that differ from the draft sample.
- Shared piece it would extend: none: delete or edit the posts and terms on the clone
- Cards: R097. Needs: nothing.
- Confidence: proven (helpers read the posts)
- Family: data

### G36 Decision: how far to bend the WooCommerce checkout to the draft's design mock

- Items: EC-202, MM-214, MM-220, MM-221 (EC/MM); work decision, size L, layer plugin.
- Cause: WooCommerce blocks cannot draw the draft's delivery box, card form, wallet buttons or local-pickup behaviour; Bean chooses between WooCommerce's own parts and custom boxes.
- Shared piece it would extend: none until decided
- Cards: R141. Needs: nothing.
- Confidence: decision
- Family: decision

### G37 icon-list: markerOffset has no CSS mapping, so the bullet indent is never written

- Items: IN-027, IN-190 (IN); work extend, size S, layer block.
- Cause: plugins/sgs-blocks/src/blocks/icon-list block.json::markerOffset has no css_property row in sgs-framework.db, so Fill never writes the dot indent and writes root padding 0 beside the dot list instead.
- Shared piece it would extend: sgs-framework.db (seed through sgs-update-v2.py), Fill icon-list indent
- Cards: R017, R111. Needs: nothing.
- Confidence: proven for IN-027; IN-190 unproven that the DB mapping alone clears it
- Family: icon-list

### G38 A preset or block default hover lift stays where the draft keeps the element still

- Items: EC-278, ALL-003 (EC/IN/MM); work extend, size S, layer route.
- Cause: lib/fill-preset.mjs and the hover cover (lib/fill-hover-cover.mjs, R243 and R177): the site button preset's 3px lift stays on the place-order button and on text links and buttons where the draft has no hover movement; a lift is added by default and nothing writes it off.
- Shared piece it would extend: lib/fill-hover-cover.mjs::presetHoverLook, lib/fill-preset.mjs
- Cards: R177, R243. Needs: nothing.
- Confidence: EC-278 proven by its mechanism; ALL-003 unproven (traced from wording): find which block default adds the lift on links
- Family: hover-hold

### G39 A card's hover look is written from the wrong records and leaves out the border colour and shadow

- Items: EC-301, IN-220 (EC/IN); work correct, size M, layer route.
- Cause: lib/apply-chrome-cards.mjs (TR-14) builds the item motion from every hover record after the element (translateY -4 and scale 1.07 together) and writes no card border hover colour or hover shadow.
- Shared piece it would extend: lib/apply-chrome-cards.mjs
- Cards: R244. Needs: nothing.
- Confidence: proven for EC-301 (helper read the plan op); IN-220 unproven: check the Indus card hover records are built by the same function
- Family: hover-motion

### G40 The nav drawer's top row (icons, logo, label look, pill, blur) is never handed to the drawer slot

- Items: IN-009, IN-014 (IN); work new-fix, size L, layer route.
- Cause: lib/skeleton-propose.mjs::drawerSlot is called with an empty iconGroups and root attributes {}, so the top-row icon run and logo are never handed over (IN-009); the drawer label look, logo pill, blur and arrow circles are the same function plus missing chrome-logo and scrim finders (IN-014).
- Shared piece it would extend: lib/skeleton-propose.mjs::drawerSlot, lib/fill-scrim.mjs
- Cards: R062, R063, R129, R151, R152, R202. Needs: nothing.
- Confidence: proven (both quote drawerSlot)
- Family: drawer

### G41 Menu drawer buttons wrap around their text instead of sharing the width

- Items: MM-018, MM-171 (MM); work extend, size S, layer route.
- Cause: sgs/multi-button in the drawer: the draft grid's columns are not held on the multi-button (Fill soleChild host-holds); MM-018 says same as MM-171.
- Shared piece it would extend: Fill soleChild host-holds
- Cards: R025. Needs: nothing.
- Confidence: proven for the shared cause; read the drawer tree to confirm the attributes
- Family: drawer

### G42 A removed draft element has no consumer: the block setting that draws it is never written (quote mark, post-grid filter chips)

- Items: IN-126, IN-135 (IN); work extend, size M, layer route.
- Cause: lib/skeleton-current-slide.mjs::absorbDecidedRemovals and the skeleton writer: the draft element removed as absorbed into its parent block (the opening-quote span, the category chip row) has no writer to the parent settings (quoteMarkGlyph, filterTaxonomy), the rule R090 added for the counter label.
- Shared piece it would extend: the R090 removed-element-gives-words-to-a-part rule, lib/skeleton-current-slide.mjs::absorbDecidedRemovals
- Cards: R093, R124. Needs: nothing.
- Confidence: proven for both (helper traced the absorbed row)
- Family: skeleton-absorb

### G43 The basket page adds no free-delivery card or empty-state card

- Items: MM-185, MM-210 (MM); work extend, size M, layer route.
- Cause: lib/site-build-cart-content.mjs::planCartContent: the empty state carries only heading, lines and buttons (no card, logo, button row), and there is no node for a free-delivery card.
- Shared piece it would extend: lib/site-build-cart-content.mjs::planCartContent (add Fill nodes), sgs/cart free-delivery part
- Cards: R214. Needs: G13.
- Confidence: proven (read by the helper)
- Family: cart

### G44 Shop filter looks (gender buttons, price slider, filter heading gap) have no settings on the block that draws them

- Items: EC-249, EC-250, EC-253 (EC); work new-fix, size M, layer block.
- Cause: The shop filter is drawn by WooCommerce filter blocks in the archive template, not an sgs/ block found in src/blocks; none has fill, handle, track, label size or gap settings the route can write.
- Shared piece it would extend: commerce-look extension (extend to the filter blocks)
- Cards: none. Needs: nothing.
- Confidence: unproven: find which block renders the gender buttons, the slider and the heading in the shop template and list its settings
- Family: shop-filter

### G45 Coupon and gift-card Apply button and input widths are not written per device

- Items: MM-142, MM-188 (MM); work extend, size S, layer route.
- Cause: scripts/computed-route/data/part-look-modes.json coupon rows (R140, R215): the open state and Apply look are written but not the input and Apply widths (MM-142: Apply 91 against 71, input 177 against 345); R215's stretch rule holds at desktop only (MM-188: 91 at 1440, 191 at 768).
- Shared piece it would extend: data/part-look-modes.json coupon rows, lib/fill-part-look.mjs
- Cards: R140, R215. Needs: nothing.
- Confidence: unproven that both sit in the same rows: both name R215; read the coupon rows once
- Family: part-look


## Closed under Bean's ruling D-18

The signed-in account parts `sgs/account` cannot draw (order rows, the single order page, address cards, the address, details and password forms: EC-292, EC-293, EC-294, EC-295, EC-296, MM-179, MM-231, MM-232, MM-233, MM-234) are accepted recorded differences under D-18 (12 December) and were closed in the register on 17 December. EC-291 (the account icon's signed-in dot) is not part of it and stays open.
