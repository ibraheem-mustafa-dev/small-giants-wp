# Eye Care clone: causes of the visible faults

Diagnosed from files, the scratch site's HTML (`http://localhost:8133/`) and read-only database queries. No repo file, website or database was changed; no browser, build or clone stage was run. Run outputs are in `E:/sgs-tmp/wt-reclone2` (2026-12-01). Paths starting `lib/` or `data/` are under `scripts/computed-route/`; `build/` means `sites/eye-care-ward-end/build/`.

## Check this first: one "fault" is the screenshot tool, not the clone

Fault 2 (the empty "I'm Fatima Nawaz" section) is almost certainly a capture artefact. The words, photo box and buttons are in the page. Both columns carry the scroll entrance (`data-sgs-me="scroll translate opacity"`, opacity 0 until scrolled into view). The theme sets `scroll-behavior: smooth` (`theme/sgs-theme/assets/css/core-blocks-critical.css`), and `E:/sgs-tmp/tmp-review/pairs-clients.mjs::shot` scrolls with `window.scrollTo( 0, y )` every 100 ms, which smooth scrolling interrupts, so the page never reaches the lower sections. The blank reviews and prescription blocks at 768 and 375 are the same thing, on any client's sheets.

Not proven without a browser. Proof: recapture with `reducedMotion: 'reduce'` or `scrollTo({ top: y, behavior: 'instant' })`. Layer: review tooling. Small.

## Mechanisms, ranked by listed faults explained

| Rank | Mechanism | Faults | Hits other clients | Size |
|---|---|---|---|---|
| A | The draft's look is never read: no part recorded, or the look is read and thrown away | 3, 5, 6, 8, 9 | Yes | Medium |
| B | A block setting exists and nothing in the route writes it | 1, 5, 6, 7, 9, 11 | Yes | Medium (several small writers) |
| C | Layout lost: wrong box, dropped grid track, two columns forced into a hero | 1, 6, 10, 11 | Yes | Small to medium |
| D | Block CSS or JS bugs | 8, 9 (twice), 12 | Yes, every site | Small each |
| E | Route rules misread the draft | 9, 12, header at 768 | Yes | Small each |
| F | Site Info rejects the same fact written two ways | 9, 11 | Yes | Small |
| G | Records keyed to the draft's old element numbers | 6 (two symptoms) | Yes, after any draft edit | Small |
| H | The setting record loses the wrapper settings of composite blocks | 4 (and feeds 1) | Yes, widest reach: 18 blocks | Medium |
| - | Not clone faults | 2, 13, parts of 5, 6, 9 | - | - |

Suggested order: H, G, F, D, C, E (small, wide reach), then A, then B.

## A. The look is never read (proven)

Two causes.

**A1. The proposer folds elements into a block without recording which draft element is which part (`draftSlots`), so Fill reads the wrong box and refuses.**

- Fault 3, brand strip. `lib/skeleton-rules.mjs` rule `marquee`, the text-names branch (`R.marquee.textItems`), returns no `firstItem` (the tile branch does). The skeleton node has no `draftSlots`. The link's Playfair 15px, 0.26em, 174px minimum width and dividers are never read; `font-family` read from the root is refused `unpaired-part`. Layer: propose.
- Fault 8, numbered list (bold and large half). The `sgs/process-steps` skeleton node has `decided.steps` and no `draftSlots`, so title and number typography are never read. Layer: propose.
- Fault 9, footer headings look like links. In `build/skeleton/footer.proposal.json` the headings `Root/1135` and `Root/1147` are absorbed with `into` = the list's first link and get no `.sgs-icon-list__heading` slot; the "Help" list, which has a column wrapper, gets one and is styled. Cause sits in `lib/skeleton-write-units.mjs` (`partPending.push` for `listHeading`) and `lib/skeleton-propose.mjs` (`partPending.forEach`, `placePart`), which places nothing silently. Layer: propose.
- Fault 5, product card fonts. The tile's node records only `.sgs-product-card__body` and `__description` (the description slot points at the draft's title row). Title, price, was-price, brand and badges have no slot; price and tag settings are refused `unpaired-part`. Layer: propose.
- Seen too: the WhatsApp button labels are tiny. Fill refuses the root's 13.5px/500 as `cardSublineFontSize` (a part of another style), so the theme's small size applies.

**A2. The shop-style reader works out the looks and Fill discards them for calibrated blocks.** `lib/fill-part-look-modes.mjs::modeWrites` (`looks = ! pairedByFill( block )`). This run's report: `sgs/buybox` 69 values to write, `sgs/product-card` 56; none of the sampled ones (`thumbBorderWidth`, `attributeTagFontSize`, `swatchSize`) is in the product tree. Affects faults 5 and 6. Same finding as `diag-dropped-rows.md`. Layer: fill.

Fix: A1 each rule that absorbs elements records the part slots, plus a check that fails when a requested part placement yields nothing. A2 write the part-look value where Fill's pairing wrote and judged nothing. Medium.

## B. A setting exists and nothing writes it (proven)

| Fault | What is missing | Evidence | Layer | Size |
|---|---|---|---|---|
| 1 tile photos | Card items have title only | The draft paints photos as `background-image:url({{ s.img }})`. `lib/fill-list-items.mjs::holeStyleField` accepts only whole `background`, `background-color`, `color`, so the field does not exist and no row is raised. The photos are already in `build/media-map.json`; `lib/skeleton-picture-tiles.mjs::paintsPicture` does recognise them | fill | Small |
| 1 tile glyphs and links | `glyphImage`, `link` empty | Named handovers (inline SVG; links run `s.go`) | fill | Medium |
| 5 was-price and "SAVE £x" | `rrpMetaKey` unset on every card | Tree lacks it; `includes/product-rrp.php::sgs_product_rrp_saving` hides both without it. The buy box has `rrpMetaKey: _sgs_rrp` and the meta exists on the site | propose or fill | Small |
| 5 "POLARISED" | `attributeTagTaxonomy/Term/Text` unset, products carry no tag | Tree and Store API (`tags: []`). The draft's `pol:true` is not imported as a tag | intake and fill | Medium |
| 6 picture swatches, measurements, "Which size am I?" | `pickerSwatchStyle`, `pickerSubLabelMetaKey`, `pickerLabelLinkAxis/Text/Url` unset | `data/part-look-modes.json` has no buy box rule for them; `product.proposal.json` `templatePieces` lists `unmatched:buybox:colour`, `size`, `buybox-size-guide-link:hint` under `missingParts`. The block can draw all of them (`build/gen_single_product.py` sets them). Only 3 `_sgs_size_measure` rows exist on the site | fill and site data | Medium |
| 7 score, stars, buttons | `averageRating`, `reviewCount`, `sourceLabel`, `seeAllLabel/Url`, `writeReviewLabel`, per-review `rating` | Rule `reviewPlatform` absorbs the header elements (`Root/175` to `187`); the tree holds only reviews, font family and size. Card stars are literal text in the draft, so no `rating` field | fill | Medium |
| 9 footer links are plain text | Item `url` empty | Handover: `draft link "Sunglasses" is "#"`. The click runs draft script; nothing resolves it to a page-map route | propose | Medium |
| 11 empty select | `placeholder` unset; the prompt "What can I help with?" written as a normal option | Tree `form-field-select.options`; live `<option value=""></option>` first. `form-field-select/render.php` prints the placeholder attribute there | fill | Small |

All hit other clients.

## C. Layout lost (proven)

**C1. A two-column section holding the page's h1 is made a hero (faults 10, 11).** Rule `hero`: "the first section of a page holding its h1 is sgs/hero". The About and Contact roots (`Root/600`, `Root/661`) are `grid-template-columns: minmax(0,1.1fr) minmax(0,1fr)` with text in both. `heroInner` unwraps the left wrapper; a hero has a content column and a media column only, so the qualification cards and the map column stack underneath. Layer: propose. Fix: a hero only when the second column is its picture or there is one column; otherwise a grid container. Small.

**C2. "Good to know" drops under the description (fault 6).** The proposer wraps the heading and accordion in a new container with no `draftRef`. `lib/fill-grid-tracks.mjs::retrack` counts the items in each draft cell by `draftRef`, finds the second cell empty and writes `gridTemplateColumns.desktop = "minmax(0px, 1.1fr)"` (fill report: `retracked: [1440]`). Layer: fill. Fix: count a ref-less wrapper by its descendants. Small. Hits any wrapped grid column.

**C3. Related cards twice the size (fault 6).** `lib/template-piece-related.mjs` sets `columns` = the number of draft copies on the first row (2). The draft grid is `auto-fill`, so 2 cards leave empty tracks. Fix: count the holder's computed tracks. Small.

**C4. Shape tiles stacked (fault 1).** The draft root is `display:grid`, correctly settled as equal. Then the tile's caption span (`display:flex; flex-direction:column`) is carried to the root: `lib/fill-resolve-state.mjs::alternateSlots` offers every slot where a "discovered" layout setting paints `display` (here the root), and `lib/resolve.mjs::resolveDiscovered` picks `layout: "stack"`. Fill report: `attr layout, after "stack", slot "", readSlot ".sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__image-wrap"`. Live: `.sgs-container-33266cbd{display:flex;flex-direction:column}` beside six grid columns. `unpairedPart` never checks a root setting. Same family as Mama's FAQ fault. Layer: fill. Fix: never answer a root layout from a part's display. Small. Also seen: that span's `margin-top:auto` is written as fixed pixels (about 164px) because only left and right auto margins are recognised (`lib/fill-resolve-element.mjs`). Small.

**C5. Lenses intro paragraph indented (seen, not in your list).** Setting `maxWidth` on `sgs/text` adds `margin-inline:auto` (`text/render.php`); Fill settled `margin-left: 0` as already equal and wrote no `maxWidthAlign`. Fix: write left alignment when the draft's margins are 0. Small.

## D. Block bugs (proven)

- **Fault 8, numbers invisible.** `sgs/process-steps` `numberColour` defaults to `text-inverse` (white). The list layout removes the badge background, leaving white on cream. Fix the list layout's default. Small. This also hits hand-built sites that left the default.
- **Fault 9, Instagram blank box.** `social-icons` writes `--sgs-si-bg:white` and `--sgs-si-bg-gradient:none`, which beat the brand ground and gradient (`icon/style.css`), while the glyph stays brand white `#FFFFFF`. White on white. WhatsApp survived because it had `iconColour`. Fix: an overridden ground switches the glyph to the brand colour. Small.
- **Fault 9, "Help" underline.** `nav-bar-menu/view.js::markCurrentPage` marks a mega item current when any panel link's pathname matches the page. The Help panel has `href="#modal-size-guide"`, whose pathname is always the current page, so Help is "current" everywhere. Fix: ignore hash-only links. Small. Affects live sites with a hash link in a mega panel.
- **Fault 12, answer indented.** The draft's `padding: 0 0 22px` is refused (`shape: contentPadding holds one value for every side`), so the block's default 20px sides remain. Fix: per-side content padding. Small to medium.

## E. Route rules misread the draft (proven)

- **Fault 12, chevrons not plus.** `lib/skeleton-widgets.mjs::toggleIcon` takes only a square "icon ring" (`lib/skeleton-child-slots.mjs::isRing`). A closed unit's typed `+` is 12.9 by 30px (only the rotated open one measures square), so the note reads "no closed unit draws an icon ring" and the default chevron stays. Small.
- **Fault 9, "Help" chevron.** The header menu is split in two bars. `submenuCaret: false` is written on the first only; the second is a `draftSlotsOnly` node and gets no content writes. Small.
- **Header at 768 (clear fault not listed): menu overlaps the logo.** The draft goes compact below 1060px. `collapsePoint` found nothing ("0 width thresholds show this navigation", `header.proposal.json`), because the handoff does not state it as a `>=` state threshold, so the block default 768 applies. Small to medium.
- **Fault 11, "Clinic644 Washwood".** The label is a child of the address `div`; `contact.skeleton.json` writes the text `Clinic644 Washwood Heath Rd<br>…` as well as the label. Layer: propose (content writer). Small.
- **Help page "Still not answered" sentence lost (not listed).** "Call the clinic on {{ phone }}, or send me a message and I'll get back to you." became a bare `sgs/business-info` phone block; the handover asks Site Info "phone" to read the whole sentence. Content is lost. Small.
- **"Glasses SOON" and "Glasses — arriving soon" (fault 9) are deliberate**: rules `coming-soon-entry` and `coming-soon` (your ruling, 2026-10-09). Not a fault unless you change the ruling.

## F. Address and hours missing (faults 9, 11; proven in code)

Intake raised the address twice ("…, Birmingham B8 2HQ" and "…, B8 2HQ") and the hours twice (`hours.monday` and `hours.mon`), all marked accept. `provision-site-info-from-draft.py::plan` skips a key with two different values ("conflicting addresses"). The hours pair differ only because `site_info_intake.py::_value_for` takes the raw "9.30–17.30", not the normalised "09:30–17:30". The site's `sgs_site_info` option holds socials, email, phone and copyright only. The scratch copy was stripped first, so nothing was inherited. Fix: dedupe on normalised values (a shorter address that is a subset of a longer one), and fail the step loudly on a conflict. Small. Layer: intake and foundation.

## G. Records keyed to the draft's old element numbers (proven)

- **"4.9 out of 5" and the 5-star row (fault 6).** `build/skeleton/decisions.json` holds your 2026-10-26 "remove" marks by element number; the draft changed on 2026-10-28 and numbers shifted by 2 here. Marks whose saved signature has words (`span|4.9`) no longer match; marks with an empty one (`div|`) match whatever `div` now has that number. So `Root/504` (the 4.9 wrapper) and `Root/511` (the 5-star row) were removed. Your other marks on the reviews section no longer apply, so its placeholder reviews are built as static content.
- **"Add my prescription" (fault 6).** The button is there, saying "Choose your options". `qa/foundation/2026-12-01T11-47-20/site-build.log`: `no opener words read … the shop parts record and the surface inventory disagree on buybox-add-to-basket (Eye Care Birmingham/396)`. The committed `product.inventory.json` has "Add my prescription" at 396; `shop-parts.json` expects "Add to bag" there; the refreshed inventory agrees. `lib/foundation-plan.mjs` runs `site-build` before the step that refreshes inventories.

Fix: match decisions on a content fingerprint, never tag alone, and report unmatched marks; refresh inventories before `site-build`. Small. Hits any client whose draft is re-exported.

## H. Announcement bar items run together (fault 4; proven)

The setting record places `sgs/trust-bar` `gap`, `padding`, `justifyContent`, `flexWrap` on `.sgs-trust-bar>.sgs-container__inner`. The default look draws no inner wrapper, so `lib/setting-record.mjs::loadRecord` lists them `unplaced` ("its rule picks no element of the default look") and Fill cannot see them. Running `resolve` with the run's record returns `no column-gap setting … paints ""`; with the older calibration cache it returns `gap`. Fill then tried `itemGap`, was refused, and the bar kept the default 8px instead of 32px (padding and justify went to Custom CSS).

18 blocks have settings unplaced this way, including `contentWidth` and `padding` on hero, accordion, form, gallery, tabs and google-reviews, and layout settings on card-grid, feature-grid and form-field-tiles. Fix: when the inner wrapper is not drawn, place on the root, where the wrapper really paints. Medium. Hits every client.

## Other items in your list

- **Fault 5, stars and review counts:** every product has `review_count 0`, so the row is correctly hidden. The draft's `rating`/`revs` are not imported, and its reviews are labelled placeholders; do not seed them on a real shop.
- **Fault 6, thumbnails:** `catalogue.json` has `gallery: []`; the draft's four thumbnails are "photography to come" placeholders. Site data, not a clone fault.
- **Fault 11, two-column form rows:** form fields default to `width: full`, which is `grid-column: 1 / -1` (`form/style.css`), so they span the draft's grid (proven). `lib/apply-form-width.mjs::fieldWidths` should set `auto`; the apply plan has no field-width row at all. Why it returned nothing is **not proven**; a dry `apply.mjs --families` on `form-submit-contact` logging the draft probes would show it. Layer: apply. Small.

## Mega-menu "lenses" apply failure (proven from files)

The walker's opener (`openOwner` in `build/qa/parity/mega-menu-lenses.fill-base.mjs`) calls `.click()` on whatever controls the panel. Lenses is the one mega item whose control is a real link: `<a href=".../prescription-lenses/" … data-sgs-mega-trigger>`. On a hover-capable desktop `mega-disclosure.js::linkTriggerClick` returns early, so the click follows the link and `readSurface`'s `page.evaluate` loses its page. The other triggers are buttons. Fix: open a linked trigger by focus or hover, or prevent the default. Small. Hits any clone with a mega menu on a linked menu item.

## Fault 13: test products in the shop

They are the scratch copy's own data, inherited from the `local-eye-care` mirror, not a clone fault. Products 39 ("CR calibration product", `_sgs_cr_fixture`), 82 and 83 ("Fixture …", `_sgs_fixture`) exist on `local-eye-care` too. `lib/shop-fixtures.mjs` says fixtures are created hidden, but these three have no `product_visibility` terms, so they list.

`scripts/local-wp/push-to-remote.sh` **would copy them**: it dumps and imports the whole database and filters no products. Fix: hide them (rerun the shop-fixtures step) and make the push refuse or strip visible fixtures. Small. The calibration product needs the same treatment; whether shop-fixtures covers it was not checked.

## Seen, not diagnosed

Contact's "Google Reviews & hours" card became a dark primary button; the shop's count and sort sit under the title; footer Privacy and Terms are buttons with no address; the contact WhatsApp button stretches full width (probably C1).

## Calls made

- Judged fault 2 a capture artefact without a browser.
- Ran small read-only Node scripts against the route's own resolver and setting records, and read-only WP-CLI queries on the scratch site and `local-eye-care`.
- The record loader builds missing site looks by default. I stopped one scan of mine and reran it with the build off (`SGS_NO_SITE=1`); no Eye Care look file changed.
- Scratch files: `E:/sgs-tmp/tmp-review/diag-ec-*.html`, `diag-ec-products.json`, `diag-css.py`.
