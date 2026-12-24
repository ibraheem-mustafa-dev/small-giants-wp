---
doc_type: plan
status: active
created: 2026-11-28
---

# The new SGS website from Claude Design, live on smallgiantsstudio.co.uk

## Where it stands

- **2026-12-24.** Live since 28 November as a static site; the follow-ups under "Open" remain.
- **Next step:** Bean's two checks below.
- **Needed from Bean:** confirm the test message arrived, and submit the sitemap in Search Console.

## Where it lives

The site's own repo, `C:\Users\Bean\Projects\small-giants-studio` (Vercel project `small-giants-studio`). <!-- dangling-ok: paths below are in the small-giants-studio repo -->

- Each page's drawn part is its own `<Name>Page.dc.html`, so the served HTML holds the head, the structured data and a plain copy. <!-- dangling-ok: paths in the small-giants-studio repo -->
- Deploy only from `static-site/`: `cd static-site && npx vercel deploy --prod`. The repo root's Vercel link was moved to `.vercel.old-nextjs-site/`, so a deploy from the root cannot put the old Next.js site back; the old app stays in the repo, undeployed, until Bean decides to remove it. <!-- dangling-ok: paths in the small-giants-studio repo -->
- Swaps from the draft: the contact form posts to `static-site/api/contact.js` (`site-config.js::formEndpoint`), which passes the message to Formspree form `xeeloran`; the booking card loads Cal.com's inline calendar for `smallgiantsstudio/chat`. Tag Manager `GTM-TVZZV596` loads only after Accept in the site's own cookie banner (CookieYes is paused in Tag Manager). <!-- dangling-ok: paths in the small-giants-studio repo -->
- MIC: `mic.html` serves `/mic`; its PDF and contact card are in `static-site/mic/` at the old addresses; the draft link card points at `https://palegreen-goose-450620.hostingersite.com/`. `/hello` is a 302 to `/services`; `/privacy`, `/terms` and `/insights` are 308s (`static-site/vercel.json`). <!-- dangling-ok: paths in the small-giants-studio repo -->
- Proof scripts: `node scripts/check-kept.mjs https://smallgiantsstudio.co.uk` and `node scripts/check-static-site.mjs https://smallgiantsstudio.co.uk`. <!-- dangling-ok: scripts in the small-giants-studio repo -->
- Rollback: from `static-site/`, `npx vercel promote https://small-giants-studio-lxa3t2501-ibraheem-mustafas-projects.vercel.app` (the last Next.js production deploy, 27 November). <!-- dangling-ok: the small-giants-studio repo -->

## Open

- Bean confirms the test message arrived: Formspree emails the form owner's address, which is not the `ibraheem@` mailbox (it has never received a Formspree email). Until then "a contact form submission arrives in the studio mailbox" stays unconfirmed.
- Bean submits `https://smallgiantsstudio.co.uk/sitemap.xml` in Google Search Console.
- The contact endpoint has no rate limit: it refuses posts without the site's own Origin, but a script that fakes the header could flood the inbox and the Formspree quota. Add a Vercel Firewall rate-limit rule on `/api/contact` when spam shows up.
- At the move to WordPress: the `sgs-consent` banner (already on `sgs-test`) takes Tag Manager `GTM-TVZZV596` and replaces the static site's own banner (`plugins/sgs-consent/README.md`, Sites).
- The Home hero's Higgsfield scroll clip (brief section 6.4) is still to make; Higgsfield Plus renews about 28 December and had 128 credits left on 29 November.
