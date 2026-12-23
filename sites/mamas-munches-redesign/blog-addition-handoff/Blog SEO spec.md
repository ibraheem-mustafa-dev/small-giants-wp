# Blog SEO and AI search spec (Mama's Munches)

Goes with `Blog.dc.html` (index) and `BlogPost.dc.html` (post template). Everything here is either visible in those
designs already or is markup Claude Code adds when the pages are cloned into WordPress.

## What the designs already build in

| Element | Where | Why it matters |
|---|---|---|
| One H1 per page, question-style post titles | Both | Matches how people search and ask AI assistants |
| Visible breadcrumb (Home › Blog › Category › Post) | Both | Pairs with BreadcrumbList markup; clear site structure |
| "The short answer" box straight under the hero | Post | Answer-first summary that AI Overviews and chat assistants can lift as a passage |
| H2s phrased as questions, first sentence answers it | Post | Each section can be quoted on its own |
| Real `<table>` with caption, real `<ul>`/`<ol>` lists | Post | Tables and lists are extracted more cleanly than prose |
| Visible author, "Checked by" reviewer, Published + Updated dates | Post | Trust signals (E-E-A-T). Breastfeeding content is health-adjacent, so this matters more than usual |
| Health note pointing to midwife / health visitor / IBCLC | Post | Required by brand rules, and a trust signal |
| Sources and further reading | Post | Shows the claims are grounded |
| Author box and byline linking to Zainab's author page | Post | Connects posts to a real person |
| Visible FAQ (accordion, buttons are real `<button>`s with `aria-expanded`) | Post | Useful for readers; content stays in the HTML when collapsed |
| "Start here" topic hubs + related posts + in-body product link | Both | Topic clusters and internal links show depth on each subject |
| Crawlable pagination (`<a href>` links, no infinite scroll) | Index | Every post stays reachable by crawlers |
| Table of contents with jump links | Post | Helps readers and gives Google "jump to" links |

## URLs

- Index: `/blog/`  ·  Category: `/blog/category/<slug>/`  ·  Post: `/blog/<post-slug>/` (no dates in URLs)
- Slug = the question, trimmed: `/blog/whats-in-a-lactation-cookie/`
- Pagination: `/blog/page/2/`. Each page self-canonical. Don't `noindex` page 2+.

## Head tags per post

- `<title>`: post title + ` · Mama's Munches` (aim under ~60 characters)
- `<meta name="description">`: the short answer rewritten to ~150 characters
- `<link rel="canonical">`, Open Graph (`og:type=article`, `og:image` 1200×630), `article:published_time`, `article:modified_time`
- `<html lang="en-GB">`

## Structured data (JSON-LD)

Use whichever SEO plugin the site runs for the base graph (it will already output Organization, WebSite, WebPage,
BreadcrumbList and Article). **Extend it, don't add a second copy.** The fields below are what to check are present.

### Post

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BlogPosting",
      "@id": "https://mamasmunches.com/blog/whats-in-a-lactation-cookie/#article",
      "headline": "What's actually in a lactation cookie?",
      "description": "What goes into a lactation cookie, what each ingredient does, who should skip them, and whether they increase milk supply.",
      "image": [
        "https://mamasmunches.com/wp-content/uploads/zookies-1x1.jpg",
        "https://mamasmunches.com/wp-content/uploads/zookies-4x3.jpg",
        "https://mamasmunches.com/wp-content/uploads/zookies-16x9.jpg"
      ],
      "datePublished": "2026-11-18T09:00:00+00:00",
      "dateModified": "2026-12-01T09:00:00+00:00",
      "author": {
        "@type": "Person",
        "name": "Zainab",
        "url": "https://mamasmunches.com/blog/author/zainab/",
        "jobTitle": "Founder and baker"
      },
      "publisher": { "@id": "https://mamasmunches.com/#organization" },
      "mainEntityOfPage": { "@id": "https://mamasmunches.com/blog/whats-in-a-lactation-cookie/" },
      "articleSection": "Ingredients",
      "inLanguage": "en-GB"
    },
    {
      "@type": "WebPage",
      "@id": "https://mamasmunches.com/blog/whats-in-a-lactation-cookie/",
      "reviewedBy": { "@type": "Person", "name": "REVIEWER NAME", "jobTitle": "IBCLC lactation consultant" },
      "lastReviewed": "2026-12-01"
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://mamasmunches.com/" },
        { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://mamasmunches.com/blog/" },
        { "@type": "ListItem", "position": 3, "name": "Ingredients", "item": "https://mamasmunches.com/blog/category/ingredients/" },
        { "@type": "ListItem", "position": 4, "name": "What's actually in a lactation cookie?" }
      ]
    }
  ]
}
```

Notes:
- `dateModified` must match the "Updated" date shown on the page. Only bump it for real changes.
- Every author shown on the page must be in the markup. Only add `reviewedBy` once a real reviewer has checked the post.
- Images: at least 1200px wide; give Google 1:1, 4:3 and 16:9 crops.
- **FAQPage markup is optional.** Google stopped showing FAQ rich results on 7 May 2026. The markup is still valid
  and harmless if the FAQ is visible on the page, but don't spend time on it.

### Index

`CollectionPage` (or `Blog`) + `BreadcrumbList`. The SEO plugin's default is fine.

## Search results (`BlogSearch.dc.html`)

`/blog/?s=<words>` (or the site's search URL limited to posts). `noindex, follow` so result pages never appear in
Google, but the post links on them are still followed. No structured data.

## Writing checklist for each post

1. Title is the question a mum would type or ask out loud.
2. Short answer box: 2 to 3 sentences that fully answer it, plus 3 bullets.
3. Every H2 is a question; its first sentence answers it.
4. At least one list or table.
5. Health claims stay careful: food, not medicine; point to midwife, health visitor or IBCLC.
6. Link to the topic hub, one related post and one product. Use descriptive link text.
7. Add real sources (NHS first). The sources in the template are placeholders.
8. Alt text describes the photo.
9. Show and mark up the Updated date when the post changes.

## Not worth the time

- `llms.txt`: no evidence the major assistants use it. Skip.
- Keyword stuffing tags/categories: five categories is plenty.
- Chasing FAQ or HowTo rich results: both are gone from Google.

## Open items

- Add a Blog link to the footer (decided); a header item is likely too, confirm first.

## Author page (`BlogAuthor.dc.html`)

WordPress's author archive template, at `/blog/author/zainab/`. It's what the post byline and the post's
`author.url` point to. Mark it up as a `ProfilePage` whose `mainEntity` is the same `Person` (Zainab, `jobTitle`
"Founder and baker", `worksFor` the Organization). Keep it lean: short bio, then her posts. Her picture is the round logo (no photo, by choice).
