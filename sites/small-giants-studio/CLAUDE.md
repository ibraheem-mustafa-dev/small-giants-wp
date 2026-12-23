# Small Giants Studio: client context

**Small Giants Studio Ltd**, the studio's own website, rebuilt on SGS from a Claude Design draft. Framework rules are in the root `CLAUDE.md`.

- **The draft:** not exported yet. When it is, it goes unchanged into `handoff/` (Spec 48A; check it with `node scripts/computed-route/handoff-check.mjs sites/small-giants-studio/handoff`).
- **Live site until the clone:** Claude Design's finished static build has been live on smallgiantsstudio.co.uk since 2026-11-28 (repo `C:\Users\Bean\Projects\small-giants-studio`, folder `static-site/`, on Vercel; plan `.claude/plans/2026-11-28-sgs-redesign-swap.md`). No Spec 48A handoff folder came with it; the clone onto `sgs-test` needs one exported into `handoff/`.
- **Tracking on the live site:** Tag Manager container `GTM-TVZZV596` (loads after the cookie banner's Accept) sends `generate_lead` (contact form, Cal.com booking) and `booking_view` to Analytics property `properties/566185594`; set up and republished by `analytics/gtm_setup.py` in the site's repo. <!-- dangling-ok: a file in the small-giants-studio repo -->
- **Test site:** deploy target `sgs-test` (opt-in), logins in `.claude/secrets/sgs-test.env`; local mirror `local-sgs` (`http://localhost:8085`). URL and commands: `.claude/dev-setup.md` (deploy targets table, "Local WordPress mirrors").
- **Email:** FluentSMTP over the studio's own mailbox, with every email redirected to Bean while it is a test site (`.claude/dev-setup.md`, "Site email").
- **Must keep at launch:** the printed QR paths `/hello` and `/mic` forward (302) as the current site does (`.claude/plans/2026-11-28-sgs-redesign-swap.md`).
