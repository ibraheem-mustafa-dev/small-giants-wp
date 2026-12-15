---
status: active
---

# Mama's Munches blog addition

## Goal and why

Add the blog Bean designed (`sites/mamas-munches-redesign/blog-addition-handoff/`: `Blog`, `BlogPost`, `BlogSearch`, `BlogAuthor`) to the live shop at `mamasmunches.com`, so Zainab's posts answer the questions mums search for and ask AI assistants, then send readers to the shop. Done looks like: `/blog/`, a post at `/blog/<slug>/`, `/blog/?s=fenugreek`, `/blog/category/ingredients/` and `/blog/author/zainab/` on the live site, matching the drafts at 375, 768 and 1440, carrying the head tags and structured data of `Blog SEO spec.md`, with every shop page, the basket, checkout and account unchanged.

## Approach

Use the cloning route (Spec 48) for the expensive part, choosing blocks and measuring every setting from the drafts, and make the templates by hand from its output (Bean chose route-first on 14 December). The route reads one draft folder per client, so the blog handoff is merged into Mama's own handoff (Bean, 14 December) by `E:/sgs-tmp/mm-blog/merge_handoff.py`: the shared drafts (SiteHeader, SiteFooter) keep the shop's records, the blog's newer header (the line-223 current-page fix), tokens and guide files replace the shop's, and the blog's surface and animation records are renumbered after the shop's (S-60 onwards). The merged folder lives only on the worktree branch `feature/mamas-blog` until the blog is live: any added draft makes every saved Mama's read stale (`scripts/computed-route/lib/freshness.mjs::changedSources`), which would force Front H's Mama's reruns into a full re-read. Mama's `theme-snapshot.json` keeps every value the live shop uses and gains only the blog's `mm-underline` colour, re-stamped for the merged export; a fresh extraction is not used, because it changes 10 live values (5 even from the shop's own handoff, since the committed file was tuned after extraction). The route then Fills the four blog drafts as pages on a scratch copy of the shop (`site-run.mjs --only`). The Filled trees become the five templates by hand: fixed text swapped for live parts (post title, dates, author, category, the post list as core's Query Loop), saved with `scripts/wp-build-page.js --template <slug>`. Why not the route's own blog mechanism: it writes a post draft's whole article into the first post and gives the `single` template only an outer shell (`scripts/computed-route/lib/template-copies.mjs`), which suits Indus's one-off posts but not a post draft that is the template every post uses (Spec 48 FR-48-118). Every finished tree reaches the live site with `wp-build-page.js` once Bean approves; framework code only through `build-deploy.py --target mamas-test`.

Rejected: a temporary second client folder (`sites/mamas-munches-blog/`, tried first: on a copy of the shop its site build would remove the shop's saved templates and its snapshot freshness gate refused the shop's snapshot); teaching the route these cases first (Front H's shared code during Bean's review round; parked as Spec 48 FR-48-118), and hand-building from scratch (loses the route's measured settings).

## Decisions (Bean, 14 December)

- Approach: the route first, hand-building what it cannot place.
- Posts: the draft's one full sample article ("What's actually in a lactation cookie?") is published once Zainab has checked its copy, sources and reviewer line; until then it is a draft post. The other draft posts are titles only and are not made.
- Zainab's account (user `Zed`, ID 6): URL name `zed` → `zainab`, display name "Zainab Mustafa" → "Zainab". Her login is unchanged.
- Newsletter: left off (Zainab chose no newsletter on 2026-11-23); the blog page ends after the Start here band.
- Templates (Bean, 15 December): made by hand from the route's Filled trees; the route's blog gaps that were short were fixed (the limited site build, the front-page proposal), the rest are logged in Spec 48 FR-48-118 and plan `2026-11-25-land-fixes-and-editor-cleanup.md` Task 10b item 20. The post list that follows the page's own results is built properly in the framework (an off-by-default setting with tests), because the route will need it too.
- Header: no Blog item; the footer's help column gets one "Blog" link (the handoff's decided addition). Claude's default; Bean can ask for a header item. The help column is the WordPress menu `footer-help`, so the link is a menu item for the Blog page, not a footer tree edit.
- Post lists (Bean, 15 December): the route's Filled cards inside core's Query Loop, bound through the new `sgs/post` source, not `sgs/post-grid`; `sgs/post-grid` following the page's own results is deferred to plan `2026-11-25-land-fixes-and-editor-cleanup.md` Task 10b item 22.

## Surfaces

| Draft | WordPress surface | Built by |
|---|---|---|
| `Blog.dc.html` | `home` template; new page "Blog" (slug `blog`) as the posts page | route Fill as a page, then by hand: the post list as a Query Loop |
| `Blog.dc.html`, a topic chosen | `category` template at `/blog/category/<slug>/` | by hand from the `home` tree |
| `BlogPost.dc.html` | `single` template, and the sample post's body (short answer, sections, table, promo, health note, FAQ, sources) | route Fill as a page, then split by hand: hero, byline, contents, side card, share, author box and related posts to the template, the article to the post |
| `BlogSearch.dc.html` | `search` template (replaces the theme's generic copy the site saves) | route Fill as a page, then by hand |
| `BlogAuthor.dc.html` | `author` template | route Fill as a page, then by hand |
| footer link | footer post 176, help column | by hand, one link |

Site settings: permalinks `/%postname%/` → `/blog/%postname%/` (no post exists yet; WooCommerce's product, category and attribute addresses do not use the front part, which Task 2 proves); five categories (Breastfeeding, The first 40 days, Gifting, Ingredients, Behind the bake); Zainab's account as above.

## Gaps known before the build

- **Blog structured data (framework):** nothing prints `BlogPosting`, the `WebPage` `reviewedBy`/`lastReviewed` pair or the author `ProfilePage`. The framework prints Organization/LocalBusiness and WebSite (`includes/class-org-website-schema.php`) and `sgs/breadcrumbs` prints BreadcrumbList; Slim SEO runs with its schema feature off.
- **Lists that follow the page's own results:** built as core's Query Loop (`inherit` on search, author and topic pages) holding the Filled card, whose blocks bind to the `sgs/post` source (Task 5).
- **Share links for the current post** (WhatsApp, email): built as `sgs/whatsapp-cta` `shareCurrentPost` and the `share-email` link source (Task 5).
- **Found in Task 5, for Task 6 to judge against the drafts:** one category badge colour for every topic (the draft colours each topic); the current topic chip is marked only on `/blog/` (buttons have no current-page state, so a topic page's chips are all plain); the sidebar contents list shows each section's full heading, not the draft's short labels; the FAQ answers hold option-pickers (as the route placed them); the pagination's pill look is Custom CSS; "Start here" lists each column's newest posts by topic (with one post, two columns read "New posts on this are coming soon."); the author bio is the author page draft's wording (WordPress holds one bio; the post draft's differs); "founder & baker" in the byline is fixed text; "Updated" shows the publish date on a post never changed.
- Covered already: the reading bar (motion effect `scroll-progress`), the sticky contents list with the current section highlighted (`sgs/table-of-contents` `scrollSpy`, `collapsible`), FAQ (`sgs/accordion`), breadcrumbs.

## Out of scope

The newsletter; a header Blog item; real posts beyond the sample; building the route's add-on handoff support.

## Order

Task 2 first. Task 3 needs 2. Task 4 (structured data) is independent and can run beside Task 3. Task 5 needs 3. Task 6 needs 4 and 5. Task 7 needs 6. Task 8 (docs and register) runs beside 7. Task 9 touches the live site, runs alone and last, after Bean approves it.

## Risks

- **Permalinks on a live shop:** a moved shop address breaks links and rankings. Signal: Task 2's before/after address list. Nothing reaches the live site until that list is identical apart from the new blog addresses.
- **The route's site-wide writes:** its site build sets the active header, footer and menus on the site it builds. It runs only on the scratch copy, and the page-map marks drop the draft's header, footer and drawer rows so the copy keeps the shop's own.
- **Replacing the site-saved `search` template** changes the generic `/?s=` page; nothing on the site links to it today (the header searches products). Task 7 confirms.

## Session breaks

The work lives off `main` on purpose: branch `feature/mamas-blog` (pushed to origin; worktree `E:/sgs-tmp/wt-mm-blog`), the backup folder `E:/sgs-tmp/mm-blog/` (logs, `merge_handoff.py`, `worktree-backup/` holding the gitignored outputs git does not keep) and the scratch site `local-mediatest-mm-blog`. None of them is deleted or merged by a handoff tidy-up. A cold session reads this plan and `git log --oneline -20 -- .claude/plans/2026-12-14-mamas-blog-addition.md` and `git -C E:/sgs-tmp/wt-mm-blog status --short`, finds the first task whose Status is not done, reruns the previous task's check, and continues.

## First action

Bean looks at the Task 6 screenshots (draft beside the copy at 375 and 1440 for the four pages) and names anything still off; then Task 7: `node scripts/computed-route/site-check.mjs` on the copy (`local-mediatest-mm-blog`).

## Wave 1: A copy of the shop to build on

### Task 1: Bean's decisions
Why: calls the files could not settle. Changes: the Decisions section above. Done when: recorded. Depends on: none. Status: done (14 December)

### Task 2: Scratch copy with the blog settings, proved safe for the shop
Why: build on a current copy of the live shop without touching the mirror other sessions read. Read first: `scripts/local-wp/README.md`.
- [x] `local-mamas` refreshed from the live shop and its login reset (14 December).
- [x] Scratch copy `local-mediatest-mm-blog` from `local-mamas` (http://localhost:8181).
- [x] On the copy: save every address in `/wp-sitemap.xml` and its child sitemaps to `E:/sgs-tmp/mm-blog/urls-before.txt`; set permalinks `/blog/%postname%/`, the five categories, Zainab's URL and display name; save the addresses again to `urls-after.txt`. Touches: the scratch copy only. Done when: `diff urls-before.txt urls-after.txt` shows only new blog addresses, and `/blog/category/ingredients/` and `/blog/author/zainab/` answer 200. Depends on: none. Status: done (14 December: every public link of the 12 pages, 5 products, 8 product categories, 4 tags and 2 brands is unchanged and so is the sitemap; only the category addresses moved under `/blog/`; `E:/sgs-tmp/mm-blog/links-before.txt` and `links-after.txt`)

## Wave 2: Build

### Task 3: Route Fill of the four drafts as pages
Why: the route chooses the blocks and measures every setting from the drafts. Read first: `scripts/computed-route/README.md` "A whole site without the comparison" and "Running only what a change needs"; `E:/sgs-tmp/mm-blog/merge_handoff.py` (its header). Work in the worktree `E:/sgs-tmp/wt-mm-blog` (branch `feature/mamas-blog`), with `SGS_SECRETS_ROOT=C:/Users/Bean/Projects/small-giants-wp` and the main checkout's `scripts/computed-route/calibration-targets.local.json` copied in.
- [x] The merged handoff in the worktree's `sites/mamas-munches-redesign/handoff/` (`merge_handoff.py`: 12 surfaces and 54 animations added, none unmatched; `handoff-check.mjs` passes with the shop's two warnings).
- [x] The worktree's `sites/mamas-munches-redesign/theme-snapshot.json`: the committed one plus `mm-underline`, re-stamped; `snapshot-freshness.mjs::assertSnapshotFresh` passes and every other value equals `main`'s.
- [x] Full intake of the merged export with `--record` (44 minutes, log `E:/sgs-tmp/mm-blog/intake-merged.log`); page-map marks: Home `edit:template=front-page` (the proposal moved the front page to `BlogPost`), `BlogPost` `edit:template=page`, the other blog rows and Sign in accepted; applied with `--go-through` (19 rows).
- [x] The scratch copy runs WordPress 7.2 like the live shop (`refresh-from-remote.sh` now matches the version, `33c7343d8`); `site-build.mjs --only page:blog,page:blog-author,page:blog-post,page:blog-search --apply` made pages 6137, 6139, 6141 and 6143 and nothing else (a limited build no longer stops on the shop's hand-edited templates: `4137ca126`, `75d1f050b`); `manifest.mjs --only blog,blog-author,blog-post,blog-search --apply` added those four surfaces only.
- [x] `site-run.mjs mamas-munches-redesign --site local-mediatest-mm-blog --only blog,blog-post,blog-search,blog-author --no-copies` (logs `E:/sgs-tmp/mm-blog/site-run-1.log`, and `site-run-2.log` for the author page's rerun after a dropped draft-server connection at 1920): every stage ran on the four pages (6137 blog, 6139 author, 6141 post, 6143 search); trees in the worktree's `sites/mamas-munches-redesign/build/trees/page/`, screenshots in `build/qa/parity/out/<page>/`. At 1440 the blog, search and author pages stand close to their drafts; the post page's outer `<article>` was proposed as a split `sgs/hero`, so the whole article sits in its left half (the author page's outer wrapper is a hero too). Findings for Tasks 5 and 6: (1) replace the post page's outer `sgs/hero` (`cr-ref-blog-post-1`) with a plain `sgs/container`, and check the author page's (`cr-ref-blog-author-1`); (2) two pictures print the removed attachments 92 (`logo-round.png`) and 96 (`photo-hero-mug.jpg`): the live shop replaced them with 6015 `logo-round-light.png` and 6016 `photo-hero-mug-light.jpg`, so the templates use those ids and nothing is uploaded (the route's media record for `mamas-test` still names 92 and 96 and the old `lightsalmon` addresses); (3) the newsletter band is left out; (4) the static breadcrumbs become `sgs/breadcrumbs`. Touches: the worktree's `sites/mamas-munches-redesign/build/`, the scratch copy. Done when: the copy serves the four pages from the route's Filled trees and the walk's report exists at 375, 768 and 1440. Depends on: 2. Status: done (14 December)

### Task 4: Blog structured data (framework)
Why: the SEO spec's BlogPosting, reviewer and author ProfilePage markup. Read first: `plugins/sgs-blocks/includes/class-org-website-schema.php`, `includes/class-sgs-schema.php`, Spec 27's SEO hand-off (FR-27-E1). Changes: one new emitter class in `plugins/sgs-blocks/includes/`: `BlogPosting` and `WebPage` on single posts (`reviewedBy` and `lastReviewed` only when the post's reviewer fields are filled; empty by default), `ProfilePage` on author archives with `mainEntity` the author `Person` (`jobTitle`, `worksFor` the framework's Organization `@id`); steps aside when an SEO plugin owns schema (`Org_Website_Schema::seo_plugin_owns_schema`). Reviewer name, role and date in the post editor's document panel. A new FR with its Status in Spec 27. Touches: plugin PHP and its tests. Done when: PHP tests cover a post with and without a reviewer, an author archive and the step-aside case; on the copy, the post page's JSON-LD holds BlogPosting, BreadcrumbList and WebPage once each, and the author page's holds ProfilePage. Depends on: none. Status: done (14 December: Spec 27 FR-27-E5; 11 PHP tests after the review fixes of 15 December, `496feb6d9`: the graph ends with its own short Organization, a password-protected post prints nothing, the description reads the stored excerpt; checked on the scratch copy; not deployed anywhere)

### Task 5: The five templates from the Filled trees

Why: a blog's pages are WordPress templates fed by live posts, not fixed pages. Read first: the four drafts run in a browser (`READING-DC-FILES.md`), Task 3's Filled trees (the worktree's `sites/mamas-munches-redesign/build/trees/page/`), `python plugins/sgs-blocks/scripts/what-paints.py`. Changes: `sites/mamas-munches-redesign/build/trees/template/{home,category,single,search,author}.json` and `sites/mamas-munches-redesign/build/trees/post/whats-in-a-lactation-cookie.json`, made from the Filled trees: fixed text becomes `core/post-title`, `core/post-date` (published and modified), `core/post-author-name`, `core/post-terms`, `core/post-excerpt`, `core/post-featured-image`; post lists become core's Query Loop (`inherit` on search, author and category) with the Filled card as its post template; the article goes to the post. The footer link in `sites/mamas-munches-redesign/build/trees/sgs_footer/footer.json`. A framework setting with tests for each part no setting holds, off by default: a post list that follows the page's own results (search, author, topic), and share links for the current post. Saved to the copy with `wp-build-page.js --template <slug>`; the post with `--create post`. Touches: those trees, the footer tree, any block a gap needs, the scratch copy. Done when: each tree saves with exit 0; each new setting's tests pass and `python scripts/render-scope/render-scope.py` shows no page outside the blog changes on `local-mamas`, `local-indus` and `local-eye-care`. Depends on: 3. Status: done (15 December)

- [x] The five templates, the sample post and the footer link saved to the scratch copy, and the two new framework settings built with tests.

Result: `sites/mamas-munches-redesign/build/blog/make_templates.py` (worktree) builds the five templates and the post from the Filled page trees, laid over with each block's settings as the route saved them on the copy (`blog/filled/*.json`, exported from pages 6137, 6139, 6141 and 6143: heading levels, motion and hover lifts were written to the pages after the tree files). The post's category, author, picture and excerpt, and Zainab's bio and job title, are in `trees/post/whats-in-a-lactation-cookie.settings.json`. Framework, all off by default: the `sgs/post` binding source, `sgs/archive`'s author, search and count keys, `sgs/media` `imageFromPost`, `sgs/whatsapp-cta` `shareCurrentPost`, and the `current-post`, `share-whatsapp` and `share-email` link sources (Spec 02 "Post and archive data"). Checks: every tree saved with exit 0 on `local-mediatest-mm-blog` (post 6178, published there); the four standalone tests pass and the reading-time count kills four planted faults; render-scope with only this change (before `c632c9bfd`, after the same plus these files) reaches only pages holding `sgs/media` or `sgs/whatsapp-cta`, and every site's footer or drawer holds one, so the whole render check ran once on `local-mamas`: all 37 states render the same. On the copy the Blog page is set as the posts page (`page_for_posts`), which Task 2 had not set. <!-- dangling-ok: a build file in the blog worktree, not tracked in git -->

### Task 6: Finish against the drafts

Why: FP-11 and FP-13: the closing check is the page against the draft, and Bean's eye. Read first: Task 3's walk report, `Blog SEO spec.md`. Changes: settings fixes in the trees (route faults also go to the register, Task 8). Done when: at 375, 768 and 1440 each surface stands beside its draft with headings, cards, chips, buttons and hero agreeing in computed styles, and screenshots go to Bean; a post's head has title, description, canonical, `og:type=article`, published and modified times and `lang="en-GB"`; search prints `noindex, follow`; the post and category are in the sitemap. Depends on: 4, 5. Status: built on the copy 15 December, awaiting Bean's eye

- [x] Each surface walked against its draft at 375, 768 and 1440 (`scripts/parity/draft-live-walk.mjs`, the route's Fill configs pointed at the copy; scratch tools in `E:/sgs-tmp/mm-blog/t6/`), and fixed in `make_templates.py` (feature/mamas-blog 01b0e7a2f). The post's blocks now sit within 4px of the draft's positions down the whole article at 375 and 1440.
- [x] Framework fixes on main: `sgs/breadcrumbs` `currentCrumbLabel` names the last crumb on the posts page, archives and search (c095688e2); the theme's fallback meta description names the page shown (c693870b1).
- [x] Head on the copy: search prints `noindex, follow`; the post prints BlogPosting, Organization and BreadcrumbList data; posts and categories are in the sitemap. The copy has no SEO plugin, so its titles and descriptions are the theme's fallback; the live shop's come from Slim SEO, so the head tags are checked live in Task 9. `build/seo/slim-live.php` now carries the drafts' descriptions for the Blog page and the sample post.
- [ ] Bean's eye on the screenshots.

What Task 6 found the route had lowered wrongly (for the register, Task 8): the trail built as loose buttons and `›` texts; every pink band and the author portrait as a split `sgs/hero`; the round logo avatars as `sgs/responsive-logo` (it keeps the logo's proportions, so 56x68 and 96x112 pills); the ingredient `<table>` as stacked boxes; each FAQ question doubled as an option picker, with answers 2 to 4 lost; a Custom CSS ring drawn on the accordion's plus icon inside its own ring setting; list dots and tape strips as centred layers (dots mid-row, tapes untilted); the pull quote's font; the 44px gap that starts each later article section; the sources `<ol>` as stacked rows; the Email share button saved at `minHeight: auto`. Known gaps left: the contents list shows full headings, not the draft's short labels; the inline WhatsApp button's border and icon colour are Custom CSS (the block has no setting for them); the WhatsApp icon is the brand glyph filled green, where the draft draws an outlined bubble (register ALL-001); "Checked by" stays hidden until the post has a reviewer; page titles follow WordPress's pattern on the copy (Slim SEO sets them live).

### Task 7: The shop is unchanged

Why: the blog is an addition only. Changes: none. Done when: `node scripts/computed-route/site-check.mjs` passes on the copy; the shop's pages, basket, checkout and account render as on `local-mamas`; no link on the site reaches the generic `/?s=` page except the blog's own search. Depends on: 6. Status: not started

- [ ] The shop's pages, basket, checkout and account proved unchanged on the copy.

### Task 8: Docs and the route's gaps

Why: the route's limits are recorded where Front H will find them. Changes: Spec 48 FR-48-118, parked with its trigger (done 14 December: the add-on handoff, drawn result lists and the `author` template). The register gets the route's faults from Tasks 3 and 6: a page-wide `<article>` wrapper proposed as a split `sgs/hero` (Task 3 finding 1), and the `mamas-test` media record naming attachments the live shop removed (finding 2). `sites/mamas-munches-redesign/CLAUDE.md` records the blog; the merged handoff lands on `main` (when Front H is not mid-rerun on Mama's) and the temporary folder `sites/mamas-munches-blog/` is deleted. Landing the merged handoff: merge `feature/mamas-blog` (worktree `E:/sgs-tmp/wt-mm-blog`) only after checking the four handoff files stay byte for byte as the branch stores them (CRLF line endings, as main stores the shop's handoff; `.gitattributes` `* text=auto eol=lf` converts them otherwise and the MANIFEST hashes then fail), and expect Mama's intake to need rerunning on main (the gitignored outputs git does not hold, such as the intake facts, are copied to `E:/sgs-tmp/mm-blog/worktree-backup/`). Do not delete the branch, the worktree, `E:/sgs-tmp/mm-blog/` or the scratch copy `local-mediatest-mm-blog` until the blog is live. Touches: `.claude/specs/48-CLONING-SYSTEM.md`, `.claude/reports/2026-12-01-clone-faults/`, the site brief. Done when: `python .claude/hooks/handoff-preflight.py --check` passes. Depends on: 6. Status: not started

- [ ] The register entries, the site brief and the merged handoff landed on main, the temporary folder deleted.

## Wave 3: Live

### Task 9: Land on the live shop

Why: the blog live. Read first: `sites/mamas-munches-redesign/CLAUDE.md` live-shop rules. Changes, after Bean approves: (1) render-scope, then `python plugins/sgs-blocks/scripts/build-deploy.py --target mamas-test` for Tasks 4 and 5's code; (2) `bash scripts/local-wp/backup-remote-db.sh mamas-test pre-blog`; (3) shop check before (`sites/mamas-munches-redesign/build/content/shop-check.cjs`); (4) Task 2's settings by `wp` on the server, the Blog page set as the posts page (`page_for_posts`), the `footer-help` menu's Blog item, and Zainab's bio and job title (`trees/post/whats-in-a-lactation-cookie.settings.json`); (5) `make_templates.py --terms` rerun with the live shop's category ids (`wp term list category --fields=term_id,slug --format=json`), then every tree saved with `wp-build-page.js` against `.claude/secrets/live-mamas.env`; (6) the sample post as a draft, with its category, author, picture and excerpt from the settings file, and `wp --user=1 eval-file sites/mamas-munches-redesign/build/seo/slim-live.php` for the Blog page's description (rerun once the post is published: it skips unpublished posts); (7) purge LiteSpeed and Cloudflare; (8) shop check after. The post is published when Bean says Zainab has approved it. Touches: the live shop. Done when: the five blog addresses answer 200 live and match the drafts at 375, 768 and 1440; the shop checks before and after agree; the live sitemap's shop addresses are unchanged; LEDGER "Live sites" records the blog. Depends on: 7, 8, Bean's approval. Status: not started

- [ ] The blog live on mamasmunches.com with the shop checks before and after agreeing.
