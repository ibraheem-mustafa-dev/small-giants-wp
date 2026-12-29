---
doc_type: plan
status: active
created: 2026-12-25
---

# The other eight page groups: one wave of fixes by root cause

## Where it stands

- **The 77 faults** (`.claude/causes/2026-12-26-reclone-faults.json`, approved) are built and pushed. Never change a cause or fix in that record or the 153's: it drops the approval. `close` needs each fault's `after`.
- **Clones** run at http://localhost:8141 (Mama's), 8189 (Eye Care) and 8179 (Indus). Each run copy's earlier rulings file and no-effect notes are kept as `*.before-g2`.
- **Now (2026-12-29, 12:40):** Indus `g2e` ended at 12:07 and has its stylesheet values; Mama's `g2f` runs, Eye Care `g2g` follows. Bean asked at 12:15 for a council and a full check of the pipeline: see the section below this one; its report goes to Bean, fact-checked, and nothing from it is built before a yes. The results of the built fixes still go to Bean once all three clones have ended.
- **Chain:** all 153 fixes (`.claude/causes/2026-12-27-older-differences.json`, approved, open) are pushed; nothing is deployed. `A:/sgs-tmp/tmp/go-g3.sh` (log `A:/sgs-tmp/m29/g3.txt`) clones Mama's then Eye Care whole from the skeleton on database `fw23.db`.
- **Later faults:** once a round comes back clean, faults are fixed and reported without waiting for Bean; until then a new fault waits for a yes.

## What Eye Care's `g2c` clone showed (29 December, 07:05)

All from this build, so fixed as part of it:
- **An agreed difference excused the same property everywhere.** The page comparison (`scripts/parity/lib/divergences.mjs::divergenceFor`) ignored an entry's block, pages and part, so B-4 (the price slider, any property) hid every difference on every Eye Care page and Solve wrote nothing; Mama's D-38, D-40 and D-41 hid every gap, shadow and wrap (about 30 real gaps on `g2b`). Fixed: entries are held to their `surfaces`, `block` and `part`; `on` names the class where a part's class differs (D-40, D-41); a row's block is never the Custom CSS id. Test `scripts/parity/tests/divergence-scope.test.mjs`.
- **104px gap above the shop's filters:** GD7 moved the wrapper's top space to the layout box and left the wrapper with none, so the site's section padding filled it. It keeps `0px` (`lib/site-build-shop-layout.mjs::moveTopSpace`).
- **White "Photo to come" boxes:** the last pass cut a part's name to 60 characters before removing the draft's line breaks, so the card and its photo box had one name (`lib/apply-space.mjs::spaceRead`).
- **Still to trace:** the line under the last question on Help and Product (draft #E6E1DA, clone #141414); phone checkout 186px shorter; phone words on About and Shop measured in a fallback font (measure again first); home brand names 4px low.

## The council and pipeline check Bean asked for (29 December, 12:15)

Bean's words, in full, are in `A:/sgs-tmp/m30/council/context.md` (with the facts given to every reviewer): a brainstorm and second-opinion council on why each round of fixes brings as many new differences as it cures; what was tested before the clones went off; how Mama's came to be on older code; what happened with the stylesheet values; and a full check of the whole pipeline against Specs 48 and 48A (gaps, mismatches, functions that do not reach every place they should, code built only for the three drafts). Bean's later word: Opus helpers may be used where they do better work, on the subscription, until the week resets on 31 December.

- Nine reviewers, each blind to the others, run as API workers (`python ~/.claude/skills/delegate/scripts/api-agent.py`, started by `A:/sgs-tmp/m30/council/go.sh`); briefs `A:/sgs-tmp/m30/council/<name>.brief.md`, reports `<name>.report.md`: `forensics`, `testnet`, `design` (the council), `q-intake`, `q-skeleton`, `q-fill`, `q-solve`, `q-compare`, `q-overfit` (the pipeline check).
- Every finding is fact-checked by a `verifier` that did not write it before it reaches Bean. Then one report to Bean: the answer, the changes ranked by what they do for shipping, and the choices that are Bean's.
- Findings the first four reports agree on, not yet fact-checked: a clone run ends as a success however many differences stay open; the page comparison (`scripts/parity/visitor-compare.mjs`) and its openers sit outside the pipeline and the spec; checks that would stop a rule change harming another site exist and are not run (`scripts/computed-route/freeze.mjs diff-all`, snapshots from 21 October; `tools/route-sweep.mjs`); nothing ties the site stylesheet file to the version of the tool that writes it; the second matcher of agreed differences (`ledger.mjs::match`) ignores an entry's pages; no draft is held back to prove a rule general.
- Fact-checked so far (digests `A:/sgs-tmp/m30/council/v-overfit.digest.md`, `v-compare.digest.md`, `v-fill.digest.md`; the structure stage's check and two Opus deep reads, a rule census to `A:/sgs-tmp/m30/census/` and a behaviour check of Specs 48 and 48A, are still out): (1) a clone is refused at its start when origin/main holds newer code (`lib/run-versions.mjs::codeCheck`), so Mama's `g2b` passed rightly and aged afterwards; (2) the stylesheet file is checked against the draft only, never the tool that writes it, and the foundation's own `tokens` step has the same blind spot; (3) `tools/route-sweep.mjs` is a written step before any propose or Fill change (`.claude/dev-setup.md`), enforced by nothing, last run 27 December, and it compares block choices and problem lines only; no offline check compares what Fill writes before and after a change; (4) a full run always exits 1 on leftovers with the same page counts before and after the round, so its one red signal says nothing, and page-only reruns end green with thousands of open rows; (5) the walker's own total did not fall after the 153 fixes (Mama's 10,247 to 10,411, Indus 12,191 to 12,396) and a walk that never ran is ranked from the old report left on disk; (6) the "matched before, no longer does" list misses four kinds of regression, reproduced; (7) an agreed difference written as a rule accepts any value, and Fill's matcher ignores an entry's pages (no harm found today); (8) hover text colour is held on every container of Mama's home because the site look records a test marker's transparent colour as the block's own.
- Bean, 12:50: Opus helpers are fine where they do better work. Used for two fact-checks and the two deep reads.
- Nothing from the council is built before Bean's yes. The clones and the results of the built fixes carry on as the section "Results first" says.

**Indus `g2e` (ended 12:07; stylesheet values in).** Against `g1` the comparison lists 529 rows that matched and no longer do and 56 further off (`A:/sgs-tmp/m28/vc-in-g2e.lost.json`). Told apart: 304 are the header on every page (three menu words 1px, the menu's small arrow 11 for 12px), the unnamed round boxes are the drifting background circles, and the real ones are few: the timeline's years on About and Our story sit half as far down their box at 1440 (107 for 56px), the trade form's "Have these ready" row is 6px taller with its icon 3px off, "Progress saved" 3 to 6px, the phone Back and Continue row 68 for 57px, the review step's height and its "Edit" links, and "About you" on careers 5.5px. The fixes' own checks (`A:/sgs-tmp/m29/res-in-g2e.txt`): right GC4, GC8, GE2, GE17, HA9, HA13 and the trade form's labels; not right F2 on careers and catalogue (label 5.8 for 9.9px from its box, boxes 14px narrower), GF8 (hover border), HA6 (390.5 for 370.5), GC3's landing 4px; readers still to correct F25, HA14, F41, F55, GE3, GE12, GE13, GF4, GF7, GC9. The results reader now leaves out a form's hidden spam trap (it had read that box as the form's first field).

## Results first (Bean, 29 December, 11:20)

"Before you work on anything after all clones are done. Present the results of all of those fixes we've built. Update the register and present them to me. Also, don't say any new issues are old. We comprehensively documented all of the old problems and fixed them in our current register"

- Order: Indus `g2e`, Mama's `g2f`, Eye Care `g2g` (queued, whole site from the skeleton), each compared with its draft. Then every approved fix is measured on those clones (the 153 of `2026-12-27-older-differences.json`, the 77 of `2026-12-26-reclone-faults.json`) and every item of `open-register.json`; the register and each fault's `after` are filled; Bean gets the results. Nothing new is investigated further or built before that.
- A difference on no register is reported as new, never as old.
- Measuring: `A:/sgs-tmp/m29/rows-now.py mm=<folders> ec=<folder> in=<folder> [--rows F2]` counts each fix's saved comparison rows on g1 and on a newer clone (patterns are broad: judge what is left by hand). `SITE=<k> node A:/sgs-tmp/m28/st/res.mjs A:/sgs-tmp/m28/st/res-{ec1,mm1,in1}.mjs [ids]`, run from `A:/sgs-tmp/m26`, runs a fix's own check on draft and clone in its state. Drafts and values of all 153: `A:/sgs-tmp/m29/checks.txt`. The 77's last measurements: `A:/sgs-tmp/m28/after/results.json`.
- Readers still to correct (they read nothing or the wrong part): GD10, GE5, GF5, every signed-in Eye Care view (GG1, GG2, GG9, GG11, GG17) and Mama's (the practice sign-in cookies have expired: make new ones first), GA2, GB8 (draft side), GB11 (clone), GB16, GE11 (draft), GE1, GF4, GF7, GC9, GE3, GE12, GE13, F25, F41, F55, HA9. Not in a list yet: GB3, GB12, GB15, GB17, GB18, GC1, GC2, GC6, GC11, GD3, GD4, GD5, GE6, GE10, GE14, GF9, GF10, GG10, GG12, GG14, GB19, GH1 to GH4, HA3, HA4, HA5, GA7.
- Eye Care, `g2d` with the stylesheet values in: cured GD1, GD6, GD7, GD8, GD9, GE4, GE7, GE8, GE9, GE16, GF3, HA1, HA2, HA7; GF2 in part (the Prescription row is #5E584F for #6B655E); HA12 from `g2g`.
- Mama's, on `g2b`, whose code came before the last fixes were joined: look first on `g2f` at GB2 (16px and 16px corners for 17 and 22), GB4 (the cross still shows), GE7 (fields 295 for 350 at 430, 636 for 688 at 820), GF1 (33 for 28), GF6 (21 for 19), GA5 (dashed box 108 high for 168, password outside), GE1, GB10, GA8 and GA10. Already right: GA1, GA3, GB1, GF11, GG8, HA8, HA11.
- Indus, before `g2e` ended: GC3, GC8, GE2 at 1920 and GE17 right; careers and catalogue forms read white boxes with the browser's own border and labels 5.8px from the box for 9.9 (F2, GC4), and the contact page had no "Product enquiry" to press: measure again once the run has ended.

## Missed by this round (29 December, 11:45; ours)

The reruns repeated the pages only, never the foundation (`build-foundation.mjs`: tokens, catalogue, site-build), last run on 8 to 10 December. So approved fixes that live there reached no clone: GE4 and GG17 (heading sizes) and HA1 (selection colour).

- **Stylesheet values:** read again with today's code (`A:/sgs-tmp/m29/snap/{ec,mm,in}.json`); `A:/sgs-tmp/m29/snappatch.py <k>` puts only the approved values into a run copy's `theme-snapshot.json`. Eye Care and Mama's done; Indus by the chain. The same values still go into the committed `sites/<client>/theme-snapshot.json` after the clones: a commit now would make `runcopy.sh` refuse.
- **Set-up steps:** dry-run on both shops: catalogue nothing to create, shop options already set.
- **HA12:** the shaded tile rule was aimed at `.sgs-buybox__pick-box`, printed only round a flavour choice, so it matched nothing on an ordinary colour row. Aimed at the tile itself (`scripts/computed-route/data/part-live-selectors.json`, `f0f6619f0`), with a test; tried on the page, the same as the draft.
- **Mama's copy** refused its refresh because Fill had added to its `divergences.json`: backed up (`A:/sgs-tmp/m29/mm-divergences.g2f-before.json`) and restored to the committed file.
- **To build after the results:** a rerun that says when a client's stylesheet file or set-up is older than the code that makes it, so this cannot be missed silently.

## For Bean's next list (new: on no register; each needs its cause record first)

- **Indus's trade application form can stop accepting applications.** Its saved form (post 163) starts with a box holding the form, not with the form, since at least 24 December. `plugins/sgs-blocks/src/blocks/form/render.php` gives the form its own name only when the form is the first block, so the page sends `form-34bc2a2f`; `includes/forms/class-form-rest-submission.php` finds no saved form of that name and falls back to a note that lasts 24 hours, then answers "could not be submitted right now" on a page served from a cache. Contact, careers and catalogue are right (the form comes first). The finished Indus site sends the right name.

- **Product cards on a shop page keep some default spacing.** Eye Care's price row lacks its 6px top space and has 8px for 12px; Mama's price group lacks its top space and gaps. Cause: `lib/skeleton-rules.mjs` marks everything inside a WooCommerce area `own-surface` (read on a page of its own; 21 November), which holds for basket and checkout but not for the card a shop's list repeats, so `pairAbsorbed` never names the card's parts: its `draftSlots` hold the picture alone. Working twin: the same card on Eye Care's home page and Mama's Gifts page. Never right back to the 1 December clone. Trial (`A:/sgs-tmp/m29/shop-card-trial.patch`, worktree `m29/looks`, not joined): an element inside a block the area itself holds is that block's part; 1 part named becomes 8 (Eye Care) and 5 (Mama's), seven other surfaces unchanged, and the shop card is then saved like the home card. The trial Fill also wrote one product's words on every card (`savingLabel` "Save £32") and turned Mama's `showAttributeTag` off, so the fix needs a second half: a card with `eachRecord` takes only words the draft's template states itself, never one record's; the tag switch still to trace.
- **Mama's My account page is never compared by Solve or the walk** (opened signed out, it goes to Sign in).

## What Eye Care's `g2d` clone showed (29 December, 10:45)

- **Google review cards 5px shorter than on `g1`:** this build's (F12, F18: a value whose setting paints another part goes to Custom CSS). The draft's star line states a 9px gap; our box holds the stars and the words, so 9px fell between them for 12px. Built: `lib/fill-residual-css.mjs::partsOutsideRow`, a row's gap between lines is not written on a box holding parts the draft keeps outside that row; 34 of 34 mutations killed; trial Fill of home drops that one rule and nothing else.
- **WhatsApp button 1.5px wider** (about, contact): cured in code by `lib/apply-ink.mjs`, waits for the rerun.
- **Explained:** card heights on home and shop (no star line while reviews are off; the tag sits under the name on phones), marquee icons, the fixed icons' ground, "Sign in" on the phone checkout.
- **The size row's label gap, 12px for 10px (2px):** `pickerLabelGap` is one setting for the colour row (draft 12px) and the size row (10px); `g1` had it too. Left.
- **"Save £32" and the tab words 1px off:** the old last pass moved the whole photo column 1px to line up the badge; the new one does not (`sp.sh ec b1 product`).
- **Icons in the moving strip "gold for cream": a false reading.** The comparison read the icon's text colour, which nothing draws; it now reads the colours the shapes are drawn in, and skips words inside a closed fold (`scripts/parity/lib/visitor-read.mjs`).
- **Check to remember:** the 37 full-tier gates leave out the 341 fast ones; run both before a push (`check-length-unit-partners` was red on `2430abeac`; fixed in `4e7ce382f`).

## What Indus's `g2c` clone showed (29 December, 09:35)

Compared with `g1` in `A:/sgs-tmp/m28/vc-in-g2c.lost.json`. All of these matched on `g1`, so this build caused them. False readings here: the drifting background circles (their size changes as they move).

| What a visitor sees | Cause so far | State |
|---|---|---|
| Menu words 10.5px too low in the header, 1440 | last pass: the space over a menu's first words was measured from its own box, which paints nothing (the draft's fills the header, ours is as tall as the words) | built in `lib/apply-space.mjs` (`bare`, `inside`, `place`, `movedOff`; test `apply-space-place`, 4 of 4 mutations killed), proved on the real header with old and new code; not committed; redo Indus header |
| Timeline cards on phones and tablets too narrow or wide (About, Our story: 270 for 281, 553 for 394) | the second card is drawn on desktop only, and its one reading was spread over every width, over the first card's 84% / 56% / 72vw | built in `lib/fill-width-ladder.mjs` (test `fill-width-ladder-undrawn`); redo About and Our story from `fill` |
| Contact: Email, Phone, WhatsApp stacked, not in a row | the row setting's record lists a full-height switch on the root first, so the rule took the setting for the root's and refused the value read on the box that holds the pills | built in `lib/fill-part-pairing.mjs::paintsItByValue`: the measured render of its values decides (test `fill-root-layout-mode-from-part`); redo `form-enquiry` from `fill` |
| Trade form: 20px and 8px too much round some fields | sub-heading: it took the field grid's 20px as its own margin although the form already leaves it (`lib/fill-gap-margin.mjs::gridAbove`, test `fill-gap-unheld`). 8px: the last pass gave the error line its space while it is empty (`lib/apply-space.mjs::selectorKit`, `:not(:empty)`, test `apply-space-message-line`). The hint's 8px is right (28 under the hint in the draft) | built; redo `form-trade-application` from `fill` |
| Trade form: "Have these ready" title on phones 17px white for 13px gold capitals | the fold is closed as in the draft (the comparison read hidden words); the accordion made of one item was given none of its parts to read | built in `lib/skeleton-write-units.mjs::buildAccordion` and `lib/skeleton-child-slots.mjs::unitSlots`; redo `apply` from `propose` |
| WhatsApp button on phones 57.5 wide for 54 | the draft's icon is a 22px picture whose drawing fills 18.5px; Fill sizes our icon by the drawing, the last pass compared the two boxes and undid it | built in `lib/apply-ink.mjs` (paired icons compared by what they draw, side space measured to the drawing; test `apply-ink`), proved on the real footer; redo `footer` from `build`. Eye Care's contact and product icons have the same fault |
| Home reviews at 768 20px taller | `dotButtonSize` tablet 28px, read from whichever dot was the active one | built: a slider's dots found by their state are never also read at a fixed copy (`lib/skeleton-current-slide.mjs::readByState`); redo `home` from `propose` |
| Terms headings 4px right of the draft | WordPress prints a line break between two blocks, which shows as a word space the draft does not have (also the 1px under it) | built in `lib/skeleton-inline-flow.mjs::flowingRowCss` (`joined`; test `skeleton-inline-heading-pieces`), proved in a tab; redo `terms` from `propose` |
| Forms: the required star touches its word (careers, catalogue) | the draft types a space before its star and the last pass measured that space as part of the star, so it took our gap away | built: words are measured from first letter to last (`lib/apply-space.mjs::spaceRead`, `scripts/parity/lib/visitor-read.mjs`; test `apply-space-typed-space`); redo `careers`, `form-careers`, `catalogue`, `form-catalogue` from `build` |

Look at after the redo: the phone Back/Submit row (68 above in the draft, 33 to 55 on the clone), the links to the form anchors `enquiry` and `trade-application`, "Need a hand?" 19px lower at 1440.

`A:/sgs-tmp/m29/multi.py <run> <client> <stamp>` lists settings where a later repeated item overwrote an earlier one: on all three sites only the timeline does. The background check's 16 failures for `020b9a1bb` came from the commit helper naming an old database copy (`fw18.db`); it now names `fw22.db`, and the check is to be asked for again once the clones end.

## What the first reclone showed (29 December, 03:00)

- **Fixed:** an applier asked twice for its place to write, so the new last pass wrote on no page (`lib/apply-hold.mjs`); the Gifts page's "nothing matches" message was refused by Fill (`skeleton.mjs`); D-38 named the buy box, not `sgs/gift-order`, which stopped home and product.
- **Mama's `g2b` clone is complete (29 December, 04:20; no failed stage). Its slips of this build are fixed, not yet on a rebuilt page:** (a) a lone Automatic line height is judged as its own setting (`lib/fill-resolve-element.mjs::automaticLine`, `heldAs`). (b) The last pass compares a block with its own part of the draft alone: `lib/apply-space.mjs::spaceRead` leaves out what another measured block draws and a bar slid out of the window, `lib/apply-looks.mjs::stillOf`, `keptStill` keep the size of a photo the draft paints as a background, and parts side by side stay level. (c) A ground drawn on a layer, a line drawn by the photo that fills a frame and an icon's ink are read where they are drawn (`layerOf`, `edgeOf`, `lib/apply-looks.mjs::drawnBy`); before, a card's photo line would have been drawn twice. (d) The Gifts page pills take their look from the draft's row (`lib/skeleton-rules.mjs::listFilter`, surface `page-chips`, `lib/fill-part-look-modes.mjs::withEachNode`). (e) The link of a search's empty message goes through `lib/draft-link.mjs`. The last pass alone runs with `bash A:/sgs-tmp/m29/sp.sh <mm|ec|in> <label> <surface...>` (reads only). **Next:** redo Mama's from the skeleton (`propose`) once the queue ends, and all of Eye Care and Indus (label `g2c`): Eye Care's `g2b` run failed at Apply on every page because its B-8 ruling named Mama's drawer, not its own (`drawer-eye-care-birmingham`; now refused at the start of a run, `lib/apply-ledger.mjs::clientLedger`, and by `tests/ledger-client-files.test.mjs`); Indus is prepared and its `g2b` clone held by `A:/sgs-tmp/tmp/hold-in-g2b`, so its copy takes this commit (`runcopy.sh in`) before it runs. Look at then: the chosen "Any" pill on Gifts (yellow expected), testimonial footers on phones, the Gifts card's price row. The home gift card picture (183 for 295 wide) is a false reading: the draft paints it as a background at 62%. Compare Mama's home with `A:/sgs-tmp/m26/vis-open-mmz.mjs`.
- **Two more faults of this build, fixed, not yet on a page:** (1) a shop card's description held a line height of 1.45 and `descLineHeightUnit: normal`, and the second won (lines 3.75px too close): a part's own number now clears the Automatic unit (`lib/fill-part-look-modes.mjs`); (2) the checkout's gift box took its title's font and 22px ("for me" 14.5px low): a box no longer takes a font, size, style or capitals that only its first words have (`lib/fill-read-collect.mjs::notOwnText`, `lib/fill-residual-css.mjs`). Mama's `g2b` run began before these, so its shop and checkout are redone from Fill once its copy is free; Eye Care and Indus carry them. Readers: `A:/sgs-tmp/m29/fd.py`, `fr.py`, `lostsum.py`.
- **Blind spot of our checks:** Solve and the walk open Mama's My account page signed out, which sends them to Sign in, so nothing on it is compared. `g1` had the same gap. On the next list above.
- **Not faults:** the shop's and Help page's buttons wrap (D-41, D-35).

## The last group and Bean's answers (29 December, 01:05)

- **Budget pills on Mama's Gifts page (GA8 with GA9):** built on WooCommerce's price filter, with one new setting on `woocommerce/product-filter-chips` (`sgsChipPriceChoices`: words, from, to; empty by default). On a practice page (http://localhost:8196/pills-practice/) every moment and budget pair gives the count Bean asked for, and a gift card went from 15 to 15 to 100 without being saved again.
- **"Show every budget":** built with no new setting. A link in a list's "nothing matches" message whose address is `#clear-price` (or `#clear-filters`, `#clear-<attribute>`) clears that filter and keeps the rest, in place (`includes/product-filter-clear-links.php`); the route writes it from the state the draft's button sets back, with the message's own frame (`lib/draft-shop-empty.mjs`, `lib/skeleton-filter-rail.mjs::emptyWords`). Pressed on the practice page: the moment stays, no reload. A price range no product at all fits hides the moment pills; Mama's two budgets always have products.
- **Bean, 29 December:** "Show a variable under every condition that applies to any of its variations and for gift card it can range from 15 to 100 pounds i think so it should be visible everywhere." Recorded in Spec 48's register. WooCommerce already does the first for the two open-ended choices. A gift card's highest price in `wc_product_meta_lookup` becomes the most a buyer can pay (Mama's: custom £10 to £100); its lowest, shown price and sort order stay.
- **GD5, Eye Care's shop page:** built. `woocommerce/product-collection` holds `sgsMotion.stagger` with the existing panel; the cards came in at 0, 70, 140, 210 and 280ms at three widths.
- **F46** adds `sgsFieldPlaceholderColour` to the checkout, as its approved fix says ("gains a row").
- **At the join:** GG10's line under the saved items is read (`scripts/computed-route/lib/part-look-signed-in.mjs::viewInPage`); GF9 kept `absentIn`; clear Indus's four stale `fieldBackground` entries with `apply --retry`.
- **Not proved on a page:** F5, HA7, GE1, GE11, GF3's CSS, GB9's create-account tick row, GG3's order page, GF9, GA7, GG10, GG5, GA10's long heading, and F46 until a reseed. Nor sorting a product collection by price with the gift card in it (read in code: it keeps its own price).
- **Found, not fixed:** two checks of `probe-cursor-field-reveal.mjs` fail offline because its sample stores no lag; field border and corners are copied from the form as the fill was; Eye Care's draft tiles have a hover border #141414 that nothing writes.

## What the joining of groups 1 and 5 settled (28 December, 22:05)

- **GC3 (the ring when a link lands on the careers form):** the helper had added five form settings. They are out: the ring is the Custom CSS of the box holding the form (`lib/skeleton-form-prefill.mjs::anchorFormBoxes`), played while the form's `arrived` state is on. HA14's `stepNumberInactiveColour` stays the only new block setting.
- **Group 5 not built, still approved:** GA7's drawer pill and header label (intake must first read the signed-in branch) and GA8 (a filterable product collection beside WooCommerce's filter chips). Both go to the `signed` helper with GG5, GG10 and GA10's route half (write the gift page's heading words per filter).
- **Group 1:** the last pass of Apply now closes spaces and looks inside each block (`lib/apply-space.mjs`, `apply-looks.mjs`), re-measures and takes back what did not land. It will write several hundred small rules nobody listed (Mama's 148, Eye Care 79, Indus 205 on the pages tried): compare every page before and after on the reclones. Not proved: GB10 (fields behind an unticked box), GG11 and GG16 (signed-in pages), 2px of F33 on phones and tablets.
- **An agreed difference must now name its part** (`"part"`, `"*"` for the whole block); one with no part covers the block's own box only, and Fill stops on one that matches nothing. Parts are written for D-35, D-37 to D-41, B-1, B-2, B-3 and B-5; B-4 stays without one, so the price slider's label colour still follows the draft.
- Spec 48 FR-48-135's new wording and the catalogue sentences are in `A:/sgs-tmp/m29/tmp-rulings/report.md`.

## The 145 are reworked (28 December)

Bean's words: the fixes "ignore that loads of this 'missing' stuff usually comes from the handoff token/schema files to live in the stylesheet"; "actually look and see what spec 48 and spec 48A say, and also make sure to check the database for these settings that you keep thinking are missing"; "if the clone looks like the test or live site, that doesn't mean that it's what I want"; "look properly for accepted differences, because there are some points that we have marked as accepted differences recently that you have forgotten about"; some points Bean asked to match the draft instead of the finished site, and those stay. Bean's remarks are clues to investigate, never the whole answer.

What went wrong: each fault was compared page against page and given a block setting or Custom CSS. Nobody asked which stage of the route should have carried the value (Spec 48 FR-48-7, FR-48-8, FR-48-41, FR-48-47, FR-48-109; Spec 48A section 3), so a fix could bypass the reader, token or setting that exists.

Steps, in order:
1. **Rulings.** One list of what Bean has accepted or refused since 3 December, from Bean's own messages, the reviewed register, the plans and memory. Bean emptied every site's `divergences.json` on 3 December because the older rulings were made to get the sites finished (`divergences-record-2026-12-03.md` in each site's `build/qa/`), so those do not count; the later ones were mostly never written into the files. Write the ones still in force into `divergences.json`. A finished site looking like the clone is evidence of nothing: the draft decides unless a later ruling says otherwise. The latest ruling on a point wins.
2. **Trace each fault through the route:** handoff file and its reader, fact record, stylesheet (`theme-snapshot.json`), database setting (`setting_placements`), Fill's outcome for that element and property (written, unmapped, settled, Custom CSS), Solve and Apply. The fix goes to the first stage that lost the value.
3. **Regroup** by the stage and rule at fault, drop accepted differences, check with a verifier, propose again.

Found so far (28 December), the roots under the single faults:
- **Site stylesheet.** (a) Title sizes are stated per device in Eye Care's and Mama's tokens; `theme-extractor/declared_tokens.py::fluid_size` turns them into a sliding size (Spec 48 FR-33-1 describes that, Spec 32 section 14.2 rules the opposite on 9 November), and the theme's own size steps then change a named size on phones and tablets (GE4, GG17). (b) A draft's page-wide `<style>` rules are never read: `token_extras.py::selection_pair` takes only tokens named `--selection-...`, so Eye Care's taupe text selection is missing on the clone (**new fault, not in the 145**; Indus names tokens, so its own works), and Mama's checkout example grey (F46) is such a rule too. (c) The "Added to bag" note has a token family; its link and cross heights are fixed at 44px outside it (GB17, GB18).
- **Space inside a block is detected and never written, by design:** `lib/fill-part-css.mjs` refuses "a layout, a margin or a timing" of a block's own parts, and Spec 48 FR-48-135 lists such gaps (318 on the last runs) without writing them. Under it: F2 F8 F33 F49 F58 F62 GB9 GB10 GC7 GF1 GF6 GG16 GD10, and part of F28 and F51.
- **Parts nobody named are never read:** the part readers work from hand-kept lists. Of 320 parts drawn on the three clones, 47 have no entry anywhere (`rh/parts.mjs`). Under it: F27 F37 F45 F52 GB2 GC8 GF2 GF3 GF4 GG11.
- **Settings that exist and do nothing or reach too little:** the review slider's Gap is saved on Mama's clone (22px) and finished shop (20 and 22px) and draws nothing, because the box that carries it is not a column; made one, the space follows it on all four pages tried (F15, Bean was right on 27 December). The Google reviews slider never got the shared arrow kit Bean asked for on 13 December (F32).
- **Set aside only because a finished site does the same, now back in:** Mama's "Baking" step for an order being made (GG7) and the last name asked at sign-up (GB13); the draft decides.
- Next: rulings into each site's `divergences.json`; regroup the record by these roots; verifier; one list to Bean. Working files: `A:/sgs-tmp/m28/rh/`.

**Found on 28 December by reading what the comparison cannot see** (pointers, scrollbars, example words, dragging, pressable things with no match, spoken names, form box attributes; scripts `A:/sgs-tmp/m26/blind.mjs`, `ctl.mjs`, `nm.mjs`, `inp.mjs`, `b4.mjs`; every page at 1440 and 375, controls also at 900). Eleven new faults, ids HA1 to HA11:

- HA1 Eye Care text selection colour (draft taupe, clone browser blue): the selection reader takes tokens only, never a page-wide `::selection` rule.
- HA2 Eye Care reviews scrollbar (draft 8px pale grey, clone 10px black): `lib/fill-scrollbar.mjs` reads `scrollbar-color` only and writes the site token, never the block's own `scrollbarStyle` and `scrollbarColour`.
- HA3 Mama's gift row under 768px cannot be dragged with a mouse: `sgs/container scrollDrag` exists, no step reads a handler that writes `scrollLeft`. (Her review row does drag; only its pointer differs, HA9.)
- HA4 Indus careers: four department cards press as a whole in the draft, only their button on the clone; `sgsBlockLink` exists, `rules.cardAction` accepts only a card drawn as an `<a>`.
- HA5 Two sideways rows on phones show a coloured scrollbar the draft hides (Mama's gift row, Indus timeline): the leftover-styles step writes `scrollbar-width` on the block's outer box while an inner box scrolls, and the timeline's is handed to a part step that never writes it.
- HA6 Indus trade form under 1024px: "Have these ready" opens a list in the draft (58 to 371px) and cannot be opened on the clone: the accordion rule needs two or more units, and the accordion has no "always open from this width".
- HA7 Eye Care contact: the topic dropdown has no spoken name and two link cards are read out as web addresses.
- HA8 Mama's checkout mobile box opens the letter keyboard on phones (`checkout-mobile-field.php`; WooCommerce's extra fields are `type=text`).
- HA9 Pointer shape over Indus value cards and Eye Care's "Keep me signed in".
- HA10 Eye Care's Sign in icon, three footer icons, brand logos and hearts show their name on hover in the draft.
- HA11 Mama's help topic buttons slide off the edge on phones although Bean ruled on 16 and 19 December that they wrap (D-35). The rulings are looked up by `lib/fill-resolve-state.mjs::ledgerView`, which only the step for a block's own box calls; the step for the parts inside a block (`lib/fill-part-look-modes.mjs`) never asks and writes the draft's value back. It is the only ruling written over on the last clones. The fix lets a ruling name its part (D-35, D-38, D-39 and D-40 gain one): without that, D-38 would stop seven correct gaps on the product page.

**Settled:** product cards link as a whole by Bean's ruling (6 October 2026, `block.json::supports.sgs.blockLinkAlways`): no fault. Example words grey: the drafts state none and show the browser's #757575, which reads at 4.43 on Mama's cream and 4.21 on Indus's pale boxes, under the 4.5 minimum; the clone's own muted text colour stays. GG7 and GB13 go back on the list (the draft decides); GD2 comes off (Bean, 11 December). F34 is cured by a setting that exists (`sgs/business-info linkMinHeight`, saved as nothing where the draft has no floor). The rulings missing from the files are written into Eye Care's (B-6 to B-9) and Mama's (D-41, D-42) `divergences.json`; Indus's file holds uncommitted generated changes, so its one ruling waits here: the top strip is drawn as a list on tablets and phones only (Bean, 15 December). Scrollbars elsewhere follow the universal system.

**GE4 moved to its source (28 December):** `declared_tokens.py::fluid_size` turns the draft's per-device title sizes into one sliding size, against Bean's 9 November ruling (Spec 32 section 14.2). The fix keeps the sizes per device in the site file and the theme prints them; tried on ten pages at five widths, Eye Care's product title is cured and none of the other 219 headings changes.

**One list of deliberate departures (Bean, 28 December: "Isn't there also a universal list/register of accepted differences and situations where the pipeline should diverge from the draft too?"):** written as Spec 48 FR-48-137, one row per situation. Left: trace the rows whose home is "this table" to the code that keeps them, and the check inside every writing step (HA11, needs the yes).

**The rebuilt list:** 157 faults (110 a visitor can notice, 47 tiny) in `.claude/causes/2026-12-27-older-differences.json`, in 13 build groups (`A:/sgs-tmp/m28/nf/groups.py`); `scripts/causes.py` has two more homes, the site stylesheet and a pipeline step; nine entries need a new setting. Each new fault was tried in a browser tab. **Next:** two verifiers, `propose`, one list to Bean, and nothing built before Bean's yes.

### What the two checkers and the retrace changed (28 December, evening)

The record holds 153 entries, read by three checkers and proposed. The register of departures is Spec 48 FR-48-137 (31 rows).

**What the third checker changed**, each point checked in the code:

- **GE4:** Spec 32 section 14.2 (Bean, 9 November, `17f2b7115`) replaced the 11 October choice: a range the draft writes is copied as written, sizes given per device stay per device. `fluid_size` and Spec 48 FR-33-1 still make ranges from them (5 in two site files), so the fix stops that. WordPress 7.1.3's `@mobile` styles reach blocks and not heading elements (tried), so the theme prints the sizes.
- **GE10** uses the existing limit `tablet` with wrapping words; no new value. **F15** makes the existing Gap setting act, which lowers the dots under three sliders of Mama's live shop by 6 to 14px.
- **Additions held against the settings tables, `/wp-blocks` and the finished sites again (Bean asked, 28 December).** Two are not needed: F14 uses the library's arrow (Mama's finished shop saves `arrow-left`/`arrow-right` at 22px; the record had called them chevrons) and HA5 uses the block's Custom CSS, as Mama's finished gift row does (10px to 0 on both rows). After Bean's answers of 28 December one is left, HA14 (`stepNumberInactiveColour`), and one more moment in the existing Show to list for GG14.
- **Set aside after Bean's answers (28 December), to become register rows on the yes:** by Bean's words GB13 (last name stays required) and GG7 (Mama's order page follows WooCommerce's statuses: three steps, so GG6 saves "With you" empty); by my recommendation F32 (review arrows: the block is already on the shared arrow kit, which draws one fixed arrow), GB5 and GB6 (help topics), GG13 (Eye Care signs out to its account page, which is also its sign-in page), HA10 (hover labels).
- **Bean asked whether helpers could start building meanwhile.** Answered yes, one helper per group, on Bean's go to the 153; nothing is approved until then.
- **HA11:** `lib/ledger.mjs::match` reads neither block nor part, so both are added there; D-41 also needs its property (`flex-wrap`). **HA13:** the memory is keyed on the block's values before the write, its drawing code and the site stylesheet. **HA6** leaves out a panel another block draws (the blog contents list).

- **Font ranges (Bean, 28 December: "we also agreed on allowing ranges in the stylesheet too I'm pretty sure"): right.** WordPress's own fluid sizing is off (3 November); ranges the draft writes stay (9 November). Only a range our tool made up that misses the sizes the draft states in between is a fault (Eye Care titles 39 to 47px where the draft holds 48). GE4's fix is above.
- **Causes and fixes corrected:** HA1 commit `850fea4d1`, read `::selection` in `declared_tokens.py::apply`, which already reads page rules for the focus look; HA4 extend `skeleton-rules.mjs::opensFormByRow` (`3505f8b93`); HA5 give `sgs/container` and `sgs/timeline` the shared `scrollbarStyle` choice (Spec 02 FR-2-35); HA6 needs no new setting (one-item accordion hidden on computers, a still panel hidden on phones and tablets, as finished Indus does); HA9 add `cursor` to `fill-read.mjs::PROPS`; HA10 commit `3431a98e6`; HA11 only Fill lacks `part`, `lib/apply-ledger.mjs::placeHit` reads it; F15 the space goes on the dots row alone (tried: 4 to 20px); F28 a `mobileLayout: row` state in `setting-record/fixtures.json`; F34 writes `0px`; F46 a row beside `sgsCouponPlaceholderColour` in `commerce-look/selectors.json`.
- **The shared space step** extends the space helpers that exist, keeps Spec 48 FR-48-101 (a gap stays a gap) and changes FR-48-135 openly. **The unread-parts step** extends `part-live-selectors.json`, `fill-part-css.mjs`, `part-look-layout-gaps.mjs::readHolders` and `fill-part-pairing.mjs`.
- **Rulings the list had wrong:** Mama's shop filter buttons wrap (Bean, 16 December), so they leave F7 and join HA11 (`sgsChipWrap` written nowrap; wrapped by trial: 351px in 351, 230px high). F8 and F13 lose the home builder. F14 prints the draft's typed arrow. GE10 keeps "scroll when it does not fit" and lets the still row's words wrap (tried: still at 1024, four 236px columns, 40px high, as the draft). GF3 stays: the draft's grey is copied and its low contrast told to Bean.
- **Three wrongly set aside, now faults:** (1) Eye Care's flat colour tiles (Bean, EC-111: "Flat colour swatches point is legit"): the draft shades each from its colour to #EFEAE2; tried with the block's Custom CSS on the variable the tile already carries, exact. (2) Indus trade form step numbers 2 to 5, #68727C for #8793A0: a block default, no setting paints a waiting number's colour. (3) **Indus form boxes and contact labels, right on 1 December and wrong now:** boxes #F2F5F7 for #F7F9FA (contact, trade) and white for #FBFCFD (careers, catalogue); contact labels #68727C for #6B7784. "The grey is Bean's ruling" has no source. Apply does save the draft's colours, reads the page again, finds some fields unchanged and takes the whole write back (`apply/no-effect.json`; the "no effect" lines in the runs' apply logs). **Traced:** the boxes are 1.25 and 1.56 colour steps off, inside the palette rule (R-47-7), so no fault. The label is one (HA13): a wrong value of its own on each box (`9b1ab1429`, cured by `6417e0ba9`) hid the right one in the run of 26 December, the right one was remembered as having no effect, and the memory is only dropped when motion code changes. Before the next reclones, `apply/no-effect.json` in the run copies holds these entries.

## Who builds what (28 December)

Bean asked for the best grouping, for overlapping fixes to be combined, and that helpers never share a file. The earlier 13 groups were sorted by what a visitor sees and would have shared 21 files. These 9 are sorted by the code each fix changes, 122 separate jobs in all; `python A:/sgs-tmp/m28/nf/own.py` checks that every fault has one group and that no file its record names is changed by two groups at the same time. 26 faults name no file in their record and were placed by reading their fix. Groups 1 to 8 run side by side; group 9 starts from the joined result of the eight.

| Group | What it covers | Faults |
|---|---|---|
| 1 | Rulings asked first; the shared space step; the shared unread-parts step | HA11 HA13 F2 F8 F33 F49 F51 F58 F62 GB10 GC7 GD10 GF1 GF6 GG16 F25 F27 F37 F45 F52 GB2 GC8 GF4 GG11 |
| 2 | Reading the draft, and styles no setting holds | F1 F3 F11 F12 F17 F18 F22 F28 F50 F53 F56 F61 GE8 GF7 HA2 HA3 HA5 HA9 |
| 3 | Columns, widths and which size wins | F7 GE2 GE3 GE5 GE6 GE14 GE16 GH1 F4 F30 F13 GD9 |
| 4 | Movement | F42 F48 F63 GC1 GC2 GC6 GC11 GD3 GD5 GE10 GF8 GF10 GH2 |
| 5 | Which block each draft part becomes | F23 F31 F59 GA2 GA3 GA7 GA8 GA9 GB1 GC3 GD1 GD4 GD6 GD7 GD8 GE13 GE17 GF2 GF5 HA4 HA6 |
| 6 | Shop, picture and slider blocks | F10 F14 F15 F16 F19 F24 F29 F34 F35 F39 F41 F54 F55 F57 F64 GA5 GB8 GB15 GE9 GE12 GF3 GF9 HA8 |
| 7 | Forms, question lists and account blocks | GA1 GA10 GB3 GB4 GB19 GG2 GG4 GG6 GG8 GG9 GG12 GG14 GH3 HA7 HA14 |
| 8 | The site stylesheet, pop-up messages and the checking tools | F47 GB17 GB18 GC9 GE4 GG17 GH4 HA1 |
| 9 | The look of parts, built on group 1 | F5 F36 F40 F46 GB9 GB11 GB12 GB14 GB16 GC4 GE1 GE7 GE11 GF11 GG1 GG3 GG5 GG10 HA12 |

**Built as one change each:** F2 F8 F33 F49 F58 F62 GB10 GC7 GD10 GF1 GF6 GG16; F25 F27 F37 F45 F52 GB2 GC8 GF4 GG11; F7 GE3; GE1 GE7; GE5 GE6; F63 GC1; F42 GF10; GA1 GG12; F22 F53; F14 F16; GE4 GG17; F1 F3; F12 F18 F28. The recorded causes and fixes are unchanged: these already state the same rule or share one function.

**Where each group works:** 1 `rulings`, 2 `reading`, 3 `widths`, 4 `movement`, 5 `building`, 6 `blocks`, 7 `forms`, 8 `sheet`, 9 `looks`: checkout `A:/sgs-tmp/m29/<name>` from `c35b8fc32`, own database `A:/sgs-tmp/m29/<name>.db`, brief `A:/sgs-tmp/m29/BRIEF.md` with `briefs/<name>.json`, report in `A:/sgs-tmp/m29/tmp-<name>/report.md`.

**Order and clashes:**

- In group 1, HA11 (ask the rulings first) comes before the two shared steps.
- The shared space step runs last, on the page as the other fixes left it, so F1, F3, F15, F50 and GB11 are never added twice.
- The unread-parts step takes only spacing from a borrowed element (GF11), and leaves item-to-item colour differences to HA12.
- GE2 and GE4 keep one rule: a size range exists only where the draft writes one.
- GB3 changes the shared shadow printer (group 7); group 6 adds the one stylesheet line for the shop's floating Filter button in the theme's `woocommerce.css`.
- GG17 has two halves: group 8 does the theme side, group 2 does `lib/fill-residual-css.mjs::tokenised`.

**Shared helpers (Bean's question, 28 December):** the 58 fixes in the groups that touch blocks and styles were read against the shared code. Four now extend it instead of patching one block: GB3 (the shadow printer gives every shadow to the focus ring), GB19 (the forms block's error code moves to `src/shared` and the lens steps use it), GG12 (`addViaProxy`), GE1 (the shared unit list). GB3's old fix named five controls; measuring found 23 of 183 controls losing their shadow, Send buttons included. Every brief says: extend the shared helper that does the job, and report a second copy of one instead of writing it.

**How sharing is stopped:** each helper has its own worktree and a written list of its files. Before a join, `python A:/sgs-tmp/m28/nf/joincheck.py <group>=<worktree> ...` refuses a file another group owns, a file two helpers changed, and any file only the main session changes (framework database, setting records, fixtures, generated data, `gates.json`, catalogues, `divergences.json`, specs, plans). `data/part-layouts.json`, `part-live-selectors.json` and `part-locators.json` belong to groups 1 and 9. A helper that needs a file outside its list reports it and the main session makes that edit. Joined one at a time, tests between: 1, 2, 3, 5, 4, 6, 7, 8, then 9.

### What the checks of the groups found (28 December, 20:50)

Join order, tests between: 1, 2, 3, 5, 4, 6, 7, 8, then 9. Per group, commits and evidence: `A:/sgs-tmp/m29/tmp-<name>/report.md`; my notes: `A:/sgs-tmp/m29/checked.md`; one group's tests: `bash A:/sgs-tmp/m29/tg.sh <name> route|php|parity|gates`.

- **8 `sheet`, accepted.** Its own tests pass; the address tests' 5 failures are on `main` too. After the join: Spec 32 sentences (its report), a trial Fill for Indus and Mama's (GH4).
- **3 `widths`, accepted.** PHP and Jest pass. Two route tests assert what F13 changed on purpose (`fill-normal-line-height-string-setting`: `normal` is now held by the line height unit) and its edits left stale mutation entries: re-aim both after the join. F4 acts only once `fixtures.json` gives `sgs/product-card` a `with-options` paint state (`unsure`, harness product type `variable`), then a reseed and calibration: main session.
- **7 `forms`, accepted.** After the join, main session: the `sgsShopHeadingFilters` row in `shop-settings/settings.json` (GA10: `taxonomy-words`, "Words shown") and the catalogue lines. It overlaps groups 3 and 6 in `fill.mjs` and `helpers-button-style.php` on different lines.
- **6 `blocks`, accepted: 21 of 23.** GF3 and GF9 were handed back as a wider change; they are not, the approved rule already asks for the read. They go to group 9.
- **Added to group 9:** GF3; GF9 (needs a reseed); the second half of HA7 (Eye Care's contact topic list has no spoken name: save the field's label and hide it for sight only with that field's Custom CSS; one place, so no new setting).
- **Look before each deploy:** the `xx-large` text size on tablets and phones (Mama's saves 24px and Eye Care 28px, the theme drew 30 and 27; no published page on Mama's names it); Eye Care's contact email at 768 lines up with its heading but crosses its card by about 3px (set its tablet text 1px smaller there); Mama's review dots 6 to 14px lower; Mama's Processing badge turns yellow.
- **Measure on the reclone:** F15 (likely 4px short), GG8, GG14, GA10, the forms' error lines, the shadow kept on focus.
- **4 `movement`, accepted.** All its tests pass. GC11's cause was described wrongly in the record, the fix is the approved one. GE10: only the width limit was needed, the draft keeps those labels on one line. Finished Indus: 14 brand cards' white wash fades from 50% to 30%, answer tiles on contact and apply rise.
- **For Bean's next list (GD5, the shop page only):** cards arriving one after another needs the motion panel on WooCommerce's product list. The record called `sgsMotion.stagger` there existing: the server reads it (`class-sgs-motion-loop-delays.php`), but the block registers no such setting and has no control. The home page's cards are built. Recommended: switch the existing panel's one-after-another control on for that block.
- **2 `reading`, accepted: 16 of 18 and GG17's route half.** The other two were one edit each in files of mine and are made: F28 (`fixtures.json`, tabs `phone-row`), F61 (`parity/lib/paint.mjs::layoutElement`). Look at on the reclone: Indus blog cards' capitals, every thin bar on Eye Care (8px), pointers (need calibration).
- **Also made after the join:** F4's `with-options` state, GA10's settings row. Still mine: trial Fill for GH4; GA10's route half once group 5 is in; Spec 32, 38A and 48 sentences; `probe-cursor-field-reveal.mjs`; register rows; F48's ring shadow and word glow (group 9).
- **Tooling gap, for a later list:** `lib/fill-read-cache.mjs` keys a stored reading on the code on disk, not the code loaded, so editing reading code during a Fill stores an old result under the new key.

## Is anything else left? (27 December, night)

- **Bean's words:** "Yes, build the list and leave those three as agreed but only if you are sure that these are all the remaining differences/gaps left. I don't want more dropped on me randomly again just like I have like a dozen times already. Also, make sure to follow the process and design universal but surgical (so they don't end up ruining other things getting cloned either) fixes for them and also to group the fixes and assign them to subagents with you as the main."
- **The three agreed** (F6 Eye Care's Google review card 2px shorter, F20 tick boxes 2px off, F44 the pale ring round Mama's colour dots) go into each site's `divergences.json` and out of the faults: 55 to build.
- **What the comparison had read:** main pages at rest at 1440, 768 and 375, and the trade form's steps. **What it had not:** menus and mega menus open, basket panels (empty and filled), lens steps, size guide, sent and error views, order confirmation, empty basket, questions and tabs opened, filters, blog posts, hover on Eye Care and Indus, movement. `A:/sgs-tmp/m28/st/open.mjs` opens each state on both sides (`full.sh <site>`, `sort.py <site> f-<site>` leaves out what a page at rest already shows).
- **The answer is no: more is left.** 80 states at three widths were read (27 December, 20:05 to 20:20; results `A:/sgs-tmp/m28/st/f-{mm,ec,in}`, pictures `st/px`, taken with `look.mjs`, `hp.mjs` for hover). So nothing is approved or built yet; the new faults join the 55 in one list.
- **New, seen in pictures so far (Mama's):** the filled basket panel has no "Add a Taster Trio" offer (`site-build-cart-content.mjs` reads the offer for the basket page only; `sgs/cart` has `upsell*` settings); the product page's gift note box is unstyled (square, grey 1px border, 16px words); on the contact form "Baby shower or event" stacks its two extra boxes, and one label sits inside its box; Help with no answers lacks "Ask Zainab", says other words and has 16px corners for 22px, and its search box lacks the draft's shadow while typing. **To check:** the order confirmation showing no order, checkout's "create an account" part, the forgotten-password page's heading, the empty basket card 10px narrower a side.
- **More found (from 20:20, each still to be traced by the thirteen questions):** Mama's gift finder filters nothing on the clone (draft: heading, count and cards follow the picks; the finished shop filters the cards by `?tags=` and leaves heading and count); Mama's checkout with "Create an account" ticked (name and password belong inside the dashed box, side by side, with the hint) and with a gift (stray 1px frame, fields 2px narrower); ticked boxes have a dark frame; create-account tick row 9px left, forgotten-password card 13px short; empty basket card 10px narrower a side; Indus trade errors turn the question labels red and sit 4 to 6px close; Indus contact spacing after errors 2 to 10px short, picked topic tile has a 3px border for 2px (2px taller); Eye Care lens steps on phones lose the product and total strip (0px high: `overflow: auto` in the summary's own Custom CSS, taken from the draft's desktop panel); Eye Care chosen-filter chips pale for dark, 13px low and close to the filters; size guide 720px wide for 704 on tablets; contact sent line 8px left, 6 to 14px high; colour squares flat for a fade; mega menu line colour one shade off.
- **Matched by picture (from 20:20):** Indus phone menu and its opened sections, scrolled headers on all three, Mama's sticky phone bar, sent and forgotten-password views, lens upload, Eye Care "check your email" and "nothing matches" views, Indus testimonials 2 to 4.
- **Every control pressed on both sides (`A:/sgs-tmp/m28/st/psweep.mjs <pages>`, `pd.mjs` for one control):** 28 pages; the only control that looks right and does nothing is Mama's gift finder (picks are a plain `sgs/option-picker`; the finished shop uses WooCommerce's own chip filters on the product tags inside a product collection). Pressing "Apply for this role" on Indus careers lands the clone 50px too low, so the form card's top sits under the header; the filled form's boxes are white for off-white and its CV box grey for pale blue.
- **Movement read on every page of all three (`A:/sgs-tmp/m28/st/rev.mjs`, `anim.mjs`):** Mama's matches. **Indus:** every band except home's fades up as a whole on top of its parts (`lib/fill-reveal-marks.mjs` trusts a `data-reveal` mark the Indus draft's script never reads); timeline chapters (About, Our story) and the fields of its forms (contact, careers, catalogue, apply) rise one after another where the draft's stay still; the three rows of careers roles do not rise where the draft's do. **Eye Care:** the shape cards and "What people say" have no entrance; product cards rise 18px over 500ms all together where the draft's rise 26px over 460ms, each 70ms after the last (its record J-02 states the stagger).
- **Links read on 34 pages (`links.mjs`, `dest.mjs`):** every address answers and goes where the draft sends it. For the handover list only: Eye Care's Privacy and Terms, its WhatsApp number (short in the draft too), Indus's LinkedIn (the draft gives none).
- **Hover on headers, mega menus, drawers and basket panels read by picture (`hh.mjs`, `hhs.py`, `mh.mjs`):** all match.
- **New, a real fault for shoppers:** on Mama's clone adding a product opens two basket panels, one over the other, so it must be closed twice: the header holds one basket block per device row and `src/blocks/cart/view.js::init` opens every one that opted in, shown or not. Eye Care, the finished shops and the live shop hold one block, so they open one.
- **Also new:** careers "Apply for this role" lands 50px too low; the picked topic tile's border 3px for 2px; Eye Care's lens steps on phones lost the strip with the product and total (the clone's own Custom CSS gives the desktop panel's `overflow: auto` to phones).
- **A shopper's path walked on both shops (`A:/sgs-tmp/m28/st/jour.mjs`: add, plus, minus, remove, wrong code, collect):** same behaviour except the two panels above. Eye Care's "Added to bag" note is 72px tall for 50 and 57px wider: its link and × are held at 44px (Bean, 15 December: draft sizes overrule 44px), its tick is a circled tick inside the circle for a plain one; the × itself is not in the draft (keep it: a note that closes by itself needs a way to dismiss it).
- **Signed-in header, menu and checkout read (`si2.mjs`, `si3.mjs`):** neither shop's checkout says "Signed in as …", and Mama's phone menu keeps Sign in and Create account where the draft greets the customer. Accordions open and close as the draft's, except that choosing a topic on Mama's help page leaves the first answer open. Indus's card hovers match. For removal when no longer needed: customer `zz-practice` and one marked test order on each scratch shop (`A:/sgs-tmp/m28/st/rm.php` for the orders).
- **Being traced (27 December, evening):** four helpers, brief `A:/sgs-tmp/m28/nf/BRIEF.md`, each writing `A:/sgs-tmp/m28/nf/<A|B|C|D>.json` in the cause record's form. The three agreed differences are in the two sites' `divergences.json` (B-5, D-38 to D-40); they still have to leave the record's faults.
- **Widths nobody had compared:** every page read at 1024 and 430 (`A:/sgs-tmp/m28/vw-*`, sorted by `st/wsort.py`), and at 1280, 1180 and 820 (`vx-*`). At 430 Mama's sign-in form is 55px narrower and little else differs. At 1024 many layouts differ (Mama's basket and checkout columns, Eye Care's product grid and buy box, Indus's timeline years 144px for 102px): to be judged against the accepted rule that a draft's switching width within 5% of ours snaps to it (Spec 48 FR-48-50).
- **In-between widths, now read at 430, 820, 1024, 1180 and 1280 on every page.** Likely shared cause: a size the draft states as a proportion or as a share of the screen is saved as the pixel figure read at 1440, while the same kind of statement is kept elsewhere (Mama's sign-in columns `1.2fr 1fr`, Indus headings' `clamp()`). Seen on: Mama's basket and checkout summary column (fixed 480 and 477 where the draft's shrinks to 424 and 361), Indus's timeline years and chapter titles (144 for 118 at 1180), Eye Care's home title (63 for 56 at 1280). Also: Eye Care's home product row 4 across for 3 at 1180, its shop 2 columns for 3 at 1024, its product title 45 for 48 at 1280, its contact and checkout forms at 820; Mama's sign-in icon column and form width. Being traced by helper E (`A:/sgs-tmp/m28/nf/E.json`).
- **Signed-in account pages, read at 1440 and 375 on both shops** (Bean, 27 December: "Account pages are not parked. We literally achieved perfect clones on them."; only FR-48-121, their Custom CSS into settings, is). They still match, apart from two views never opened before: Eye Care's wishlist with a frame saved, and the step names of an order's reached steps (grey for near-black). Helper G traces both and reads the rest: 768, hover, form errors, movement, the reset-password form (`A:/sgs-tmp/m28/nf/G.json`). Helper F traces what is left of the approved 77.
- **Bean, 27 December, on starting early:** "No, I want to wait so we have all of the items along with their true deepest root causes and universal and surgical solutions and then have every item/task made into a group per subagent." So: one complete checked list with the group of each fault, one yes, then one helper per group.
- **Safari's and Firefox's engines, being read** (`A:/sgs-tmp/m28/st/wk.sh`, results `vwebkit-{mm,ec,in}`; `wksort.py` keeps only what Chrome does not show). The Windows test build of Safari's engine cannot open AVIF pictures, so a clone picture of size 0 there is a false reading; pictures are converted on the way in. Indus home: nothing new.
- **Mama's clone breaks in Safari's and Firefox's engines, never deploy it so:** every page grows to over 200,000px wide, at desktop and phone width (Firefox: 4.9 million on the home page, then it closes). The clone saves "fit to content" (`sgsChildSizing` `fit`) on the footer's scrolling strip, in every Fill kept since 22 December; WebKit then lets the strip widen its grid column, and the marquee script adds copies to fill it without end. Without that one setting the page is right (tried in a tab). The live shop, the finished sites and the 1 December clone do not save it and are fine. Before any deploy, open the target's pages in WebKit (`A:/sgs-tmp/m28/st/wkw.mjs <addresses>` prints each page's width). Helper H writes the full record (`nf/H.json`), with the other Safari and Firefox rows.
- **Who traces what** (all write `A:/sgs-tmp/m28/nf/<letter>.json`, brief `BRIEF.md` there): A Mama's basket, gift, account notes; B Mama's forms, help, toast; C Indus; D Eye Care; E in-between widths; F leftovers of the 77; G signed-in account pages. Checked and accepted so far, in `nf/ok/`: A (8), B (17), C (9), D (10), F (11); G is in with 14 on the signed-in account pages and checked, plus four more the main session found by line position and sent back to it (`A:/sgs-tmp/m28/st/acgap.mjs`: the page comparison pairs parts by their words, so distances round an order number or a date were never read), H is in and accepted (4: Mama's footer strip that never stops growing in Safari and Firefox, twice over, Indus's "Reply by", three wrapped lines), E is in and accepted (16: every row at 360, 430, 820, 1024, 1180, 1280 and 1920 has its cause or its reason; two more were the tab gap F28 and the wrapped lines GH4 again). Largest: Eye Care's home stays 1336px wide on screens past 1440 (GE16), columns rewritten as shares (GE6, seen since `fc0d7f3f4`, 8 December). G is in and accepted (16). With the duplicates merged (GG15 into GB9, GG18 into F13, GG19 into F41, GE15 into GH4, GE18 into F28) the joined record holds 146 faults: 55 older and 91 new. Helper S redoes the homes of 40 of them (`nf/S.json`); `nf/homes.py` holds the rest. Three verifiers check the 74 new ones S does not touch (`nf/VBRIEF.md`). `python A:/sgs-tmp/m28/rt/fixrec.py` rebuilds the record from all of it. Calls to pass on: `nf/calls.md`.
- **Where each fix's value lives is being redone** (Bean, 27 December: "Why are you adding settings that already exist??? The settings mostly if not all already exist. The tile rise is literally just a motion panel setting"). Of the fixes written so far 24 add a setting for a look and about 9 for a behaviour. Each is tried again in the order of `A:/sgs-tmp/m28/nf/SETTINGS.md` (existing setting, motion panel, Custom CSS, new last), and `causes.py check` refuses a record without `fix.home`.
- **Checked by three independent verifiers (27 December, 23:20):** 74 of the new faults, 41 confirmed, 33 corrected in the commit, the cause or the fix, none thrown out; the corrections that change a fix were tried on the clones and are in the record (`A:/sgs-tmp/m28/nf/ver.py`, run by `rt/fix4.py`). Changed fixes: a client's own text size never grows on a smaller screen (theme size steps); Indus "Reply by" keeps its fieldset, which becomes `display: contents` (right in all three engines); sign-in panels as 100% or half the row less the gap; a budget pick uses the shop's own price filter; the draft's own column rule is never rewritten as counts.
- **Account pages** (Bean, 27 and 28 December). The finished sites are looked at before any fix is proposed. GG7 (an order being made lights "Baking") and GB13 (last name asked for) are back on the list: the draft decides. To build, all in group 10: an address field for where people land after signing out (Eye Care's draft goes home), a second one naming the "Password updated" page, which is cloned as an ordinary page of ordinary blocks, and the account block's errors-under-the-box switches starting on for every site, as the forms block's do. The first-name error's place on phones is Custom CSS.
- **Build groups (every fault in exactly one, `A:/sgs-tmp/m28/nf/groups.py`):** 1 text sizes; 2 columns and widths; 3 moving strips and review sliders; 4 entrances and pointer movement; 5 forms: spacing and look; 6 forms: errors, picks, after sending, and help search; 7 product page and cards; 8 basket, checkout and added-to-basket note; 9 shop filters and gift finder; 10 signing in and creating an account; 11 orders and wishlist; 12 pictures, backgrounds, lines and lens steps.
- **Next, in order:** (1) wait for Bean's yes to the list; (2) `approve --quote`, `open`, then one helper per group in its own worktree, the main session checking and joining; (3) reclones. Account rulings (Bean, 28 December): a site chooses where people land after signing out; Password updated is cloned as an ordinary page; errors always show under the box, on every site. 
- **The 77 measured on the clones** (`A:/sgs-tmp/m28/after/results.json`): 62 cured, 9 part, 3 not cured (F44, F63, F74), F31 and F52 not on these clones, F8's angle unread. Its "new" button words, prices and lens intro width are Bean's rulings, not faults.
- **Hover:** clear on all three sites. Eye Care's colour tiles on frames with no photo fade to cream in the draft and are flat on the clone: left, the draft calls them stand-ins.
- **No fault:** the lens steps' heights (Bean chose fit to screen); subscribe and save (after launch); a ring round a menu's close button opened by script.
- **Build:** groups by shared code, one `cloning-builder` helper each in its own worktree; each fix is checked, joined and tested by the main session.

## The list of 60 is withdrawn (27 December, evening)

Bean: "several of the registers were built solely by me reviewing and comparing the clones to the drafts and reviewed and marked solved after seeing the clone directly after the fixes were done so I'm not going to accept this". The checks since show Bean is right. "Older" and "never right" in `.claude/causes/2026-12-27-older-differences.json` rest on clones of 24 to 27 December only, all newer than the ones Bean reviewed.

- **Checkpoints.** Bean, 27 December: "Is December 1st our only checkpoint we can check on before the 24th? We did so much work between then and the 24th!" and "couldn't you at least check the commits". It is not: a side note to Bean also pointed out that approvals of 15 and 20 December came after the 1 December clones, so "different on 1 December" alone proves nothing. Every item is checked at all of these: the 1 December clones (http://localhost:8131 Mama's, 8133 Eye Care, 8132 Indus, read only); the measured page comparisons of 18 to 22 December (`round-N/report.json` under `build/qa/solve/<surface>/` in `A:/sgs-tmp/wt-mm2`, `wt-ec-base`, `wt-in3`) and of 24 to 27 December (`run-mm`, `run-ec`, `run-in`); the saved builds of the same dates; the commits.
- **Tools** (`A:/sgs-tmp/m28/rt/`): `r2.mjs` measures a probe file on the old and new clones, `tr.py` follows a part through the dated comparisons, `tl.py` follows a setting or Custom CSS line through the saved builds, `g.py` searches the commit notes.
- **Bean's verdicts:** `git show ce3aca6d1~1:.claude/reports/2026-12-01-clone-faults/reviewed.json` (638 items; `note`, `r4.note` and `by` hold the rulings).
- **The 58, by history** (values and commits in the record, `since`), after Bean's corrections of 27 December, evening: 18 were right and a later change of ours broke them (F3, F4, F10, F12, F15, F18, F19, F23, F24, F30, F31, F45, F47, F53, F54, F55, F56, F63); F42 (Mama's tape) was nearer the draft on 1 December and our change of 9 December turned it further; 8 came wrong in parts we built from 12 to 27 December (F1, F11, F27, F33, F46, F48, F51, F59); 15 came with a part that was missing on 1 December; 16 differ on every kept clone.
- **Bean's corrections, 27 December, evening, each measured:** F63 was invisible on 1 December (the marker was there, the ring and fill came on 12 and 13 December: judge an effect by a picture, never by its marker); F57's per-device drawings work in the background panel and on the finished site, the tool saves only the desktop one; F48 does reveal the hidden photo, only the fade and the glow behind the words are missing; the sort box's choices have the same words on both sides, so its 20px is the browser's arrow; no fluid size is involved (`fluid: false` on all three, 10.8px at 800 to 1800 wide); F14 is Indus's IN-079 again (cured there for drawn arrows, Mama's are typed); F38, the price slider, is Bean's accepted difference (B-4).
- **Commits pinned since:** F24 and F10 `595fe5094` (8 December, reviews became review cards); F4 `19a49d200` (25 December 16:58, the tool's sample product card went from 1 part to 18; switching off `ownRun` of `3682927cc` did not bring the value back); F30 `3603aaa88`, shown by the builds of 19 and 22 December. F23 `7396f8d7e` (right on 18 and 22 December, narrow since the 24th); F18 `881a7e78f` (the 06:28 build of 25 December holds the line once, the 00:51 build of the 26th twice). F17 was never right in any kept run: `4e423849b` was built for cards like it and passes it by.
- **Not a fault:** F26. Bean, 15 December: "Google wordmark is required for the main bit so that's correct." Recorded as B-3 in Eye Care's `divergences.json`, and in the record's `notFaults`.
- **What matched before and no longer does:** `visitor-compare.mjs` now refuses to run without the last clone's folder (`--was`) and lists what matched before and no longer does; tried on 1 December against today it lists 10 of the 11 faults that were right that day (it reads pages at rest, so movement and hover stay by hand). The next clones compare against `A:/sgs-tmp/m28/vc-{mm,ec,in}-g1`.
- **"No setting" claims:** all rechecked with `what-paints.py`. For F15, `dotButtonSize` moves the space only as a side effect; none sets it by itself.
- **Made impossible to skip:** `scripts/causes.py` refuses a fault without `since.verdict` (Bean's own words, or where they were looked up) and `since.kept` (values on two dates at least), refuses "older" for a part that was right once, and refuses a blamed commit dated outside the last right and first wrong dates. Records Bean has approved keep passing.
- **Bean's view of the process:** git history holds the story, and only intended differences from a draft need a permanent mark (each site's `divergences.json`). So no list of approvals is kept.

## Older differences for one list (27 December)

**Bean, 27 December, about 09:45:** "Ok, investigate fully and make sure you follow the steps of the method carefully" (after asking why older differences were still appearing). It orders the investigation, not the building: the list still waits for a yes.

**Why the list of 77 was not whole:** the comparison printed at most 40 lines a page, ignored gaps of 3px or less, read words only, and only a form's first step. Promised to Bean before the second round is reported:
- `scripts/parity/visitor-compare.mjs` (rules in `scripts/parity/lib/visitor-read.mjs`, `scripts/parity/lib/visitor-diff.mjs`, `scripts/parity/lib/visitor-steps.mjs`) saves every difference past 0.75px: words, fields, pictures, icons, boxes, decorative marks, sliding rows, cut edges, later form steps. One JSON per page, width and step. Built.
- `scripts/causes.py` refuses a list until every saved difference is answered by a `rows` pattern in `found` (`compared` names the folders). Built.
- Next: read all three sites on the `g1` clones, give every row its place, trace each new one by the thirteen questions, then `propose` and one short message to Bean. On Indus's trade form the draft needs a chip picked before Continue moves on.

**Corrections to the eleven, from the second verifier and the retrace:** the square tick (F9) was already approved in the 77 as part of F27 and is unfinished: build it without asking (`successIconBorderRadius` on `sgs/form`). F4 (Eye Care price line): the measured sample card is a simple product, whose price has no line height of its own; the shop's cards are products with options, whose price rule sets line height 1. A sample drawn as a product with options reads it. It was right until 25 December 07:21 and wrong from 26 December 02:32, when every line height on the card began to count as "already shown". F5's fix belongs in `lib/part-derive.mjs::deriveSlotTargets` (`item-text`); F7 must stop `lib/fill-strip-card.mjs::stripCardWrites` writing 0 for the row's side space and hold two sizes; F11's fix is one rule, "read in the target's own state", in three places of `lib/fill-read.mjs`.


**Findings of 27 December, 12:35 to 13:15 (for the list; the row patterns are `p-ec.py` and `p-mm.py` in `A:/sgs-tmp/m28`, read by `left.py`).**

- Eye Care is placed in full: 3,848 of 3,848 saved differences. Planned ids beyond the record's F25: F26 the Google mark, F27 size buttons' second line, F28 the tabs' 2px gap, F29 "Which size am I?", F30 a setting whose rule names the place loses a tie to one that names none (hero focus point, header badge), F31 the hero photo's scroll slide (ours, `a15e928d9`), F32 the review arrows' drawing, F33 "Create an account" row, F34 contact phone line, F35 a photo frame colour saved without a width, F36 the sign-in help row on phones (24px high for 19, 14px under the tick for 12), F37 the Polarised switch when off (#E6E1DA for #C9C2B8, knob 20px for 18, row 1px taller), F38 the price bar (12px in from the left for 2px, ring round the handle), F39 the ticked list closes 1px early (the line under its last row is drawn outside the list).
- F13 (natural line height) is proved in a browser tab over seven of Mama's pages: leaving the line height to the font removed 482 saved differences and made none worse. The first try, matching by words alone, made 435 worse, because the same words stand elsewhere with a set line height: the fix must follow the element, never the words.
- Mama's home is read without its custom "Build your box" section (`vis-open-mmz.mjs`), by Bean's ruling. Its checkout matches by eye; one new 2px difference, the count badge on the order photo (F40).
- Mama's is placed in full: 3,600 of 3,600. Further ids: F41 a start-aligned icon sits in the middle of its wider cell (`.sgs-icon` centres; ticks 2px right on home and sign-in), F42 a turn joined to a move is refused whole (the tape strip on the gifts photo), F44 the pale ring fixed inside option dots, F45 a circled trust bar icon is always 45% of its circle (18px for 20px), F46 the checkout's example email is carried without its colour. The Classic oat dot (first F43) is no fault: #D39B5A is the shop's own saved colour, which also tints the custom cookie, and the draft uses two colours for one flavour. F34 covers a contact link of two lines as well.
- The record `.claude/causes/2026-12-27-older-differences.json` matches every saved difference of the three sites to a cause. Edit it directly (indent 1, `ensure_ascii=False`); never rerun `mk-in.py`, `fix8.py`, `mkold6.py`, `fix7.py` or `ver-apply.py`.
- The checkers' main changes (27 December): F60 (required star, 0.7px) is no fault, inside the tolerance of `requiredMarkGap`; F64 is new (the baby shower card's logo on Mama's home: `media/style.css` sets `display: block` over the shared grid, so the saved padding does nothing; my fix `4e423849b` never acted); F18 misses because the picture has two class names (trial `ha2.trial.mjs` cures it); F19 is the tile setting reaching pills; F23 is the existing Menu arrow setting never read; F34 becomes an overlay press area. Trials: `gl7.mjs`, `ver1.mjs`, `ver2.mjs` in `A:/sgs-tmp/m28`.
- The 77 still need their `after` before `close`: no row of the `g1` comparison belongs to one of them except the leftovers above.
- Corrected causes: F20, the reader already carries a tick row's own space (`lib/fill-part-look.mjs::cssLooksOf`, `--sgs-checkbox-gap`, right in the basket) but the gift row in a buy box and the sign-in row are not named parts; F28, the tabs block has no setting for the space between tabs; F36, the paragraph round the help link is given the row's 16px, which no word uses.
- Cures tried in a browser tab on the clones: F27 11px and no spacing; F28 187.3 to 189.3px; F34 40.3 to 46.8px (draft 46.8); F35 #E6E1DA with nothing but the border colour; F37 42px, 18px knob, #C9C2B8; F40 891.4 to 889.4px and 2px lower; F41 824.2 to 822.2px; F44 no ring; F45 20px. Later tries: F14 typed arrows fit the buttons, F16 6px up, F18 names 2px up, F26, F32, F33 2px, F38 12 to 2px with the press area reaching past the ends, F39 1px, F42 84.4 by 25.5px as the draft, F46 the draft's brown.

**Two faults on Eye Care's home hero photo (27 December, 12:15; for the list).**
- **Focus point (older, refused in every kept run since 24 December):** the draft holds the photo at 78% 45% (62% 12% on phones), the clone at the middle, so it sits 26px high at 1440 and 37px low at 375. `lib/resolve.mjs::resolve` calls it `ambiguous: splitFocal, backgroundFocal`: the record's rule for `splitFocal` is a bare `.sgs-media-el`, which matches every picture of the hero, while `backgroundFocal` names its place (`.sgs-bg-media`). `lib/setting-record.mjs::rowPaths` drops a rule that names a place elsewhere; nothing prefers a rule that names this place over one that names none. Twin: `sgs/media` (`focal`, one candidate) is written; the finished site holds 78% 45%. Fix tried in a throwaway run (`A:/sgs-tmp/m28/rp.trial.mjs`, `rs.trial.mjs`: of tied settings, the one whose rule names the most of the element's own place, and none whose place is not drawn): Eye Care home writes `backgroundFocal`, Mama's contact `backgroundFit: fill`, Mama's header the bag badge's 22px and 20px (`badgeSize`, not `pillBadgeSize`); nothing else changes on those four surfaces. Same refusal elsewhere: the buy bar's button size (its slot ends in a tag, so the trial does not reach it yet), the Indus About timeline's white card ground, list line heights (both rules name the same place: not cured by this).
- **Scroll slide (mine, lost between the runs of 25 December 07:21 and 26 December 02:32):** the draft slides the photo 72px over 400px; the clone does not move. `a15e928d9` lets a content band that is drawn only when set have a place, so `lib/skeleton-write-slots.mjs::bandWrapper` now lists the hero's wrappers in `draftBandWrappers`; its comment says "holds the block's children" but the code never checks, so the photo's holder is listed beside the real content holder. A listed wrapper is a read element of its own, and `lib/fill-motion.mjs::backgroundWrappers` stops at one, so the slide finds "no declared part". Twin: the content holder, listed rightly; the finished site moves (`speedRatio` 0.18). Proved: with that one wrapper unlisted, Fill writes the parallax at 0.18 on the background part. Fix: list a wrapper only when one of the block's children is inside it.

**The shared cause behind many of them (27 December, 10:40; needs Bean's yes before it is built).** `scripts/computed-route/lib/fill-residual-css.mjs::classifyRow` sends every refusal other than `no-setting:` back as "a setting's fault", so a value refused as `unpaired-part` (the block's setting for it paints another part) is dropped: no setting holds it and it never reaches Custom CSS. Each time a block gains a setting for one part, its other parts lose that value: 862 refused rows of 329 kinds on the newest fills. Twin: a part whose block has no setting at all for the property is written. Tried in a throwaway run (files kept as `A:/sgs-tmp/m28/frc.trial.mjs`, results with `python A:/sgs-tmp/m28/un2.py <mm|ec|in> <surface>`): it returns the gift fields' 16px (lost since `9b1ab1429`), the careers fields' 15px and the review stars' line height and spacing (F23), and changes nothing on the contact page. On Eye Care's home page it also puts the stars' gold and a white text colour on review boxes whose words have colours of their own, so the fix needs a second half: a text style counts only where the part's own words show it (extend `unshownText` in `scripts/computed-route/lib/fill-read-collect.mjs`; second trial ready: `A:/sgs-tmp/m28/trial2.sh`).

**Mama's `g1` clone, read with the new comparison (rows in `A:/sgs-tmp/m28/vc-mm-g1`; one page by place with `python A:/sgs-tmp/m28/vp.py <folder> <page>`; both sides' boxes with `node A:/sgs-tmp/m28/chain.mjs mm <page> <width> <up> "<words>"`; winning styles with `win.mjs`).** Most of F1 to F41 and F73 are cured. Traced for the list:
- Small text sits 1px high (option titles, field labels, button words with an arrow, dates): a draft's natural (`normal`) line height is saved as a ratio measured at one text size (1.188 from 19 / 16), which is off at every other size and never grows with an arrow. Putting `normal` back in a tab cures the option title. Direction: let a line height setting hold "normal".
- Chips 10px apart for 8px (Base and Chips groups): `pickerPillGap` on `sgs/buybox` exists and nothing writes it; the tiles' own 10px is right.
- Gift tick row 10px from box to words for 12px: Fill reads "equal" because the block is measured without the site's shared tick box look, whose gap is 10px.
- Fields' example words are the brand brown for the browser's grey (`fieldPlaceholderColour` exists on `sgs/form`).
- Review stars (F23) and the gifts page's 13px fields: the shared cause above. The "You might also like" heading and the review card heights follow from F23.

Not faults: Instagram's icon (the same on both sides), a width that only counts a trailing space ("Email" 41 for 45px), "underline > none" on card tags, rows from a basket filled differently. Still to trace: delivery rows' second line 3px high on the help page, topics and filter chip rows 6px and 4px taller, phone review row resting 17px right, sort box 20px narrower, checkout sign-in line, tablet thumbnails.

**Approved work finished in this stretch:** the sent message's square tick (`successIconBorderRadius` on `sgs/form`, F27), the gift card's cream button (F31: a product the card cannot add as it stands), the trade form's review step (F61, F62: stacked answers, fonts, button height, 1.5px borders, hover colours, the unanswered word), and a solid colour with no blue in it, black included, no longer read as see-through in the three form readers. New work uses the private database `fw22.db` and the `*22` scripts in `A:/sgs-tmp/tmp`.

**F4's commit is still unproven:** switching off `372e21ab2`'s rule does not bring the price's line height back, and `62f4513d2`, named to Bean, only touched Custom CSS. Every commit between the last right run (25 December 07:21) and the first wrong one (26 December 02:32) is ours; the card root's 16px font size was refused as the title's before and settles as "equal, parent" after. Tell Bean the commit named was not proven.

The differences the list of 77 missed. Causes, twins, counts, trials and fixes are in `.claude/causes/2026-12-27-older-differences.json`; nothing on it is built before Bean's yes to that list.

Seven come from our own earlier fixes (F1, F3, F4, F6, F9, F11 and, kept alive by `7e12d40b2`, F7); the rest are fixed looks in the blocks or a part never paired. The message box fix (F3) must keep `00d0322fa` right for drafts whose box sits in a stacked label. The Google card's logo fix (F6) reaches every site whose review logo is a link, so the finished Eye Care site is checked before its deploy.

- **Mama's `g1` clone, rest of the pages traced (27 December, 11:30).** All nine pages read; each cause below was measured on draft and clone, cures tried in a browser tab where a number is given:
  - **Tilted neighbours (ours, `4e423849b`):** the home page's gift card banner has its words 24px down for 36px, because `scripts/computed-route/lib/fill-band-stretch.mjs` compares drawn tops and the card beside it is tilted. Compare the boxes with transforms off (`layoutRect`), as eight other steps do; `fill-host-holds.mjs` and `fill-unnamed-gap.mjs` read the drawn top the same way. Cured in a tab: 38.6 for 38.7.
  - **Slider arrows typed as characters:** chevrons for the draft's arrows; `fill-slider-arrow-row.mjs::arrowIconWrites` reads drawn arrows only. Needs a character per arrow through `fill-typed-glyph.mjs`.
  - **Space above a slider's dots:** 8px for 24px at every width. The strip's own space below the cards is saved as the block's padding, which lies under the dots; the space above them is a fixed stylesheet value with no setting.
  - **Rating beside the slider's arrows:** 6px low, because the slider draws the arrows and the row they left loses their height. The row should keep it.
  - **Gift cards on the gifts page draw the picture's line twice (ours, 25 to 26 December):** one draft element is written as `imageBorderWidth` by the part look and as Custom CSS on the picture's link.
  - **Delivery lines' icon gap, 6 for 10:** same cause as Eye Care's home steps: an element holding bare words is named as the item's text only, never also as the item.
  - **Help page delivery rows, 34 for 38:** a word group after a line break becomes a block and takes its own 15px line instead of its parent's 19px. **Shop sort box, 163 for 183:** no room kept for the arrow. **Filter chips and review rows on phones** stop short of the screen edge (same as the "Cards slide to the screen edge" item).
  - **Proved in a tab:** base and chips pills 12 for 10 with the gap setting at 8; placeholder grey with `fieldPlaceholderColour`.
  - **No fault:** review card colours, hero highlight, recipe grounds, tablet thumbnails, "last bit, promise", basket contents, checkout offsets from the payment provider's row.

- **The shared cause's fix, tried three ways (27 December, throwaway).** Rule that works: a value refused because the setting paints another part goes on to the fallback's own checks, and for those values only, a text style counts only where the part's own element holds the words. Without the words test, Eye Care's review boxes took gold and white from the stars and initials inside them; with it applied to every value, two correct values were dropped (Mama's question rows' font, a logo's colour).
- **Eye Care's `g1` clone (27 December, 11:55; `A:/sgs-tmp/m28/vc-ec-g1`, nine pages at three widths).** About, help, lenses and sign-in match except for what is listed. New: the review header draws the word "Google" for the draft's round G (the block has no setting for it; the finished site is the same); the tabs' 2px gap is refused at every width because the row turns into a column on phones; the size buttons' second line keeps the block's 10.8px and spacing for 11px and none, and no setting holds it; "Which size am I?" is 1.5px shorter because its row lines up on the text instead of stretching. The sort box is 20px narrower, as on Mama's. The filter headings' arrows look smaller than the draft's although the 77 fixed their size: check.
- **Indus's `g1` clone (27 December, 14:00; `A:/sgs-tmp/m28/vc-in-g1`, 23 pages at three widths, 8,741 saved differences, patterns go in `A:/sgs-tmp/m28/p-in.py`).** New faults, measured, not yet in the record: (1) mine: the two end commas of the footer address are gone: `site_info_intake.py::_on_its_lines` trims them (`9529f3117`, 25 December), `lib/intake-siteinfo.mjs::handoverFor` keeps them; the finished site has them. (2) Numbered cards with the round photo that follows the pointer: the photo's white veil (0.5 to 0.3 down the card) is flat 0.3, the ring's shadow is the block's own for `0 12px 30px -8px rgba(20,40,60,.45)`, the words' white glow while hovered is missing. (3) Trade form: the step row sits 4px high (margin 12 for 16), the first field 8px more (the step's 20px gap for the draft's 28px above its fields), each answer on the last step 8px low (`.sgs-form-review__row` gap 8 for 0), its Edit button 1.5px taller, "Deliver to this address" 17px for 16px. **Not faults on Indus:** pale blue card grounds (the hover colour, clipped to nothing at rest), the footer glow and the band above it (compared pixel by pixel), the gold line over the footer, the timeline's low words (its cards before their first entrance), menu underline boxes, credits removed with approval, test answers that differ on the last step.
- **Found on Indus by comparing whole-page pictures (27 December, 14:30; the clone ended 13:55, exit 1 as usual).** Three faults the row comparison had listed and I had wrongly put down as "same picture", none on either list, all shown by my own work: (a) home timeline line 66px above the year circles at 768 and wider: the hover room `64047bf83` (13 December) pads the list 80px with an equal negative margin that collapses through the root, and the line's place takes the default 14px top space though the root saves 0 (`timeline/_switch-groups.scss` group 4); cure `display:flow-root` on the root and the root's own top padding plus half the ring less half the line. (b) The pale sheen of every page banner, the trade banner and the phone drawer missing on 31 of 32 Indus pages: since `ea29a6fa7` (25 December) the sheen goes to `backgroundOverlayGradient`, and `Sgs_Background_Media::overlay()` prints the layer without asking for `media-bg.css`, which only a background picture loads (Eye Care's overlays over pictures are the twin; `c13ddb0ed`); cure: `overlay()` calls `sgs_bg_media_enqueue_sheet()`, pixels then equal the draft. (c) The footer's glow spills onto the white above the footer on every page: `overflow:hidden` is refused beside the gradient bar (`fill-residual-owned.mjs`, `6ab167ee5`, 12 December) and `sgs/site-footer` has no `overflow` setting; cure `clip-path:inset(0)`, pixels equal the draft. Planned: the wrapper's `overflow` setting reaches the footer and clips at the border's edge where a gradient border is drawn. Next: the same picture check (`A:/sgs-tmp/m28/pxs.mjs`, `pxb.py`) on Mama's and Eye Care before any "not a fault" entry is trusted, then finish `p-in.py`, add the faults to the record, verifier, `propose`, one list to Bean.
- **The rest of Indus's `g1` differences, each traced (27 December; for the one list, nothing built).** The picture check was also run at 375 and 768 with the first three cures put in: beyond photo credits, placeholders, sliding rows and known form shifts it found one new thing, the About banner's drawing.
  - About banner drawing (older): the draft swaps in its own tablet and phone drawing and keeps it to the bottom; the clone shows the desktop drawing at every width, centred, so the mountain rests 33px low at 1440 and the scene is another crop below that. `lib/media/index.mjs::slotFromReads` compares the three widths' entries before `lib/media/write.mjs` attaches their markup, so three inline drawings look equal and one is kept; `lib/fill-injected-svg.mjs` (`720522df6`, 13 December) was built to write each width's file but finds the slot filled and stands back. `includes/media/tier-svg.php::sgs_media_svg_element` then overwrites the drawing's own `preserveAspectRatio` with the centred one. Pictures from files are right because their web addresses differ. Tried in a tab: both cures give the draft's exact placement at 1440, 768 and 375.
  - Numbered cards' round photo (older): Spec 38A FR-38A-34 asks for a wash that is a gradient over the image; `includes/fx-cursor-field.php` uses the two strengths as resting and hovered, so it is flat; the ring's shadow is an on/off switch over a fixed shadow; a card's words have no glow setting.
  - Pale circle on cards with no photo (older, `6f3d09beb`): the draft gives the pointer photo to the 14 range cards of the brand pages; the clone, and the finished site, also draw an empty circle on 41 other cards. `motion-behaviours.mjs::hostsFromTemplate` asks whether the card template has the marker `data-peek`, not whether the drawn card kept it. Trial: Fill reads the marker from the inventory's `data` for each card; refused on careers and food service, kept on Sanam, magnets and tilts kept (`A:/sgs-tmp/m28/fm.trial.mjs`).
  - Trade form notes box 126px for 102 (ours, `047a86194`, 26 December): `lib/fill-form.mjs::drawnOnStep` copies a hand-written list of three facts to a later step's field and the number of lines is not on it; a notes box on the first view (contact, careers, catalogue) is right.
  - Words that sit inline in the draft (section numbers, the "Our heritage" label, "Need a hand?"): the space under them is measured from the words' own box, not from the line they sit on, so what follows is 1 to 3px low.
  - Fixed values with no setting: the blog filter row's 32px underneath (draft 34), the required star's margin (0.7px), the upload box's 2px between its two lines, the phone button row's 10px gap (draft 12).
  - No fault: the pinned About timeline is 3px shorter because the draft leaves 84px for its own 87px header; the sector cards' sheen, brand tiles, drifting rings and closed answers match.
- **Not faults on Eye Care:** star lines and review blocks (reviews are off), header strip icon colour (pictures match), flat colour tiles and untinted photos (the draft calls them stand-ins), text the draft leaves to the browser (field text, example words, Menu and Filter buttons), brand weight in the filter (ruling B-2), checkout express buttons, coupons row, pennies and payment box. The same rule makes Mama's example-word colour (F21) no fault.

## The 77-fault build (26 December)

Each package is a detached checkout `A:/sgs-tmp/m28/<name>` from `61d1480f0`, committed and unpushed; its evidence is `A:/sgs-tmp/m28/tmp-<name>/report.md` (settings to calibrate, what newly gets through for `after`, what other sites show).

| Package | State |
|---|---|
| symbols (F73 F42 F23 F31) | done, code read |
| blocks (F15 F16 F20 F21 F24 F26 F40 F41 F45 F46 F50 F67 F78) | done, code read; no finished site saves the dot and gap settings it now acts on |
| shop (F17 F18 F30 F33 F34 F35 F36 F49 F52 F53 F55) | done, code read; F52's filter arrows were already right (7.58px in both, measured) |
| space (F1 F8 F9 F22 F25 F38 F44 F51 F54 F69 F70 F71 F72) | code read and accepted, F32 included (Eye Care filter drawer, Indus trade form's last step and revealed headings, Mama's checkout title row on a phone). One leftover needs Bean's yes because its fix is not the approved one: F44's step 1 width (a one-sided reading in Solve), tried and undone |
| forms (F19 F27 F28 F29 F60 F61 F62 F63 F64 F65) and the three colours | all built, code read and accepted, joined. F27 adds the block `sgs/form-sent` (what shows only once a form is sent) and two off-by-default form settings, `successHidesBeside` and `successMessagePlace`; no finished site saves a setting they touch. The chosen size button keeps its second line at full strength on purpose (Eye Care finishing, `afae93d66`, 8 October): not a fault |
| hover (F47 F48 F56 F57 F58 F59 F66 F74 F75 F76 F77) | all 11 built, code read and accepted, joined. The post card keeps one shared hover colour as its default; a part's own colour is empty until a site sets it |
| looks (F2 F3 F4 F5 F6 F7 F10 F11 F12 F13 F37 F39 F43 F68) | all 14 built, code and every value gained or lost read and accepted; joined, with F2's message box height (`f618b8f6d`). Look at on the reclone: Mama's home photos (`min-height` rules now act and could stretch them), Eye Care's SPH, CYL and AXIS labels, Indus contact labels (600 in the draft) |

**Tooling follow-up (reporting only):** `scripts/computed-route/lib/fill-part-css.mjs::sharerHolding` calls a look held when another part's setting shows the same value, even where the live block draws the two parts as separate elements (a card's price and its "from" word), which hid the missing price line height. Before changing it, list what would newly be written as Custom CSS.

**Joined (27 December, 01:20), local on `A:/sgs-tmp/wt-push-1219`, unpushed:** all eight packages (colours included), the self-check lists re-aimed, reseeded into `A:/sgs-tmp/reseed-1219h/fw18.db`, every setting record measured again (`afae6f470`). **The plugin build stops on 25 of 341 fast checks.** Most say the same thing: the new colours' names are assembled in code, so no check ties them to a control, they are missing from the element manifest, and the editor preview does not show them. Helper `g2` finished and is joined (`42f721806`); `g1` (`A:/sgs-tmp/m28/g1`: buy box, product card, forms, flow, timeline and others) is still working, brief `A:/sgs-tmp/m28/gate-brief.md`. **Lens items built (`e8ab492b4`):** the comparison reads the draft's own element for a part, clones keep Fit to screen on, Eye Care's full-width intro and even brand weights are in its `divergences.json`. The record for them cannot be stamped approved (Bean's yes came before the tool's proposal stamp); F44 in the 77 covers the fix. **Test repairs (27 December, 01:45):** route, PHP and editor tests follow the joined settings; found and fixed on the way: the drawer's side space was written twice (0 over the draft's 24px), and product search's editor imported a helper from the wrong place. Python tests: many files are scripts that exit on import, so `t18.sh py` cannot collect them. Then: reseed (`A:/sgs-tmp/tmp/seed18.sh`), records (`allrec18.sh`, 14 minutes), build (`b18.sh`), full tests (`t18.sh <part>`), looks, browser check, push. Before the Indus reclone delete `A:/sgs-tmp/run-in/sites/indus-foods/build/qa/fill-reads/{delivery,faqs,home,terms}` (half-built code wrote there). All inventories are read again, or F23 sizes stars from a wide text box.

**Decided while building (told to Bean, no objection yet):** cards whose product needs a choice take the draft's cream button, which includes the three hampers, because "Pick flavours" stays. The live shop's flavour ticks stay as they are; the clone copies the draft's white ones.

**Three form colour settings, approved by Bean 26 December** ("add all 3 settings via the appropriate shared colour help with both normal and hover states at least"), being built in the forms package, empty by default, filled from the draft: (1) the upload box's border on `sgs/form-field-file` itself, so it also works in a choice flow's step (Eye Care lens steps: draft #C9C2B8, clone and test site #D8D2C8; no flow or field setting reaches it today); (2) help lines and the upload hint on `sgs/form` (Indus: draft #5E6873, clone and test site #68727C); (3) the review step's intro on `sgs/form-review` (Indus: draft #4A5563, clone and test site #68727C). The upload prompt, review heading and card title already match and get no setting.

**The same gap on other blocks, approved by Bean 26 December** ("if any more exist it'd be good to get them out of the way now"): the parts whose colour only the stylesheet can set get normal and hover colour settings, empty by default, through the shared colour control. Built in its own package (`colours`), merged last. About 20 parts a draft needs today (the wishlist heart, the opened gift panel, the filter search box, the buy box's saving badge and thumbnails, field boxes inside a choice flow, the notes under Pay, picture grounds in timeline, post grid and reviews), then the parts only the stylesheet paints (pricing table, "Load more" and page buttons, the gallery's full-screen view, testimonials, product search, frequently asked question rows). Left out: the account page (Spec 48 FR-48-121, waits for Bean's sign-off of the three clones), player internals, error and loading states.

**Waiting for Bean, one list once every package has reported (neither is built):**

- **Eye Care lens chooser, intro width and fit (Bean, 27 December 2026: "Yes to all 3 and also setting the fit to screen option should be the default on the clone too").** (1) The comparison reads the draft at the part's own element, only where the live block printed the part: record `.claude/causes/2026-12-27-lens-intro-width.json`; the trial's code is `draftAt` on the pair (`lib/fill-config.mjs::liveReads`, `lib/pairs.mjs`, `scripts/parity/lib/state-passes.mjs::readOpts`, `collect.mjs::collectPair`). (2) Eye Care's clone keeps every lens intro at full width: a ruling in `sites/eye-care-ward-end/build/qa/divergences.json` (`apply.set.introWidth: "none"`). (3) The finished Eye Care site gets the same `introWidth` at its next deploy, after the other lens steps are looked at (step 1 tried on its mirror: fits at 1440x900 and 1440x700, option pictures 12px taller). (4) A clone never writes `fitToScreen: false`: `lib/skeleton-choice-flow.mjs` leaves the block's default (on), and Specs 43 and 48 say so; tried on the clone: steps 1 to 4 need no scrolling at 1440x900. The draft scrolls, so shorter pictures there are an accepted difference.
- **Ruled out by Bean, 27 December 2026: no "top brand" look in the brand filter** ("I doubt that this would ever be useful or seen as aesthetic"). The list keeps one even weight and colour; the draft's 12 bolder names are an accepted difference on Eye Care. It is B-2 in `sites/eye-care-ward-end/build/qa/divergences.json`: never list it again.

**To check on the reclone:** the star row's height (20/17 for 27/25.5px); Eye Care's `template-page-my-account`, whose trial Fill stops on `draftIndex` with old and new code; the one-handle price slider; F24, F26, F71 and the tabs line, which only a calibrated run can write.

**For a later list if it proves a fault:** the filter button's count covers the whole shop on category pages.

**On finished sites at their next deploy:** Mama's live shop: the opened order summary bar's saved 2px line; plain list rows with a saved hover colour change it over the whole row (Mama's 2 lists, Indus 3, Eye Care 5). Indus: wrapped marked labels hang level, one-line labels identical (402 compared). Eye Care: 12 of 16 products in the lens chooser show the brand or swatches, not "photo to come".

## The 107 open rows and 125 extras of the `d1` reclones (checked 26 December)

- Every one of the 107 has a recorded cause; 83 rows and 112 extras went into build packages. The other 24 and 13 (`A:/sgs-tmp/m26/miss.json`): 21 fixed directly in `8897b60a1` and `111139544`, 2 set by a site step on Eye Care's practice copy (product words, shop page title), 5 on Mama's pages the `d1` run did not rebuild, 2 repeats, 5 data or settled (swatch photos, Privacy and Terms, stars, footer credit, WooCommerce's summary lines), 1 a gate backlog, 1 decided below.
- Mama's help page: the chosen "All" chip should sit raised at rest; check it on `e1`, its pressed-state write was not built by itself.
- Decided: the draft's "Colourway shots are stand-ins until the real ones land" is a note to the owner, so the clone leaves it out.
- Eleven extras were new faults made by this wave's own fixes; each has a fix, unproved until `e1`.

## Clean-up round, joined packages (26 December)

- **Decided while joining:** the product tag stays under the name on phones (Bean, 27 September, `b503570ed`); "Use same address for billing" stays on Eye Care's checkout (the hiding setting was removed); the form gap rule carries no weight, because it squashed finished Indus `/apply` from 1040 to 851px; a rule's tag leaves an element out only where another setting paints it; a draft with no country field limits the clone's shop to its base country, only over WooCommerce's "all countries"; colours within 2 dE keep snapping to a token (R-47-7).
- **Not built, still open:** forms: inline question beside its choices, the review step's words, message counter height (IN-149), `f32`, `f33`, `fx6`, `fx12`; checkout: total row's 4px top margin, billing address for collection orders (WooCommerce), the Klarna line in the delivery card; product: price line height on home cards with options (18 against 27px); timeline: swipe hint 6px low; shopflow: "15 reviews" wraps at 375.
- **At the reclone:** form steps, price text and hint icon need a fresh skeleton (a full reclone makes one).
- **Look at on finished sites before their deploy:** Indus label dots move up about 2px (147 labels) and About's stacked cards line up; Eye Care's saved sign-in link look now also reaches the sign-in line under the account box; coloured placeholder labels are no longer faded; the WhatsApp card's sub-line margin replaces the 2px gap.
- Mutation lists that change the same source file never run side by side: two did on 26 December and left a mutated file behind.

## Mama's findings (built 26 December; check each on the reclone)

- **Found by the joined tests (26 December):** the space above the gift note on the basket and the bag panel had no reading (draft 6px, block 12px): `giftFieldGap` now takes the drawn space under the switch (`part-look-modes.json`, `spaceAbove`). The record tester's plugin address belongs in `host-render.php` only: defined for every render it crashed the five blocks with a scrim. Full rows, records and causes: `A:/sgs-tmp/m26/mm-checkout.json`, `mm-product-shop.json`, `mm-rest.json` (rows not `cured`, and `extra`).

- **Checkout:** a "none" shadow is never written (both Apply buttons); the arrival line shows only under the chosen delivery option; the phone summary bar's words and price size, its stray 8px shadow and the opened panel's missing card; a two-line delivery card padded as one line (`heightPadded`); label to field 12px for 6px; gift tiles' WooCommerce label margin and left-aligned words; sign-in line gap; Create account row's minimum height; the Apply button's 0.5 opacity; email placeholder; the confirmation tick's resting angle added twice; total figures' digit style, 12px totals height, 48px footer gap.
- **Product, shop, gifts, home:** a second plain button on every gift card (`cta2Text`, new); the Add button's words spread apart by its separator (new); chosen flavour pill's shadow lost to leftover CSS; the column gap also reaching the group above the price (22px) and the pick box's own 8px margin; `pickOptionMargin` saved in a shape nothing prints; `pickerDotShape` saved as a word where an object is read; swatches on the chips; caption below the pick box; hint gap; gallery ratio per device; chosen words black for cocoa; testimonial headline font; first gift card's photo short; slider arrows over the rating; breadcrumb slash; shop buttons yellow for outline; recipe card's lines.
- **Indus home:** the hero's animated sunrays drawing is not on the clone; Fill now lists it as a gap.
- **Mama's other pages:** 40 of 46 right, 3 still wrong, 3 changed, 17 new differences (`mm-rest.json`). Worst: the sent contact form keeps the form on screen, review arrows sit over the rating, 48px above the footer strip on every page, home's recipe card lost its ruled lines.
- **Packages:** `summary` (9 points), `checkoutfields` (10), `buybox` (16), `cards` (7), `slider` (8), `pages` (10, with Indus home's sunrays), `forms` (7).
- **Joined on `A:/sgs-tmp/wt-push-1219` (local):** `cards`, `pages`, `summary`, `checkoutfields`, `slider`, `forms` and `buybox`, all whole, each diff read. Records are rewritten and the database reseeded (`fw17.db`).
- **First build after joining: 13 gates, one cause each.** The nine form fields' label panel moves from an editor extension to one shared component mounted by each field (`src/components/FormFieldLabelLook.js`), with every label setting named in the part's `attrMap`; the buy box part `pick` is renamed because its key claims every `pick…` setting; gift order's field gap and centred words become zero-weight defaults; the testimonial line padding needs a default unit and its layout list the taller size; the product count's margin goes through the shared spacing panel; `sgsSummaryPanelBorder` needs the width, style, colour shape; the changed picked-tile hover rule needs its register entry; `sgsShippingDescriptionEveryOption`, `galleryColumnRatioTier` and `bandFillsBox` are intended and accepted with a reason.
- **Found while measuring:** the settings tester has no `SGS_BLOCKS_URL`, so the shop chips' one-row setting (`sgsChipWrap`) crashes in it and has no record; define it in `plugins/sgs-blocks/scripts/qa/lib/render-css-harness.php`. Mama's live chips hide their colour dots (measured on five product pages, `mamasmunches.com` and `:8084`), so the round dot shape changes nothing there.
- **Look at on finished sites before their deploy:** choice group titles move 2px left on every site; a picked tick tile with no saved picked border keeps its own border when hovered; Mama's gift choice boxes lose a stray gap and centre their words; Eye Care's note under "Create an account" loses 2px above.
- **After the last two (`forms`, second half of `buybox`):** reseed `fw17.db` and the records of every block whose settings changed (`J=8 bash /a/sgs-tmp/m26/seedfw17.sh <blocks>`: testimonial, testimonial-slider, container, gallery, hero, business-info, order-items, gift-order, buybox, product-card, the shop and checkout blocks), build, suites and the full gates, browser verdicts for the script-built blocks, recalibrate label, icon-list, timeline and testimonial looks, push, then the reclones one at a time.
- **At Mama's live deploy, tell Bean:** the checkout's gift tiles lose WooCommerce's label space under them and their words are centred, as the draft draws them.
- **Eye Care's finished checkout, look before deploy:** the note under "Create an account" loses 2px above it and takes the line height of the words over it.
- **Seen, not built:** a container's swipe row sets the same scroll padding the gallery's now can leave off; the thickness and offset of a footer list's hover underline have no setting; the slider's border settings save a literal colour, not the palette token (looks the same).
- **Decided while clearing the gates:** a hover rate on a logo's inlined SVG is left to the apply stage and noted, or listed as a gap; the shop filter's arrow size is read from the draft's drawing (`glyphDrawn`, `data/part-locators.json`); an icon list's typed mark offers the whole font set; the product card's three row spaces have a panel of their own; the space beside a slider's side arrows and the timeline's pinned stage have no canvas preview, accepted with a reason.
- **Say to Bean before a live site uses it:** the clone hides WooCommerce's privacy paragraph on the create-account form where the draft has none (`sgs/account` `registerHidePrivacy`); a live shop should keep that notice.

## The list, and how to use it

- `2026-12-25-page-groups-fixes.json` (232 fixes: cause, fix, files, group, effect on other sites, trial, dependencies) and `2026-12-25-page-groups-points.json` (every measured point: its fix, the check that fails today, or why it is no fault). They are the build brief; the list at the end of this plan is their index. A builder reads the JSON entry, not the title.
- Raw evidence: `A:/sgs-tmp/reg24/` (measurements) and `A:/sgs-tmp/so2/` (trials, `CORRECTIONS.md`, `check-points.py`, which fails if an open point has no fix).
- "Tried" mostly means that the look was reached on the page with CSS or an attribute, or that the changed function was run; the code that will write it is still to be built. 81 fixes are not tried at all and 16 have no proved cause: each gets its trial on four cases before its build, and the 16 are traced first.

## Bean's rulings for this wave

"if we have the full list of issues for a group, we should be able to clear all of them in one wave plus fix a few issues from other groups indirectly through them sharing a root cause"; fixes are universal, never spot fixes; new settings go through the shared helpers; causes and fixes are shown once before building; nothing is deployed.

## Rules for the build

- **Finished and live sites:** a fix whose entry carries a `guard`, or that render-scope shows changing a finished page which is not visibly broken there today, goes behind a setting that is off by default and that the clone writes.
- **Money:** nothing ever presses Pay for a shopper. A lost press shows a message (a trial that replayed the press sent an order after delivery had switched to Collect).
- **Finished Eye Care** keeps its address field padding (18px and 6px) and its look.
- **A dead Custom CSS rule** that would start to match is judged against the draft first: 129 of 204 would match, and three groups of them paint wrongly.
- **The timers of a draft are never stopped:** that hides 27 Eye Care elements.

## Order

1. The checks: a short list of missing, extra, unreadable and wrong-font words (extend `scripts/parity/lib/glyph-contrast.mjs` from icons to text; `auto-compare.mjs` already lists missing and extra words), and on hover a record of everything that moves. They then judge every later step.
2. The 16 untraced causes.
3. Reading fixes, alone, since they change every value.
4. Block faults and new settings, one helper per block.
5. One helper regenerates the reseeds and calibrates every new setting once: Fill cannot write a setting that is not calibrated, which would force a second reclone.
6. Matching, saving, and shop option fixes, one owner per shared file (`fill-residual-css.mjs`, `fill-part-look.mjs`, `fill-part-css.mjs`, `fill-form.mjs`, `part-look-modes.json`, `selectors.json`, `site-build-checkout-content.mjs`, the buy box and form `block.json`).
7. One full test run, a clone of one surface per group with every changed value compared, then the full reclone.

## Build log

One line per package as it is checked and brought onto the integration checkout (`A:/sgs-tmp/wt-push-1219`, by `git cherry-pick <base>..<last>` with `SGS_BG_CHECK=off`; pushed once the records are regenerated). Each helper's evidence is `A:/sgs-tmp/b25/tmp-<name>/report.md`; its settings to calibrate are listed there. Every package's code is read, and its claims about finished sites measured, before it goes in.

- **cards** (in): 8 of 9. F-186 moves to `lists` (the dashed line is written to a footer that this card style never prints; it belongs with F-57). F-213 needs its Fill half (`quoteMarkPlacement: rating-row`): `lists`. Fill also writes gallery `itemRatio` "auto" where the draft tile is square: `partlook`.
- **checks** (in): F-231 to F-234. The short word list on the 25 December clones: 116 rows over 15 pages, the baseline the wave must bring down. Leftover CSS rules matching nothing: Indus 234 of 760, Eye Care 100 of 339. Before the reclone, `shop-fixtures.mjs --apply` on the Eye Care copy hides test products 82 and 83 and replaces their lost picture.
- **forms** (in): all 14. For `formfill` to write: `validFieldLook: none`; `successDisplay: replace` with `successHeading`, `successMessage` (tokens such as `{field:name|there}`), `successResetLabel`, icon and type settings; `prev*` for the reset button (white on white until written); `legendColour` and `legend*`. Other sites at the deploy: finished forms clear an error once corrected and mark missed required tiles; floating labels start where typed text starts (finished Indus 3px, Mama's gift note about 1px, Eye Care contact form to be measured); Mama's picked topic pill lifts 2px on hover, not 4px.
- **buybox** (in): **buybox** in, 17 of 17 (F-123 not needed): 305 PHP, 62 route and 105 editor tests pass together with the other packages. Every new setting is off by default. The clone's chips keep wrapping until F-126 (residual) removes the swatch. Not tried in a browser: F-110 hover, F-113, F-119, F-221. Finished sites: swatch gaps, chip padding and the chosen pill colour change nothing; the live shop's phone gallery gap becomes the 24px it saved; Eye Care's finished tablet gallery starts 24 to 32px higher.
- **fields** (in): **fields** in, 16 of 16: 173 PHP, 58 route and 57 editor tests pass together with the other packages. The clone shop must sell to the UK only for the hidden Country box to work (options package). **Deploy list, finished Eye Care:** the gap above Pay becomes the 16px it saved (40px shown today, 22px in the draft), so set the saved value to 22 at its deploy; its discount button gets 16 to 39px narrower and the code box that much wider (measured on 8130 at 375 and 1440), which its draft does not draw, so hold today's widths with one line of the site's own CSS. Mama's basket and checkout measured unchanged (8084). Every site: a mouse press on a delivery card draws no ring; the keyboard ring stays.
- **options** (in): 14 of 15, F-229's rule built but Eye Care not cured: its draft has no Privacy or Terms page, so those two footer links stay empty and go on the handover list (the finished site has both pages). 484 route, 21 PHP, 78 Python and 110 editor tests pass together with the other packages, after two merge faults were fixed (the gift counter and the product page test). For `formfill`/calibration: `sgsCheckoutStrings.createAccountNote` and row `account_note` (`sgsAccountNote*`), no locator yet. Check at the trial clone: the Ship / Collect cards, Mama's shop settings, the header label per width (F-143), the pay-later line inside the summary, the opened summary at 375, spacing after the summary's totals grow 14px. Finished checkouts measured unchanged (8084 and 8130, 375 and 1440). Untraced: Eye Care footer address line height 26.35 against 27.2 (F-227).
- **shop** (in): 11 of 11: 1,241 route, 177 PHP, 33 theme and 84 editor tests pass together with the other packages. For calibration: `sgsChipCountGap`, `sgsChipWrap` (its placement is on the block root, so a mode rule writes it), `sgsShopGroupGap`, `sgsShopGroupCountSize`, `sgsShopGroupCountColour`, `sgsShopSliderTrackSize`, `sgsShopSliderLabelColour`, theme token `settings.custom.page.overflowX`. Not built: a reader for the slider bar's thickness; the chip row's bleed to the screen edge. Brand search stays 44px against the draft's 40px. **Deploy list:** Mama's live shop saved a 14px chip gap that never painted (7.5px shown, 10px in the draft): set the saved value to 10px at its deploy; finished Eye Care's unticked filter boxes turn white (a faint 10% grey square today, 28 boxes on `/shop/`). Finished Indus: no chips or tick lists on its shop.

### Before the second wave and the reclone

- **Recorder faults found while joining (fixed):** a price's `--current` class was read as the chosen state, so the buy box price's type was filed as a selected look (`selector_eval.py::STATE_MODS`); and every class WooCommerce prints was called dead CSS in an SGS block, so settings painting the account page's drop-downs, notices and orders list had no placement (`proof.py::_WOO_CLASS`).
- **Reseeded at 18:24; five records refused to save** because each loses a placement. Four are right and carry their reason in `setting-record-removals-accepted.json`: the chosen tile's nudge prints as `translate`, the post grid's columns sit on `.sgs-post-grid__inner`, the product card's picture is named by its own class, the buy box stock switch never painted the price. The checkout's three (summary placement moved to the form element; the drop-down's column line under "label above") wait for the recorder's evidence. Also rewrite `wc-product-filter-chips`.
- **Fast checks: 33 of 340 failed after the join, 0 now** (20:00). Every one was fixed where the setting is declared or printed; no ceiling was raised. One known case was added by hand with its reason: a notice message's ground is found at rest, because the banner always shows one message.
- **18 blocks' browser verdicts are older than their code** (audio, business-info, cart, choice-flow, form, gallery, gift-order, google-reviews, media, nav-bar-menu, nav-drawer-menu, nav-drawer, post-grid, tabs, testimonial-slider, testimonial, timeline, wishlist-panel): run `verd3.sh` for them once, after round two is joined, since it changes several of them again.
- **Reader rules added** (`7bc7930c5`): a chosen state has one name, read from the `states` table; a pure shift written as `transform` reaches a setting that prints `translate`; a part found only by its pressed or ticked mark reads its chosen look (without it, chosen gift tiles, filter chips and pack buttons lost theirs). The 59 moved self-check entries are re-aimed and joined; one list entry has no test that kills it (`tests/fixtures/skeleton-widgets/mutations.json` 17, for the `skeleton` package).
- **Full route run: 13,177 pass, 9 fail**, all traced. Done: the buy box product id and the slider's loop switch were filed as paint; the related-products test draws two cards on a phone as the draft does; the old price is softened by its colour, not by opacity. Left: parts with new settings and no finder in `part-locators.json` (checkout account note; gift-only line and its tick; filter group count and heading), a job for the `partlook` package, and two chosen offsets no writer fills yet (`thumbSelectedOffsetY`, `sgsChipSelectedOffsetY`).
- **Brand search box:** Eye Care's is 44px against the draft's 40px because `src/blocks/filter-search/style.css` sets a 44px minimum; draft sizes win, so the `formfill` package adds a minimum-height setting that Fill writes from the draft.
- **Trial clone, look at:** Ship / Collect cards, header label per width, pay-later line in the summary, buy box F-110, F-113, F-119, F-221, product bullets (F-133), the map's address bar, slider arrows between 1024 and 1199px, new editor panels.
- **Tests on the joined code (25 December, 20:10, pushed as `05f901237`):** 341 comparison, about 7,700 PHP, 4,580 editor and script, and all Python tests pass; 126 pages, templates and menus of the spare Indus and Eye Care copies (8143, 8142) open in the block editor with no crash. `entrance-one-sampler` can fail by one 50ms step on a loaded computer and passes alone.
- **With the restamp after round two:** `setting-record/stamp.py::check_hash` must also cover `scripts/dbschema/block_source.py` (`instances.py` imports it), which makes every stamp old once; run the full restamp straight after.
- **Faster draft reading is joined (25 December, evening):** the draft-fault check no longer falls back to one page at a time, and its findings are the same on all three drafts. Indus's stage takes 14 minutes (its rerun alone took 57). Measured times: `.claude/plans/2026-12-23-tooling-ten-times-faster.md`.
- **Merge order:** a conflict in a generated list is settled by running its generator (`generate-extension-attributes.js`, `generate-commerce-look-table.js`), never by hand.
- **moving** (in): 12 of 12: 565 PHP, 426 route (the other five wait for the reseed) and 1,144 editor and script tests pass together with the other packages. Changed by me: the address bar no longer covers Google's credit line; it takes its room from the map's own height (measured on the clone's contact page: the frame stays 449x337 and 333x249). Settings to calibrate: `A:/sgs-tmp/b25/tmp-moving/report.md`. Finished sites: no change expected. Known gaps: the bar's own gap has no setting (draft 12px); the draft reader turns \Metal,
- **summary** (in): 16 of 16 built. 270 PHP, 1,047 route and 475 border and button editor tests pass. New settings: `sgsSummaryOnPhone` (`top`), `sgsLoginPromptPlacement` (`below`), `sgsDeliveryOptionsInAddressStep`, `sgsTotalsHideEmptyLine`, `sgsItemImageBoxPadding`, `sgsItemHideQuantityBadge`; new look rows for the phone summary. The Pay fault shows words only: `assets/js/checkout-lost-press.js` never presses, submits or sends. Look at in the trial clone: Pay on a touch screen, 699 to 724px on sites with no "after" summary (both show), quantity drawn as inline text (the badge is hidden, F-206), F-151's full Fill. F-201 does not reach Eye Care's checkout. Deploy note, Mama's: delivery names stop wrapping onto two lines at 375px (119x45 to 195x22), order total labels sit on the amount's baseline.
- **records** (in): 7 of 7 built. 3,966 of 3,989 route tests pass; 21 of the 23 others name `loopCarousel` or the file button's colours, which the reseed brings in, one was the timeline fixture's order (fixed) and the rest are read again after the reseed. 553 Python tests pass. No new settings; `block.json` changes are declarations, so no site looks different. New gate `check-placed-setting-css.py`: a setting measured to paint must carry its CSS property and state. Its known list only shrinks; run `--shrink` after the reseed and declare each new setting of this wave it names. After the reseed also rebuild the site looks of `sgs/form` and `sgs/timeline`, and propose the Indus careers form again. Look at in the trial clone: MM-170 badge centring (not done), IN-198 heights, EC-301 hover border, IN-126 side colours.
- **readcore** (in): 11 of 12 built, F-03 for one of three (Mama's help page). 341 parity tests pass; the route failures left all wait for the reseed (checked again after it). No settings or block changes. Left in F-03: Eye Care's typed "+" (EC-125, EC-143) is turned by a script value the fact record holds only for "nothing open", so the reading of the draft must evaluate the open branch too; the Indus extra FAQ turns, recolours and re-borders at once, and its drawn plus is not sized.
- **readstate** (in): 10 of 11 built (F-05 07 09 10 11 16 34 88 124 170), F-06 not. 472 PHP tests pass. New settings on `sgs/buybox`, off by default: `stickyBarPrice*`, `stickyBarVariant*` (typography), `stickyBarButtonMinHeight`, `stickyBarButtonPadding`. F-06 left: the photo's hover zoom sits behind `cur.hasImg` and the first product has no photo, so the draft reading never sees it; force that branch, read the intake again, map the media slot to `main-photo`. Also unmapped: Back and Next hover movement on forms (F-88), checkboxes on later form steps. Deploy note: finished Eye Care checkout's form column becomes about 50px wider at 1440 (598 to 648px), its gap to the summary 98 to the draft's 48px; Mama's checkout and basket measured unchanged.
- **residual** (in, round two): 13 of 15 built, code read. F-51 is not to build: its rows are part-look layout gaps, which FR-48-135 lists and never writes. Left for the clean-up round: the shape of colour swatches (rest of F-126) and one linked brand name that can still wrap (F-59, `text-wrap`). Leftover rules that start to match (F-47) are not all judged on a page: look at them in the trial clone. Calibrate `sgs/icon-list` `iconBoxSize` with and without a circle (it now sizes the icon box either way; no finished page holds one without a circle).
- **lists** (in, round two): all 17 built, code read, F-186 and the route half of F-213 with it. F-95: a proposed post grid takes its read-more words, date format, card style, meta row, category label, count and filter chip look from the draft. F-96: Apply writes the draft's chip order from the site's own category IDs; a chip with no matching category is listed as `differs`, so the clone's categories must exist first, and the lookup has not run on a real mirror. The pinned timeline's width needed no code: `8a4967570` cures it, and the clone was built before it (look at it at 1440 after the rebuild). Both packages had fixed the list line's second spelling; the joined `lineHeld` keeps both rules. The role, organisation and quote-margin settings of the testimonial need the site look calibrated again.
- **skeleton** (in, round two): all 13 built, code read; the full route run fails only where it waits for the reseed, `partlook` and `motion`. It also cured a fault in every overlay: an opacity setting held as 0 to 100 was written as 0 to 1, so a glow came out at 1% strength (`lib/resolve.mjs::percentOpacity`; checked against all 60 opacity settings). To calibrate on `sgs/card-grid`: `glyphHeight`, `captionAlign`; on the form fields: `leadingIconColour`, `leadingIconSize`. Look at in the trial clone: hero glows now in the block's own overlay (most Indus inner pages), the peeking next card, tab panels' grids, and whether Solve puts `padding-left` back on a swipe row. F-06 (the photo's hover zoom on Eye Care's product) is left for the clean-up round: the default product has no photo, so the reading must force that branch.
- **partlook, motion, formfill** (round two): code read. Records: `sgs/business-info` declares today's opening-hours row as the current state of its row, so the skeleton now decides `hoursToday*` (look at the Indus footer in the trial); `sgs/filter-search` reads `--sgs-filter-search-min-height`; the card grid's caption part is named `caption`. Finished sites: a bordered accordion with a gap keeps each item's corners and no longer loses 1px of the gap, so the questions on Mama's Munches sit 12px apart as saved, not 11 (its corners are set, so nothing else moves; add to its deploy list); no moving inline link exists on the three finished sites' main pages, so the new inline-block rule changes nothing there. New settings: buy box `pickTileNumberFontFamily`, product card `priceFromLabelColour`, accordion `filterChipHoverLiftDistance`, filter search `inputMinHeight`. The form's sent view is read by setting the draft's state, or by raising the draft form's own submit event with the send cancelled; no site is ever sent a form. Left over: the Indus question list's extra plus is written at 32px where the draft draws 16px, because an accordion's icon is sized from its ring; the rows' line `#EEF2F5` (F-91), a ticked row's tint and a chosen pill's down shift are not written; the trade application's pinned button row at 375px has no writer; the Eye Care product Fill may still stop on `addToCartColourBorderHover`. At deploy: saved link movement that did nothing starts to move on a site that has any; question items on Mama's product pages regain their round corners; a form with a saved sent heading alignment aligns its icon, box and button too.

## Decided without asking

- "Pick flavours" stays (Bean, 17 November); the colour stays in Eye Care's order line; "Use same address for billing" stays; no postcode lookup (a paid service); Eye Care's zero-review strip stays off while reviews are off.
- The discount code box stays on phones though the draft hides it. The guest checkout notice is hidden from view as in the draft and stays available to screen readers.
- No shaded swatch option (EC-111) and no split payment line (EC-260): swatch photos are content for the owner.
- "20 Strawberry" loses its number only where the pack size is chosen as an option (one product on the live shop).
- Only delivery cards change when their focus ring shows; the framework's ring is untouched.

## The fixes

### Reading

- **F-01** The draft is read only once its animations have finished (extra-testimonials-invisible).
- **F-02** Closed accordion answers are read (EC-122, X-accordion-answer, extra-faq-accordion).
- **F-03** Accordion open and closed icon is read (turn, glyph, size) (EC-125, MM-066, EC-143, extra-faq-accordion). Not tried. **Cause not proved: trace first.**
- **F-04** A repeated item open at load is not taken as the resting look (extra:help-faq-open-look, MM-066).
- **F-05** Form steps 2 onwards are read (IN-184, extra-later-steps). Not tried.
- **F-06** A draft branch that only one product shows is opened and read (EC-108, EC-107). Not tried.
- **F-07** Phone-only shop parts are read at phone width (EX-sticky-bar).
- **F-08** Underline is read only from an element that can paint it (MM-080).
- **F-09** minmax() grid tracks are read (EC-193, EC-273, EC-276).
- **F-10** A per-device count decided by a width function is read (MM-164). Not tried.
- **F-11** A parent hover that changes a child colour is read and written (IN-218).
- **F-12** The opening-hours pill is in the origin map (extra-pill-colours). Not tried.

### Matching

- **F-13** An element with its own words is not painted by its only child (MM-075, MM-046).
- **F-14** Solve compares like text with like, and never overwrites a part value from a whole-block read (X-sticker). Not tried.
- **F-15** Form button hover lift is written to the lift settings (IN-159, IN-211, IN-217). Not tried.
- **F-16** A hover the draft writes from its script still keeps the state transform (IN-159).
- **F-17** Form button grow is written to the button motion target (MM-208, IN-211, IN-217).
- **F-18** Parts a block draws itself keep their draft finder (EC-112, EC-120). Not tried.
- **F-19** The list dot offset is written whatever kind the database gives it (IN-027, IN-190). Not tried.
- **F-20** A part line is compared by draft element, not by slot spelling (IN-027, IN-199). Not tried.
- **F-21** Leftover CSS sees a separators setting as already holding the line (extra-aside-lists, extra-delivery-double-lines). Not tried.
- **F-22** A list wrapper is only styled when it sits strictly inside its card (MM-148, MM-187).
- **F-23** The card photo is paired so its hover zoom is read (EC-107). Not tried.
- **F-24** Motion follows a picture moved into the split column (extra:contact-hero-logo-tilt). Not tried.
- **F-25** Slider arrow shape is matched to the draft drawing (IN-079). Not tried.
- **F-26** A brand-colour icon is sized from the drawing it prints (extra-google-g). Not tried.
- **F-27** A style choice is judged on the whole painted look (EC-122).
- **F-28** The picked tile movement is compared (MM-095).
- **F-29** A 2px move is no longer treated as no move (EX-gifts-chosen).
- **F-30** The shop card price uses the heading font (EX-card-price-font).

### Saving values

- **F-31** Fill picks the accordion style from the draft items (flush, card or bordered) (EX-assurances-accordion, EC-125, EC-143, extra-faq-accordion).
- **F-32** text-decoration none is written on a part that renders as a link (EC-274).
- **F-33** An underline on the links only goes to the link setting (MM-151).
- **F-34** The footer button icon hover is no longer refused (IN-046). Not tried.
- **F-35** An entrance on a swallowed wrapper moves to the part that stands for it (EC-107, EC-259). Not tried.
- **F-36** A list item hover is not written a second time on the list (MM-034).
- **F-37** A list item padding is not also saved on the list root (MM-032).
- **F-38** A value read from the block root never claims a word part (MM-193).
- **F-39** A price drawn as one run gives its look to the From label (EX-card-price-font, MM-080).
- **F-40** A narrower screen value is written when a wider one would be inherited (IN-098-narrow-card, IN-176).
- **F-41** A CSS initial value never removes a declared size (extra:instagram-gallery, MM-194).
- **F-42** No tile height is added where the draft gives the tile a shape (extra:instagram-gallery).
- **F-43** A draft swipe row is saved as a scroll layout (extra:instagram-gallery).
- **F-44** Match its space is not written on the picture that sets the height (MM-046).
- **F-45** Position and offsets go to the block root (MM-078).
- **F-46** A border drawing goes to one of two twin parts, never a style without a width (EX-assurances-accordion, extra:help-faq-icon-double-ring, MM-066).
- **F-47** Leftover CSS matches a block that is its own root (IN-182).
- **F-48** Spacing rules are not copied onto a block part that holds more than the draft box (X-flow-eyebrow, EC-257).
- **F-49** A caption pushed to the bottom is not pulled back to the top (EC-073).
- **F-50** Offsets are never written without their position (EC-264).
- **F-51** Gap rows the block already draws are dropped and the real ones written (EC-114, X-layout-rows). Not tried.
- **F-52** One draft padding is not written as both padding and margin (EC-114).
- **F-53** A stacked tile height is not turned into padding (MM-154).
- **F-54** The pack tile number font is written (MM-154). **Cause not proved: trace first.**
- **F-55** A picked thumbnail with no scale is saved as 100 (MM-153).
- **F-56** The dot between Add to basket and the price is written (MM-160).
- **F-57** Skeleton-built testimonials get the matching card style too (MM-161, MM-178, MM-061).
- **F-58** The draft starting choice is saved (EX-gifts-chosen, extra:gifts-picked-pill, IN-118). Not tried.
- **F-59** Brands have 26px each side (EC-267).
- **F-60** The quote mark takes its colour, size, weight and font (IN-126). Not tried. **Cause not proved: trace first.**
- **F-61** Buttons the draft holds still do not lift (ALL-003, extra-mamas-submit).
- **F-62** The promise strip keeps the space after the sparkle (MM-029).
- **F-63** Opening hours rows are the draft height with one line under Sunday (IN-017).

### Records

- **F-64** A content band that is only drawn when set is still placed (MM-044, extra:promise-strip-spacing, MM-170).
- **F-65** WordPress core font-size presets are known to the writer (MM-161).
- **F-66** A legacy stand-in setting no longer ties with the real one (EC-301). Not tried.
- **F-67** Every setting record names its part, and border colours are valued per side (IN-126).
- **F-68** Settings carry their CSS property and state, and a gate enforces it (MM-049, MM-095, MM-080, extra-labels).
- **F-69** The timeline is calibrated in its horizontal and side layouts (IN-198, IN-098-cards).
- **F-70** Review card spacing is read from and written to the list (EC-257).

### Forms

- **F-71** The draft sent state and its words are read (IN-214). Not tried.
- **F-72** The file button colour is calibrated and written (IN-158). Not tried.
- **F-73** The unpicked pill is read as the resting look (IN-118).
- **F-74** A hover colour the block paints by itself is held at the draft resting value (MM-095, IN-118). **Cause not proved: trace first.**
- **F-75** The error tint and error text size are read (IN-153).
- **F-76** Required topic chips show their message and ring (IN-153).
- **F-77** An error clears when the field is corrected (IN-153, IN-215).
- **F-78** A filled valid field can keep its resting look (IN-215).
- **F-79** A sent view replaces the form (IN-214). Not tried.
- **F-80** The floating label starts where the typed text starts (IN-209).
- **F-81** Group headings get their own colour and type (IN-210).
- **F-82** Field label size, weight and colour are read into the form (extra-labels). Not tried.
- **F-83** The space before the required star is measured to the glyph (extra-labels). Not tried. **Cause not proved: trace first.**
- **F-84** The upload area is one dashed box (EC-LF-11). Not tried.
- **F-85** The character counter sits inside the box (IN-149). Not tried.
- **F-86** Progress bar and step pills match (IN-162). Not tried. **Cause not proved: trace first.**
- **F-87** The saved-as-you-go line is printed once (IN-162). Not tried.
- **F-88** Back button colours are never read from Next (extra-back-button). Not tried.
- **F-89** Form fields are spaced as the draft field grid (IN-165).
- **F-90** Continue stays at the right edge (IN-166).
- **F-91** Sticky footer settings are written only where the draft row is sticky (IN-166, extra-actions-rule). Not tried.
- **F-92** The line above the form buttons takes its draft colour (extra-actions-rule). Not tried. **Cause not proved: trace first.**
- **F-93** The gap between the consent box and Submit matches (split-banners).
- **F-94** The visit card shows the address, not the phone number (IN-216).

### Timeline and lists

- **F-95** A dynamic article list own choices are read (IN-129, IN-135, IN-230). Not tried.
- **F-96** Filter chips follow the draft order (IN-135). Not tried.
- **F-97** A colour field is never treated as a picture (EC-257).
- **F-98** Literal star characters become the rating (EC-257). Not tried.
- **F-99** Read the full review is written (EC-257). Not tried.
- **F-100** A field a rule has used is not used again as a subtitle (EC-073). Not tried.
- **F-101** A pinned full-width block keeps its width (IN-098-width, IN-176).
- **F-102** The pinned timeline pin length, travel end, width, gutter and row spacing are read (IN-098-pin, IN-098-inset, IN-188). Not tried.
- **F-103** No 218px gap under the timeline heading (extra-about-218px). Not tried.
- **F-104** The stacked timeline rule follows the card padding (IN-198).
- **F-105** A refused row gap is carried as the child margin (IN-198).
- **F-106** Every timeline card gets the photo layout, not only the first (IN-098-cards, IN-176).
- **F-107** The outlined year type no longer lands on the whole timeline (IN-098-bold, IN-176).
- **F-108** Numbered lists can draw their number inside the item (IN-182).
- **F-109** A list dot can centre on the whole row (IN-027, IN-190, IN-199). Not tried.

### Buy box and product

- **F-110** Pack tile hover moves the tile, not the whole picker box (MM-156, MM-205).
- **F-111** Gift card hover lifts 2px, not 3px (MM-204). Not tried. **Cause not proved: trace first.**
- **F-112** Photo to thumbnail gap matches the draft (MM-153, also-layout-product, EX-top-spacing).
- **F-113** Only the price is struck through in the RRP line (X-rrp).
- **F-114** The chosen pill colours and lift are filled (EX-gifts-chosen, extra:gifts-picked-pill). Not tried.
- **F-115** The phone and tablet gallery gap applies (EX-top-spacing).
- **F-116** The column gap also spaces the blocks above the price (EX-top-spacing, EC-114).
- **F-117** Space above each picker lands on its label row (also-layout-product, EC-114).
- **F-118** Space above the buttons and the payment line (EC-114).
- **F-119** Pill looks apply in every buy box layout (EC-112, EC-298, EC-117).
- **F-120** Size pills stay on one row at phone width (EC-261).
- **F-121** A swatch pill has 8px between swatch and words (MM-156, also-layout-product).
- **F-122** The colour name strip is the tile width (EC-111).
- **F-123** Colour tiles show a photo of the frame (content) (EC-111). Not tried.
- **F-124** The payment provider name stays bold (EC-260, X-layout-rows). Not tried.
- **F-125** Pack tile padding reaches tiles only (MM-156).
- **F-126** Swatches are round dots and chips draw none (MM-156). **Cause not proved: trace first.**
- **F-127** Unchosen flavour pills have no shadow (MM-156). Not tried.
- **F-128** Flavour rows lose the WooCommerce label margin (MM-156). Not tried.
- **F-129** The per-unit line under pack sizes can be hidden (EX-each-line). Not tried.
- **F-130** Assurance circles are 36px (EX-assurances-accordion). **Cause not proved: trace first.**
- **F-131** Gift box help text is 14px muted (EX-assurances-accordion). Not tried. **Cause not proved: trace first.**
- **F-132** No 32px push on tablet photos (EC-265).
- **F-133** Each product shows its own bullets and sizing words (EC-262). Not tried.

### Checkout

- **F-134** The allergen note link keeps its drawn weight (MM-139).
- **F-135** The gap between payment and the allergen note matches (MM-139, extra-C, also-layout-33). Not tried.
- **F-136** No zero margin is written where the draft spaces by gap (extra-A, also-layout-33).
- **F-137** The address two-column gap is written (also-layout-33).
- **F-138** The order line drops the glued 20 where the pack size comes from a variation (MM-212). Not tried.
- **F-139** Apply buttons keep their own width and the code field fills the row (MM-142, MM-188).
- **F-140** Coupon Apply shadow, code field ground and placeholder (MM-142, MM-188).
- **F-141** The discount box is always open (MM-142). Not tried.
- **F-143** Header words differ by width (MM-172). Not tried. **Cause not proved: trace first.**
- **F-144** Summary shows Free, not FREE (EC-271, extra-ec-checkout-delivery-row).
- **F-145** Collect in Birmingham stays on one line (EC-271).
- **F-146** No focus ring after a mouse press on a delivery card (EC-271). Not tried.
- **F-147** Sign in prompt can sit below the account block (EC-193, EC-270).
- **F-148** Sign in link weight, underline, border and prefix colour (MM-217, EC-270).
- **F-149** A filled floating-label field does not overlap its label (EC-202).
- **F-150** Summary rows are 29px apart (EC-193).
- **F-151** No blank box under the heading when stacked (EC-193, EC-280).
- **F-152** Summary placement is read at every stacked width (MM-192).
- **F-153** One summary at each width (extra-B, also-layout-33). Not tried.
- **F-154** The label and heading sit in the form column (MM-192). Not tried.
- **F-155** Summary closing line travels with the summary card (MM-199). Not tried. **Cause not proved: trace first.**
- **F-156** The secure payment line stays under the Pay button (EC-277).
- **F-157** A lost first press on Pay is told to the shopper (EC-281).
- **F-158** Pay button lift can be switched off (EC-278).
- **F-159** Terms link colour (MM-200).
- **F-160** One space between Pay and the total (MM-200).
- **F-161** A lifted step title leaves no cream patch (MM-140).
- **F-162** The chosen gift tile keeps its shadow (MM-219).
- **F-163** Gift tiles sit two across on a phone at the draft size (MM-219). **Cause not proved: trace first.**
- **F-164** Gift note typed text and label spacing (MM-193, also-layout-33).
- **F-165** No counters where the draft draws none (MM-193, MM-225). Not tried.
- **F-166** Order pictures are 72px with no 16px under the first one (MM-187, EC-273).
- **F-167** The variant line sits under the name (EC-273).
- **F-168** The order confirmation picture is 56px with its frame (MM-148).
- **F-169** The Paid label is bold and on the total baseline (MM-148). Not tried. **Cause not proved: trace first.**

### Shop and filters

- **F-170** Shop filter blocks name their draft elements (EC-303). Not tried.
- **F-171** The Polarised only switch is visible (X-polarised).
- **F-172** Brand search is one box (EC-089).
- **F-173** Brand tick boxes are white (EC-089, EC-252).
- **F-174** The Gender row has a white ground (EC-249).
- **F-175** The All chip has its shadow and chosen chips lift (EX-chips-chosen).
- **F-176** The filter chip row starts at the page edge (EX-chips-centred).

### Other blocks

- **F-177** A card with a whole-card link can still hover its photo (EC-107).
- **F-178** Gallery tile mode applies only from the device that has a tile height (EX-footer-gallery, extra:instagram-gallery).
- **F-179** The next card peeks at phone width (MM-062). Not tried.
- **F-180** Slider arrows sit where the draft draws them at each width (MM-062).
- **F-181** Picture tile caption settings go to the slots of the overlay card (EC-073).
- **F-182** Picture tiles get their shape, fade and no-photo ground (EC-073).
- **F-183** The hero fade is paired to its overlay part (extra-hero-overlay). Not tried.
- **F-184** A hover the pointer can never reach is not written (EC-073, EC-301).
- **F-185** The picked tile offset does not stack with the hover move (MM-095).
- **F-186** The testimonial card dashed footer line (MM-161). Not tried. **Cause not proved: trace first.**
- **F-187** A tab that is itself a grid keeps its grid (EC-263, EC-122). Not tried.
- **F-188** Sizing drawings are kept as pictures (EC-264).
- **F-189** The current dot does not overlap the next (extra:carousel-dot-overlap, IN-079).
- **F-190** The brand strip is full width while it moves (IN-062).
- **F-192** Grid columns paint the grid, not the wrapper (IN-137).
- **F-193** Lens note icon disc is green (EC-LF-03).
- **F-194** The floating WhatsApp button stays shown (extra-fab-hidden).

### New settings

- **F-195** The guest line can be hidden (MM-217, EC-193, EC-269).
- **F-196** Account description line under the tick box (MM-218, EC-193, EC-269). Not tried.
- **F-197** Dashed create account box (MM-218, also-layout-33). Not tried.
- **F-198** Country is hidden when the shop sells to one country (EC-269). Not tried.
- **F-199** Name and city/postcode stay side by side on phones (EC-193, extra-ec-checkout-address-columns).
- **F-200** A label can be hidden once the field is filled (EC-202). Not tried.
- **F-201** Delivery options can sit inside the address box (MM-220, also-layout-33).
- **F-202** Gift tile gap (MM-219, also-layout-33).
- **F-203** Gift note box padding (MM-193).
- **F-204** Gift prices line size and tick (MM-193, MM-225).
- **F-205** Step 3 title changes when the order is a gift (MM-225).
- **F-206** Count badge can be hidden (EC-273).
- **F-207** Price slider label colour and 8px track (EC-250). Not tried.
- **F-208** Filter heading gap, chevron and count (EC-253). Not tried.
- **F-209** Filter chip label and count gap (also-layout-shop).
- **F-210** Filter chips stay on one scrolling row on tablet and phone (EX-chips-wrap).
- **F-211** Price row gap on product cards (also-layout-shop, X-layout-rows).
- **F-212** One dot per view on the testimonial slider (extra:carousel-dot-overlap). Not tried.
- **F-213** Quote mark at the end of the stars row (MM-061).
- **F-214** Quote top margin and organisation line type (IN-213).
- **F-215** Business address bar look (EC-254).
- **F-216** The whole icon circle moves on hover (IN-046).
- **F-217** Icon circle border on buttons (IN-046). Not tried.
- **F-218** No 1px sideways scroll on a small phone (also-button-past-320).
- **F-219** The picked thumbnail can lift like the draft (MM-153).
- **F-220** The promise strip sparkle can be the draft size (MM-029).
- **F-221** The RRP line takes the draft colour at full strength (X-rrp).

### Site options

- **F-222** The clone sets the shop options the draft checkout implies (MM-218, EC-193, EC-202, EC-269, EC-271, extra-ec-checkout-delivery-row). Not tried.
- **F-223** City and password words come from the draft (EC-193, EC-269).
- **F-224** The arrival line under each delivery option (MM-143, MM-220). Not tried.
- **F-225** The price slider uses the thin look (EC-250).
- **F-226** The shop page takes the draft title (X-breadcrumb). Not tried.
- **F-227** The footer address keeps its lines (EC-283, extra-footer-address).
- **F-228** A draft link of # gets its destination (EC-223). Not tried.
- **F-229** Privacy and Terms become links (extra-privacy-terms). Not tried.
- **F-230** Subscribe & save is not marked as the current page (extra:footer-subscribe-current).

### Checks

- **F-231** Test products do not show on a clone (X-finish-photo-404). Not tried.
- **F-232** On hover, record every element that moves (EC-301, MM-205). Not tried.
- **F-233** A short list of missing, extra, unreadable and wrong-font words (IN-118). Not tried.
- **F-234** Every leftover CSS rule must match something (IN-182).

## Clean-up round, found by the trial

- **Checkout, step 1's title sits 2px under the heading on a shop with no wallet buttons, and its line will touch the wallet divider on one with them.** Each step's margin includes the next title's rise above its box line (22 + 14.5px), but the first step has no step before it: `sgsExpressRuleMargin` is written with a bottom of 0, where the draft has the form's 22px gap plus that 14.5px rise. Fix: the wallet divider reads the gap below its group plus the next box's line drop (`lib/fill-part-look-page.mjs::stackGap`'s sum). Prove it on a shop that draws wallet buttons; the local clones draw none.
- **Checkout, to judge on the reclone:** the discount field's border (looks 3px), delivery options without their "Arrives" lines, the "create account" words 10.8px off the middle.
- **Contact, Mama's:** the question item's 0.25s ground and shadow fade, the WhatsApp card's `whatsapp` link target, the email card's hover, the category label's size (refused as `reach-only` though `categoryEyebrowFontSize` exists).

## Clean-up round, found by the reclone (Eye Care)

Trial Fill: `node A:/sgs-tmp/m26/ft.mjs run-ec eye-care-ward-end <surface> 5393 local-mediatest-ec-base <label>` with `SGS_FRAMEWORK_DB` and `SGS_NODE_PATH` set (a skeleton copied elsewhere needs its `.inventory.json` beside it, or the Fill loses settings), compared by `A:/sgs-tmp/m26/fdiff.py <surface> <label>`.

**Built and pushed (`8897b60a1` and the commit after it; DB `fw17.db`), not yet seen on a re-cloned page:**

- **Black "Save" pill, black "In stock" line, tag without its colour.** A setting alone on its part had no place to be checked against, so the block root's text colour landed on it. Two halves: every setting of one part is filed under one name (`extract-signatures.py::_one_name_per_part`; 48 parts had two; gate `check-typography-family-has-part.py` pass 4), and a lone setting is checked against its own slot (`fill-part-pairing.mjs::loneHome`, inherited properties only). Trial: pill cream, stock green, checkout unchanged.
- **"Add to bag" 48px, draft 56px.** The basket bar's button settings were calibrated on every button of that class, so the two sets were ambiguous. `setting-record.mjs::rowPaths` leaves out an element outside the place a rule names only where a setting filed under another part paints it: the record keeps one selector per part and state, so a menu link's hover colour, recorded with the accordion row's rule alone, still belongs to every link. Check of every setting on all three sites: `A:/sgs-tmp/m26/sd3.mjs` (18 settings change, all in the basket bar and the mega menu's drawer links).
- **Brand label and Save badge hidden behind card photos** (from `cf1fa0a0f`): `product-card/style.css` keeps the labels over a raised photo link.
- **Shop and checkout options never written by a reclone** (10 checkout points on Eye Care, Mama's "Arrives" lines and mobile field): `site-run-shop-settings.mjs`, called by `site-run.mjs::settingsStage`. Already applied to Mama's practice copy; and to Eye Care's, with the address lines on Eye Care's and Indus's.

- **Questions keep the block's 20px side padding (draft 0).** Fill took back the accordion's `flush` preset after the headers' 0 had been judged equal to it, because the draft's last row has a bottom line the preset leaves out; the item saves that line itself. `fill-child-held.mjs::childHeldWrites` no longer counts a side the inner block's own box setting saves. Trial (help, product): `flush` stays.
- **One name per part.** A part had two names (its key in `block.json` and its CSS class) and settings were filed under either. Every setting is now filed under the key (`extract-signatures.py::_one_name_per_part`), which the motion settings already use, and the route's rules use the same names; a gate (`check-typography-family-has-part.py`) and `tests/part-locator-gaps.test.mjs` refuse a second one.
- **Pricing table:** the unused `__title` class is gone from its CSS and render (no plan ever printed it).

**To build, cause known:**

- Site details (footer address on two lines, help card's sentence) are written only by the foundation step, never by a reclone.
- Accordion: a side the block pads by default (20px, 16px on phones) is calibrated as 0, so the draft's 0 settles as equal; the typed "+" (22 to 24px, weight 300, its line height) is not read into the icon's size and stroke.
- No finder in the draft for the picker label row (`pickerGroupGap`) and the tab panel (`panelPadding`), so neither is read.
- Reviews: `gap` read from the root closes the 16px between cards; stars 83px wide (draft 71.5px).
- Hidden hover: `fill-motion.mjs` writes a zoom the draft's pointer never reaches (shape tiles); `apply.mjs` already tests that (`apply-reach.mjs::reachableIndex`). The product photo's own hover zoom sits in an opened branch the inventory never reads.
- `sgsShopSliderTrackSize` not written; the thin slider's 15px top margin; instalments line 4px (draft 14, the column's gap left out); instalments `<strong>` look; size pills' padding; `accordionStyle` flush.
- The lens flow's dashed upload box is written on the step as well as the field.
- Card photos: `imageFit: fill` on a non-square photo, the colour grade and the ground of the draft's background-image box are lost.
- Contact button full width on phones (`stretchButtonsNarrow` never written).
- **Checkout, the rest:** `sgsColumnGap` not written (form 646.4px, draft 648px); the root's 24px top padding never read as differing (`sgsCheckoutRootPadding`); `login_prefix` and `login_link` paint only the inline prompt, not the one below the block; empty-field words at 75% opacity; the stacked summary 15px too low; the country field hides only on a shop that sells to one country.
- Price line height 18px on home cards (draft 27px); ticks 14.5px (draft 12px).
- Settled or data only: photos of swatches, missing stars (test products have no reviews), Google wordmark, Privacy and Terms, WooCommerce's registration paragraph.

## Clean-up round, found by the reclone (Indus)

Worst first; each has its cause and proposed fix in the package files.

- **List numbers show twice** (Terms and every numbered list): `icon-list/render.php` keeps the browser's own number on beside the drawn one.
- **About and Our Story, the pinned timeline is unusable:** a two-column list went into `entryWidth`, which holds one length, and `cardWidth` took `auto`. Timeline titles touch the date circles on Home.
- **Forms:** after an empty send labels and messages are nearly invisible (the resting look saved as the error look); contact labels 13px, draft 17px; field gaps are 0 because a wrapper stops the gap reaching the form; unpicked contact pills are white on white; later steps of the trade form lack label position and placeholders.
- **Footer dots** 21.3px, draft 16px; **service cards** lost their white glow; **testimonial dots** 36px below the card, draft 22px.
- The site's details (address on its lines) are written only by a new site's set-up step, never by a reclone.

## Mama's 26 December reclone (`e1`): proposal (nothing is built until Bean agrees)

Built 13:04, 22 of 23 parts. Tools and measurements: `A:/sgs-tmp/m26`. Each cause was read from the stage's own record and checked by a separate verifier. "Tab" means the draft's value was put on the clone in a browser tab and the fault went; no code change has been tried in the route.

1. **One draft box, two clone parts, each given the box.** Question rows 88px, draft 60 (tab): the header holds the height and leftover Custom CSS repeats it on the title inside. Pick box with a second square 3px frame (tab): `fill-part-css.mjs` drops the border width, held by another part, but still writes its style and colour. Gift step in a second card (not tried): `sgs/gift-order` takes the draft fieldset the WooCommerce step card already draws. Fix: the owner of each draft box is decided once and recorded, and every writer, leftover CSS included, asks it; a border's width, style and colour are decided together, except `border-style: none` and a colour whose width a setting holds. The holder differs by case (`rootApartWrites`, `childHeld`, `fill-line-part.mjs`), so there is no "outermost wins" rule. Look-back: `af695bc99` woke dead rules and was checked only for matching something.
2. **A value read from, or judged against, a different box from the one it belongs to.** Contact labels 16px/400, draft 15px/700 (tab, both ways): F-82 worked, then `9b1ab1429` added per-field label settings that Fill filled from the `<input>`. Related cards without padding (tab): `fill-config.mjs::liveReads` moves only the clone side to the card body, so its 16px is compared with the draft card's 0; the trial that normally refuses the write timed out, and `lib/trial.mjs` keeps a write whose trial errored. Gift note fields 13px, draft 16px: a field outside a form has no input font-size setting. Fix: every value carries the draft element it was read from and later stages compare with that element; a container still compares its root with the inner band; an errored trial runs again, and if it cannot run the earlier value stays and is reported.
3. **A value that does nothing in the draft is copied to where it does something.** Card photos stretched on shop, product and gifts (tab): `object-fit: fill` read off a `div` with a background picture; `inert.mjs::appliesIn` does not know replaced elements. `f09bba155` gave Solve reach to the photo. Phone summary words centred (not tried): Fill wrote `sgsBarWordsTextAlign` from a button whose words hug their width. Fix: one shared question for every writer, taught both cases; a background picture's fit comes from `fitOfBackgroundSize`.
4. **Unexplained space is carried as a margin.** 804px (768: 1,013; 375: 1,005) under the product's short line (tab, both ways) and 108px under the gift switch: `carriedGaps` reads any space between two saved neighbours as a removed wrapper's margin, though the buy box draws its own parts there. The comparison then excused it: `compare.mjs::BOX_HELD` looks at the pair only, while the next pair's position row stayed open. Fix: carry only where the draft draws nothing in that space (`extrasBeforeCount`, `extrasBeforeCartCount` state the areas); excuse a margin only when the following pair's position is closed.
5. **One job done by two pieces of code, fixed in one.** Colour dots on the Chips choices (`pickNoSwatchGroups` is read by `configurator.php`, not by the option picker); 2px under the flavours title, draft 10 (`pickerLabelGap` omits `.sgs-buybox-pick__group-title`); help page refused (`skeleton-write-units.mjs::buildAccordion` skips the move to `decided`; `f535c5430`'s test asserted the wrong place). Not tried. Fix: extend the shared pattern `groupStyles` already uses; one last step over every finished skeleton moves painting settings to `decided`.
6. **A movement's whole angles are added to a resting angle.** Order confirmation tick ends at -16 then jumps to -8 (tab: now -40, -5.9, -8 as the draft). Fix: the entrance writer takes the resting turn and shift out of each keyframe and divides out the resting size, only where the draft's keyframes replace the resting property. It was built (`f917fd500`) and never acted (fault F8 of the record).

Small: recipe ticks 11px low because the icon's wrapper stretches in the grid row (tab); delivery price top-aligned; last bag line touches the discount field (`sgsCouponSectionMargin` exists and is not written).

**Changes to how we work:** compare each brief with what was built before a reclone; run the skeleton lint over every client's joined skeletons in the tests; when a fix wakes old values or opens a new target, list what now changes on the page; a short report of only what a visitor could see (place, size, words, type, colour, pictures, movement), because the run ends with 10,361 open rows; accepted differences stay in `qa/divergences.json`.

Basket and sign-in pictured: nothing new. Next: Eye Care's and Indus's faults join these groups when their reclones finish.

### Eye Care's `e1` reclone, and Mama's late finds (26 December, same rules: propose only)

Found with `A:/sgs-tmp/m26/vis.mjs` (only what a visitor could see), `dead.mjs` (saved rules that reach nothing on their page) and the Fill and Solve records. A tab trial was made only where it says so.

| What a visitor sees | Where the value goes wrong | Joins cause |
|---|---|---|
| Eye Care checkout: 40px between the delivery cards and the address fields, draft 12px | One draft section is two WooCommerce steps, and each takes the section's bottom space | 1 (one draft box, two parts) |
| Mama's gifts, shop and related cards: the tag on the photo is 4px larger with a faint shadow | Fill settled `padding` and `box-shadow` as "equal to the block's default", measured with the tag in the card body; on the photo `product-card/style.css` paints 6px 12px and a shadow | 2 (judged in the wrong place) |
| Mama's product: pack prices letter-spaced 0.26px, draft none | `lib/block-sheet.mjs::sheetOf` reads `buybox/style.css` only; `option-picker/style.css` paints the 0.02em, so Fill settled "the block already paints the draft value" | 2 |
| Eye Care shop: "16 frames" near black, draft grey; sort box text | The rule is saved, but it looks for `.wp-block-woocommerce-product-results-count` inside the element that already is it. `af695bc99` checks the parts of SGS blocks, not a WooCommerce block's own root. Same shape: `.product-card` and `.sgs-media-el` on their own roots, the trust bar's badge label padding, the WhatsApp icon | 2 |
| Eye Care contact: labels saved `monospace` and black (hidden today) | Read from the `<textarea>`, as Mama's labels were | 2 |
| Eye Care home: product photos `object-fit: fill` | Solve compared the picture with the draft's plain box, whose `object-fit` does nothing | 3 |
| Mama's product: prices of the packs not chosen are faded to 72% | Known to Fill (`property-not-written`): `opacity` is not in `fill-part-css.mjs::WRITES` and there is no setting | 7 |
| Eye Care product and Mama's recipe: ticks 6 to 20px low beside wrapped text | Known to Fill ("markerAlign holds center; none paints flex-start"): the setting offers the middle only | 7 |
| Eye Care contact: message box 142.5px tall, draft 120 (126 with the line it sits on), so the form is 16.5px taller | The setting `inputLineHeight` exists and was saved on `d1`; on `e1` the new label settings took the box's own reading, so it was refused (the row "Form labels" below) | 2 |
| Eye Care product: size boxes 55.6px tall, draft 50; size words spaced, and not faded when chosen; shop: brand names 400, draft 500 | No reader takes the looks of the size words (`pick-sub-label` is only asked whether it exists) or of the brand rows | 7 |

**Cause 7, new: the tool knows it could not copy a look, and the note is lost.** A look with no setting, or one no reader takes, becomes a line in Fill's `unmapped` list; the newest Mama's and Eye Care runs hold 11,646 such lines, nearly all harmless, so nobody saw these. Fix: add the missing choices through the shared helpers (list icons at the top; opacity in the part rules; field line height; the size words and brand rows read like every other part), and have the reclone keep only those lines whose look differs on the finished page.

Not faults: the white card ground and the letter's ground on Mama's gifts page (painted on a second layer the list did not read, `vis.mjs` corrected); Eye Care's shop photos without the colour grade (the draft tints one stand-in photo per product). Still small: the Price filter group 8px taller; the "+2" chip's border; "Which size am I?" underline colour.

### Who caused it, why here and not there, and what the rule does everywhere (26 December)

Bean, 26 December, about 14:40, verbatim: "I'm not really happy with your proposal because I need to know if your work is the cause of some of these issue or not and what actually causes these issues in the db, stages of the pipeline, framework/block code or even if the draft has mistakes that cause it. And, we need to know the symmetry breakers to truly find root causes and universal solutions. Like in one example i previously had issues with some accordions getting the wrong symbols and motion but others on the same site cloned that fine so we needed to work our what specifically was causing the issue because the root issue before that point could explain the problem but not the reason there was a problem in one place and not a problem in the other. And this can be applied to all of them even if they are regressions like the giant gaps which never existed before, maybe just rolling it back would unfit some other items so we need to see what the effects of these mechanisms and logic are universally". Every fault in the next proposal therefore states: whose change and when; where it sits; the working twin and the exact difference; how often the rule fires and how often it is right; a fix aimed at that difference. Build and roll back nothing before Bean agrees.

Runs compared: 24 December, 25 December, `d1` and `e1` (each run's `run.json::commit`). Tools in `A:/sgs-tmp/m26`: `hist.py`, `cssw.py`, `held.py`, `carried.py`, `fall.py`, `newparts.py`, `share.py`, `trv.py`, `uni2.py`.

**What the faults share.** An older weakness did no harm until a correct change of the last wave gave it something to act on. Naming a part for a new setting made it readable: 50 parts were written for the first time on `e1`; the form label (8 blocks), the pick box, the gift fields and the summary bar's alignment came out wrong.

| Fault | Trigger, and the older weakness | Working twin, and the difference | The rule everywhere | Aim of the fix |
|---|---|---|---|---|
| Giant gap, Mama's product | Mine as the trigger. The margin was written on every run since 24 December and set back to 0 by Solve until `e1`; the last wave put the line itself in the right place, so the excuse rule `BOX_HELD` (`d5f7e4c4a`, 9 October) closed its margin row. `carriedGaps`: `59d07f3c8`, 10 December | The gap under the gift switch is written the same way and was still set to 0, because the switch's own rows stayed open. Elsewhere a carried space is right where the draft draws nothing between the two saved neighbours; here it draws the choices | 462 rows excused on the three sites, 209 of them bottom margins; 33 of those (21 separate places, 17 on Indus page titles) are wrong. Rolling it back would reopen about 176 right rows | Carry no space where the draft draws any element between the two neighbours; excuse a margin only when the next item's own position is closed |
| Form labels take the box's words (16/400 for 15/700) on all three sites, and the message box loses its line height (143px for 120) | Mine, `9b1ab1429`, 26 December: the new per-field label settings name a part with no address in the draft, so the reader falls back to the field's own element, the `<input>`, and the label settings now win that reading from the box's own (`inputLineHeight`, saved on 5 forms on `d1`, refused on `e1` as `unpaired-part: labelLineHeight`) | Mama's gifts page: the same fields outside a form are corrected afterwards by `fill-form.mjs`, which reads the `<label>`. Inside a form the form block already saves the right value (Mama's send form: 15px), and the wrong one on each field overrides it | The fall-back to the block's own element was used 1,690 times; about 1,420 are older and stand. About 263 label writes are new and wrong | A reading taken from the block's own element belongs to the setting of that element, never to a part's; a label's look comes from the element holding its words (`rel: "label"` locators exist: `fieldLabel`, `field-label`); inside a form a field writes a label setting only where it differs from the form's |
| Pick box in a second frame | Mine, `668801daf`/`82c1666a4`, 26 December: they gave the outer part `configurator-area` (`.sgs-buybox-pick`) a look of its own. The draft has one box, `Product/32#0`, already saved on the inner part `picker-box` (`pickerBoxBorderWidth`, colour, radius, padding), so the outer part was given the leftover line style and colour | Every other picker part (tiles, chips, options) has a draft element of its own | 225 box looks on the three sites: 153 shared ones are caught, 65 share with nobody, 7 carry no address (all gift parts, one of them right: the note's own border). The guard in `fill-part-css.mjs` misses this one because the `pickerBox*` settings have no resting row in `setting_placements` | One draft box goes to one part of the clone, the one whose settings hold it; a second part read from the same element gets none of the box (ground, border, corners, shadow, padding). Every box look carries its draft address |
| Gift fields in a second card: checkout, basket, bag drawer (twice; there also in the handwriting face) | Mine, `173af4bb1`, 26 December, a setting for the space between the fields. At checkout it reads the whole gift step (`fields: {from: giftStep, self: true}`); in the basket and drawer it borrows the note field's box (`sameAs giftNote`, `716dd3cd4`, 13 December) | Product page: the draft has a box of its own round the fields | Two of the 7 looks without an address (row above) | The same rule as the pick box: one draft box, one part. The borrowed reading keeps the address it was borrowed from, so the rule can see it |
| Question rows 88 for 60, 100 for 68, Mama's home and product | Mine, `af695bc99`, 26 December. The rule "title 60px" was written on every run and matched nothing; it now matches with or without a heading wrapper | The draft's button holds the words bare (`{{ f.q }}`), so the title is read from the button itself and takes the button's height. Mama's help and contact, Eye Care (which also has a least height, 56px) and Indus wrap the words in a `<span>` and get none | That commit woke 15 rules on the three sites; 13 change nothing, 2 do harm, both here | A part's words with no element of their own take only what words carry (font, colour, spacing of letters), never the box of the element they sit in (height, padding, border, ground) |
| Related cards without padding, Mama's product | Not mine. The wrong 0 is proposed on every run | The shop card gets the same proposal and the trial rejects it every time. The related card's trial timed out on 24 December and `e1`, and a trial that errors keeps the write | 7 errored trials in five days, all Mama's; 3 of them would have been rejected | Compare the card body with the draft element it was read from; an errored trial runs again, and failing that the write is dropped and reported |
| Card photos stretched, Mama's and Eye Care | Mama's mine, `f09bba155`, 26 December, which gave Solve reach to the photo. Eye Care older: Fill wrote it on `d1`, Solve on `e1` | Eye Care's shop card photo is not compared at all; a draft `<img>` is read correctly | `fill` written in 14 places on `e1`: 11 visible photos, all wrong; 3 drawers, no effect | One question, asked by both writers: does this property do anything on the draft's element. The test exists for one writer: `part-look-resolve.mjs::paintsOwn` refuses `object-fit` unless the draft element is a picture |
| Phone summary words centred, Mama's checkout | Mine, `bdd8f5355`, 26 December, new settings for the bar | Every other alignment goes through `part-look-resolve.mjs::paintsOwn`; a button's own centring on words that hug their width does nothing | 14 kinds of centred setting on the three sites; only the bar's two are new | The same shared question |
| Order confirmation tick ends at -16 | Mine, 25 to 26 December: the draft's three-step turn is now copied, on top of a resting turn already saved | Mama's other entrances on a tilted item only slide and fade, so adding the tilt is right there | One entrance on the three sites turns an item that also rests at an angle | Take the resting angle out of a movement that itself turns |
| Help page refused, Mama's | Mine, `f535c5430`, 26 December | Eye Care's and Indus's answers slide open; Mama's opens at once, the only case that gives the 1ms value | One skeleton of all three sites | The skeleton's own decision goes in `decided`, in one last step for every builder |
| Dots on chips; 2px under the flavours title | Not mine; my settings `pickNoSwatchGroups` and `pickerLabelGap` reach one of the two pieces of code that draw them, so the fix was half made | The ordinary option picker's title takes the space; the pick-a-set title (3 November) is another class | - | The setting reaches both |
| Tag on the photo 4px larger; pack prices spaced and faded | Not mine: `product-card/style.css` (10 June), `option-picker/style.css` (24 September) | The same tag in the card body, and the picker's other words, whose styles are in the sheet Fill reads | - | Judge "already the default" where the part is drawn, with every sheet that paints it |
| Ticks low beside wrapped text; "16 frames" colour; delivery to address gap; bag line touching the discount field | Not mine: the same on every run kept. The tick setting (`aec10728c`, 25 December) offers the middle only | One-line list items; parts inside a WooCommerce block, not its own root; steps that are one section each in the draft | - | See the table above |
| Dark line above the button, Indus contact and trade application (#2C3E50 for #EEF2F5) | Mine, `dd70f6f90`, 26 December 06:30: a setting placed only from its database row loses to one the record measured. The line's own setting `actionsBorderTopColour` was never seen to paint (its test draws no line), so the colour went to `actionsStickyBorderColour`, which paints only on a stuck bar | The timeline's padding, the case the rule was built for: there the unmeasured setting really was the wrong one | 13 settings in 106 blocks can lose this way; two were written on the three sites, one right (timeline), one wrong (here). Proved both ways: with the rule off the same call returns `actionsBorderTopColour` | A setting measured only while a switch is on is no rival when the switch is off; and the line's colour is recorded with a line drawn, so it counts as measured |

A second reader checked every row against code and records (no browser); its corrections are in the table.

**Settings the last run saved and this one did not** (`lost.py`, `lostwhy.py`): 152 values of 46 kinds. Most are right to go: 58 already show the draft's value, others moved to a newer setting or were a planned change. Measured on the clone and fine: field size, saving badge, filter chips. Visible: the message box (row 2) and the dark line (last row). Also fine: the WhatsApp card's line heights; the second button on Mama's gift cards went on purpose ("Pick flavours" stays).

**Tried on the clone's own page, and the fault went:** question rows, pick frame, labels, related padding, photos, gap, tick, list ticks, gift fields at checkout (box off: fields 587px wide as in the draft, 531 before), message box (line height 1.2: Eye Care 120 as in the draft; Indus 160 against 166 in the draft and 174 now, so the value should be the font's own line, not a flat 1.2), dark line. **Not tried:** gift fields in the basket and drawer, summary words, help page check, dots on chips, 2px under the flavours title, tag size, pack prices, hint lines.

**Rolling back** cures no fault cleanly: each of my changes also put something right (13 of 15 woken rules harmless, 176 of 209 excused margins right, the timeline's padding), so the fixes aim at the breaker.

### Indus `e1`, first look while its comparison still ran (26 December, 15:13; pages at 1440 only)

All 29 pages were read with `vis.mjs in <page> 1440` (its address list now comes from `page-map.json`). Indus is close to the draft.

- **Form labels** on careers, catalogue, contact and the trade application form (all steps): the row "Form labels" above. 4 forms, about 40 fields. Contact 17px/400 for 600; careers and catalogue 15px/400 for 13.5px/700, which makes those forms 16px taller and moves everything below; the CV label 19px. The finished Indus site has them right.
- **Hint lines** under two trade form fields are 13px, draft and finished site 15px (cause not traced: no help-text setting is written).
- **Greys** #5e6873 and #8793a0 come out #68727c on the trade form's hints, saved line and later step names; the finished site shows the same #68727c, so not a clone fault.
- **The wrongly excused margin** (first row above): on catalogue, FAQs, terms and others the space under the page title is 28px or 40px, draft 0, and the next item is 5 to 11px out.
- Not faults: tags, chips and step numbers "without a ground" (the label block paints it on `::after`, and a card's film layer was read as its ground; pictures match).
- **All widths and the final comparison are in** (41 reports in `reports-e1/in`). Cured since `d1`: About and Our Story cards, terms numbers, timeline spacing, question lists, blog cards, footer address and dots. Still open: labels, the dark line, "Reply by" on a line of its own above its pills (f32, not built), hint lines, Our Story's end position (133px, known).

Method lesson to put to Bean as wording for root `CLAUDE.md` "Finding a cause": before naming a cause say (1) whether earlier runs had it and which commit made it show, (2) a working twin and the exact difference, (3) how often the rule fires on all sites and how often it is right; and after a correct fix, list what it newly lets through.
