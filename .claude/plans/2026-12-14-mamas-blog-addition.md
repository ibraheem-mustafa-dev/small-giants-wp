---
status: active
---

# Mama's Munches blog addition

## Goal and why

Add the blog Bean designed (`sites/mamas-munches-redesign/blog-addition-handoff/`: `Blog`, `BlogPost`, `BlogSearch`, `BlogAuthor`) to the live shop at `mamasmunches.com`, so Zainab's posts answer the questions mums search for and ask AI assistants, then send readers to the shop. Done looks like: `/blog/`, a post at `/blog/<slug>/`, `/blog/?s=fenugreek` and `/blog/author/zainab/` on the live site, matching the drafts at 375, 768 and 1440, carrying the head tags and structured data of `Blog SEO spec.md`, with every shop page, the basket, checkout and account unchanged.

## Approach

Hand-built block trees, not the cloning pipeline. Each draft becomes a site-saved WordPress template, written as a JSON block tree in `sites/mamas-munches-redesign/build/trees/blog/` and saved with `scripts/wp-build-page.js --template <slug>`. That is the sanctioned way to lay out a surface on a live site, and it is how the shop's own templates are kept. Built and checked on the mirror `local-mamas` first, then the same trees are saved to the live site once Bean approves. Anything no block setting can hold is a framework gap, landed on `main` with tests as an off-by-default setting, and reaches the live shop only through `build-deploy.py --target mamas-test`.

Rejected: running the computed route (Spec 48). It reads only `sites/<client>/handoff/` (the path is built in about 25 places across `scripts/computed-route/`) and owns every site-wide setting on the site it builds, header, footer and drawer included. Teaching it a second, additive handoff is a shared-mechanism change on Front H's code while two cloning sessions are mid-flight, for one site. Recorded as a Spec 48 gap in Task 3, not built here.

## Surfaces

| Draft | WordPress surface | Notes |
|---|---|---|
| `Blog.dc.html` | `home` template; a new page "Blog" (slug `blog`) set as the posts page (`page_for_posts`) | first page shows the newest post as a wide card; topic chips filter in place |
| `Blog.dc.html` (topic filtered) | `category` template, at `/blog/category/<slug>/` | the draft's filtered state: topic heading and count, no wide card, no Start here band |
| `BlogPost.dc.html` | `single` template, plus the sample post's own content | template holds hero, byline, contents list, side card, share, author box and related posts; the post content holds the short answer, sections, table, promo, health note, FAQ and sources |
| `BlogSearch.dc.html` | `search` template (replaces the theme's generic copy saved on the site) | product search keeps its own `product-search-results` template; the site's `/?s=` already prints `noindex, follow` |
| `BlogAuthor.dc.html` | `author` template | |
| footer link | footer post 176, help column: one "Blog" link | the README's decided addition; the footer is otherwise not rebuilt |

Site settings the blog needs: permalinks `/%postname%/` → `/blog/%postname%/` (no published post exists; WooCommerce's product, category and attribute addresses do not use the front part, which Task 2 proves); five categories (Breastfeeding, The first 40 days, Gifting, Ingredients, Behind the bake); Zainab's account (user `Zed`, ID 6) URL name `zed` → `zainab` and display name "Zainab Mustafa" → "Zainab" if Bean agrees (Task 1).

## Known framework gaps (confirmed in Task 3)

- **Blog structured data:** the framework prints Organization/LocalBusiness and WebSite (`includes/class-org-website-schema.php`), and `sgs/breadcrumbs` prints BreadcrumbList for posts, categories and search; nothing prints `BlogPosting`, the `WebPage` `reviewedBy`/`lastReviewed` pair or the author `ProfilePage`. Slim SEO runs with its schema feature off, so it prints none either.
- **Lists that follow the page's own results:** `sgs/post-grid` always runs its own query, so it cannot list search results, an author's posts or a category. Core's Query Loop with `inherit` can (the theme's own `search.html` uses it), with `sgs/container` cards inside its post template; whether those cards can hold the draft's look (tilt that straightens on hover, hard shadow, category badge) is Task 3's question.
- **Newest post as a wide first card**, on the unfiltered first page only: no setting found.
- **Share links for the current post** (WhatsApp, email): `sgs/social-icons` has no share mode.
- **Post-content table look** (caption, yellow header row, dashed rules, outlined box that scrolls sideways on a phone): unchecked.
- **`wp-build-page.js --create` does not take `post`**: a one-line tooling change to create the sample post.
- Already covered: the reading bar (motion effect `scroll-progress`), the sticky contents list with the current section highlighted (`sgs/table-of-contents` `scrollSpy`, `collapsible`), FAQ (`sgs/accordion`), breadcrumbs.

## Out of scope

The newsletter backend unless Bean asks for it (Task 1); a header nav item unless Bean says yes; real posts beyond the sample; the route's addition-handoff support.

## Order

Task 1 (Bean) and Task 2 run first and in parallel. Task 3 needs Task 2. Tasks 4 and 5 (framework gaps) are independent of each other and need Task 3. Task 6 needs 4 and 5, Task 7 needs 6. Task 8 touches the live site and runs alone, last, after Bean approves the landing path.

## Risks

- **Changing the permalink structure on a live shop:** if any shop address moved, links and search rankings break. Signal: Task 2's before/after address list. Mitigation: no change reaches the live site until that list is identical apart from the new blog addresses.
- **Replacing the site-saved `search` template** changes the generic `/?s=` results page. Today nothing on the site links to it (the header search uses product search); Task 7 confirms that.

## Session breaks

A cold session reads this plan and `git log --oneline -20 -- sites/mamas-munches-redesign/build/trees/blog .claude/plans/2026-12-14-mamas-blog-addition.md`, finds the first task whose Status is not done, reruns the previous task's check, and continues.

## First action

Bean answers Task 1's four questions (two minutes).

## Wave 1: Decisions and the mirror

### Task 1: Bean's answers
Why: four calls the files cannot settle. Read first: the handoff `README.md` "Open items". Changes: none; answers recorded in this plan.
- [ ] Posts at launch: publish the draft's one full sample article ("What's actually in a lactation cookie?") once Zainab has checked its copy, sources and reviewer (recommended), or wait for her own first post. The other posts in the drafts are titles only and are not published.
- [ ] Zainab's author address: change her account's URL name to `zainab` and display name to "Zainab" (recommended: matches the drafts and the spec's `/blog/author/zainab/`; her login is unchanged), or keep `zed`.
- [ ] Newsletter sign-up: leave it off the blog page (recommended: Zainab chose no newsletter on 2026-11-23), or add MailPoet.
- [ ] Header: footer link only (recommended), or a "Blog" item in the header too. Touches: nothing. Done when: each box is ticked with the answer. Depends on: none. Status: not started

### Task 2: Mirror ready, blog settings proved safe
Why: build on a current copy of the live shop. Read first: `scripts/local-wp/README.md`. Changes: none in git; on `local-mamas` only: `bash scripts/local-wp/refresh-from-remote.sh local-mamas mamas-test`, `node scripts/local-wp/reset-login.mjs local-mamas`, then permalinks `/blog/%postname%/`, the five categories, the Blog page as `page_for_posts`. Touches: `local-mamas` database. Done when: every address in the mirror's sitemap (`/wp-sitemap.xml` and its children) is identical before and after the permalink change, and `/blog/`, `/blog/category/ingredients/` and `/blog/author/<name>/` answer 200 (saved list in `E:/sgs-tmp/blog/urls-before.txt` and `urls-after.txt`, compared with `diff`). Depends on: none. Status: not started

### Task 3: Part-by-part block map
Why: choose each draft part's block and setting before building, and confirm which gaps are real. Read first: the four drafts run in a browser (`READING-DC-FILES.md`), `python plugins/sgs-blocks/scripts/what-paints.py`. Changes: a "Block map" table added to this plan (draft part → block and settings, or gap); Spec 48 gets a parked FR "addition handoff for an already-built site", with its trigger (a second client asks for an addition). Touches: this plan, `.claude/specs/48-CLONING-SYSTEM.md`. Done when: every part named in the handoff README's Pages section has a row, and each gap above is confirmed or struck with the setting that holds it. Depends on: 2. Status: not started

## Wave 2: Framework gaps

### Task 4: Blog structured data
Why: the SEO spec's BlogPosting, reviewer and author ProfilePage markup. Read first: `includes/class-org-website-schema.php`, `includes/class-sgs-schema.php`, Spec 27's SEO section (FR-27-E1, the step-aside rule). Changes: a new emitter in `plugins/sgs-blocks/includes/` (one class) printing `BlogPosting` and `WebPage` on single posts (`reviewedBy` and `lastReviewed` only from per-post reviewer fields, which are empty by default) and `ProfilePage` on author archives, linked by `@id` to the Organization the framework prints; it steps aside when an SEO plugin owns schema (`Org_Website_Schema::seo_plugin_owns_schema`). Reviewer fields in the post editor's document panel. A new FR in the governing spec with its Status. Touches: plugin PHP and its tests. Done when: PHP tests cover a post with and without a reviewer, an author archive and the step-aside case; on the mirror, Google's Rich Results test input (the rendered page's JSON-LD) parses with BlogPosting, BreadcrumbList and ProfilePage present once each. Depends on: 3. Status: not started

### Task 5: The other confirmed gaps
Why: each draft part with no setting today. Read first: Task 3's block map. Changes: one commit per gap, each an off-by-default setting with tests (candidates: wide first card, share links for the current post, post-content table look, card tilt on Query Loop cards, `wp-build-page.js --create post`). Touches: the blocks or theme files each gap names. Done when: each gap's tests pass and `python scripts/render-scope/render-scope.py` shows no page outside the blog changes on `local-mamas`, `local-indus` and `local-eye-care`. Depends on: 3. Status: not started

## Wave 3: Build and verify on the mirror

### Task 6: Build the blog on the mirror
Why: the surfaces, from trees kept in git. Read first: `scripts/wp-build-page.js` usage. Changes: `sites/mamas-munches-redesign/build/trees/blog/{home,category,single,search,author}.json`, `sample-post.json`, the Blog link added to `sites/mamas-munches-redesign/build/trees/sgs_footer/footer.json`; saved to `local-mamas` with `wp-build-page.js --template <slug>` and `--create post`. Touches: `local-mamas`. Done when: each tree saves with exit 0 and the editor reload check passes. Depends on: 4, 5. Status: not started

### Task 7: Verify against the drafts and the SEO spec
Why: FP-11: the closing check is the rendered page against the draft. Read first: `Blog SEO spec.md`. Changes: none, or fixes to the trees. Done when: Playwright at 375, 768 and 1440 shows each surface beside its draft (served from the handoff folder) with computed styles of the headings, cards, chips, buttons and hero agreeing, and screenshots for Bean's eye; the head of a post carries title, description, canonical, `og:type=article`, published and modified times and `lang="en-GB"`; search prints `noindex, follow`; the post and category are in the sitemap; `node scripts/computed-route/site-check.mjs` on `local-mamas` passes and the shop's pages are unchanged. Depends on: 6. Status: not started

## Wave 4: Live

### Task 8: Land on the live shop
Why: the blog live. Read first: `sites/mamas-munches-redesign/CLAUDE.md` live-shop rules. Changes, after Bean approves this landing path: (1) render-scope, then `python plugins/sgs-blocks/scripts/build-deploy.py --target mamas-test` for Tasks 4 and 5's code; (2) `bash scripts/local-wp/backup-remote-db.sh mamas-test pre-blog`; (3) shop check before (`build/content/shop-check.cjs`); (4) the Task 2 settings by `wp` on the server; (5) the trees saved with `wp-build-page.js` against `.claude/secrets/live-mamas.env`; (6) the footer link; (7) the sample post as a draft, published when Bean says Zainab has approved it; (8) purge LiteSpeed and Cloudflare; (9) shop check after. Touches: the live shop. Done when: the four blog addresses answer 200 live and match the drafts at 375, 768 and 1440; the shop check before and after agrees; the live sitemap lists the shop's addresses unchanged; `sites/mamas-munches-redesign/CLAUDE.md` and LEDGER "Live sites" record the blog. Depends on: 7, Bean's approval. Status: not started
