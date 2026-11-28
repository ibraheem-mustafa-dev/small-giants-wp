# Plan: the new SGS website from Claude Design, live on smallgiantsstudio.co.uk

The work happened in the site's own repo, `C:\Users\Bean\Projects\small-giants-studio` (GitHub `ibraheem-mustafa-dev/small-giants-studio`, Vercel project `small-giants-studio`); paths below are in that repo unless they name small-giants-wp. This plan is Task 34's SGS half in `2026-11-25-land-fixes-and-editor-cleanup.md`. <!-- dangling-ok: paths below are in the small-giants-studio repo -->

**Goal and why (Bean, 2026-11-28):** put the new SGS website from Claude Design live now instead of waiting for the WordPress clone. Bean's go-live brief also moved `/mic` into the new design (`mic.html`, same words, prompts and links as the stall page).

**What changed from the first version of this plan:** it planned to port the draft into the Next.js app. Claude Design delivered a finished static site instead (pages, `*.dc.html` components, React and fonts served from the site, `DEPLOY.md`), and Bean's brief said to deploy it unchanged apart from three swaps and the MIC steps, so it was deployed as it is.

**Status (2026-11-28): done and live.** Production deployment `dpl_3ojWnWrZyioqU8Pb4tpABSTKFbji`, commit `77f213f`.
- Where it lives: `static-site/` (the pack's `sgs-site/` with `.htaccess` and `_headers` left out). Deploy only from there: `cd static-site && npx vercel deploy --prod`. The repo root's Vercel link was moved to `.vercel.old-nextjs-site/`, so a deploy from the root cannot put the old Next.js site back; the old app stays in the repo, undeployed, until Bean decides to remove it. small-giants-business `02-marketing/mic-gala-2026/deploy/sync-to-site.py` is retired and refuses to run.
- Swaps: the contact form posts to `static-site/api/contact.js` (`site-config.js::formEndpoint`), which drops a message with the hidden `website` field filled, checks the fields and the request's origin, and passes the message to Formspree form `xeeloran` as the old site did. The booking card (`BookCall.dc.html`) loads Cal.com's inline calendar for `smallgiantsstudio/chat` from its own logic (a script in a template does not run), with one namespace per card, the site's colours per theme and the theme switch re-sent to Cal.com. The Evertreen forest is an 800px iframe in `sustainability.html`, with a link in its plain copy.
- MIC: `mic.html` serves `/mic`; its PDF and contact card are in `static-site/mic/` at the old addresses, byte-identical; the draft link card points at `https://palegreen-goose-450620.hostingersite.com/` (both the page and its plain copy).
- Host settings (`static-site/vercel.json`): the pack's clean URLs and headers, plus Vercel told it is a plain static site, `/hello` a 302 to `/mic`, 308s from `/privacy`, `/terms` and `/insights`, and `nosniff`, referrer, frame and permissions headers.
- Proof: `node scripts/check-kept.mjs https://smallgiantsstudio.co.uk` passes 27 of 27 (QR forwards, the MIC files unchanged, every old address answers, every sitemap address 200); `node scripts/check-static-site.mjs https://smallgiantsstudio.co.uk` passes 56 of 56 (every page at 375 and 1440 in both themes, the Cal.com calendar, phone menu, theme memory, Evertreen, `/services#seo-geo`, the 404 page, the Home film, a Services video, and on `/mic` the Copy button, PDF, contact card and draft link). A test message went through the live form (Formspree answered ok) and a test booking reached Cal.com (`bookingSuccessfulV2`) and was cancelled straight after.
- Rollback: from `static-site/`, `npx vercel promote https://small-giants-studio-lxa3t2501-ibraheem-mustafas-projects.vercel.app` (the last Next.js production deploy, 2026-11-27).

**Open:**
- Bean confirms the test message arrived: Formspree emails the form owner's address, which is not the `ibraheem@` mailbox (it has never received a Formspree email).
- Bean submits `https://smallgiantsstudio.co.uk/sitemap.xml` in Google Search Console.
- The privacy policy does not mention Cal.com bookings yet, nor that the Evertreen frame on `/sustainability` loads Google's analytics and ad scripts inside itself.
- Each page asks for one or two image addresses that are still template holes (`/{{ heroPoster }}`) while its raw template is parsed before it draws; they 404 harmlessly. It comes from the Claude Design runtime, so the fix belongs in the design pack.
- In a card this narrow, Cal.com stacks every time slot under the calendar once a day is picked, so the booking card grows to about 1,500px.
- The hero's Higgsfield scroll clip (small-giants-wp LEDGER, brief section 6.4); Higgsfield Plus renews about 2026-12-28.
