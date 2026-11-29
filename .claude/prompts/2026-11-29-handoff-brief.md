# Handoff brief, 2026-11-28 to 2026-11-29 session (SGS website, MIC preview, portfolio QR codes)

Written for the handoff worker. Treat this as Step 1 of `C:/Users/Bean/.claude/commands/handoff.md`; do not re-derive it.

## What the session did

The session worked outside the WordPress framework: on Bean's own business website (smallgiantsstudio.co.uk, repo `C:\Users\Bean\Projects\small-giants-studio`, a static site on Vercel) and on two test sites. No SGS framework code (plugins, theme, route scripts) changed. Docs in this repo were kept current during the session; the worker's job is to confirm nothing else in small-giants-wp still describes the old state.

### Tasks and outcomes

1. **Replace the SGS website with Bean's Claude Design build** (LEDGER Task 34's SGS half). Outcome achieved: live since 2026-11-28 as a static site in `small-giants-studio/static-site/` on the same Vercel project (`dpl_3ojWnWrZyioqU8Pb4tpABSTKFbji` first, now later deploys). `/mic` became the MIC Gala cheat sheet in the new design (`mic.html`), `/hello` still 302s to `/mic`, the PDF and contact card keep their addresses byte-identical. The repo root's old Next.js app is kept but undeployable (its Vercel link moved to `.vercel.old-nextjs-site/`). Plan: `.claude/plans/2026-11-28-sgs-redesign-swap.md` (written as done).
2. **MIC redesign on a test domain** (Task 34's MIC half). Outcome achieved: Bean's static MIC pack is served at the root of `mic-test` (`https://palegreen-goose-450620.hostingersite.com/`) beside its WordPress, via a block at the top of that site's `.htaccess` (backup `.htaccess.bak-2026-11-28-pre-mic-static`). Pack kept in `sites/mic/static-preview/`; how to clear it before a clone is in `sites/mic/CLAUDE.md`.
3. **Bean's 18 fixes to the live site** (plan `.claude/plans/archive/2026-11-29-sgs-site-fixes.md`, status done, already archived and pointed to from LEDGER). Outcome achieved, all live and checked: booking calendar full width and capped at 640px when Cal.com stacks; Evertreen forest full width with no inner scroll; dark-mode hovers amber (`--hover` token); LinkedIn links (Ibraheem and `https://www.linkedin.com/company/small-giants-studio/`); footer logo links home; floating WhatsApp button; load flicker fixed; testimonials draggable; "Grow bigger" timing; work cards link to sites; FSB stat replaced by "11 hours a week (American Express and Small Business Saturday UK, 2026)"; copy changes (Services order with Digital transformation first and Business development and strategy last, "ambitious professionals", About opening); About page's pinned logo animation replaced by a Higgsfield film (`static-site/assets/about-giant-film.mp4`); cookie banner plus GTM.
4. **Form and booking tracking.** Outcome achieved: GTM container `GTM-TVZZV596` version 4 published through the Tag Manager API (`small-giants-studio/analytics/gtm_setup.py`): GA4 event tags for `generate_lead` (contact form, Cal.com booking) and `booking_view`; the container's CookieYes tag paused (the site has its own banner). GA4 property `properties/566185594`: `generate_lead` key event, custom dimensions Lead source and Interests, form interactions off. Verified on the live site with Google requests intercepted.
5. **Portfolio QR codes** in `small-giants-business/02-marketing/portfolio-qr/` (business repo, branch `master`, no remote, commits `1795f5e`, `afecf82`). Done.

### Commits

- small-giants-wp (branch `main`, pushed, HEAD `a0bd27aa9`): `53b3313fa`, `96185178c`, `cf9a0b71d`, `187d3fc9a`, `8d624ea9f`, `c8011aa1f`, `993c44311`, `a0bd27aa9`. All docs except `96185178c` (adds `sites/mic/static-preview/`).
- small-giants-studio (branch `main`, pushed, HEAD `bd1d2d5`): `972b346`, `77f213f`, `d79c652`, `4cb889c`, `6b464ea`, `3ab56fb`, `0f9f3d6`, `b134117`, `bd1d2d5`. Not part of this repo; its docs are `CLAUDE.md` and `analytics/README.md`, both current.
- small-giants-business (`master`, local only): `1795f5e`, `afecf82`, `0fff819` (retires `02-marketing/mic-gala-2026/deploy/sync-to-site.py`, updates `.claude/plans/mic-gala-2026.md`).

### Findings (some changed no file)

- Claude Design's runtime fetches `{{ hole }}` image addresses once before a page draws, giving harmless 404s (recorded in auto memory `claude-design-dc-runtime-traps.md`).
- Google refuses sign-in from automated browsers; the Tag Manager and Analytics Admin APIs work through the desktop OAuth client in `~/.claude/secrets/dot-secrets/oauth/google-oauth.json` with a one-time loopback sign-in (`small-giants-studio/analytics/gtm_auth.py`; token in `~/.claude/secrets/dot-secrets/gtm-ga-token.json`).
- Formspree form `xeeloran` delivers to an inbox other than `ibraheem@smallgiantsstudio.co.uk` (that mailbox has never received a Formspree email). Bean was asked to confirm the 2026-11-28 test message arrived; unconfirmed.
- Higgsfield has 128 credits left (renews about 2026-12-28).

### State

- Build and tests: the site has no build. Live checks on 2026-11-29: `node scripts/check-static-site.mjs https://smallgiantsstudio.co.uk` 66 of 66, `node scripts/check-kept.mjs https://smallgiantsstudio.co.uk` 27 of 27 (both in the small-giants-studio repo).
- Deploy: production serves `static-site/` as of `b134117` (`bd1d2d5` changed only `analytics/`), so live matches `main`. mic-test serves the static MIC pack. No SGS framework deploy happened this session.
- Uncommitted: none of this session's. `small-giants-studio` has two untracked JPEGs that predate the session (not ours).

## Docs already known to need checking

- `.claude/LEDGER.md` front Summary and Front H lines about SGS and MIC: confirm they state the live SGS site, the MIC preview on mic-test, and Bean's open items (submit `https://smallgiantsstudio.co.uk/sitemap.xml` in Google Search Console; confirm the Formspree test message arrived). Make sure no line still says the SGS draft or GTM import is pending.
- `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 34: should read done for both SGS and MIC (SGS live via Claude Design's static build, MIC preview on mic-test), with the clone still to follow under Task 35/10.
- `.claude/plans/2026-11-28-sgs-redesign-swap.md`: its "Open" list still names the GTM import, Search Console, the privacy policy gaps, Cal.com card length and the Higgsfield hero. The privacy policy gaps, the About film and analytics are now done (see task 3 and 4); Cal.com card length was fixed (640px cap). Leave only the Search Console submission, the Formspree confirmation and the Home hero Higgsfield clip open, then set the plan to done and archive it if nothing remains that belongs to it (move the two Bean confirmations to LEDGER's Need you line instead).
- `sites/small-giants-studio/CLAUDE.md` and `sites/mic/CLAUDE.md`: confirm they match the above.
- Prompt file `.claude/prompts/2026-11-28-doc-impact.md` is from a previous session; leave it. Delete this brief in your commit.
