---
doc_type: reference
version: "1.1"
spec_ref: .claude/specs/27-SGS-VARIABLE-PRODUCT-CONFIGURATOR.md#fr-30-13
last_verified: 2026-11-18
purpose: Repeatable pre-launch gate run before any SGS client shop takes real money.
scope: Run once per client, top-to-bottom. Every item must be ✅ or a recorded conscious N/A before the shop accepts live payments.
---

# SGS WooCommerce Shop — Go-Live Checklist

**Version:** 1.1  
**Spec source:** `.claude/specs/27-SGS-VARIABLE-PRODUCT-CONFIGURATOR.md` §FR-30-13  
**Applies to:** every SGS client shop before first live payment is taken.

---

## How to use

1. Copy a new row into the [Per-Client Run Log](#per-client-run-log) below.
2. Work through every section top-to-bottom on the target environment (not local, not canary — the live client domain).
3. Every item must reach ✅ Pass **or** carry a recorded conscious N/A (with reason) in the Notes column before going live. A single ☐ that is not N/A = **blocked**.

Example URL used in probes: `https://sandybrown-nightingale-600381.hostingersite.com` (canary). Replace with the live client domain.

---

## Section 1 — Payments & Legal

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| PL-1 | Payment gateway is in **LIVE mode** (not sandbox/test) | Gateway dashboard → confirm "Live" mode enabled. OR place a real low-value transaction (e.g. £0.01) via the actual checkout and refund it immediately. | A live (not sandbox) transaction succeeds and appears in the gateway's live transaction log. | ☐ |
| PL-2 | WooCommerce coming-soon mode is **off** | `wp option get woocommerce_coming_soon` via SSH (alias `hd`): `ssh hd "wp option get woocommerce_coming_soon --path=~/domains/<client-domain>/public_html"` | Returns `no`. WC 10+ defaults to `yes`, which silently hides all store pages. | ☐ |
| PL-3 | VAT-registration state matches price labelling | `wp option get woocommerce_calc_taxes` (same SSH pattern). If `no`: `curl -s https://<client-domain>/shop/ \| grep -i "inc. vat"` — expect zero matches. If `yes`: confirm "inc. VAT" labels render on the PDP price display. | Labelling matches the client's actual VAT-registration status. UK threshold is ~£90k turnover — never assume a new shop is VAT-registered. | ☐ |
| PL-4 | Cookie-consent / PECR compliance in place if any capture or analytics is active | Manual: is the notify-me e-mail capture or any analytics pixel (GA4, Facebook Pixel, etc.) live on the site? If yes: is a consent mechanism present and operational before any tracking fires? With `sgs-consent`: `node plugins/sgs-consent/tests/check-consent.mjs <site>` passes, and Settings, Cookie consent shows no warning. | PECR-compliant (explicit opt-in before non-essential tracking fires) **or** no active capture/analytics — confirmed and recorded. | ☐ |
| PL-5 | Privacy-policy page is published and assigned in WP | `wp option get wp_page_for_privacy_policy` (SSH). Then: `wp post get <returned-ID> --field=post_status` | Returns a non-zero page ID whose `post_status` is `publish`. Required for the notify-me consent link via `get_privacy_policy_url()`. | ☐ |

---

## Section 2 — Structured Data & SEO (FR-30-9)

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| SE-1 | `returnPolicyCountry` populated on PDP and Organisation schema | `curl -s https://<client-domain>/product/<any-published-slug>/ \| grep -o '"returnPolicyCountry"[^,}]*'` | Non-empty value (`"returnPolicyCountry":"GB"` or equivalent) appears at least once in the PDP response. Also present inside the `Organization` node on the front page (run the same grep against the homepage). | ☐ |
| SE-2 | Organisation schema completeness | `curl -s https://<client-domain>/ \| grep -o '"@type":"Organization"[^<]*'` — then validate the full JSON-LD block via `python -c "import sys,json,re; body=sys.stdin.read(); blobs=[json.loads(m) for m in re.findall(r'<script[^>]*type=\"application/ld\+json\"[^>]*>(.*?)</script>', body, re.S)]; [print(b) for b in blobs if b.get('@type')=='Organization'" <<< "$(curl -s https://<client-domain>/)"` | `logo`, `url`, `address.streetAddress` (or a recorded reason they are blank — e.g. client refused to supply address). `sameAs` recommended if the client has social profiles. | ☐ |
| SE-3 | Draft products **absent** from all schema | `curl -s https://<client-domain>/product/<any-draft-product-slug>/` (a product in draft status) | HTTP 404 or redirect (not 200), and zero JSON-LD in the response body. Draft products must never surface in schema. | ☐ |
| SE-4 | Cart, checkout, account and sign-in pages are `noindex`, once, and are not in the sitemap | For each page: `curl -s https://<client-domain>/cart/ \| grep -o '<meta name=.robots[^>]*>'` ; repeat for `/checkout/`, `/my-account/` and the sign-in page. Then `curl -s https://<client-domain>/wp-sitemap-posts-page-1.xml \| grep -E 'cart\|checkout\|my-account\|sign-in'` and `curl -sI https://<client-domain>/wp-sitemap-users-1.xml` | Each page prints exactly one robots tag containing `noindex` (a redirect to sign-in counts: check the sign-in page itself). The sitemap grep returns nothing and the users sitemap answers 404. | ☐ |
| SE-5 | `SearchAction` absent from sitewide schema | `curl -s https://<client-domain>/ \| grep -o '"SearchAction"'` | Zero matches. `SearchAction` is not emitted (FR-30-9); its presence is a regression. | ☐ |
| SE-6 | `FAQPage` schema **present and hardened** where FAQ/accordion content exists, with honest on-page framing | `curl -s https://<client-domain>/product/<slug-with-faq-or-accordion-content>/ \| grep -o '"@type":"FAQPage"'` — expect a match where FAQ content is present (absence is fine on pages with no FAQ/accordion content). Also confirm the emitted schema is HEX-encoded and inspect the visible FAQ copy. | `FAQPage` is emitted on every page that uses the `product-faq` / `accordion` blocks, is HEX-encoded (hardened), and no on-page copy claims a "Google rich result". Framing must reference AI-search (ChatGPT/Perplexity/AI Overviews) + Bing visibility only. Per an earlier change: Google dropped the FAQ *rich result*, but `FAQPage` remains valid schema consumed by AI search + Bing, so the framework KEEPS it. | ☐ |

---

## Section 3 — Product Data & Content

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| PD-1 | No published products are missing a SKU | SSH: `wp post list --post_type=product --post_status=publish --field=ID --format=ids \| xargs -n1 wp post meta get --key=_sku` — look for any empty/blank lines | All published products return a non-empty SKU. Missing SKUs cause Google to silently downgrade merchant listings. Record any gaps and fill or consciously accept. | ☐ |
| PD-2 | No published products are missing a GTIN / barcode | SSH: `wp post list --post_type=product --post_status=publish --field=ID --format=ids \| xargs -n1 -I{} bash -c 'echo "Product {}: $(wp post meta get {} _global_unique_id)"'` | All products have a `_global_unique_id` value, **or** the absence is consciously accepted (e.g. handmade items without a barcode — record the reason). | ☐ |
| PD-3 | Per-unit denomination strings contain no placeholder text | Open every variable product's PDP on the live site; inspect the buybox `perUnitDenomination` display (e.g. "per 100g", "per kg"). | No string reads "placeholder", "TBC", "TODO", or similar. Real denominations are present for every variable product. | ☐ |
| PD-4 | Statutory content present for the client's vertical | **Food clients (e.g. Mama's Munches):** manual — open each published product's PDP and confirm allergen information appears in the FR-30-2 content slot (the designated statutory content area). **Other verticals:** confirm equivalent regulatory content is in place (e.g. returns/delivery info for general retail). | Content confirmed present and readable on the live site, or a recorded reason why it is N/A for this vertical. | ☐ |
| PD-5 | Per-variation gallery images and alt text populated | Open a PDP for each variable product; select each variation and confirm: (a) the main gallery image swaps, (b) the image `alt` attribute is non-empty (inspect the DOM: `document.querySelector('.wc-block-product-image img').alt`). | Gallery swaps on variation selection; all displayed images have a non-empty `alt` (the framework falls back to the product name automatically, but client-supplied alt is preferred for SEO). | ☐ |
| PD-6 | Review source connected with real content or empty-state deliberate | Open the PDP reviews section on the live site. Check Trustpilot sync status in WP Admin → SGS Settings → Reviews. | Either ≥1 genuine synced review is visible **or** the empty-state inspector toggle is deliberately set to "hidden"/"Reviews coming soon" (not a broken layout gap). Static/baked review text must be absent everywhere (UK DMCC Act — displaying trader is liable). | ☐ |

---

## Section 4 — Interactive Features (this build)

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| IF-1 | Cloudflare Turnstile keys are REAL (not Cloudflare's public test keys) — **if notify-me capture or any SGS form is active** | WP Admin → Settings → SGS → Turnstile: confirm Site Key and Secret Key are NOT `1x00000000000000000000AA` (always-passes test key) or `2x00000000000000000000AB` (always-blocks test key). Then load an out-of-stock PDP and confirm the Turnstile widget visually renders in the notify-me form. | Real per-domain keys from `dash.cloudflare.com` are configured; the widget renders on an out-of-stock PDP. N/A if notify-me is not active for this client. | ☐ |
| IF-2 | option-picker → cart wiring functions end-to-end | On a variable in-stock product: (a) select a valid variation via the option-picker pills; (b) click "Add to cart"; (c) open the mini-cart. | The selected variation appears in the mini-cart with the correct title, variation label, and price. No silent wrong-item add. | ☐ |
| IF-3 | 409 availability conflict state renders correctly | Using WP Admin, temporarily set a variation stock to 0 (or use a pre-zero'd test variation); attempt to add it to cart on the live PDP. | A human-readable inline error message appears (ARIA live); the Add to Cart button re-enables; the cart is unchanged. Restore stock after the test. | ☐ |
| IF-4 | No SGS code POSTs directly to `/wc/store/v1/*` write endpoints | `grep -r "wc/store/v1/cart" plugins/sgs-blocks/src/ plugins/sgs-blocks/build/ \| grep -v "add-item\|class-cart-proxy"` — run locally against the deployed codebase | Zero matches. All cart writes must go through `/sgs/v1/cart/*` (the shipped proxy with availability/IDOR/legal guards). Any direct `/wc/store/v1` write found here is a hard blocker. | ☐ |
| IF-5 | Account area and saved items set up (FR-30-14/15) | SSH: `wp post get $(wp option get woocommerce_myaccount_page_id) --field=post_content` and the same for `woocommerce_saved_items_page_id`. Then `wp option get sgs_wishlist_features --format=json`, and WP Admin > WooCommerce > Settings > Emails | The account page holds `wp:sgs/account` and the Saved items page `wp:sgs/wishlist-panel`, each inside an `sgs/container`. If any of priceAlerts / stockAlerts is on, or Notify me is offered anywhere, "Saved items alert" and "Back in stock" are listed and enabled in WooCommerce > Settings > Emails with the client's subject wording, and IF-6 passes (the site sends over SMTP). | ☐ |
| IF-6 | The site sends email over the client's own SMTP mailbox | `python plugins/sgs-blocks/scripts/provision-site-mail.py --target <target> --check`, then `--test-to` an address the client names; DNS: one SPF record, DKIM, and a DMARC TXT record (`p=none` to start) on the sending domain; on a site that was a test site: `--redirect-all-to off` removes the test mail redirect, and every form's recipient (its `notifyEmail`, else the Site Info email) is switched back to the client's address | `--check` exits 0 (FluentSMTP active, password in `wp-config.php` only, logging on); the test email arrives in the inbox, not spam, and shows `sent` in FluentSMTP's Email Logs; a WooCommerce order email shows `sent` too; a form submission reaches the client's mailbox, not Bean's | ☐ |

---

## Section 5 — Responsive & Accessibility

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| RA-1 | FR-30-11 responsive audit script passes GREEN on the **live client site** | The committed audit script exists at `scripts/wc-pages-responsive-audit.js`. Run against the live client domain: `node scripts/wc-pages-responsive-audit.js --base https://<client-domain> --out .claude/reports/go-live/<client-slug>` — this runs at 375/768/1440px across PDP, shop, cart, checkout, the account pages and the Saved items page (as a guest, and logged in as the shopper account `WP_CUSTOMER_USER_*` / `WP_CUSTOMER_PWD_*` in the client's secrets file), checks horizontal overflow, 44px touch targets, axe-core WCAG 2.2 AA, and executed-JS weight. | Exit code 0; zero axe violations; zero horizontal overflow; executed JS ≤50KB per page; screenshots saved to `--out` directory and reviewed. Report linked in the run log below. | ☐ |
| RA-2 | Bean FP-13 visual sign-off | Share 3-breakpoint (375/768/1440px) screenshots of every customer-facing surface: (a) shop archive, (b) PDP — gallery, configurator, price ladder, reviews, (c) cart, (d) checkout, (e) search results (if FR-30-5 is active), (f) notify-me form on an out-of-stock PDP. Screenshots are generated by the audit script in RA-1 or captured manually via Playwright. | Bean reviews and approves all screenshots before go-live sign-off is recorded. This is a co-authoritative gate (FP-13: script + Bean's eye; numbers alone do not close). | ☐ |
| RA-3 | Keyboard focus under real Windows High Contrast (Spec 32 §14.5, FR-32-22) | On a Windows machine with a High Contrast theme switched on (not browser emulation), Tab through the focus fixture page (its id is recorded in `.claude/rules/motion-qa.md`, built from `plugins/sgs-blocks/tests/fixtures/focus/focus-system.tree.json`) and through the client's home, shop, product and cart pages. | Every stop shows a solid outline in the system `Highlight` colour on light, dark and photo grounds, and the signature button's band is absent. | ☐ |

---

## Section 6 — Pre-Launch Final Checks

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| FL-1 | WooCommerce version is inside the tested band (FR-30-0 version floor: ≥9.9 for the variation-aware gallery; no runtime check exists) | SSH: `wp plugin get woocommerce --field=version` | Version is ≥9.9. If outside the range this build was actually tested against, manually confirm compatibility with Bean before proceeding — there is no automated notice. | ☐ |
| FL-2 | Payment gateway declares block support at its installed version (FR-30-0 gateway pre-flight) | WP Admin → WooCommerce → Status → Installed Plugins — locate the gateway plugin (e.g. WooCommerce Payments / Stripe). Confirm the gateway declares Cart/Checkout block support at its installed version. | The gateway pre-flight (FR-30-0) passes for this client's gateway plugin + version and the result is recorded in the Per-Client Run Log. If not recorded, run the pre-flight now and record the result. | ☐ |
| FL-3 | OPcache flushed after final deploy | Run `python plugins/sgs-blocks/scripts/build-deploy.py --target <target>`, which purges OPcache, the LiteSpeed page cache and the theme pattern cache. For a manual deploy, use the OPcache reset snippet in `.claude/dev-setup.md`. | OPcache cleared so all deployed PHP is live. | ☐ |
| FL-4 | Theme version bumped and CSS cache-busted | Check the deployed `theme/sgs-theme/style.css` `Version:` field is greater than the previously deployed version (any style.css change requires a bump — CDN caches on the `?ver` URL). | `wp theme get sgs-theme --field=version` (SSH) returns a version string greater than the previous deployment. Any un-bumped CSS deploy is a hard blocker (Hostinger CDN caches block CSS 7 days on the `?ver` URL; a deploy without a version bump serves stale CSS silently). | ☐ |
| FL-5 | Debug mode is off on the live domain | SSH: `wp config get WP_DEBUG`, `wp config get WP_DEBUG_DISPLAY`, `wp config get WP_DEBUG_LOG`; then WP Admin > Tools > Site Health, "Your site is set to display errors to site visitors" | All three are false and Site Health raises no debug warning. A Hostinger install can arrive with all three on (Mama's Munches did, found 2026-12-10): every PHP error then printed on the page with server paths, and `wp-content/debug.log` reached 90 MB. Back up `wp-config.php` outside `public_html` before editing it; a `.bak` copy inside it is downloadable as plain text. | ☐ |

---

## Section 7 — Search, analytics and running the shop

Learned on the first live launch (Mama's Munches, 2026-11-18). How to do each step is in `.claude/dev-setup.md` §Going live on a client domain. The framework already prints the Organisation, WebSite, Product and breadcrumb data, the sitemap rules, canonicals and the `noindex` on store pages, so the SEO plugin only adds what the framework lacks.

| ID | What to verify | Named probe | Pass criteria | Status |
|----|----------------|-------------|---------------|--------|
| SR-1 | Slim SEO is set up with only the features the framework lacks | SSH: `wp option get slim_seo --format=json` and read `features`. Then `curl -s https://<client-domain>/product/<variable-product-slug>/ \| grep -c '"@type":"ProductGroup"'` and `curl -s https://<client-domain>/ \| grep -c '<meta name="description"'` | `features` holds exactly `meta_title`, `meta_description`, `meta_robots`, `open_graph`, `twitter_cards`, `canonical_url`, `rel_links`, `images_alt` (schema, sitemaps, breadcrumbs, redirection and feed stay off). A variable product page prints exactly one `ProductGroup` (its variants are `Product` nodes inside it, so count the group, not every `Product`); a simple product prints one top-level `Product` and no group. Every page prints one description. | ☐ |
| SR-2 | The rewrite rules are flushed after an SEO plugin is activated or its features change | SSH: `wp rewrite flush`, then `curl -sI https://<client-domain>/wp-sitemap.xml` | The sitemap answers 200. Activating Slim SEO without a flush left the core sitemap answering 404 for an hour. | ☐ |
| SR-3 | Every main page and product has a description written for search results, with no prices or pack sizes | For each main page and product: `curl -s <url> \| grep -o '<meta name="description" content="[^"]*"'` | One description per page, 120 to 160 characters, naming what the page offers. No price, pack size, stock level or date: the client changes those, and a description that disagrees with the page loses trust. | ☐ |
| SR-4 | Search Console proves the real Googlebot can crawl the site | Search Console: add a **domain property** (verified by a DNS TXT record), submit `https://<client-domain>/wp-sitemap.xml`, then run URL Inspection's **live test** on the home page and one product page. Optional and cheap: import the property into Bing Webmaster Tools. | Both live tests report the page can be indexed. Where the domain runs through Cloudflare, Bot Fight Mode and "Block AI bots" are off. Do not judge crawler access with `curl`: requests that claim to be Googlebot or Bingbot from an ordinary connection get 403 on Hostinger, and GPTBot gets 429, while the real crawlers get in. | ☐ |
| SR-5 | Redirects run through the Redirection plugin, and every address of the previous site lands on its new page | Redirection is installed; Slim SEO's own redirection feature stays off (SR-1). For each old address: `curl -sI <old-url> \| grep -iE '^(HTTP\|location)'` | Each old address answers one 301 to its new page; no chains, no 404s. If the old redirects already live elsewhere (a host rule or `.htaccess`), record where, and add new ones in Redirection only. | ☐ |
| SR-6 | Site Kit is the client's dashboard, and the Analytics tag fires once | Site Kit is connected to Search Console and Analytics. Where Tag Manager already places the Analytics tag, Site Kit's "Place Google Analytics code" is off (`wp option get googlesitekit_analytics-4_settings --format=json`, key `useSnippet`). Then `curl -s https://<client-domain>/ \| grep -c 'googletagmanager.com/gtag/js'` | `useSnippet` is `false` when Tag Manager carries the tag, and the grep returns 0 (Tag Manager loads Analytics itself); Analytics' real-time view shows one page view per page load. | ☐ |
| SR-7 | The database backup tool works on the live domain before any content edit | `bash scripts/local-wp/backup-remote-db.sh <target> pre-launch` | It exits 0 and the dump is listed in `~/backups/db/` on the server. Run it before every content or settings edit after launch. | ☐ |
| SR-8 | The payment plugin's version and update policy are recorded | SSH: `wp plugin get <gateway-plugin> --field=version`; hPanel > WordPress > the site > auto-updates, for the gateway plugin | Version recorded in the run log, and Hostinger's auto-updates stay on for every plugin, payment plugins included (Bean, 2026-11-19: a manual update would be forgotten; Hostinger's own auto-update, not WordPress's, updated the Stripe plugin and Tag Manager on launch day). Its must-use plugin `hostinger-auto-updates` turns WordPress's own updater off (so `wp plugin list` shows `auto_update` off for every plugin, which is expected) and Hostinger applies each release about 2 to 3 days after it comes out (Stripe 4.0.21 and LiteSpeed 7.9.4 on the live shop, measured 2026-12-10), so an update shown as available for under 3 days is not a fault. After any update of the gateway: basket, checkout and a card form check. | ☐ |
| SR-9 | Return and shipping facts are published from the Terms page | SSH: `wp option get sgs_configurator_returns --format=json`, `wp option get sgs_shipping_from_woocommerce` and `wp option get sgs_shipping_delivery_time --format=json` (or `sgs_configurator_shipping` when the override is used); then `curl -s https://<client-domain>/product/<slug>/ \| grep -oE '"(hasMerchantReturnPolicy\|shippingDetails)"'` | The returns option is filled and the shipping is on (set in Settings > SGS shop policies; override shapes in `includes/class-product-offer-policy.php::Product_Offer_Policy`) with values read from the Terms page, and the client has confirmed two plain-English lines (shaped like "Returns: within <n> days, <condition>, <who pays postage>." and "Delivery: <countries>, <carrier>, <n> to <n> working days."). Both keys print on a product page, SE-1 passes, and Google's Rich Results Test (search.google.com/test/rich-results) on one product address shows Product snippets and Merchant listings with no errors. | ☐ |
| SR-10 | A site icon is set | WP Admin > Settings > General > Site Icon (option `site_icon`). Then `curl -s https://<client-domain>/ \| grep -c 'rel="icon"'` and `curl -sI https://<client-domain>/favicon.ico` | At least one `rel="icon"` link on the home page. Read the `/favicon.ico` status for information only: on Hostinger it can stay a static 404 that never reaches WordPress. | ☐ |
| SR-11 | Google Merchant Center free listings are on | Merchant Center: the domain is verified and claimed, free listings are on, and its return and shipping settings match SR-9 | Merchant Center lists the products as approved for free listings (allow a few days after launch). Product markup alone does not put a shop in Google's Shopping tab. | ☐ |
| SR-12 | `llms.txt` holds only working links | `curl -s https://<client-domain>/llms.txt`, then `curl -sI` each address in it | Every link answers 200. The framework builds the file from published pages, so a link to a page the previous site had (a refunds page, for example) means a menu or setting still points at it. | ☐ |
| SR-13 | The browser is told to use HTTPS only | `curl -sI https://<client-domain>/ \| grep -i strict-transport-security` | A `Strict-Transport-Security` header with a max-age of at least six months (Cloudflare > SSL/TLS > Edge Certificates > HSTS; no preload). | ☐ |

---

## Per-Client Run Log

| Client | Live domain | Launch date | Run by | Result | Notes / blocked items |
|--------|-------------|-------------|--------|--------|-----------------------|
| Mama's Munches | mamasmunches.com | 2026-11-18 | Claude | Live, taking card payments | Section 7 was written after this launch. Open: a payment by a real wallet, a real card payment with its webhook (PL-1), SR-5 (Redirection not installed), SR-6 (Site Kit not installed), SR-9 (both options empty), SR-10 (no site icon), SR-11 (Merchant Center not set up), SR-12 (`llms.txt` links the old refunds page), SR-13 (no HSTS header). |

Add one row per client run.

---

## Notes

- **Spec source:** `.claude/specs/27-SGS-VARIABLE-PRODUCT-CONFIGURATOR.md` §FR-30-13.
- **FR-30-11 audit script:** `scripts/wc-pages-responsive-audit.js` — run it against the live client domain (not the canary) for the RA-1 gate.
- **SE-6:** `FAQPage` is expected where FAQ/accordion content exists; AI search (ChatGPT/Perplexity/AI Overviews) and Bing consume it. On-page copy frames FAQs as AI-search/Bing visibility, never as a Google rich result.
- **N/A policy:** an item may be recorded as N/A only with a written reason. Examples of valid N/A: IF-1 when notify-me is not active; PD-1/PD-2 for a handmade product without a barcode (state why). An N/A without a reason is treated as ☐ (incomplete).
- **Blocked = not live:** a single ☐ that is not a recorded N/A means the shop does **not** take real money. No exceptions.
