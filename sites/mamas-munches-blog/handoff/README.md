# Mama's Munches blog: design handoff

A guide for the people and agents who build this design. The drafts' code is the source of truth; this README explains
it and records what the code cannot say. Write "None" under a heading that has nothing to say. Never map the design to
WordPress or SGS blocks: the builders choose blocks from the code.

## Overview
The blog for Mama's Munches, a one-woman Birmingham bakery (Zainab) that bakes lactation cookies ("Zookies") to order for breastfeeding mums and the people buying gifts for them. The blog answers the questions those readers search for and ask AI assistants (what is in a lactation cookie, the first 40 days, gifts for a new mum), then points them to the shop.

It is a blog-only handoff. The shop, home, help and contact pages were handed off before and are live routes here. The blog wears the same look as the rest of the site: cream pages and pink bands, cocoa 2px outlines with hard offset shadows, Young Serif headings, Karla text and Caveat handwritten lines, taped polaroid photos, cards tilted by under a degree that straighten on hover. The post template is built to be quoted: a short answer first, question-led headings, real lists and a table, a visible author, dates and sources.

## Files
| File | What it is |
|---|---|
| `Blog.dc.html` | Page: the list of posts. Entry draft. |
| `BlogPost.dc.html` | Page: one post (the template every post uses), filled with a sample post. Entry draft. |
| `BlogSearch.dc.html` | Page: blog search results, with results and with none. Entry draft. |
| `BlogAuthor.dc.html` | Page: the author's page (Zainab), with her posts. Entry draft. |
| `Button.dc.html` | Shared component: the site button, presets `version` primary or secondary and `size` sm, md or lg. Mounted 5 times. |
| `Field.dc.html` | Shared component: the search field (`version` search). Mounted twice. |
| `SiteHeader.dc.html` | Shared component: announcement strip, header bar, nav drawer and basket drawer. Unchanged from the shop handoff apart from one runtime fix (line 223). |
| `SiteFooter.dc.html` | Shared component: Instagram strip, tagline marquee, pink band, link columns and bottom row. Unchanged from the shop handoff. |
| `store.js` | Data: the shop's `window.MM` store (basket, account, products). The blog pages load it only because the header reads the basket count and account from it. The blog's own posts are sample data inside each page's logic. |
| `support.js` | The runtime the drafts load. |
| `tokens/` | Colours, type, spacing, radii, shadows and motion as CSS custom properties. Every draft loads all three files. |
| `assets/` | Logos and photos the drafts reference. |
| `animations.json`, `surfaces.json` | Inventories of every effect and every page, state and widget. |
| `READING-DC-FILES.md` | How to read and run these drafts. |
| `handoff-schema/` | The schemas and method the inventories follow. |

## Routes
| Draft | Live route | How a visitor reaches it |
|---|---|---|
| `Blog.dc.html` | `/blog/` (page 2 and on: `/blog/page/2/`) | A footer link (to add when building, see Open items), breadcrumbs, and "All blog posts" on a post. |
| `BlogPost.dc.html` | `/blog/<post-slug>/` | Any post card, a Start here link, a related post, a search result. |
| `BlogSearch.dc.html` | `/blog/?s=<words>` | The search box on the blog page (Search button or Enter), or the box on the results page itself. |
| `BlogAuthor.dc.html` | `/blog/author/zainab/` | The author name in a post's byline, or "All posts by Zainab →" in the post's author box. |

Topic chips on the blog page filter the grid in place; on the live site each topic also has its own archive at `/blog/category/<slug>/` (Breastfeeding, The first 40 days, Gifting, Ingredients, Behind the bake).

Already built (handed off before), linked from these pages: `Home.dc.html` (breadcrumbs; the post's side card links to `#build`), `Product.dc.html?id=trial` (post promo), `Gifts.dc.html` (post), `Contact.dc.html` ("Ask Zainab" on the empty states), and every page the header and footer link to.

## Global layout
- **Header:** `SiteHeader`, mounted at the top of every blog page as `position:sticky; top:calc(-1 * var(--mm-header-strip))`, so the 32px announcement strip scrolls away and the bar stays. The blog pages pass `current="blog"`, which matches none of the header's items, so no nav item is highlighted. The header has no Blog item yet.
- **Footer:** `SiteFooter`, mounted at the end of every blog page.
- **Breakpoints:** each page keeps `bp` in its logic: mobile below 768px, tablet 768 to 1023px, desktop from 1024px. Content width is `--mm-max-width` (1240px) with gutters `--mm-gutter-m/t/d` (20, 32, 40px).
- **Focus:** one rule for the whole site, drawn from `--focus-color`, `--focus-width` and `--focus-offset`.
- **Reading progress bar:** on posts only, a 5px pink bar fixed to the top of the viewport.

## Pages
**Blog (`Blog.dc.html`).** A pink band (`blog-hero`) with the breadcrumb, a Caveat line "from Zainab’s kitchen ✦", the H1 "The Mama’s Munches blog", one line of intro, the search row (`blog-search`: Field plus a large primary Button) and a sideways-scrolling row of topic chips (`topic-filter`, `aria-pressed`). Then the post grid (`post-grid`, H2 "Latest posts"): the newest post as a full-width card (`post-card-featured`: photo one side, "Newest post", title, excerpt, author line, a "Read the post →" label), then the rest as cards (photo with a category badge, title, excerpt, date and read time) in 1, 2 or 3 columns. Choosing a topic swaps the heading for the topic name, shows a count, drops the wide card and hides the Start here band. Numbered page links follow (`pagination`). Below the grid, a pink "Start here" band (`start-here`) has three tilted cards, each a topic with three post links and "See all n posts". Last, the newsletter sign-up (`newsletter`) on a lined-paper card with tape.

**Blog post (`BlogPost.dc.html`).** A pink hero (`post-hero`): breadcrumb (Home › Blog › category), category pill, H1, standfirst, the byline (author picture, "By Zainab, founder & baker" linking to the author page, published and updated dates, read time) and a taped polaroid photo at 4:3, capped at 440px wide. The body column (max 720px) opens with "The short answer" (`short-answer`, yellow card: two or three sentences that answer the title, then three ticked points). Below 1024px an "In this post" toggle (`toc-inline`) opens the contents list; from 1024px the contents list sits in a sticky side column (`toc-side`, top 96px) with the current section highlighted, and a "Build your box" card under it (`side-cta`). Each section's H2 is a question and its first sentence answers it. The sample post shows every content part a post can use: the ingredients table (`ingredients-table`), a product promo card with a small primary Button (`post-promo`), the health note (`health-note`), a list with round pink bullets, a pull quote (`pull-quote`), a taped Caveat tip note (`tip-note`), the FAQ accordion (`faq`), sources (`sources`), share links for WhatsApp and email (`share`) and the author box (`author-box`). A pink "Keep reading" band (`related-posts`) shows three related posts and a secondary Button "All blog posts →".

**Blog search results (`BlogSearch.dc.html`).** A pink band (`search-hero`) with the breadcrumb, H1 "Results for “words”", the count and the search row again (`search-form`). With results (`search-results`): the matching post cards. With none (`search-empty`): a dashed box, "No posts about that yet", a line with an "Ask Zainab" link, the five topics as links, then the three latest posts. The page reads `?s=` from the URL. Without it, its Tweaks prop `sample` picks the sample words ("fenugreek" has results, "teething" has none).

**Blog author (`BlogAuthor.dc.html`).** A short pink band (`author-hero`): breadcrumb, a round picture, the label "Author", H1 "Zainab", her role, and a two-sentence bio. Then "Posts by Zainab" (`author-posts`) with the post count, her posts as cards, and page links (`pagination`).

## Forms
- **Blog search (Blog page, `blog-search`):** one search field (`name="s"`). The Search button is a link to `BlogSearch.dc.html?s=<words>` (encoded; no words means no `?s=`); Enter in the field follows the same link.
- **Search again (results page, `search-form`):** the field is filled with the current words; Search or Enter runs the new search.
- **Newsletter sign-up (Blog page, `newsletter`):** one email field with a visible label "Your email" and "Sign me up". An empty or invalid email shows "Please add an email address so we can reach you." under the field (`newsletter-error`, `aria-invalid`). A valid one replaces the form with the Caveat line "thank you, lovely ♥ check your inbox to confirm." (`newsletter-sent`). Where the address goes is an open item.

## Animations and interactions
- **Scroll reveal:** elements marked `data-reveal` fade in and rise as they scroll into view, once, using `--mm-reveal-distance` (28px), `--mm-reveal-duration` (750ms) and `--mm-ease-reveal`. Off under reduced motion.
- **Cards:** post cards, hub cards and the promo card sit tilted by under a degree and straighten and lift with a bigger hard shadow on hover; the hero polaroids straighten on hover.
- **Buttons:** hover lifts the button up and left with a bigger shadow (primary turns soft pink, secondary turns yellow); pressing pushes it down and right with no shadow. The small primary keeps its yellow and grows its shadow from 3px to 5px.
- **Chips, page links, share links:** lift 2px on hover; share links also gain a 4px shadow. Text links in breadcrumbs, bylines and the author box carry a soft underline that turns pink on hover; "All posts by Zainab →" slides right and underlines only on hover.
- **Accordion and contents toggle:** the + turns to × as a row opens; the open FAQ row fills yellow with a shadow.
- **Contents list (desktop):** the section being read is highlighted as you scroll.
- **Reading progress bar:** fills left to right as you read the article.

## Business details
- Name: Mama's Munches (Zainab, founder and baker), Birmingham, UK. Every Zookie is baked to order.
- Email `Zainab@mamasmunches.com`, Instagram `@mamasmunches`; WhatsApp number to be supplied (shared with the footer and Contact).
- Promises used on the blog: baked fresh when you order, with you in 3–5 days, free UK delivery over £35. Taster Trio £5, postage included, fits through the letterbox.
- Allergens as written in the post: oats (gluten), eggs and milk (classic base), fenugreek (a legume; may cross-react with peanut or soy); the kitchen handles tree nuts; the vegan base has no eggs or dairy.
- Placeholders: the author picture (the round logo), the reviewer in the author box ("Checked by: IBCLC lactation consultant, name and credentials to add"), and the three sources (link to `#`).

## Judgement calls
- **Newest post as a full-width card at the top of the grid** (`post-card-featured`). The client chose it in place of a separate featured block, so the newest posts start straight under the header. On the live site it is the first item of the post list, shown wide only on the unfiltered first page.
- **The ingredients table is ordinary post content** written in the editor, not a design widget. Style tables in post content to match it: caption, yellow header row, dashed row rules, outlined rounded box that scrolls sideways on a phone.
- **The reading progress bar is a scroll-linked effect** on a box, not a widget of its own.
- **The "Read the post →" label inside the wide card** looks like a primary button but is a `span` inside the card's link, because a button cannot sit inside a link. Keep it as part of the card.
- **No author photo:** the round logo is Zainab's picture everywhere (client decision 9 Dec 2026).
- **The share links (WhatsApp, Email)** are drawn where they stand, not as Button presets: they are quieter, with no resting shadow.
- **The topic chips filter in place** on the blog page so the reader keeps their place; each topic also has its own archive URL for search engines.
- **Breadcrumb links are underlined at rest** (soft cocoa underline, pink on hover); the rest of the site's links are not. That is deliberate, so the trail reads as links.

## Open items
- **"Blog SEO spec.md" is supplied separately and must be followed:** URLs, title and description tags, structured data (BlogPosting, BreadcrumbList, author ProfilePage), and `noindex, follow` on search results.
- **Blog link in the footer (decided, add it):** the footer drafts were not rebuilt for this handoff, so add a "Blog" link (`/blog/`) to the footer's *help* link column when building. A header nav item for the blog is likely too: check with Ibraheem before adding it.
- **Newsletter mailing list:** WordPress has no built-in mailing list. Unless Ibraheem says otherwise, connect the sign-up form to MailPoet (runs inside WordPress, works with WooCommerce; free plan up to 500 subscribers and 5,000 emails a month at December 2026). Jetpack Newsletter is the alternative if the site already uses Jetpack. Confirm the choice with Ibraheem before building.
- **No photo of Zainab (decided):** the round logo stays as her picture on the author page, the post byline and the author box.
- Real posts, real sources and a named reviewer replace the samples; the sample article copy is for Zainab to check.
- Page links 2 and 3, and the search results, are sample behaviour in the drafts; the live site lists real posts.

## Revision
9 December 2026, first blog handoff. New since the shop handoff: `Blog`, `BlogPost`, `BlogSearch` and `BlogAuthor`; the `Button` and `Field` components; new tokens in all three token files (blog line heights and type, control heights, hover lifts, underline, measure, section end padding) and the three focus tokens; one fix in `SiteHeader` (line 223: links that are not the current page get `aria-current` null instead of undefined).
