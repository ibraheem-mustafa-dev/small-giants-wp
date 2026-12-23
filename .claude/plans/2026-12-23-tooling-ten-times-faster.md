---
doc_type: plan
title: The cloning and build tooling in one tenth of the time
status: active
created: 2026-12-23
---

# The cloning and build tooling in one tenth of the time

## Where it stands

- **2026-12-23, Bean:** "go into our full cloning pipeline and the tooling we use to seed our databases, calibrate our saved data, deploy, build, our gates, enforcement scripts etc. I want our cloning pipeline's tooling to take a 1/10th of the time". The goal is wall-clock time of the everyday commands, with the same results and no check dropped.
- **Now:** six helpers profile, design and build one area each (rules `E:/sgs-tmp/sp/rules.md`, reports `E:/sgs-tmp/sp/<name>.md`). They build only what gives identical output; anything that changes a record, a check or a file format comes back as a design first. A second group of five researches and prototypes a different design for each area (section "Second group").
- **Next step:** read each report and diff, repeat its old-against-new comparison, join in `E:/sgs-tmp/wt-push-1219`, then time a full clone and a gated deploy (dry run) against the table. The reclone of the three sites waits until the helpers have finished reading the current clones (ports 8141, 8179, 8189).

## Baseline and target

Measured on the 32-thread machine from recorded runs (`scripts/computed-route/tools/run-timings.mjs report`, `~/.sgs-deploy-timings.jsonl`).

| What | Today | Target |
|---|---|---|
| Full clone, Indus (17 December) | 3 h 38 m | 22 min |
| Full clone, Eye Care (17 December) | 2 h 27 m | 15 min |
| Mama's, 8 surfaces from propose (19 December) | 2 h 17 m | 14 min |
| Deploy with gates (23 December) | 575 to 608 s | 60 s |
| of which full gate tier | 476 s | part of the 60 s |
| Build with fast gates | 76 s | part of the 60 s |
| Fast gates alone | 58 s | 6 s |
| Framework database reseed | about 2 min | 12 s |
| Route test suite | about 5.5 min in three parts | 33 s |

Indus stage clock times: Solve 51 min, walk 48, menu current-page read 29, apply 24, gate chain 10, inventory 10, propose 9, Fill 8, looks 7, build 4. The walk is 10 h of work over 48 min.

**Known:** the local WordPress sites are not the limit (0.5 s a page, 16 at once in 1.5 s). Solve on Indus home did five read rounds at four widths for 24 writes in 32 min. Builds on one site wait in turn (Solve 3 h 38 m and apply 2 h 31 m of queueing summed over the surfaces). One PHP render costs 260 ms as a new process and 3 ms in a warm one, byte-identical output (`E:/sgs-tmp/r9/council/tools/`). The PHP suite's part times (`scripts/data/php-suite-times.json`) were recorded before the isolation fix and need a refresh.

## Joined so far

| Change | Before | After | Proof |
|---|---|---|---|
| Client-name, rule-label, spec-drift and route lints (from `sp-tests`) | 20, 19, 87 and 32 s, run together | 8, 2, 9 and 8 s | all five outputs identical on the same files |
| Route test preload without Playwright (from `sp-tests`) | 1.24 s a light test file | 0.16 s | 12,688 tests by name, old against new |
| Menu current-page read, Indus (from `sp-solve`) | 377 s (29 min in the 17 December run, most of that timeouts fixed earlier) | 26 s | rerun on all three clients: Eye Care and Mama's records identical, Indus differs only in the wording of six gaps |
| Apply reads its widths side by side (from `sp-solve`) | 201 and 251 s for two surfaces, dry | 159 and 146 s | the helper's files byte-identical; not repeated by me |
| A Solve rebuild opens the editor once, not twice (from `sp-solve`) | 89.6 s for eight | 77.9 s | same stored content; a refused tree still leaves the post alone |
| Two Solve rebuilds at once on a site (from `sp-solve`) | 85 and 89 s for eight | 70 and 54 s, less on a busy disk | same stored content; every other writer still takes the whole site |
| Framework database reseed (from `sp-seed`) | two runs, 330 s on a loaded machine, whenever a block gained a setting | one run, 155 s in the same quarter hour | a copy of an older database: two old runs and one new run give the same 39 tables and the same three generated files |
| Dead-control, block-file and inspector scanners (from `sp-seed`) | 10, 21 and 32 s | 5, 22 and 23 s | output identical on the same files |
| Every generator of a committed file (from `sp-seed`) | about a dozen commands by hand | `regenerate-generated-files.py` | not run on the joined code yet; first use is the reseed at the join |
| PHP test suite (from `sp-gates`) | longest of four parts 255 to 298 s | twelve parts, 129 s for all six at a time on a busy machine | every part exits 0 on the joined code. The warm PHP process could answer from a file's old compiled copy for two seconds after a rewrite: found on review, fixed, and tested by a rewrite the old setting fails |
| Block compile, `wp-scripts build` (from `sp-gates`) | 53 s cold | 8 s unchanged, 26 s after five edits on a busy machine | 1,133 files byte-identical to a build with the saved cache off, after edits to a script, a shared component, a stylesheet, a `render.php` and a `block.json`, and again after they were put back |
| Colour hover partner survey (from `sp-gates`) | 74 s | 21 s | output identical |
| Route modules load Playwright only when a browser opens (from `sp-tests`) | 1,184 of the suite's processes loaded it | 257 | 283 test files that touch them: 2,872 pass, 4 skipped, 1 known failure that waits for the reseed (`drawer-causes`) |
| A page is built once, with no separate rehearsal first (from `sp-solve`) | two editor loads a page | one | a refused page still stops before anything is saved, with the same message; 189 tests pass |
| Empty nested settings sent in the form WordPress reads back (from `sp-solve`) | a second save on 10 of 44 pages | on 6 of 44 | the helper built 44 real pages both ways: 38 byte-identical, 6 differ only in ids the editor makes on each load; not repeated by me |
| Filling in settings, Mama's home (from `sp-fill`) | 1,787 s | 246 s | all widths read at once, waits end when the page has nothing left to do. The helper's old against new: header trees identical on Eye Care and Indus, one 2 ms animation time on Mama's home. On the joined code 376 test files: 3,172 pass, 3 known failures waiting for the reseed |
| Filling in settings, the headers and Mama's contact (from `sp-fill`) | 282, 162 and 164 s | 134 to 184, 125 and 79 s | as above |
| Gate chain, Indus footer (from `sp-fill`) | 8.9 min | 1 s | output identical (helper) |
| Site looks, matching style rules to elements (from `sp-seed`) | 402 s for ten looks; one warm basket look 180 s | 269 s; 105 s | the helper's 15 look files byte-identical. On review the new matching gave no answer at all for a rule list with a hover or focus part in it (69 of 4,190 rules on three real pages) and callers took that as "matches nothing"; fixed with a test the old code fails (`1630ab28a`), now 0 of 4,190 differ from the original matcher |
| Reseed never contacts a server with `SGS_NO_SITE` set; each block file read once (from `sp-seed`) | 64 to 66 s | about the same | 0 of 39 tables differ (helper) |
| Editor code tests at 8 workers, not 31 (from `sp-tests`) | 10.9 GB of memory, 39 s | 4.4 GB, 40 s | the same 4,445 tests with the same result each (helper); room for other work beside them, not speed |
| Route tests clear up after themselves (from `sp-tests`) | 2,115 folders, 280 MB left by each full run | 24 entries, 83 MB, most of it kept for reuse | the same 11 failures of 12,754 before and after (helper); the new test passes here |
| Each page compared as soon as the fixes it depends on have ended (from `sp-solve`) | every page waited for every fix | no wait for unrelated pages; the saving shows only in a full run, not timed yet | 1,590 related tests pass on the joined code |
| Apply reads the draft and the clone side by side (from `sp-solve`) | Indus header, contact and footer: 336 and 418 s | 216 and 154 s, other helpers running | plans and reports byte-identical, twice each way (helper) |

Fixed with it: a draft whose React file failed to download still reported "loaded" with nothing drawn, and the reading was saved as good. Fill, the motion sample, the inventory, the part looks and the act check now refuse such a page (`lib/draft-boot.mjs`), and every reading saved before the fix is read again. Added on review: the new wait counts a component the draft is still fetching (`b72467ceb`). The kept copy of the draft's internet files holds pinned versions only. Still open: the page comparison (`sp-walk`) and the other draft readers (`sp-fill`, round 2).

**Read again at the reclone, because they were built from a failed reading:** Indus `brands` and `faqs`; Mama's `gifts` and sign-in; Eye Care `modal-size-guide` (wrong from an older rule, right in the current code).

Joined 23 December, evening: the page reader reads several states at once and the draft beside the live side (`470964754`; helper's old against new, rows identical: Indus home 1,133 to 468 s, Mama's product 533 to 235 s, Eye Care home 444 to 266 s). **The gain holds only for a walk on its own:** beside other walkers it takes one lane, because more pages at once made third-party embeds (maps, Stripe) run out of load time and lost whole walks, so a full run's walk stage gains about nothing yet. Same work: an entrance read before it played is fixed (waits now end only after drawn frames), a draft that did not come up is refused, and the ripple, accordion, buy box and bound values act only on their own end event (plugin files: goes with the group deploy). **Next for the walk stage:** more lanes for pages with no third-party embed; a page that times out twice loses its whole walk; `draft-internet.mjs` fails a file it cannot fetch instead of leaving it to the browser.

Also joined: `sp-fill` round 2 (`3e2fa547d` to `8d3170d7f`): every draft reader proves the draft came up (gate `check-draft-loads.py`); a default stated in the font size is no baseline at another text size (button icons 16px against the draft's 15; its own check missed the Indus inner pages, being repeated here); saved draft reads are one store shared by every work folder, in the main checkout; Eye Care header comparison 40 to 17 min.

Fixed with it: a saved draft reading kept the full address of the draft's server, whose port changes every run, so the draft's own links were reported as links to another website. That made three false differences on the Indus header (`google`, `register for a trade account`, `indus foods home`); any link difference in a report from before 23 December may be the same fault, and the reclone's reports replace them.

**Indus banner gap (split hero).** Bean, 23 December: "Yes, fix the Indus banner gap but before you fix it. Present its root cause to me and what the optimal universal solution would be to fix it and any other similar issues". Presented the same day; Bean: "Yes ti those 4 rules - Work on the breadcrumb issue too". So: build the four rules (gap judged from its own items; comparison reads the recorded grid wrapper; a shared setting's other widths re-checked; a value proved wrong never put back) with the extra conditions below, and trace the breadcrumb position (present its cause and fix before building it). Proved on the saved records of `wt-in3`:
- The draft's banner section holds an inner grid (text column, picture; gap 72/44/36px on desktop, tablet, phone). `lib/fill-host-wrappers.mjs::foldGrid` copies that gap onto the hero correctly.
- `lib/fill-resolve-state.mjs::planSpacing` then replaces it. It measures the space between the hero's child blocks, but those are the lines of text inside the grid's first item (18, 30, 26px), because the picture is a hero setting, not a child block. They do not match 44 or 36, so it rules "the children own the space" and sets the gap to 0.
- 0 equals the block's default, so nothing is written for tablet and phone; the desktop column gap is written to the same setting, and the narrower widths inherit 72px. The "equal to the default" verdict is never re-checked against what the setting now shows.
- The comparison (`scripts/parity`) pairs the hero with the section. On home the grid is the section's only child and it reads 36/44; on inner pages the grid sits one wrapper deeper, beside the breadcrumbs, and it reads 0. Solve therefore repaired home, wrote 0 on inner pages and undid it, and on Green Leaf, Lemon Tree and Shan put the 0 back (`guard.mjs`, `restored`), so those three have no gap at any width.
- Fill made the same mistake on home in every run; Solve hid it there.
- **Built in scratch, being compared on all 90 surfaces** (`33da64af8` and `4fba9f741` on `8d3170d7f`, in `wt-f-ind` and `wt-f-mnu`; comparison `E:/sgs-tmp/tmp/hero/ab`, old and new rules on the same reads). (1) `lib/fill-gap-items.mjs`: a gap is judged only from the items its own element lays out; children sharing one item leave the draft's gap standing and keep their own spaces, item by item; an inner gap already painted by one of the block's settings is not written twice. (2) `lib/fill-gap-axes.mjs`: where one setting holds the row and the column gap, writing one axis keeps the other right, whichever comes first. (3) The generated pair names the grid wrapper (`draftLayoutAt`) and the comparison reads the draft's layout there. (4) `lib/guard.mjs::guardRound`: a setting any trial proved wrong is never put back. Shan: the one change on the page is the banner gap, 72 to 72/44/36.
- Still to do: read the 90 comparisons; tests that fail on the old code; Spec 48 and README; `configColGap` also reaching the buy box's trailing `.sgs-buybox__extras` (its own 12px is why Mama's product list shows 12px on the clone against the draft's 22; Fill writes 34 there today); the wrapper for Indus `single` and Mama's `blog-post`; both checkouts and Mama's basket after fresh readings.
- **Breadcrumb position (traced, NOT approved: present cause and fix to Bean first).** Report `E:/sgs-tmp/tmp/crumb/report.md`, independent check running. A split hero can only place children in its text column, so a breadcrumb the draft puts above both columns lands in the text and the picture centres against trail plus text (our-story at 1440: 585 against 611px, picture top 62 against 107). Fill then bakes the centring offset into the trail's bottom margin (66 to 129px instead of 40) on 12 of 20 pages. Proposed: whatever the draft puts in the banner outside the element laying out the two columns gets its own full-width row before or after them (the existing "whole row" child size on the hero, set by the skeleton). Reach: 21 Indus banners, Mama's blog author page.

**Joined 23 December, afternoon:** setting record checks and look builds (`73d1dcc61` to `5b75c6c2a` as `ec52f54ab`): fresh check of button, accordion and product-card 429 to 100 s, `choice-flow` look 449 to 251 s; `tabs` and `nav-bar-menu` records repeated here, equal but for code fingerprints. **To join:** `sp-gates` round 2 (`be090ad42`, `419a97f02` in `wt-ent`): readings made by older reader code and records of a failed stage are refused; one command brings a site current (`regenerate-generated-files.py --current local-<name>`). **Blocks the reclone until done:** 8 records differ from the code and cannot be restamped (nav-bar-menu, nav-drawer-menu, cart, wc-checkout, wc-cart, brand-strip, site-header, post-grid): each change confirmed as meant, then `check.py <block> --write`; every client needs one full intake (48 min, 46 of them the draft-defect stage) because the committed ones carry no reader hash; `sgs/basket-offer` and `sgs/filter-switch` missing from the handoff block list. `sp-seed` is making a record independent of the blocks checked before it (`pricing-table` differs alone and after `cart`), and two detectors read their own checkout instead of the main one.

For Bean's one combined plan, beside the items already listed: sampling motion beside the draft reading (about 45 s a heavy surface), telling endless animation loops from unfinished work in the inventory (357 of the Eye Care shop's 690 s), treating a text margin as equal when the box is the same, and reusing the render check's "before" pictures. Also: two identical runs can differ on a page whose draft moves at random without end (Indus contact's drifting ring): give the walk's draft side the fixed random number the apply stage already uses.

Found, not fixed: the walk's link check counts a link that gives no answer in 15 s as working (`scripts/parity/lib/links.mjs`), so a dead link on a slow server could pass.


Left out: replaying a gate's stored pass (tag `keep-input-cache`), because it showed no gain on a quiet machine.

**Old files can no longer reach a clone run unseen** (Bean, 23 December: "previous runs being pointless because they somehow used some old versions of files"; `scripts/computed-route/lib/run-versions.mjs`, Spec 48 FR-48-132). A run stops before its first stage when the draft folder, its readings, the theme snapshot, page map, code, framework database, setting records, plugin build or the site's copy of the plugin is an old version, and names each one with its cure. Run read-only against the Eye Care clone it refused in 6 s: the database lacks 100 settings, all 117 setting records are out of date, the build carries no version stamp and the site's plugin differs. So before the next reclone: reseed, restamp the records, build, sync each site. Still open with `sp-gates`: a reading made by older reader code is printed but not refused, and records left by a run that failed part-way.

The whole route suite is not ten times faster: its longest files alone take 100 to 150 s. Its failures on an older database are the reseed's: against a freshly seeded copy `fill-button-circle-diameter`, `fix-R067`, `drawer-causes`, `fill-current-indicator`, `effect-settings`, `part-look-verify` and `in-198-discover-deeper-effects` all pass (that last file keeps one case marked as known work). Three others were records nobody had brought up to date (the page map's `address` in the spec, the basket's extra blocks area, the accordion's scroll gap) and pass now.

## Second group: question the design

Bean, 23 December: hardware is a bonus, "the main focus is the goal speed without lowering the quality of the results"; helpers do their own research and test replacing stages, merging two into one, or more streamlined logic. Brief `A:/sgs-bench/r/brief.md`, reports `A:/sgs-bench/r/<name>/report.md`: `read` (one shared reading of a page for every stage), `solve` (settings found without saving the page each round), `flow` (the shape of the whole clone, redoing only what changed), `checks` (gates, tests, build, deploy, seeding), `wp` (local WordPress and what the hardware can give). Prototypes only, in that folder; when both groups have reported, one combined design goes to Bean with only the choices that change records or checks.

**Reported, claims not yet checked by me:**

- `read`: reading a page at rest is about 2% of a walk; hovering parts one by one is 42% and forced states 29%. Reading the style rules first and running hovers on several pages at once would bring the walk from 48 to about 23 minutes with the same records; floor 5 to 8. Passed to `sp-walk`.
- `solve`: an unsaved drawing of a page matches a saved one and takes 1.7 s instead of 42 to 44; trying each setting alone that way takes the largest page from 34 to about 10 minutes and is more accurate, because the present undo can blame the wrong setting (Indus wholesale icon size). It changes Solve's trial and undo records, so it goes to Bean in the combined design. Two causes to look into whatever the design: the hero gap write that is wrong on about 20 Indus pages, and `sgs/timeline` refusing per-device `descriptionMargin` and `contentPadding`.

- `flow`: after a fix, compare what each stage would answer (same Fill tree, same page bytes) and redo only what differs: about 4 minutes instead of a full clone when the pages come out unchanged. Letting each page move on without waiting for the others takes a first Indus clone to about 83 minutes by itself; about 25 with the faster Solve and walk. The 17 December baseline includes 37 minutes of re-reading saved inventories that later commits mostly removed.
- `wp`: most of a page save is starting the block editor in a new browser, twice; one editor kept open saves the same bytes in about 1.5 s instead of 22 (passed to `sp-solve`). The local server's PHP code cache is full (128 MB for 33 sites) and never makes room: raise it when no helper is running (report `A:/sgs-bench/r/wp/report.md` has the values; size it to the memory WSL has). The graphics card was tested for page drawing: no gain and different pixels; no clone step suits a local model. Do not plan on the 7900 XTX for speed.
- `checks`: a deploy of a commit already checked in the background takes about 55 s (`build-deploy.py --gate-only` exists; it needs something to start it on each commit and a lock). Reusing each check's verdict while the files and database it read are unchanged would bring that background check from about 8 minutes to about 1; it changes when checks run, so Bean decides, and it would first run in shadow beside the full checks. The other parts passed to `sp-gates`, with two faults: a killed record gate leaves workers that hang the runner (89 were found and stopped), and `setting-record-changed` runs without end on a copy with no saved records.
- **From `sp-solve` (report `E:/sgs-tmp/sp/solve.md`):** 95% of the settings Solve keeps come from its first write round, and only 7% of its trials are kept. Its undo labels every suspect of one shared walk "proven", which blames settings that did nothing; an unsaved drawing may choose settings, but Solve must still end with a real save and walk. The icon size and text margin that Solve writes most (button `iconSize` 57, text `margin` 31 of 236) belong in Fill. The warm editor is not built: it would put every post inside one page's template and skip the reload check. WordPress turns `{}` into `[]` on every read of a post, which is why half the builds save twice.
- **From `sp-seed` (report `E:/sgs-tmp/sp/seed.md`):** a single reseed fell from 92.7 to 69.4 s in the helper's timing; 12 s needs stage 1 to redo only changed blocks. Its commit `67e628c04` (setting records drawn by a PHP process that stays open, 0.45 to about 0.2 s each) waits for the render service from `sp-gates`; run `check.py --changed --restamp` once after both. For Bean's plan: taking the 24 scanners out of the reseed (about 24 s; they write no rows), and keying a saved look on the code it really loads.
- **From `sp-gates` (report `E:/sgs-tmp/sp/gates.md`, 15 commits in `E:/sgs-tmp/wt-ent`, all read):** full tier 476 to 128 s, PHP suite last part 255 to 298 s down to 78, webpack 36.7 to 5.1 s unchanged and 48 to 14 s after an edit (helper's timings). **Joining (23 December):** the render service (`3cc22c272`, `c3d9bec4b`, `26c393998`), pool workers that end with their owner (`a40ee5009`), slow gates named (`eb1145988`), the gate lock (`887d3db31`), twelve suite parts (`7a3a6353f`), webpack cache with one deploy folder (`1cae63267`), the parallel hover scan (`dca0306e6`), then `sp-seed`'s `67e628c04`. **Fix at the join:** `keeper.php` sets `opcache.revalidate_freq=2`, which can serve a file's old compiled copy for two seconds after a test rewrites it: set 0. **Left out, kept on tag `keep-input-cache`:** the cache that replays stored gate passes (`9dabc043b`, `5ae1c8277`, `b62edb566`, `3c30c8644`, `cde74bed0`, `c1b30790e`): about 1,300 lines, off by default, and 47 s warm against 45 s without it on a quiet machine, so no gain is shown.
- **Next jobs given to the helpers (second batches):** `sp-solve`: walk each page once its shared parts are applied, drop the second dry run, the double save, causes of the hero gap and icon size writes. `sp-seed`: selector matching in saved looks (about 70 of 118 s), `SGS_NO_SITE` stopping the reseed's ssh, one parse per block file, a table of reseed scanners against the gates. `sp-walk`, `sp-fill`, `sp-tests`: first or second reports still due.
- **Fault, confirmed on the saved records: Fill saves a failed page load as a good reading.** Indus brands holds 0 of 143 parts at 1024 (122 at every other width), Mama's gifts 0 of 118 at 1920 (109 at its neighbours); Indus faqs in run logs. `lib/fill-read.mjs` takes an empty width as hidden by design (`60e585700`). `sp-fill` is fixing the cause and the check first; those surfaces are read again before the next reclone.

## Hardware

- The work drive E: (work folders, and the Linux disk holding every local site) is an old SATA drive: 99% busy with the processor at 30 to 50% (seven helpers running). The NVMe is A: and sat idle. Copying one source tree and deleting it took 7.7 s on E: and 1.3 s on A:; 300 safe database-style writes 3.5 s and 0.26 s. A step that is held up by the processor gains nothing from the move, so long jobs are to be timed on both drives when the machine is quiet.
- **Move to A: approved (Bean, 23 December), in this order:** finish and join the speed work; full suites; push to `origin/main`; bring the project folder on C: level with it (its uncommitted files sorted first); delete scratch, work folders, branches and stashes that are no longer needed (each looked at and saved first); then, with no helper running, move `E:/sgs-tmp` and the Linux disk to A:, leaving `E:/sgs-tmp` as a link so no path changes; then the reseed, build and reclone of the three sites run from A:. The project itself stays on C:. Nothing is deployed in these steps.
- Twelve helpers at once fill the processor (99%) and memory (11 GB spilled to the C: page file): fewer at a time for anything that is timed.
- E: cleared on 23 December from about 34 to 79 GB free (finished work folders, old database copies, test leftovers; unsaved edits and notes in `E:/sgs-tmp/tidy-backups/2026-12-23-*`). Left: about 30 GB of old run records in `sites/*/build/qa` of the three run copies (trim after the helpers finish, keeping the newest runs), and `deluxe-*`, `lost-fixes`, `faq-express` and `export-indus.json.gz`, which are not plain scratch.
- `A:/sgs-bench` is temporary: remove it with `git worktree remove` once the second group has reported and the timing is done.

## Rules for every change here

- Same output, proved: the old and the new way run on the same real input and their records compare equal, or each difference is named and is the old way's fault.
- No check removed, weakened or run less often. A result may be reused only when everything it reads is unchanged, and that list of inputs is itself checked.
- The time is measured before and after on the same machine with the same load.

## Areas

| Area | Helper | Work folder |
|---|---|---|
| Page reader (`scripts/parity/`, the walk): the largest cost, and Solve is made of it | `walk` | `E:/sgs-tmp/wt-f-chk` |
| Run schedule, Solve, apply, menu current-page read, build turns | `solve` | `E:/sgs-tmp/wt-f-ind` |
| Intake, inventory, propose, Fill, gate chain, header comparison | `fill` | `E:/sgs-tmp/wt-f-mnu` |
| Database reseed, setting records, look builder, generators | `seed` | `E:/sgs-tmp/wt-f-lat` |
| Deploy, build, gates, PHP tests (and the shared PHP render service `seed` uses) | `gates` | `E:/sgs-tmp/wt-ent` |
| Route tests, browser-code tests, commit and edit checks | `tests` | `E:/sgs-tmp/wt-f-bag` |
