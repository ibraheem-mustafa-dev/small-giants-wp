---
status: done
---
# Plan: fixes to the live SGS website (2026-11-29)

All code is in `C:\Users\Bean\Projects\small-giants-studio\static-site\` (Claude Design's static build on Vercel, live since 2026-11-28; how it works and deploys: that repo's `CLAUDE.md` and `2026-11-28-sgs-redesign-swap.md`). Paths below are in `static-site/` unless they say otherwise. <!-- dangling-ok: paths below are in the small-giants-studio repo -->

**Goal and why:** Bean's review of the live site found 18 problems: oversized and cramped embeds, a buggy About animation, hover colours that vanish in dark mode, missing links and contact routes, a load flicker, and copy that sells only tech to businesses. Done means each item, checked on smallgiantsstudio.co.uk at 375 and 1440 in both themes, looks and behaves as Bean described, and `scripts/check-static-site.mjs` plus `scripts/check-kept.mjs` pass on the live domain.

**Approach:** fix the files the pack already has, keeping its rules (never rename the `*.dc.html` files; each wording change goes in the page and in its plain copy `<div id="sgs-static">`). Behaviour shared by every page (the WhatsApp button, the load-flicker fix) goes in `sgs-scenes.js`, which every page loads, rather than into 12 pages. Rejected: rebuilding the site in another stack (it would undo the live design for fixes that are each a few lines).

**Out of scope:** new case-study pages for Indus, Eye Care and MIC; the Home hero's Higgsfield clip; removing the old Next.js app.

**Order:** Wave 1 tasks are independent except where **Depends on** says so: tasks that edit the same file run one after another (Task 3 then 4 on the header and footer; Task 5 then 6 on `sgs-scenes.js`; Tasks 7, 8, 9 and 11 on `index.html`). Wave 2 waits for Bean to approve the copy draft. Wave 3 waits for Bean to approve the keyframes. Wave 4 waits for Bean's analytics choice. The deploy (Task 17) runs last and alone.

**Risks:** Evertreen's frame does not report its own height (checked 2026-11-29: no `postMessage` in its page), so "full height" means measuring it per width; if its content changes height later, the frame shows a scrollbar again (Task 2's check catches that). Higgsfield generations cost credits on Bean's Plus plan (renews about 2026-12-28).

**Session breaks:** read this plan and `git log` in small-giants-studio, find the first task whose Status is not done, rerun the previous task's check, continue.

**First action:** open `https://smallgiantsstudio.co.uk/contact` in a fresh browser at 375 and 1440 and screenshot the booking card before touching it, to prove whether a day is picked on load (Task 1's cause).

## Wave 1: Fixes that need no decision

### Task 1: Booking calendar uses the space it has, and stays short
Why: Bean items 1 to 3. Cal.com's side-by-side layout (times scroll in their own column) only appears when the calendar is wide; the 560px card forces the stacked phone layout, which lists every slot once a day is picked. Read first: `BookCall.dc.html`, `CtaBand.dc.html`, `contact.html` (hero), Cal.com embed docs (the `ui`/`config` options). Changes: prove first whether a day is auto-picked on a fresh load and whether a pick survives moving to another page (two fresh contexts, screenshots). `BookCall.dc.html` (drop the 560px cap; the card fills its container); `CtaBand.dc.html` (desktop: heading row above, calendar full width below); `contact.html` hero layout to match. On phones, try Cal.com's `column_view` and a capped times list; pick the shortest that still books, by side-by-side screenshots. Touches: those three files. Done when: at 1440 the calendar shows the month and the times side by side, the times list scrolling in its own column, in the footer band and on `/contact`; at 375 the card is no taller than about one screen before a time is picked; a booking still completes (`check-static-site.mjs` Cal.com checks pass, screenshots in `E:\sgs-tmp\sgs-fixes\`). Depends on: none. Status: done (4cb889c; live 2026-11-29)

### Task 2: Evertreen forest full width, full height, no inner scroll
Why: Bean item 3: the frame is squeezed into the right-hand text column and scrolls inside the page. Read first: `sustainability.html` (the `data-part="evertreen-embed"` block). Changes: move the embed out of the text column into its own full-width row; measure the forest page's own height at the frame's width for 375, 768 and 1440 (open `https://www.evertreen.com/forest/697950af3dc86?iframe=1` at that width, read `document.documentElement.scrollHeight`); set the frame's height per width with a small margin and `scrolling="no"`. Touches: `sustainability.html`. Done when: at 375, 768 and 1440 the frame spans the content width, shows the whole forest with no inner scrollbar (Playwright: the frame's inner `scrollHeight` is no more than its height). Depends on: none. Status: done (4cb889c; live)

### Task 3: Hover and link colours readable in dark mode
Why: Bean item 6: nav items (bar and drawer) and links in text, the footer and the contact page turn mint on hover, close to the dark background. Read as: dark mode hovers go orange, as light mode already does (default; Bean to confirm). Changes: `tokens/colors.css` (a `--hover` token: dark `#F59E0B`, light the current `--link` `#9A4A04`); every `style-hover` that sets `color:var(--accent)` on a link uses `var(--hover)` (survey first: `grep -o 'style-hover="[^"]*--accent' *.html *.dc.html`, expect `SiteHeader.dc.html`, `SiteFooter.dc.html`, `contact.html`). Touches: `tokens/colors.css` and the files the survey lists. Done when: the survey grep finds no link hover on `--accent`; Playwright hover on a nav item, a drawer link, a footer link and a contact link reads `rgb(245, 158, 11)` in dark and `rgb(154, 74, 4)` in light. Depends on: none. Status: done (4cb889c; live)

### Task 4: Footer logo links home; LinkedIn in header, footer and contact
Why: Bean items 7 and 17. Read first: `SiteHeader.dc.html`, `SiteFooter.dc.html`, `contact.html`. Changes: wrap the footer `Logo` import in `<a href="/" aria-label="Small Giants Studio, home">`; a LinkedIn icon link (Bean's profile `https://www.linkedin.com/in/ibraheem-mustafa`) in the header bar, the drawer and the footer; on `/contact`, links to Bean's profile and the Small Giants Studio company page (URL from Bean); same links in each plain copy. Touches: `SiteHeader.dc.html`, `SiteFooter.dc.html`, `contact.html`. Done when: Playwright finds the footer logo link to `/` and LinkedIn links in the header, drawer, footer and contact page, each with an accessible name and a 44px tap area. Depends on: Task 3. Status: done (4cb889c; live)

### Task 5: Floating WhatsApp button on every page
Why: Bean item 8, as on Indus and Eye Care. Read first: small-giants-wp `plugins/sgs-blocks/src/blocks/whatsapp-cta/style.css` and `view.js` (the floating look). Changes: `sgs-scenes.js` (inject one fixed button linking `https://wa.me/447424449555` after the page draws; sits clear of the footer links and the phone menu; hides while the menu is open); its styles injected with it. Touches: `sgs-scenes.js`. Done when: on every page at 375 and 1440 the button is visible, links to `wa.me/447424449555`, has an accessible name, and covers no other control (Playwright `elementFromPoint` checks). Depends on: none. Status: done (4cb889c; live)

### Task 6: No flash before the entrance animations
Why: Bean item 9: content shows, vanishes, then animates in. Suspected cause: `sgs-scenes.js::Motion.attach` hides each `[data-reveal]` only when it scrolls into view (`fill: 'backwards'`), after the page has already painted it; `[data-enter]` in each page's `setup()` waits 80ms. Prove it first (a screen recording of the first 500ms). Changes: hide `[data-reveal]` and `[data-enter]` from the first paint while JavaScript runs (a rule keyed to the `js` class the head script sets), and reveal on the animation's start; reduced motion shows everything at once. Touches: `sgs-scenes.js`, `static.css`. Done when: frame-by-frame capture of the first 600ms of `/`, `/about` and `/contact` shows no visible-then-hidden content; reduced motion shows the content immediately. Depends on: Task 5. Status: done (4cb889c; live; 19 flashes on four pages before, none after)

### Task 7: Testimonial cards draggable
Why: Bean item 5. Read first: `index.html` (`data-part="quote-deck"` and its logic). Changes: pointer drag and swipe on the deck move to the next or previous card (threshold about 60px), arrows and keyboard unchanged. Touches: `index.html`. Done when: Playwright drags the top card left at 375 and 1440 and the next quote shows; keyboard still works. Depends on: none. Status: done (6b464ea; live)

### Task 8: "Grow bigger, not busier" appears when the tree is fully grown
Why: Bean item 15. Read first: `index.html` (the hero film's text, the comment above `'Grow bigger, not busier.'` and its `--p` thresholds `.66` and `.72`). Changes: find the film frame where the tree is fully grown (`assets/film-hero-*.webp`), convert it to a `--p` value and bring the line in there. Touches: `index.html`. Done when: screenshots at that `--p` show the full tree and the line together, at 375 and 1440. Depends on: Task 7. Status: done (6b464ea; live; the line is fully in at film frame 71)

### Task 9: Home work cards open each site in a new tab
Why: Bean item 14. Read first: `index.html` (`data-part="work-card"`). Changes: Mama's to `https://mamasmunches.com/`, Indus to `https://lavender-dinosaur-183533.hostingersite.com/`, Eye Care to `https://darkcyan-grouse-898606.hostingersite.com/`, MIC to `https://muslimsinconstruction.co.uk`, each `target="_blank" rel="noopener"`; Mama's also keeps its case-study link (a second link, not nested inside the card link). Touches: `index.html`. Done when: Playwright reads those four hrefs with `target=_blank`, and no link is nested in another. Depends on: Task 8. Status: done (6b464ea; live)

### Task 10: Work page cards link to the sites, plus the case-study button
Why: Bean item 13. Read first: `work.html` (the cards' data: `name`, `href`). Changes: each card gets "Visit the site" (new tab, the four addresses in Task 9) and, where a case study exists (Mama's today), "Read the case study"; plain copy matches. Touches: `work.html`. Done when: Playwright finds both links on Mama's card and the site link on the other three. Depends on: none. Status: done (6b464ea; live)

### Task 11: Check the FSB admin statistic
Why: Bean item 16: "33 hours a month lost to admin" may be an old FSB figure; a newer study may say about 7 hours a week. Read first: `index.html` (`data-part="admin-stat"` and plain copy). Changes: `/research` the current FSB (or better) figure with its year and link; update the number, its source line and the plain copy. Touches: `index.html`. Done when: the stat on `/` matches a source dated 2024 or later, named on the page. Depends on: Task 9. Status: done (6b464ea; live; 11 hours a week, American Express and Small Business Saturday UK, July 2026, checked at the source)

## Wave 2: Copy (Bean approves the draft first)

### Task 12: Draft the copy changes for Bean
Why: Bean items 11 and 18: the site reads as tech-only and as for businesses only; it should include business development and strategy, and individual professionals who want to grow and upskill. Read first: `services.html` (services `slug` list), `index.html` (offers), `SiteFooter.dc.html` (description), `about.html`, small-giants-wp brief `C:\Users\Bean\.claude\memory\research\2026-11-28-sgs-website-rebuild-research.md`. Changes: one review document listing each change as before and after: the services order with digital transformation first, business development and strategy named (a renamed or new service), and individual professionals added where the audience is named. No em dashes. Touches: a draft file only, `E:\sgs-tmp\sgs-fixes\copy-draft.md`. Done when: Bean approves or edits the draft. Depends on: none. Status: done: Bean's review 2026-11-29 (approved 1, 3 to 5, 7, 8, 10, 11 with edits; 6 kept as it was; 9 rewritten with Bean; 12 dropped)

### Task 13: Apply the approved copy and the services order
Changes: the approved changes in each page and its plain copy; `services.html` services list with `digital-transformation` first; `sitemap.xml` unchanged. Touches: `services.html`, `index.html`, `SiteFooter.dc.html`, `about.html` and others the draft names. Done when: each approved line is on the live pages (grep of the HTML) and `/services` opens with the digital transformation video first. Depends on: Tasks 4, 11 and 12. Status: done (b134117; live): Services runs Digital transformation first and Business development and strategy last (renamed from Marketing strategy, `#business-strategy`, the old anchor aliased); footer and descriptions name ambitious professionals

## Wave 3: About page film (Higgsfield)

### Task 14: Two keyframes for Bean
Why: Bean item 4: the About page's pinned logo animation (`data-pin="bfg"`, `Giant2D`) is buggy and goes; in its place a transition from an oppressive cyborg giant over people labouring in dark rain to a big friendly giant in the same place on a sunny day, the same people happy and playing, children on his shoulders. Read first: Higgsfield `get_preset_instructions` for image and start-and-end-frame video; the brand colours (`tokens/colors.css`). Changes: generate the start and end frames with matching composition and figure positions; show Bean. Done when: Bean approves both frames. Depends on: none. Status: done: two keyframes generated with the site's own film frames as style references, sent to Bean

### Task 15: The transition film on the About page
Changes: a start-to-end-frame video in Higgsfield from the approved frames; encode web MP4 (and a poster) into `assets/`; `about.html` replaces the `bfg` section with the film, played once as it scrolls into view (no pinning), muted, inline, with a poster and reduced motion showing the end frame. Touches: `about.html`, `assets/`. Done when: at 375 and 1440 there is no pinned scroll and no gap above the film, the film plays on reaching it, and the page weight stays within about 3 MB more. Depends on: Task 14. Status: done (b134117; live): 10-second 720p Seedance 2.5 film from the keyframes (about-giant-film.mp4, 1.4 MB), words and film side by side on desktop, plays once when reached, last frame under reduced motion; check-static-site tests it

## Wave 4: Analytics (Bean chooses)

### Task 16: Google Analytics
Why: Bean item 12. Yes, it can be added to this site. Read first: the ICO's current guidance on analytics cookies (the Data (Use and Access) Act 2025 changes) and `privacy-policy.html`. Changes: per Bean's choice: GA4 with Google consent mode and a cookie banner, or GA4 without one if the law now allows it for analytics, or Vercel Web Analytics (no cookies); the tag on every page through `site-config.js` and `sgs-scenes.js`; the privacy policy names it, plus Cal.com and the Evertreen frame. Touches: `site-config.js`, `sgs-scenes.js`, `privacy-policy.html`. Done when: GA4 Realtime shows a visit from the live site, and consent behaves as chosen. Depends on: Bean's choice and GA4 measurement ID; Task 6. Status: done (2026-11-29): site side live (0f9f3d6); GTM container version 4 published through the API (small-giants-studio bd1d2d5, `analytics/gtm_setup.py`): generate_lead and booking_view tags, CookieYes tag paused; GA4 generate_lead key event, Lead source and Interests dimensions, form interactions off; verified on the live site

## Wave 5: Ship

### Task 17: Extend the checks, deploy, prove live
Changes: `scripts/check-static-site.mjs` gains checks for Tasks 1 to 5, 9 and 10; deploy from `static-site/` with `npx vercel deploy --prod`. Touches: the live site (`smallgiantsstudio.co.uk`). Done when: `check-static-site.mjs` and `check-kept.mjs` pass on the live domain; one test booking completes and is cancelled; Bean's eye passes the screenshots at 375 and 1440 in both themes. Depends on: every earlier task that is done (deploy in batches if Waves 2 to 4 wait on Bean). Status: done for every built task: live checks 66 of 66 (check-static-site.mjs) and 27 of 27 (check-kept.mjs) on 2026-11-29
