# SGS WordPress Framework

SGS is a standalone WordPress block framework and AI website-builder: theme + blocks plugin (with forms) + booking, client-notes, cookie-consent, accessibility and configurator plugins. It competes with Kadence / Spectra / GenerateBlocks and delivers client builds with Bean as QC only. Everything must work for ANY client ("a restaurant, a wedding planner AND a law firm"): client colours, copy, imagery and structure live in `sites/<client>/` only, never in the theme or plugins.

**Where things live:** see `.claude/CLAUDE.md` (status at the top of each plan under "Where it stands", listed by `python scripts/where-we-are.py`; there is no status file; specs roster in `specs/README.md`, plans, dev-setup). Client design context → `sites/<client>/CLAUDE.md`; each plugin and the theme has its own CLAUDE.md. Path-scoped rules in `.claude/rules/` load automatically when you touch their paths; `framework-principles.md` (the `FP-<n>` rules) always loads.

## How to work here

- **Read the governing spec** before touching its surface: the plan for the work names it (`python scripts/where-we-are.py`), and `.claude/specs/README.md` is the roster.
- **Outside general cloning the framework is frozen** (Bean, 2026-11-12): security updates and client fixes only.
- **Every fault goes through "Finding a cause" below, then to Bean as one list, and is built only after Bean's yes to that list.** Work that is no fault (a feature, speed, tooling) is opened with `python scripts/causes.py open --other` and named in the final message.
- **Verify the rendered page at 375/768/1440** (Playwright or Chrome: DOM and computed styles). A green gate or build proves only what it asserts.
- **Decide a new setting's default on merit, not on what the canary renders.** A change that extends a feature for one client (a new look, layout or option) never alters what another client's site renders unless that site opts in (Bean, 2026-11-18): add a new option value or an off-by-default setting instead of changing what an existing value or default renders, and check a live site's saved settings before calling an option unused. A fix (something that renders wrong or broken today) applies everywhere (Bean, 2026-11-20): it lands for every site, and the pages whose output changes are listed (render-scope) and checked before each site's next deploy. Framework-wide systems (the focus ring, scrollbars) stay universal, are flagged to Bean, and are checked on the other sites before their next deploy. The tick box look is a per-site token (`settings.custom.choiceControls` in the snapshot, Spec 32 FR-32-31): a site gets it only by setting that token.
- **Same change in more than 3 files: build the detector first** with the migration-method skill (`.claude/skills/migration-method/SKILL.md`) before the 4th edit.
- **DB first, no hardcoded lookup dicts.** Framework facts and counts live in `~/.claude/skills/sgs-wp-engine/sgs-framework.db` (`/sgs-db`, `/wp-blocks`); never cache a count in a doc. Open it read-only (`sqlite3.connect(f'file:{db}?mode=ro', uri=True)`); `sgs-update-v2.py` is the only writer (reference tables via `plugins/sgs-blocks/scripts/dbschema/seed_reference_data.py`).
- **Cite code by symbol, never by line** (`path/file.php::function_name`, `block.json::supports.sgs.mediaElements`); a verification claim carries the command that produced it. `lint-spec-drift.py` enforces this.
- **Docs state current truth only.** Replace stale text in place; why a decision was made goes in the doc it changes and the commit message.

## Finding a cause

This is the one method for any fault, wrong look or "why does it …?" in this repo; it overrides any other order of steps. `/root-cause-fix` is the general form. The answers go in a cause record in `.claude/causes/`, one per list, never only in prose: `python scripts/causes.py form` prints it, each question below is a field, `check` refuses a blank or shallow answer, and `table` prints Bean's list from it. For a crash, an error or a failing test, reproducing it takes the place of the draft comparison.

**Nothing is built until Bean says yes to the list the fault is on** (Bean, 26 December 2026). Measuring, and trying a fix in a browser tab or a throwaway copy (`open --trial "<what>"`), need no yes. An earlier "go", praise, or a yes to another list never covers a new fault, and a changed cause or fix goes back to Bean. The hooks refuse edits and commits of route, block and theme code without it. Two exceptions: a fault in what you are building now and have not handed over is part of that build; a typo, a wrong id or one mis-saved value that no rule or function produced is fixed, checked on the page and reported (`open --other slip "<what>"`).

**Definitions**

- **Symptom:** what is seen on the page. **Fault point:** the first step where the value goes wrong ("Fill wrote 1px"). Neither is a cause.
- **Root cause:** the decision or assumption, in code, data or spec, that produced the fault point, and why it was made. Removing it makes the symptom impossible. If "why does it do that?" still has an answer in the code or its history, keep going.
- **Working twin:** a place where the same thing comes out right. The exact difference between the two is what the fix aims at; a cause that would predict the fault in the twin as well is not the cause.
- **Fix:** what changes, in which function, table or rule, and how it then behaves. "The shadow is saved whole" is a goal, not a fix. **Universal fix:** its rule is about the kind of input, never the example; it keeps what the old rule does well and works on a draft nobody has built by hand. **Spot fix:** it names a page, item, client or amount, or only the reported case is shown cured.

**The questions, in order**

1. **What was asked?** (`bean`, `points`) Every point, value and question in Bean's words, those the others depend on first; a value Bean measured is checked, never summarised away. Each ends in a fault or among `notFaults`, with its proof.
2. **What differs, as a visitor sees it?** (`found`, `seen`, `measured`) Every difference found is an entry in `found`, however small, and ends in a fault, as cured or as no fault with its numbers; size is never a reason to leave one out, and one from an earlier run is measured again. Draft beside clone in every state and width that applies (rest, hover, inside an open menu, after a click; the draft's own breakpoints). Measure the result, not one property: movement can be `transform`, `translate` or `scale`. Name what makes them differ: the winning CSS rule, element, block or setting on each side. Give the finished site's number too, and how it does it (blocks, saved settings): it shows a way, never the rule, and its shortcuts are not targets. Where they disagree the draft decides unless Bean has ruled. For a cloned page run `node scripts/parity/visitor-compare.mjs --was <the last clone's folder>`, which saves every difference at each width and form step, and lists what matched the draft on the last clone and no longer does (`<out>.lost.json`; pages at rest only, so hover and movement are looked at by hand); name its folder in `compared` and answer every saved row in `found` (`rows`), or `check` refuses the list. Prove a detector on a known case before believing its empty answer. Look for a reason they should differ (a ruling, WooCommerce, a slip in the draft).
3. **What was the last fix, and why did it miss?** (`lastFix`) What was chosen, on what evidence, what was never tried; and whether it was in this run and acted there (its own write or note in the record). A fix that is merged and tested can still never act.
4. **Which record line first holds the wrong value?** (`faultPoint`) Trace draft, tokens, reading, pipeline stage, database, block code, spec. Prove which function wrote it: the record's own `why` and id, or the write gone with that function off. If nothing wrote it, check the element was read at all, in the state measured (`build/skeleton/<surface>.inventory.json`).
5. **Whose change made it show, and when?** (`since`) Before calling anything old or new, look up Bean's own verdict on that part (each site's `divergences.json`, then the reviewed register in git: `git show ce3aca6d1~1:.claude/reports/2026-12-01-clone-faults/reviewed.json`) and measure it on the oldest clone that still runs and at the dates between it and now: the page records (`build/qa/solve/<surface>/<time>/round-<n>/report.json`), the saved builds (`qa/fill`) and the commit notes. `verdict` and `kept` hold both answers, and `check` refuses "older" for a part that was right once, and a blamed commit dated outside the last right and first wrong values. Clones newer than Bean's review prove nothing about what Bean passed, and one old checkpoint proves nothing about what came right after it. Compare the kept runs, commit by commit. A value wrong in every run was hidden, not new: find what stopped hiding it. Say plainly when it was our own work.
6. **Why does that step do it?** (`cause`, `layer`) Read the code, its history and the spec's design, and say whether the code departs from a sound spec, follows it but fails, or the spec does not fit. Explain both sides: why the value was written, and why the block let it do harm. One layer too shallow: it names a step but not why, says "wrongly" or "fails to" with no reason, stops at the fragile part without asking who gave it the bad value, or leaves Bean asking "but why?".
7. **Where does the same thing work, and what exactly differs?** (`twin`) Name the element, record, branch or setting that differs. Prove it both ways in a browser tab: the draft's rule on the clone cures it; the clone's on a working case breaks it.
8. **What does the rule do everywhere?** (`reach`) Count by script, on all sites, how often it acts, how often rightly, and what undoing it would break. List every other symptom of the cause.
9. **What is the fix?** (`fix`) A rule aimed at the difference in 7, at the layer in 6. First find what exists: another block or child block for this, a part the host block draws (`what-paints.py --part`), this block's settings in every state, the motion settings, a sibling block where the control works, a rule that covers most cases and misses this one, a helper another stage uses, a fix built and lost. Extend what is there. Where a value lives is tried in this order, and `check` asks for it (`home`): a setting that exists (on this block, its child block or the site), the motion panel (every declared part, at rest, on hover and in the block's own states), the block's Custom CSS, which the cloning tool writes for one-off looks (Spec 48 FR-48-109), and only then a new setting, for a behaviour or an everyday property the drafts need in two or more places (Bean, 27 December 2026). A narrow fix is right only when the cause is that narrow; say why. An empty database query alone proves nothing. If it really is missing, list every place in the drafts that needs it and design for all of them.
10. **Does it work?** (`tried`) On the reported case, a second real case, a case that properly does the opposite, and an invented one (injected CSS, or the function run on saved records); otherwise "not tried", with the reason. `check` names the check that fails today.
11. **Can someone else break it?** (`verifier`) A `verifier` that did not write it gets Bean's exact words, any answer Bean rejected and the record.
12. **One list.** Group the faults of every site by shared cause, a grouping tested by its twin. `propose`, give Bean the printed table with a recommendation, and wait. On Bean's yes: `approve --quote`, `open`, build.
13. **After the build** (`after`, needed by `close`): run the check again, see every point of 1 and place of 8 cured on the page, then compare this run with the last (every row of `<out>.lost.json` gets an answer): what the change newly lets through (parts that became readable, rules that began to match) and which saved values are gone. Whatever is new or uncured goes back to question 2, not to a quick fix.

Settle open points yourself: "unclear", "needs a browser" and a plan to investigate are not answers. Ask Bean only for a taste or business choice. A brief for an investigation quotes Bean's words in full, names the record form, and goes to an agent that loads this file (not `Explore` or `Plan`).

**Where each fact lives**

| Question | Source |
|---|---|
| What the draft says | `sites/<client>/handoff/*.dc.html` (markup, `style-hover`, the script's values and handlers), `tokens/*.css`, `animations.json`, `surfaces.json`. Each file's reader: Spec 48A section 3 |
| What the draft does | the draft served and driven in a browser (press, hover, open), never the code alone. A state that needs data, such as a filled basket, is reached by pressing the page's own buttons, or by filling the browser's own storage on a draft or local clone; never place an order |
| What the pipeline read | `sites/<client>/build/intake/facts.json`, `intake.json` |
| What each stage wrote | `sites/<client>/build/qa/fill/<surface>/<run>/` (`fill-report.json`, `filled.tree.json`), `qa/solve/<surface>/<run>/`, `qa/apply/<surface>.plan.json` (planned changes, each with its reason), in the checkout that ran the clone |
| What the running clone holds now | `python scripts/local-wp/read-block-attrs.py --site local-<name> --out <file> <post id>`; the site name is `"site"` in the newest `sites/<client>/build/qa/site-run/<time>/run.json` of the checkout that ran the clone, never `build/page-map.site` (it can name a different copy with the same post ids). Page ids are in `build/page-map.json`, a mega menu's or header part's is the `postId` of its apply plan |
| What feeds a stage | Spec 48 FR-48-7, `scripts/computed-route/README.md` |
| Which setting paints a look, in which state, and on which sibling blocks | `python plugins/sgs-blocks/scripts/what-paints.py <block> --prop <css property> [--part <part>] [--state hover]` |
| What a finished site saved | the same command with `--site local-indus`, `local-mamas` or, for Eye Care, `local-mediatest-eyecaretest` (`local-eye-care` copies the clone's test site, not the finished one); `--site-all` for every saved setting |
| How a finished site looks | its local mirror (Eye Care's is `local-mediatest-eyecaretest`, http://localhost:8130; `local-eye-care` is a copy of the clone) or live address, read only |
| Block facts, roles, states, motion parts | `sgs-framework.db`, read only (`/sgs-db`): `block_attributes`, `setting_placements`, `states`, `motion_targets`, `roles` |
| What a block really prints | `plugins/sgs-blocks/src/blocks/<block>/render.php`, `style.css`, and the `includes/` helpers they call |
| Helpers and scripts that exist | `.claude/catalogues/helpers.md`, `tooling.md` |
| The agreed design | the spec the area's plan names (`.claude/specs/README.md`). Its status line is a claim: confirm it in the code |
| Why code is as it is | `git log -S '<text>' -- <file>`, then the commit message |
| Bean's rulings, and where a clone differs from its draft on purpose | every site: the register, Spec 48 FR-48-137; one site: its `sites/<client>/build/qa/divergences.json`; then the spec's text, the area's plan, auto memory |

Searches skip generated reports, backups and scratch output (`.ignore`): they are never evidence for a cause. A record that is finished is deleted; git history keeps it.

## Non-negotiables

- Accessibility per the global baseline, with one SGS exception: a cloned draft's control size overrules the 44px target, and a control's tap area fits its own shape.
- No jQuery; vanilla JS with `viewScriptModule`. Motion follows Spec 38 §1's tiers (vanilla by default, GSAP/Lenis/WebGL only when earned, npm-bundled, conditionally loaded, no CDN).
- Every email a site sends goes through `wp_mail()` over the client's own SMTP mailbox (FluentSMTP, set up by `provision-site-mail.py`, `.claude/dev-setup.md` §Site email); SGS code sends through `SGS\Blocks\Mail\Sgs_Mailer`. The N8N webhook (`sgs_n8n_webhook_url`) is an optional automation hook, never the email path.
- Budget: < 100 KB CSS and < 50 KB JS per page; green Core Web Vitals.
- **No SGS block renders an inline `style="…"` declaration** (Spec 32): `node plugins/sgs-blocks/scripts/audit-inline-styling.js --check` exits 0.
- **Every customisable property has a block-editor inspector control**: clients never touch code or WP-CLI.
- No hard-coded environment paths: `get_theme_file_uri()`, `wp_upload_dir()`, CSS custom properties.
- Per-client tokens live in `sites/<client>/theme-snapshot.json` (Spec 32 Part C), deployed with `push-theme-snapshot.py`; `theme/sgs-theme/styles/` stays empty.
- No client or reference-site name in code or file names outside `sites/<client>/` and `reference/` (docs, tests, fixtures and dated reports may carry them): `python scripts/check-no-client-names.py --check`.
- Naming (Spec 00): `.sgs-` BEM (`.sgs-<block>__<element>--<modifier>`), block namespace `sgs/`, PHP namespaces `SGS\…`, hook prefix `sgs_`, options `sgs_*`.
- Markdown is never hard-wrapped (the pre-commit hook refuses it; `python scripts/check-md-wrap.py --write <file>` fixes it).
- A change to the sgs-booking REST API also updates `.claude/specs/03-SGS-BOOKING.md`.
- Core framework changes never go on a client branch.

## Build and deploy

```bash
cd plugins/sgs-blocks && npm run build          # from PowerShell (the nvm shim is broken in Git Bash)
python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown   # THE one deploy path
python plugins/sgs-blocks/scripts/push-theme-snapshot.py --client <slug> --target <ssh-host>
```

- `build-deploy.py` builds, gates, deploys with rollback, verifies and purges every cache. Targets are `TARGETS` in `deploy_common.py`: `sandybrown` (default canary), `indus-test`, `eye-care-clone-test`, `mamas-test` (named explicitly only). Scope with `--blocks-only` / `--theme-only`; several sites with `--target a,b` or `--target all`. Live motion QA is opt-in: run `--motion-qa-tier full` before any release that touches motion, shared effects or theme tokens. After the upload every deploy tries the deployed shop as a shopper would (`scripts/check-shop.mjs`: add, basket, checkout, and that the three buy buttons' words can be read at rest and hovered; never an order), reads the deployed site for inline styles (`scripts/no-inline/check-no-inline.py`) and reports its page weight (`scripts/check-page-weight.mjs`: transferred CSS and JS per page, baseline only shrinks; a warning only); a page neither can read is reported as NOT CHECKED. `--page-weight` and `--motion-qa-tier full` make page weight fail the deploy and add the image-size check (`scripts/check-image-sizes.mjs`: each image's `sizes` against its drawn width). `--gate-only` runs and records a commit's full gate tier so its deploy skips it; `--editor-check local-<mirror>` opens that mirror's content in the block editor before upload. Stages, gates, tiers, the deploy cache and timings: `.claude/deploy-architecture.md`.
- The deploy minifies the hand-written CSS and JS under the theme's and the plugin's `assets/` in the payload (`deploy_minify.py`); git keeps the commented source, so read a live asset's source in the repo, not on the server.
- ⛔ Never hand-roll tar/scp/`rm -rf` on the server (that recipe has taken client sites down), and never use `--allow-dirty` or `--skip-verify`.
- The one sanctioned copy of a local mirror onto a server is `bash scripts/local-wp/push-to-remote.sh <local-site> <target> [--dry-run]`, test sites only (`scripts/local-wp/README.md`).
- No Node on the server: build locally, deploy `build/`.

## Sites

- Canary `sandybrown-nightingale-600381.hostingersite.com` (WP 7.2). Homepage = **page 2742**, posts page = **2741**. Post 66 is a raw-HTML mirror: never reuse it. Verify a post ID exists before pointing anything at it.
- Canary pages 2103, 2109, 2113, 2603, 2740, 3037, 5223, 5226, 5229, 5395 are motion-QA fixtures: never delete or repurpose them (`.claude/rules/motion-qa.md`).
- Clones go to PAGES (`page.html`), never posts (`single.html` caps `.entry-content` at 800px).
- Each client has its own test site, because the active header/footer/drawer/snapshot pointers are single global options; the clone owns every site-wide setting there (built on the local mirror, copied with `push-to-remote.sh`, checked with `scripts/computed-route/site-check.mjs`). A client draft comes from Claude Design's handoff skill run by `.claude/claude-design-handoff/PROMPT.txt` and lives unchanged in `sites/<client>/handoff/` (`.claude/dev-setup.md` "Client drafts").
- `eye-care-test` (darkcyan-grouse-898606) is Eye Care's hand-built site and the one Bean presents: its own finishing stream edits it directly, and no clone, push or calibration ever writes to it. Eye Care clones go to `eye-care-clone-test`. `indus-test` (lavender-dinosaur-183533) is Indus's client-approved site, kept the same way (kind `reference`, `protected` in `calibration-targets.json`; Bean, 2026-12-01): Indus clones are built and checked on a local copy only, and the site takes a code deploy only when named.
- Mama's Munches is LIVE on `mamasmunches.com` since 2026-11-18 (deploy target `mamas-test`, kind `live`). Its real files sit in the server folder `domains/mamasmunches.com/public_html` (the folder hPanel's File Manager shows) and `domains/lightsalmon-tarsier-683012.hostingersite.com/public_html` is a link to it, so old paths keep working; neither hosting entry is ever deleted. Never copy a mirror onto it (`push-to-remote.sh` refuses), check basket, checkout and account before and after any deploy to it, and run `bash scripts/local-wp/backup-remote-db.sh mamas-test <label>` before any script edits its content or settings.
- SSH: `ssh hd` (`-i ~/.ssh/id_ed25519 -p 65002 u945238940@141.136.39.73`); WP admin user `Claude`. Credentials are always in `.claude/secrets/` (gitignored): the file and key a site uses are its entry's `envFile` and `envKey` in `scripts/computed-route/calibration-targets.json` (the live shop's is `live-mamas.env`, keys `WP_*_MAMAS`), and a name with no entry uses `<name>.env`. Read them through `lib/site-targets.mjs::secretsOf` (Node), `plugins/sgs-blocks/scripts/lib/site_secrets.py::secrets_of` (Python, shell) or `plugins/sgs-blocks/scripts/lib/site-secrets.mjs` (plugin probes), never by building a path from a site name: `python scripts/check-secrets-lookup.py --check` refuses that.

## Tools for this repo

| Work | Use |
|---|---|
| Lay out a page, header, footer, drawer or modal on a live site | `scripts/wp-build-page.js` from a JSON block tree in `sites/<client>/build/` (it refuses unknown or wrongly typed settings) |
| Block, theme and client-site work | `/sgs-wp-engine` (+ `/wp-block-development` for core block-API questions) |
| Deploy ceremony | `/wp-sgs-deploy` |
| Cloning (Spec 48) | the computed route in `scripts/computed-route` (`.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md`); `/sgs-update` after framework changes |
| Iterate on one stage of a clone without rerunning the whole pipeline | `site-run.mjs --stages ...` (`scripts/computed-route/README.md` "Running only what a change needs") |
| DB and schema questions | `/sgs-db`, `python ~/.claude/hooks/wp-blocks.py dump` |
| Pages built with banned core blocks | `plugins/sgs-blocks/scripts/migrate-core-blocks/` (see its README) |
| Which pages can a plugin or theme change alter at all? (seconds; run it first: it says whether the render check is needed, and on which pages of which mirror) | `python scripts/render-scope/render-scope.py --before <checkout> --after <checkout> --mirrors local-mamas,local-indus,local-eye-care` (README) |
| Does a build or step change what a site renders? (the rendered proof: narrow render-scope's reach with `--used-by`, run `--only` the states that can differ on the mirror that carries most of the change (Mama's when the live shop is reached), and add a site for what that site alone shows; start the runs at once and side by side; render-scope's README, "What to do with the answer") | `python scripts/render-check/render-check.py --from <mirror> --before <checkout> --after <checkout>` (README; accepted differences in `sites/<client>/render-accepted.<target>.json`) |
| Custom CSS census and the "a setting already holds this" detector | `scripts/render-check/census/` (README) |
