# CLAUDE.md: Small Giants Studio Website

## Project Overview
Website for Small Giants Studio, a Birmingham-based digital transformation consultancy founded by Ibraheem Mustafa. Serves UK SMEs, charities, and social enterprises.

**Domain:** smallgiantsstudio.co.uk

**Stack:** Next.js (not the SGS WordPress framework). This Next.js app no longer serves the domain: since 2026-11-28 the live site is a static build (`sites/small-giants-studio/CLAUDE.md`)

**Status and plans:** `.claude/state.md`, `.claude/handoff.md`, `.claude/plans/current_mission.md`

---

## Critical Rules

- **Phone:** use the work number 07424 449555 only, never the personal number.
- **Emails:** hello@ (public contact), ibraheem@ (client comms), admin@ (backend), all at smallgiantsstudio.co.uk.
- **Old business name was MA Growth Digital Ltd:** replace with Small Giants Studio Ltd if seen anywhere.
- **WCAG 2.2 AA accessible:** 44px minimum touch targets, accessible contrast ratios throughout.
- **Mobile-first responsive:** test at mobile (375px), tablet (768px), desktop (1440px).
- **Dark mode support.**
- **No corporate jargon** in copy: avoid "leverage", "synergy", "game-changer", "solutions" (the brand voice is plain and direct).

---

## Reference Documents

Brand, voice and positioning docs are in `docs/` (index: `docs/README.md`). **Read them before any content or design work**, starting with `docs/Small_Giants_Studio_Brand_Positioning_Guide.md` (brand bible: USPs, messaging, audiences) and `docs/LinkedIn_Writing_Style_Guide_Ibraheem_Mustafa.md` (voice and tone).

Logos: `docs/screenshots/` holds the Evertreen logo and the Small Giants Studio horizontal logo. The Muslims in Construction and AME logos, LinkedIn recommendation screenshots (social proof) and Ibraheem's profile photo (hero and About) are not in the repo yet and need sourcing.

---

## Before a clone replaces the live site

- **Two printed QR codes must keep working.** `smallgiantsstudio.co.uk/hello` (roll-up banner and business cards) is a 302 to `/mic`, so it can be repointed per event; `smallgiantsstudio.co.uk/mic` (MIC gala leaflet) serves the cheat sheet, with the PDF and contact card at `/mic/…`. Since 2026-11-28 the static build (`small-giants-studio/static-site/` on Vercel) serves both. A clone that breaks either breaks every printed code: `small-giants-studio/scripts/check-kept.mjs` checks them. Source: `small-giants-business/.claude/plans/mic-gala-2026.md`. <!-- dangling-ok: files in the separate small-giants-studio and small-giants-business repos -->
- **Content and design brief (2026-11-28):** `C:\Users\Bean\.claude\memory\research\2026-11-28-sgs-website-rebuild-research.md` (audience, offers and published prices, voice, SEO, the seed-to-tree hero as a Higgsfield scroll-scrubbed frame sequence, case-study status). The homepage order of training and builds is the design agent's call (section 2.3). It overrides `docs/Small_Giants_Studio_Brand_Positioning_Guide.md` on "18 months ahead" and "Frankenstein". Higgsfield Plus renews about 2026-12-28 (plan `.claude/plans/2026-11-28-sgs-redesign-swap.md`): make the Home hero clip before then. <!-- dangling-ok: a file in Bean's Claude research library, outside this repo -->

---

## Site Structure

Routes: `/`, `/about`, `/services`, `/work`, `/contact`, `/privacy`, `/terms` (no blog).

---

## Partnerships (display on homepage and footer)

1. **Evertreen** (https://evertreen.com): tree planting partner. Logo: `docs/screenshots/Evertreen-logo.svg`.
2. **Muslims in Construction** (https://muslimsinconstruction.co.uk): we built their website. Logo to be sourced.
3. **Association of Muslim Engineers (AME)** (https://ame.org.uk): help with events. Logo to be sourced.
