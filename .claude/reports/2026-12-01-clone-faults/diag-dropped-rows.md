# Which dropped values matter (Mama's Munches, Fill runs 2026-11-28 to 2026-12-01, code 637bf642f)

## Answer

Of 3,468 dropped rows, 2,236 (64%) are false alarms, 592 (17%) are hover, timing or motion only, 246 (7%) cannot be decided from the files, and at most 394 (11%) are visible differences. The 394 cover 169 distinct (block, part, property) combinations, and that figure is an upper bound.

Six defects in how rows are raised produce about 2,000 of the 2,236 false alarms. Fixing them would take the register to about 1,500 rows without changing any page.

Of the run ledger's four other loss lists, "unread" (4,184 entries) and "build dropped" (1,562) add no real visible loss, "apply dropped" (551) adds one, and "skeleton dropped" (2,838) adds 338 real rows, mostly on the product page; the sections near the end give the evidence. The shares above are for `unmapped.json`.

## How far to trust the split

The split comes from fixed rules in `E:/sgs-tmp/tmp-review/gap-classify.py`, applied to all 3,468 rows. Nothing was rendered, built or re-run, so every cause below is shown in code, setting records, the framework DB or the filled trees, not reproduced.

The only ground truth is the first-round Solve walk (a live draft-against-clone comparison) of header, footer and drawer menu, made 2026-11-28, so older than the newest Fill runs. It covers 245 resting rows:

| Verdict | Walk saw a difference | Walk saw none | Reading |
|---|---|---|---|
| noise | 2 | 114 | The noise rules are about 98% right (45 of the 114 on parts the walk compared, 69 on parts it did not) |
| real | 11 | 44 | Only 11 of 29 rows on compared parts were confirmed (38%); 26 more sit on parts the walk never compared |
| behaviour | 19 | 30 | Mostly resting transition timing, which does differ |
| unclear | 0 | 25 | Leans towards noise |

So treat "real" as "not shown to be invisible". No body page has a walk, so the largest real groups (product card, choice flow, accordion) are unverified.

Hand checks: all 635 text and heading default-state rows sit on nodes with no shadow setting; all 92 presence rows sit on nodes whose marker or badge style already hides the icon; no node sets `sgsTimeText`; 17 of the 22 unplaced motion records were read; the accordion padding defaults were read from its stylesheet.

## Mechanisms with 20 or more rows

Shares: (a) real visible difference, (b) noise, (c) hover or motion only, (d) unclear. All rows classified, not a sample.

| Mechanism | Rows | a | b | c | d | Emitted by | What it really means |
|---|---|---|---|---|---|---|---|
| default-state | 762 | 0% | 88% | 12% | 0% | `lib/fill-state.mjs::holdDefaults` | "The block changes this on hover or focus by itself." For 621 text and heading focus rows it does not: the only evidence is the side effect of `shadowLiftOnHover`, which draws only on a block with a shadow |
| unpaired-part | 738 | 22% | 78% | 0% | 0% | `lib/fill-part-pairing.mjs::unpairedPart`, raised in `lib/fill-resolve-element.mjs::fillElement` | A value read on one element was offered to another part's setting and refused. The refusal is correct; in most rows the element already showed the value |
| no-setting | 716 | 19% | 38% | 26% | 18% | `lib/resolve.mjs::noSetting`, raised in `fillElement` | No setting paints this property here. Includes defaults, zero-size shadows, values held on a sibling part, and transitions |
| motion record, no home (J, A, RM) | 253 | 0% | 91% | 9% | 0% | `lib/fill-motion-account.mjs::silentRows` | 22 script records, each repeated on up to 15 pages |
| "holds its items in sgsTimeText" | 249 | 0% | 98% | 0% | 2% | `lib/fill-list-content.mjs::listContentWrites` | The time-of-day greeting option on text, heading and label is mistaken for the block's list (6 of the rows are product-card pack sizes) |
| timing-no-home | 126 | 0% | 0% | 100% | 0% | `lib/fill-timing.mjs::timingWrites` | No setting for the resting transition speed or easing |
| reach-only | 107 | 29% | 71% | 0% | 0% | `fillElement` | Same pattern as unpaired-part, for inherited values |
| presence "hides ... no setting hides it" | 92 | 0% | 100% | 0% | 0% | `lib/fill-presence.mjs::presenceDecisions` | Marker or badge style already hides the icon |
| "no setting prints text in" | 89 | 0% | 82% | 0% | 18% | `lib/fill-presence.mjs::textDecisions` | The words are held in child blocks or list items |
| motion record, not recognised (TR, PS, A, K) | 88 | 0% | 0% | 100% | 0% | `silentRows` | Mostly hover transitions on elements that have hover settings; whether the hover already matches is unproven |
| conflict | 55 | 15% | 7% | 13% | 65% | `fillElement`, `lib/fill-resolve-element.mjs::ownerKeeps` | One setting, two different values (row and column gap, two copies, two variants) |
| shape | 44 | 95% | 0% | 0% | 5% | `lib/resolve.mjs::foldFamily` and others | The setting exists but cannot take this form |
| no motion support | 24 | 0% | 0% | 100% | 0% | `lib/fill-motion.mjs::motionWrites` | Accordion item state transitions |

## Root causes behind the real rows

Ordered by distinct (block, part, property) faults. Sizes are the smallest plausible.

| # | Cause | Rows / distinct / elements | Confidence | Proposed fix | Size |
|---|---|---|---|---|---|
| 1 | Inner parts have no text setting of their own (choice-flow question 43 rows, product card 40, icon list 36, accordion 20, testimonial 12), and they get no Custom CSS fallback: `lib/fill-residual-css.mjs::classifyRow` sends every unpaired, reach-only, conflict and shape row to "route", even when no setting holds that part | 192 / 74 / 84 | Mixed: line-height alone is 58 rows; icon-list heading colour confirmed by the walk; much of the rest unverified | In `classifyRow`, treat a refused row as residual when the read part has no setting of its own for the property. Later, add part settings for the blocks that recur on other clients | 0.5 day for the fallback; 1 to 2 hours per block for settings |
| 2 | Layout and gap with no setting (accordion item 20, testimonial 12, text 9, trust bar 8, option picker 7). The residual pass refuses most of them because the block lays its children out differently | 92 / 47 / 62 | Low: the accordion item rows are probably noise (its parent accordion holds `justifyContent`) | Walk the body pages first, then add gap settings where the walk confirms | Half a day after a walk |
| 3 | `sgs/media` has no way to take the draft's width (12 rows), plus placement offsets on the logo and containers | 29 / 15 / 23 | Walk confirmed media width (171px draft, 240px live) | Give the media figure a width setting, or let residual CSS write it | 1 to 2 hours |
| 4 | Box padding judged "one value for every side": `headerPadding`, `contentPadding` (accordion) and `margin` (testimonial slider) are per-device boxes whose DB rows have `tier_shape` `tier_object` and no `box_family`, so `foldFamily` treats them as a single value | 34 / 11 / 11 (30 rows are this gap; icon-list `itemPaddingBlock` is a true single value) | High, shown in DB and code. Visible size is small on this client: the stylesheet default already matches the header at desktop | Seed `box_family` for box-shaped tier objects. 211 DB rows lack it, many on WooCommerce blocks, so audit which are boxes | 1 to 2 hours plus reseed |
| 5 | Static tilt is never written: `classifyRow` leaves a resting transform to the motion pass (`motion-rest`), and `lib/fill-rest-rotate.mjs::restRotateWrites` writes only into an existing hover state. 20 of 21 rows have no hover state | 24 / 8 / 24 | High; walk confirmed (footer text tilted -2deg in the draft, flat live) | Let the residual pass write the transform when the node has no motion hover or rest pose | 1 to 2 hours |
| 6 | Logo picture not chosen because the block has two sources (`logoSource`, `logoDarkSource`) | 12 / 5 / 12 (8 rows are the logo) | Unverified: the site logo may already fill it | Prefer the light source when the draft shows one picture | Under 1 hour |

## Root causes behind the false alarms

| # | Cause | Rows | Fix | Size |
|---|---|---|---|---|
| 1 | `lib/fill-state.mjs::defaultStateLook` calls a property the block's own when one setting reading lists it. With a single reading, that setting's own side effect passes the guard meant to exclude it | 659 | Require two readings, or ignore effects of a lone switch setting | 1 hour |
| 2 | `lib/fill-prop.mjs::resolveProperty`: an inherited property equal on the element's own slot moves on to the next slot (a first letter, a link); the write there is refused in `fillElement` and reported as dropped | about 540 (415 own-setting, 125 part already filled); related duplicates add 167 | When every write from a later slot is refused and the own slot was equal, record "equal", not a gap | 1 to 2 hours |
| 3 | `lib/fill-list-content.mjs::listTarget` counts universal extension arrays as the block's list. Latent bug: a text element that draws a loop would have its items written into the time-of-day setting | 243 | Exclude `source = 'sgs-ext'` attributes | 15 minutes |
| 4 | `silentRows` repeats a record with no template element or script file on every page | 231 | Assign it by the record's draft component, and list it once | 1 hour |
| 5 | `presenceDecisions` reads only presence lists, not marker or badge style | 92 | Treat a style value that removes the part as hiding it | 1 hour |
| 6 | `textDecisions` compares only the node's own top-level string settings, not arrays or child blocks | 70 | Search items and descendants | 30 minutes |

## The other two loss lists: "unread" and "build dropped"

Neither list holds a real visible loss on this run. Every entry was checked by rule (the full population, not a sample): 4,184 unread and 1,562 build dropped across all 15 surfaces. The home page counts of 1,306 and 1,553 are confirmed.

| List | Rows | Real | Noise | Motion only | Unclear | Also in `unmapped.json` (same node, part, property) |
|---|---|---|---|---|---|---|
| unread | 4,184 | 0 | 4,152 | 0 | 32 | 0 |
| build dropped | 1,562 | 0 | 1,556 | 0 | 6 | 40 |

### unread

Written by `lib/run-ledger-fill.mjs::readRows`. It means the draft inventory records the element painting a property under a name Fill's read does not return.

| Entries | What they are | Verdict |
|---|---|---|
| 2,284 | Single-corner radius, all `0px`. Fill reads the `border-radius` shorthand, which was judged on the same element for 2,252 | noise (32 unclear) |
| 963 | Initial values: `vertical-align: baseline` (779), `letter-spacing: normal`, `text-transform: none` | noise |
| 655 | Measured `height`; none of these elements declares a height inline | noise |
| 270 | Font settings on elements with no words of their own (pictures, icons, burger bars) | noise |
| 12 | Background photo; the same node has it written as its media source | noise |

Cause: `readRows` compares raw property names and counts initial and measured values. Its reason text says the property is not "declared by the draft's rules", but the code never checks declarations. Fix: skip initial values, treat a judged shorthand as covering its longhands, and check declarations. About 1 hour.

### build dropped

Written by `lib/run-ledger-build.mjs::buildRunRows`. It means the editor's saved block does not hold the value Fill wrote.

| Entries | What they are | Verdict |
|---|---|---|
| 1,539 | False, all on home. `filledByRef` numbers nodes by position, but a page under a shared shell builds `content.tree.json`, which lacks the shell node, so every comparison is one node out. The saved block holds the right value (or leaves out a default) | noise |
| 17 | Two `sgs/text` children (home 29, footer 11) placed inside `sgs/trust-bar`, which takes no child blocks, so the editor discards them. The trust bar's own items print the words and its label settings hold the text style | noise |
| 6 | The home shell node itself, left out on purpose for the template | unclear |

The position bug is new and matters for other clients: any page under a shell will report almost every write as dropped, and could equally pass a write that was really lost. A separate re-check of the Fill writes on the 10 surfaces with a saved build, matched by ref, found 4,233 node and setting pairs kept and 23 on the three unsaved blocks above, so nothing was hidden this time. Fix: read the ref from each node's `className`. 15 minutes.

The two discarded children are a smaller skeleton fault: it gives a child to a block whose `save` returns null. The skeleton function responsible was not traced, and whether the trust bar's scrolling matches was not assessed.

## Combined ranking of real faults across all three lists

This ranking covers `unmapped.json`; "unread" and "build dropped" add no real fault. The part-look discard (cause 1 under "skeleton dropped" below, 203 rows on 26 elements) is not in it and belongs near the top:

1. Inner parts without text settings or a Custom CSS fallback (74 distinct).
2. Layout and gap without a setting (47, low confidence).
3. Media width and placement offsets (15).
4. Box padding judged as one value (11).
5. Static tilt (8).
6. Logo picture choice (5).

What changes is the order of instrument fixes. Do the `filledByRef` fix first (15 minutes), then the `sgsTimeText` fix (15 minutes), then `readRows` and the default-state rule.

## The last two drop lists: "skeleton dropped" and "apply dropped"

Skeleton dropped holds real visible losses, most of them on the product page. Apply dropped holds one. Every entry was classified by rule; nothing was sampled and nothing rendered, so "real" means no file shows the value reaching the page.

| List | Rows | Real | Noise | Motion or hover only | Unclear | Also in `unmapped.json` |
|---|---|---|---|---|---|---|
| skeleton dropped | 2,838 (product 1,525) | 338 (product 239) | 2,491 | 0 | 9 | 0 |
| apply dropped | 551 | 1 | 356 | 162 | 32 | 99 (same node and property) |

### skeleton dropped

Written by `lib/run-ledger-skeleton.mjs::skeletonRunRows` (`dropOutcome`), called from `skeleton.mjs::proposeSurface`. An entry is one property the draft inventory records on an element that `lib/run-ledger.mjs::namedElements` finds on no skeleton node, so Fill never reads it under that element. The 2,838 rows are 153 elements at about 17 properties each; 61 elements (52 without loop copies) carry a real row.

Noise: initial values 1,466; later loop copies 505; other measured sizes 192; measured sizes and text values on SVG shapes 154; text styles on elements with no words 97; value already held by the node that draws it 42; removals recorded in the intake review 17; theme defaults 13; WooCommerce sort select 5. The 9 unclear rows are pictures a working block draws from the site's own data.

| # | Cause of the real rows | Rows / elements | Proposed fix | Size |
|---|---|---|---|---|
| 1 | Fill runs part-look, works out the looks, then keeps only content and mode settings for a calibrated block (`lib/fill-part-look-modes.mjs::modeWrites`, `looks = ! pairedByFill( block )`). Fill's own pairing never reads these elements. Look settings reaching the tree: buy box 0 of 39, account 0 of 82 (and 0 of 97 signed-in), order items 0 of 30, product card 4 of 58. Covers add-to-basket, thumbnails, gallery sticker, option headings and panel, the related cards' button, tag and price, the account card | 203 / 26 | Write part-look's look value where Fill's pairing wrote and judged nothing for that setting; a held value still wins | 2 to 4 hours plus a check |
| 2 | Parts of a working block that neither reader supplies: buy box 42 rows (9 elements) plus 2 missing-feature rows, checkout's mobile order-summary bar 21 (3), order items 17 (4), product card 12 (4). Part-look's checkout surface may cover the summary bar (unverified) | 94 / 21 | Part locators and settings per block | Half a day |
| 3 | List items no node or slot names: footer link padding 6px, product reassurance list font size and weight. `sgs/icon-list` has `itemPaddingBlock`; nothing reads into it | 20 / 10 | Give a list node a `draftSlots` finder for its item | 1 hour |
| 4 | Home "build your box" pink panel (background, border, radius, padding): the draft element became the linked form block, and `sgs/choice-flow` has only `maxWidth` and `padding` on its wrapper (framework DB) | 18 / 1 | Skeleton rule `formLink` keeps an `sgs/container` carrying the box around the form | 1 to 2 hours |
| 5 | Footer 8px spacer left unresolved, one contact wrapper width, checkout header ground | 3 / 3 | Case by case | Under 1 hour |

Words missing from the filled tree: the buy box's step headings ("1 · How many", "2 · Base", "3 · Chips", "4 · Flavours", "Up to 3, split evenly", the split note) and the gallery stickers ("Build your own", "baked with love"). Writing the sticker look (cause 1) does not carry its words.

Cause 1 holds for the clone run itself: the rehearsal worktree holds no standalone `qa/part-look` output. The plan `2026-11-25-land-fixes-and-editor-cleanup.md` (Task 15) records the drawer and signed-in account looks as "written by Fill"; the signed-in account looks are not in this run's tree, so that record needs checking.

Instrument fault behind much of the noise: rows are raised for initial values and for every loop copy, and `namedElements` ignores `draftPieceParts`. About 1 hour.

### apply dropped

Written by `lib/run-ledger-build.mjs::applyRunRows` from `qa/apply/<surface>.plan.json`: every applier row whose status is not written, equal or ledger, including `unchecked`.

| Entries | What they are | Verdict |
|---|---|---|
| 356 | "stray hover" (`lib/apply-stray.mjs::strayHovers`): an audit flag on a stored hover value with no draft hover record. Fill wrote all of these itself (holding the resting colour, or a measured state) and the value stays | noise |
| 150 | Hover and state transition duration and timing with no setting | motion only |
| 12 | Other motion, hover and focus rows | motion or hover only |
| 26 | Blocks no pair reaches, so their motion and state were never judged | unclear |
| 6 | No `overflow` setting on form fields | unclear |
| 1 | Drawer button group's per-device columns: `sgs/multi-button` has no track setting | real |

Fix for the instrument: give `unchecked` its own outcome instead of `dropped`. 15 minutes.

### Still not examined

The ledger also holds 12,712 skeleton "absorbed" rows (an element folded into a block that no part reads). The shop page's equivalent elements sit there, not under "dropped", so the causes above may repeat in it.

## Not covered

- The 12,712 skeleton "absorbed" ledger rows (see above).
- Product, shop and the three commerce templates have no saved build, so their writes were never checked against what the editor kept.
- The unread list can only name properties the draft inventory records.
- Nine aria-label rows are invisible but matter for screen readers.
- Accessibility labels, state openers the walker refused and failed reads (about 70 rows) are in "unclear".

## Using the script on another client

`python E:/sgs-tmp/tmp-review/gap-classify.py <out.md> <client>=<checkout> ...` reads each surface's newest `unmapped.json`, `fill-report.json`, `filled.tree.json`, the theme snapshot and the setting records (site-look build off), plus each surface's newest ledger `run.jsonl`, `built.json`, skeleton inventory, proposal and tree, and the run's part-look report for the four ledger lists. It writes `<out.md>` plus `<out>.rows.json`, and adds the walk cross-check wherever a Solve first-round report exists. The Indus and Eye Care runs in `E:/sgs-tmp/wt-reclone2` were not read; the main checkout holds no run ledger for either.

Smoke test from the main checkout: Indus gave 128 rows (40 real, 7 noise, 70 behaviour, 11 unclear), unverified and from older runs. Eye Care has no `unmapped.json` there, so it needs a fresh Fill first. Two rules depend on this framework's naming (marker or badge style values; `sgs`-prefixed extension lists), not on any client's.

Mama's full output: `E:/sgs-tmp/tmp-review/gap-classified.md` and `gap-classified.rows.json`.
