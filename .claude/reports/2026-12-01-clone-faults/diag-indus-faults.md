# Indus clone: causes of the visible faults

Diagnosed from files, the side-by-side sheets, the scratch site's HTML (`http://localhost:8132/`) and read-only WP-CLI. No repo file, website or database was changed; no browser, build, test suite or clone stage was run. Run outputs: `E:/sgs-tmp/wt-reclone2` (2026-12-01). `lib/` and `data/` are under `scripts/computed-route/`; `build/` is `sites/indus-foods/build/`. Mechanism letters A to H are those of `diag-ec-faults.md`; "Mama's wrong box" and "Mama's 1a" are from `diag-visible-faults.md`.

## The 12 listed faults

| # | Fault | Cause proven? | Mechanism | Layer |
|---|---|---|---|---|
| 1 | Apply form missing | Yes | New: N1 | Fill + block PHP |
| 2 | "19620" | Yes | New: N2, plus Mama's 1a | Propose |
| 3 | About hero and timeline | Yes | New: N3, N4; B | Apply, intake, Fill |
| 4 | Blog page | Yes | New: N5 | Build (template copy) |
| 5 | Brand logos wrap | Not a fault of the clone (capture setting) | - | Review tooling |
| 6 | Headings centred | Yes | EC C5, plus new N6 for the lost spacing | Block PHP + Fill |
| 7 | Eyebrow pill and line | Yes | Shrink-to-fit lost (C family); B | Fill + block |
| 8 | Footer (4 things) | Yes | H, C, B, wrong box | Fill, propose |
| 9 | Brands list; logo placeholders | List yes (H, new N7); placeholders are not a clone fault | H, N7 | Fill |
| 10 | Contact form long; "Your details" twice | Length yes (H); duplicate NOT reproduced | H | Fill |
| 11 | Sanam hero placeholder | Yes: no logo exists | Site data | - |
| 12 | "Good to know" swapped | Columns are NOT swapped | EC C5 | Block PHP + Fill |

## New mechanisms

### N1. Fill switches a saved form into "linked reference" mode (fault 1)
- Proof: post 163 holds `sgs/container > sgs/form {formIsLinked:true, formId:"form-34bc2a2f"}`; no saved form has that slug, so `sgs/form` `render.php` prints "This form isn't available right now".
- Cause 1: calibration lists `formIsLinked` as a presence setting (it "hides" the fields), so `lib/fill-presence.mjs::presenceDecisions` turns it on because a five-step draft shows only step 1's fields. Fill report `form-trade-application`: write `formIsLinked: true`, `how: content`.
- Cause 2: `render.php` clears the flag only on a TOP-LEVEL `sgs/form` of the saved post. `build/trees/sgs_form/{careers,catalogue,enquiry}.json` and Eye Care's `form-submit-contact.json` carry the same wrong flag, hidden only because their form is top-level.
- Other clients: yes. Any wrapped saved form breaks. Danger: if `formId` ever equalled the slug here, the nested flag would recurse until PHP fails.
- Fix: presence evidence never writes a reference flag (`lib/references.mjs::detectReferences` already names them); `render.php` clears it at any depth. Small.

### N2. A block's words go into its "before" text setting (fault 2, and contact)
- Proof: `build/trees/page/about.json` has `sgs/counter {prefix:"1962"}` and no `number` (default 0), so it prints "1962" then "0". `contact.json` has `sgs/business-info {copyrightPrefix:"55–58 Stratford Street North"}` with no `displayType`, whose default is phone: the VISIT card shows the phone number instead of the address (clear fault not listed, content wrong on screen).
- Cause: `lib/skeleton-write-content.mjs::skeletonSettings` takes the first `text-content` setting in the framework database, which for these two blocks is the affix (`prefix`, `copyrightPrefix`). Counter's `number` has role `content`, so nothing fills it.
- Both blocks came from an intake review decision saved for the first copy only (Mama's 1a), so the other three statistics are plain text and look different.
- Other clients: yes, any counter or business-info picked this way (none on the current Eye Care or Mama's trees).
- Fix: never treat an affix as the words setting; a counter writer splits number, prefix and suffix; business-info address text maps to `displayType: address`; refuse a pick no writer can fill. Small.

### N3. The hero's SVG animation file is never loaded (fault 3, hero)
- Proof: `about.apply.log`: "unresolved: about sgs/hero backgroundSvgParts: ... the client has no build/hero-svg-parts.json". The file exists. `lib/apply-chrome-data.mjs::loadClientData` returns only `logo` and `inventory`; `lib/apply-motion-rules.mjs` reads `clientData.hero`. The unit test (`tests/apply-rules3.test.mjs`) injects `clientData.hero` by hand, so it passes.
- Effect: the SVG stays on its first frame: navy ground (`#2b3f59`), small sun, dark road. The slate headline on navy is nearly invisible; the "strip over the first line" is the fault 7 pill.
- Fix: load `hero: readJson('hero-svg-parts.json')?.attributes`. Small. Hits any hero with a part-animated inline SVG. Also not proven by browser: that reduced motion rests on the final gold frame (the draft's does).

### N4. "Absorbed into the parent" removal marks delete content, with nothing to receive it (faults 2, 3)
- Proof: `build/skeleton/decisions.json` marks as removed: the label "Family-run since" (`Root/363#0`, so the counter has no label), the timeline's "01 / 05" counter and bar (`Root/440`, `441`), and the narrow-screen swipe carousel (`Root/454`, `456`). Nothing writes `panelCounter`, `panelProgressBar`, `panelHint`, `cardWidth` or the counter's `label`. "Scroll to explore" became a stray `sgs/text`.
- Worse, at 375 and 768 the whole timeline is gone: the width gate set `sgsHideOnMobile` and `sgsHideOnTablet` on its wrapper (`about.json` `cr-ref-about-33`) because the draft draws the pinned version only at desktop, and the narrow version was removed. Also on `our-story`. Clear fault, worst on phones.
- Card shape at 1440: `cardWidth` unset, so cards take the 220px default instead of the draft's wide text-beside-picture card (B).
- Layer: intake review, then Fill. Other clients: possible (Eye Care has 49 such marks, Mama's 29; not checked).
- Fix: an "absorbed" mark is accepted only when a writer records that it took the content; otherwise report it. A width gate never hides the only built copy of a section. Medium.

### N5. A designed posts page loses all its own sections (fault 4)
- Proof: page 131 is the posts page, so WordPress renders template `home`, never the page. `build/trees/template/home.json` is header, shell, toolbar, heading "Blogs", query, footer. The hero, filter chips and closing banner sit in `build/trees/page/blog.json`, which no visitor sees.
- Cause: `lib/template-copies.mjs` builds `home` as the shell (single-child wrappers) around the THEME template's content.
- Other clients: yes, any blog page with a hero. Fix: put the page's sections around the posts loop in the `home` copy; map the chips to a category filter. Medium.

### N6. Space between stacked items is moved into a gap that cannot exist (fault 6 spacing; all three clients)
- Proof: Brands report `cr-ref-brands-11`: spacing decides "parent row-gap 48px", then the same row is settled "not-painted: row-gap on a block box"; the child's `margin-bottom` is settled "equal 0px". Live result: "Select a brand" touches the cards.
- Cause: `lib/fill-spacing.mjs::spacingOwnership` gives equal rendered gaps to the parent even when it is not flex or grid; `lib/fill-resolve-element.mjs` zeroes the children's margins but drops the parent's gap before substituting it.
- Count of parents affected in the latest reports: Indus 151 on 29 surfaces, Eye Care 28 on 9, Mama's 25 on 8.
- Fix: lift only into a parent that lays out its children at that width; otherwise the children keep their margins. Small.

### N7. Custom CSS aimed at a part never matches when the block's root IS that element (faults 8, 9)
- Proof: live `.sgs-c-ca4067d36cae .sgs-icon-list > .sgs-icon-list__item{border-top...}` while the root is `<ul class="sgs-c-ca4067d36cae sgs-icon-list">`. The dividers never paint. `icon-list/render.php` has no wrapper unless there is a heading; calibration was measured with one.
- Count of dead `& .sgs-icon-list > ...` rules in trees: Indus 34 (16 trees), Eye Care 28 (5), Mama's 6 (2).
- Other blocks with an optional wrapper: not checked.
- Fix: `lib/fill-residual-css.mjs` emits `&` when the first segment is the root's own class (or `:is(&.x, & .x)`), with a check against the rendered markup. Small.

### N8. A pinned column's offset is written for every width (food-service at 768; clear fault not listed)
- Proof: `food-service.json` `cr-ref-food-service-70`: `pinEdge {tablet:none, desktop:top}` plus Custom CSS `& { top: 120px }` with no media query. The container is `position: relative`, so at tablet it shifts 120px down over the list ("More than a delivery." is overprinted).
- Trees carrying it: Indus 17 blocks, Eye Care 3 (effect there not checked). Layer: Fill. Fix: scope the offset to pinned widths. Small.

## Known mechanisms, one line of Indus evidence each

| Mechanism | Fault | Indus evidence |
|---|---|---|
| EC C5 `maxWidth` auto-centres | 6, 12 | Live `.sgs-container-ae06a7b7{max-width:720px}` + `{margin-inline:auto}` on the heading column. Same on closing-banner text. `sgs/container` and `sgs/heading` have no alignment setting at all, so the fix needs one (off by default) as well as Fill writing it. "Delivery questions / Good to know" centred over the right column is what reads as swapped |
| EC H setting record drops wrapper settings | 8, 9, 10 | `loadRecord` lists `listColumns` (icon-list: "wrapper is not drawn in the default look") and `columns` (form-field-tiles: "sgs-container__inner") as unplaced. So Fill put `grid-template-columns` in Custom CSS on a box that is not a grid: footer links one column, brands list one column, six contact tiles in one column |
| EC C layout on an unwrapped wrapper | 8, 768 | Footer logo: the draft's link wrapper holds `width: 200/240px`; rule `homeLink` unwraps it and the width is lost (huge logo, full width at 768). Split heroes: the two-column grid sits on a wrapper, Fill reads the section (display block), so `gridTemplateColumns` is empty, the hero is 1fr 1fr and stays two columns at 768 where the draft stacks (clear fault) |
| C family: shrink-to-fit lost | 7 | Draft pill is `inline-flex`, report "no-setting: no layout setting holds display:inline-flex on sgs/label"; `.sgs-hero__content` is a flex column, so it stretches. Same for the "Our Brands" heading underline (`inline-block` refused) running full width |
| B setting exists, nothing writes it | 3, 7, 8 | Short line before eyebrows: span `Root/351` absorbed into the label, `markerShape:"line"`, `lineLength` never written. Opening hours: rule `hoursRows` always writes `hoursLayout:"rows"`; `condensed` groups days. Timeline panel settings (N4) |
| Wrong box (Mama's group A) | 8 | "Back to top": `footer.skeleton.json` points BOTH `.sgs-button__label` and `__icon` at the 40px circle span, so the label is `width:40px` (one word per line; the arrow's rotation is lost). Consent boxes: `width:18px;height:18px` written on the whole field (`careers.json`, `catalogue.json`), words stack (clear fault). Header links teal: `navColour`/`itemColour` read as brand blue from the wrapper and current item; the links' ink colour refused "reach-only" |
| EC A part never paired, look refused | seen | Catalogue side panel phone and email are in the HTML but dark-on-teal, invisible: white refused "unpaired-part" because icon-list `__text` has no `draftSlots` finder |

## Not clone faults

- **5, brand logos:** the capture uses `reducedMotion: 'reduce'` (`pairs-clients.mjs::shot`). The marquee effect is set and its script is enqueued; under reduced motion the block wraps by design (`reducedMotionMode: wrap`), the draft keeps one clipped row. That it scrolls with motion on is NOT proven without a browser.
- **9, placeholders; 11, Sanam box:** the draft's `image-slot` draws its own icon and label when no picture exists. No logo is supplied (`brand-sanam` is not in the draft's photo map), so the card shows an empty box and the split hero draws no media column (`hero/render.php` prints it only when the media yields HTML). Site data; real logos fix both.
- **10, "Your details" twice:** once as a heading, once inside "Your details are only used to answer your enquiry", as in the draft.

## Combined, three clients

Fault counts are listed faults only; a fault with two causes counts under both. "3" means proven in files on all three.

| Rank | Mechanism | Clients | Faults | Size |
|---|---|---|---|---|
| 1 | B: a block setting exists and nothing writes it | EC, Mama's, Indus (3) | 10 | Medium, several small writers |
| 2 | C: layout or size lost with an unwrapped wrapper, or `display` unwritable (incl. shrink-to-fit, split hero) | 3 | 8 | Medium |
| 3 | Value read from or written to the wrong box | 3 | 4 | Medium |
| 4 | N7 dead Custom CSS selector | 3 | 2 | Small |
| 5 | N6 spacing moved to a gap that cannot paint | 3 | 1, but 204 parents | Small |
| 6 | A: part never paired or look thrown away | EC, Indus (2) | 5 | Medium |
| 7 | H: setting record drops wrapper settings | EC, Indus (2) | 4 | Medium |
| 8 | C5 `maxWidth` centres | EC, Indus (2); Mama's not checked | 2 | Small to medium |
| 9 | Mama's 1a: repeated copies become different blocks | Mama's, Indus (2) | 2 | Small |
| 10 | N8 unconditional pin offset | Indus; EC carries it | 0 listed (visible at 768) | Small |
| 11 | N1 saved form switched to linked mode | Indus; EC carries it hidden | 1 (a whole form) | Small |
| 12 | EC D block CSS/JS bugs | EC (code affects every site) | 3 | Small each |
| 13 | EC E route rules misread | EC | 2 + header | Small each |
| 14 | N4 "absorbed" marks delete content | Indus | 2 | Medium |
| 15 | EC F Site Info rejects one fact written twice | EC | 2 | Small |
| 16 | N2 words into the affix setting | Indus | 1 + contact | Small |
| 17 | N3 hero SVG file not loaded | Indus | 1 | Small |
| 18 | N5 posts page sections dropped | Indus | 1 | Medium |
| 19 | EC G decisions keyed to element numbers | EC | 1 | Small |
| 20 | Mama's stale manifest, gift card wording (its stale ticker rule is counted under B) | Mama's | 2 | Small |

## Recommended fix order

1. Small fixes that restore missing or wrong content: N1, N3, N2, N8.
2. Small fixes with the widest reach: N6, N7, then C5 alignment.
3. H (unblocks columns on several blocks), then H's neighbours in EC D, F, G.
4. N4 with Mama's 1a (both are intake review saving), then N5.
5. Wrong box, then C (wrapper size, split hero columns, shrink-to-fit).
6. B and A, writer by writer, each with a check that fails when an absorbed element reaches no setting.

Re-run Fill after N6, N7 and H before judging the remaining layout differences: much of the "looks unlike" is these three.

## Calls made

- Treated faults 5, 9 (placeholders), 10 (duplicate), 11 and 12 (swap) as not clone faults, on the evidence above.
- Cropped two sheets with PowerShell into the session scratchpad to read them at full size.
- Ran read-only WP-CLI on the scratch site, curl on `localhost:8132`, and a small Node script calling `loadRecord` with site-look building off (`SGS_NO_SITE=1`).
- Added clear faults seen at 768/375 or off the list: contact address, timeline missing on phone and tablet, food-service overlap, consent boxes, split heroes not stacking, invisible panel phone/email.
- Seen, not diagnosed: header current-page underline missing, testimonial quote mark and avatar missing, process-step titles small, apply side-panel ticks missing.
