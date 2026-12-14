---
status: active
---

# Mama's Munches blog addition

## Goal and why

Add the blog Bean designed (`sites/mamas-munches-redesign/blog-addition-handoff/`: `Blog`, `BlogPost`, `BlogSearch`, `BlogAuthor`) to the live shop at `mamasmunches.com`, so Zainab's posts answer the questions mums search for and ask AI assistants, then send readers to the shop. Done looks like: `/blog/`, a post at `/blog/<slug>/`, `/blog/?s=fenugreek`, `/blog/category/ingredients/` and `/blog/author/zainab/` on the live site, matching the drafts at 375, 768 and 1440, carrying the head tags and structured data of `Blog SEO spec.md`, with every shop page, the basket, checkout and account unchanged.

## Approach

Use the cloning route (Spec 48) for what it already builds from a blog draft, as it does for Indus's blog, and hand-build the rest in the same shapes (Bean, 14 December). The route builds the posts page whole as the `home` template, takes the `single` template's shell from the first post's Filled tree and keeps only each post's own body in the post (`scripts/computed-route/lib/template-copies.mjs`, `lib/manifest-build.mjs::templateSurfaces`). It reads drafts only from `sites/<client>/handoff/`, so it runs unchanged on a temporary client folder, `sites/mamas-munches-blog/`, whose `handoff/` is an untouched copy of the blog handoff, against a scratch copy of the shop. Search, author and topic pages are hand-built as block trees in the route's file layout (`build/trees/template/<slug>.json`), because the route gives `search` and `archive` the theme's plain look and does not know `author`. Every finished tree is saved to the live site with `scripts/wp-build-page.js` once Bean approves; framework code reaches it only through `build-deploy.py --target mamas-test`. What the route gets wrong goes into the clone-fault register, so the fix lands for every client.

Rejected: teaching the route add-on handoffs and drawn result lists first (a shared-mechanism change on Front H's code during Bean's review round, and the blog would wait on it; recorded as parked Spec 48 FRs in Task 8), and hand-building everything (the route would learn nothing).

## Decisions (Bean, 14 December)

- Approach: route for the blog page and the post, hand-built search, author and topic pages.
- Posts: the draft's one full sample article ("What's actually in a lactation cookie?") is published once Zainab has checked its copy, sources and reviewer line; until then it is a draft post. The other draft posts are titles only and are not made.
- Zainab's account (user `Zed`, ID 6): URL name `zed` → `zainab`, display name "Zainab Mustafa" → "Zainab". Her login is unchanged.
- Newsletter: left off (Zainab chose no newsletter on 2026-11-23); the blog page ends after the Start here band.
- Header: no Blog item; the footer's help column gets one "Blog" link (the handoff's decided addition). Claude's default; Bean can ask for a header item.

## Surfaces

| Draft | WordPress surface | Built by |
|---|---|---|
| `Blog.dc.html` | `home` template; new page "Blog" (slug `blog`) as the posts page | route (page row, template `home`, collection `live`) |
| `BlogPost.dc.html` | `single` template shell, and the sample post's body | route (post row: shell to the template, body to the post) |
| `Blog.dc.html`, a topic chosen | `category` template at `/blog/category/<slug>/` | hand, from the route's `home` tree |
| `BlogSearch.dc.html` | `search` template (replaces the theme's generic copy the site saves) | hand |
| `BlogAuthor.dc.html` | `author` template | hand |
| footer link | footer post 176, help column | hand, one link |

Site settings: permalinks `/%postname%/` → `/blog/%postname%/` (no post exists yet; WooCommerce's product, category and attribute addresses do not use the front part, which Task 2 proves); five categories (Breastfeeding, The first 40 days, Gifting, Ingredients, Behind the bake); Zainab's account as above.

## Gaps known before the build

- **Blog structured data (framework):** nothing prints `BlogPosting`, the `WebPage` `reviewedBy`/`lastReviewed` pair or the author `ProfilePage`. The framework prints Organization/LocalBusiness and WebSite (`includes/class-org-website-schema.php`) and `sgs/breadcrumbs` prints BreadcrumbList; Slim SEO runs with its schema feature off.
- **Lists that follow the page's own results:** `sgs/post-grid` always runs its own query, so the hand-built search, author and topic pages use core's Query Loop with `inherit` (as the theme's `search.html` does) with `sgs/container` cards; whether those cards hold the draft's look (a tilt that straightens on hover, hard shadow, category badge) is checked in Task 5.
- **Share links for the current post** (WhatsApp, email): `sgs/social-icons` has no share mode.
- Covered already: the reading bar (motion effect `scroll-progress`), the sticky contents list with the current section highlighted (`sgs/table-of-contents` `scrollSpy`, `collapsible`), FAQ (`sgs/accordion`), breadcrumbs.

## Out of scope

The newsletter; a header Blog item; real posts beyond the sample; building the route's add-on handoff support.

## Order

Task 2 first. Task 3 needs 2 and pauses for Bean's page-map check. Task 4 (structured data) is independent and can run beside Task 3. Task 5 needs 3. Task 6 needs 4 and 5. Task 7 needs 6. Task 8 (docs and register) runs beside 7. Task 9 touches the live site, runs alone and last, after Bean approves it.

## Risks

- **Permalinks on a live shop:** a moved shop address breaks links and rankings. Signal: Task 2's before/after address list. Nothing reaches the live site until that list is identical apart from the new blog addresses.
- **The route's site-wide writes:** its site build sets the active header, footer and menus on the site it builds. It runs only on the scratch copy, and the page-map check drops the draft's header and footer rows so the copy keeps the live ones.
- **Replacing the site-saved `search` template** changes the generic `/?s=` page; nothing on the site links to it today (the header searches products). Task 7 confirms.

## Session breaks

A cold session reads this plan and `git log --oneline -20 -- sites/mamas-munches-blog .claude/plans/2026-12-14-mamas-blog-addition.md`, finds the first task whose Status is not done, reruns the previous task's check, and continues.

## First action

Task 3's first step: make `sites/mamas-munches-blog/` with the copied handoff and run `handoff-check.mjs` on it.

## Wave 1: A copy of the shop to build on

### Task 1: Bean's decisions
Why: calls the files could not settle. Changes: the Decisions section above. Done when: recorded. Depends on: none. Status: done (14 December)

### Task 2: Scratch copy with the blog settings, proved safe for the shop
Why: build on a current copy of the live shop without touching the mirror other sessions read. Read first: `scripts/local-wp/README.md`.
- [x] `local-mamas` refreshed from the live shop and its login reset (14 December).
- [x] Scratch copy `local-mediatest-mm-blog` from `local-mamas` (http://localhost:8181).
- [x] On the copy: save every address in `/wp-sitemap.xml` and its child sitemaps to `E:/sgs-tmp/mm-blog/urls-before.txt`; set permalinks `/blog/%postname%/`, the five categories, Zainab's URL and display name; save the addresses again to `urls-after.txt`. Touches: the scratch copy only. Done when: `diff urls-before.txt urls-after.txt` shows only new blog addresses, and `/blog/category/ingredients/` and `/blog/author/zainab/` answer 200. Depends on: none. Status: done (14 December: every public link of the 12 pages, 5 products, 8 product categories, 4 tags and 2 brands is unchanged and so is the sitemap; only the category addresses moved under `/blog/`; `E:/sgs-tmp/mm-blog/links-before.txt` and `links-after.txt`)

## Wave 2: Build

### Task 3: Route run for the blog page and the post
Why: the route's own blog mechanism builds the two biggest surfaces. Read first: `scripts/computed-route/README.md` "A whole site without the comparison" and "Running only what a change needs"; Spec 48 FR-48-56 (template copies).
- [ ] `sites/mamas-munches-blog/`: `handoff/` copied byte for byte from `sites/mamas-munches-redesign/blog-addition-handoff/` (check with `node scripts/computed-route/handoff-check.mjs sites/mamas-munches-blog/handoff`), `theme-snapshot.json` copied from `sites/mamas-munches-redesign/`, and a `CLAUDE.md` saying the folder exists only to run the route on the blog drafts and that the live site's truth is `sites/mamas-munches-redesign/`.
- [x] The copy is registered as a route site target (`scratch-mirror.sh create` wrote it to `calibration-targets.local.json`).
- [ ] `node scripts/computed-route/build-foundation.mjs mamas-munches-blog --site local-mediatest-mm-blog --through skeletons`. **Pause for Bean's page-map check:** the Blog row is template `home`, collection `live`; the sample post is a `post` row on `single`; the header, footer and drawer rows, and the search and author rows, are dropped (search and author are hand-built in Task 5).
- [ ] `site-run.mjs mamas-munches-blog --site local-mediatest-mm-blog --only <blog page>,<post> --stages inventory,propose,fill,build,apply,walk`. Touches: `sites/mamas-munches-blog/`, the scratch copy. Done when: the copy serves `/blog/` and the sample post from the route's trees, and the walk's report exists at three widths. Depends on: 2. Status: not started

### Task 4: Blog structured data (framework)
Why: the SEO spec's BlogPosting, reviewer and author ProfilePage markup. Read first: `plugins/sgs-blocks/includes/class-org-website-schema.php`, `includes/class-sgs-schema.php`, Spec 27's SEO hand-off (FR-27-E1). Changes: one new emitter class in `plugins/sgs-blocks/includes/`: `BlogPosting` and `WebPage` on single posts (`reviewedBy` and `lastReviewed` only when the post's reviewer fields are filled; empty by default), `ProfilePage` on author archives with `mainEntity` the author `Person` (`jobTitle`, `worksFor` the framework's Organization `@id`); steps aside when an SEO plugin owns schema (`Org_Website_Schema::seo_plugin_owns_schema`). Reviewer name, role and date in the post editor's document panel. A new FR with its Status in Spec 27. Touches: plugin PHP and its tests. Done when: PHP tests cover a post with and without a reviewer, an author archive and the step-aside case; on the copy, the post page's JSON-LD holds BlogPosting, BreadcrumbList and WebPage once each, and the author page's holds ProfilePage. Depends on: none. Status: done (14 December: Spec 27 FR-27-E5; 9 PHP tests; checked on the scratch copy)

### Task 5: Hand-built search, author and topic pages
Why: the route cannot draw these as result lists yet. Read first: the three drafts run in a browser (`READING-DC-FILES.md`), Task 3's `home` tree, `python plugins/sgs-blocks/scripts/what-paints.py`. Changes: `sites/mamas-munches-blog/build/trees/template/{search,author,category}.json`, reusing the route's `home` tree's hero, cards and chips settings, with core's Query Loop (`inherit`) and `sgs/container` cards; the footer link in `sites/mamas-munches-redesign/build/trees/sgs_footer/footer.json`; a framework setting with tests for each part no setting holds (share links for the current post at least), off by default. Saved to the copy with `wp-build-page.js --template <slug>`. Touches: those trees, the footer, any block a gap needs, the scratch copy. Done when: each tree saves with exit 0; each new setting's tests pass and `python scripts/render-scope/render-scope.py` shows no page outside the blog changes on `local-mamas`, `local-indus` and `local-eye-care`. Depends on: 3. Status: not started

### Task 6: Finish against the drafts
Why: FP-11 and FP-13: the closing check is the page against the draft, and Bean's eye. Read first: Task 3's walk report, `Blog SEO spec.md`. Changes: settings fixes in the trees (route faults also go to the register, Task 8). Done when: at 375, 768 and 1440 each surface stands beside its draft with headings, cards, chips, buttons and hero agreeing in computed styles, and screenshots go to Bean; a post's head has title, description, canonical, `og:type=article`, published and modified times and `lang="en-GB"`; search prints `noindex, follow`; the post and category are in the sitemap. Depends on: 4, 5. Status: not started

### Task 7: The shop is unchanged
Why: the blog is an addition only. Changes: none. Done when: `node scripts/computed-route/site-check.mjs` passes on the copy; the shop's pages, basket, checkout and account render as on `local-mamas`; no link on the site reaches the generic `/?s=` page except the blog's own search. Depends on: 6. Status: not started

### Task 8: Docs and the route's gaps
Why: the route's limits are recorded where Front H will find them. Changes: Spec 48 parked FRs, each with its trigger (the next client handoff that adds pages to a built site): an add-on handoff for an already-built site; search, author and category drafts built as result lists; the `author` template. The register gets the route's faults from Task 6. `sites/mamas-munches-redesign/CLAUDE.md` records the blog and the folder `sites/mamas-munches-blog/`. Touches: `.claude/specs/48-CLONING-SYSTEM.md`, `.claude/reports/2026-12-01-clone-faults/`, the site brief. Done when: `python .claude/hooks/handoff-preflight.py --check` passes. Depends on: 6. Status: not started

## Wave 3: Live

### Task 9: Land on the live shop
Why: the blog live. Read first: `sites/mamas-munches-redesign/CLAUDE.md` live-shop rules. Changes, after Bean approves: (1) render-scope, then `python plugins/sgs-blocks/scripts/build-deploy.py --target mamas-test` for Tasks 4 and 5's code; (2) `bash scripts/local-wp/backup-remote-db.sh mamas-test pre-blog`; (3) shop check before (`sites/mamas-munches-redesign/build/content/shop-check.cjs`); (4) Task 2's settings by `wp` on the server, and the Blog page; (5) every tree saved with `wp-build-page.js` against `.claude/secrets/live-mamas.env`; (6) the sample post as a draft; (7) purge LiteSpeed and Cloudflare; (8) shop check after. The post is published when Bean says Zainab has approved it. Touches: the live shop. Done when: the five blog addresses answer 200 live and match the drafts at 375, 768 and 1440; the shop checks before and after agree; the live sitemap's shop addresses are unchanged; LEDGER "Live sites" records the blog. Depends on: 7, 8, Bean's approval. Status: not started
