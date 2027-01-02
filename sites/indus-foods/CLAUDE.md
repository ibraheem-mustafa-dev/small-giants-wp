# Indus Foods: client context

**Indus Foods Ltd**, a Birmingham ethnic food wholesaler (family supplying the trade since 1962, 1,000+ trade customers), rebuilt on SGS from a Claude Design draft. Framework rules are in the root `CLAUDE.md`.

- **The draft:** `handoff/`, the Claude Design export kept unchanged (Spec 48A; check it with `node scripts/computed-route/handoff-check.mjs sites/indus-foods/handoff`). Its `README.md` and `READING-DC-FILES.md` explain the design and the code.
- **Kept beside it:** `theme-snapshot.json` (tokens, pushed by `push-theme-snapshot.py`), `old-site-logos/` (real partner logos from the old site, local only), `assets/notes/` (client research), `assets/indus-logo*.svg` and `assets/logos/` (logo masters), `assets/decorative-foods/optimised/` (web-sized food images).
- **Test site:** deploy target `indus-test` (opt-in), logins in `.claude/secrets/indus-test.env`. URL and the snapshot push command: `.claude/dev-setup.md` (deploy targets table and "Per-client theme snapshot deploy").
- **Launch:** Monday 18 January 2027 on indusfoodsltd.com. Work from the client's change list, `../small-giants-business/05-clients/indus-foods-launch-pack-2026-12-31/1-Change-list-and-answers.md`. Done on the test site on 2 January 2027, except: the privacy notice and cookie page (1.6, client wording), the map loading only on request (1.7, cookie plugin), Leaf Green and Lemontree photos (1.2, client), the four form tests by the client (1.9: the test site redirects all mail to Bean), a real iPhone and Android call test (2.1), sharing titles and images (2.6, needs framework code), the "claude" author (2.7, moved to another admin before go-live) and the launch-day items (3). Make no BRC or halal certification claim, and give no year the company was formed.
- **Shop link (2.2):** the header menu's "Shop" item is a draft and the homepage shop button is hidden until the shop opens. Saving the header menu in wp-admin publishes the draft item.
- **`build/` is behind the site:** it still holds the wording from before the change list, so never push it over the live pages.
- **Awaiting the client:** privacy and cookie wording (blocks launch); real testimonials (section off until then); importing and packing line start dates; one charity story; professional photography. All partner and own-brand logos are in the media library or the launch pack.

**Clone ruling (Bean, 2026-12-18):** an Indus clone keeps `sgs/timeline` for the timeline, not the hand-built site's `sgs/process-steps`.

## Open items (2026-11-23)

- **A dead Custom CSS rule on post 432:** it names `.sgs-article-meta`, a class the framework no longer prints, so it does nothing on indus-test; find what it was for and move it to a setting or delete it.
