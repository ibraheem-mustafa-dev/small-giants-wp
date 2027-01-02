---
doc_type: spec
spec_id: 1
spec_version: 1.8.1
project: small-giants-wp
title: SGS Theme
status: shipped
last_verified: 2026-10-19
---

# SGS Theme — Custom WordPress Block Theme

## Purpose

A lightweight, performance-first WordPress block theme that replaces Astra Pro. Provides the foundation for all Small Giants Studio client sites: global styles via `theme.json`, custom templates, responsive typography, and zero bloat.

---

## What It Replaces

| Astra Pro feature | SGS Theme equivalent |
|---|---|
| Header/footer builder | Block template parts (`parts/header.html`, `parts/footer.html`) with block patterns |
| Custom layouts | Block templates (`templates/*.html`) |
| Colour/typography settings | `theme.json` design tokens |
| Sticky header | CSS `position: sticky` + optional Interactivity API for scroll behaviour |
| Mega menus | `sgs/nav-bar-menu` + mega panels (Spec 36) |
| Scroll to top | Lightweight JS module (< 1KB) |
| Custom fonts | `theme.json` font face declarations (local hosting, no Google Fonts CDN) |
| White label | Not needed (we own the theme) |
| Blog layouts | Block patterns for archive/single templates |
| WooCommerce integration | Full WC block-theme layer via `add_theme_support('woocommerce')` + custom templates/parts (Spec 27 Part 3) |

---

## File Structure

Directory-level map of `theme/sgs-theme/` (the files themselves: `git ls-files theme/sgs-theme`).

| Path | Purpose |
|---|---|
| `style.css` | Theme metadata header required by WordPress (`Requires at least`, `Requires PHP`, `Version:`) |
| `theme.json` | Design tokens, settings, styles (the framework default; per-client values come from snapshots) |
| `functions.php` | Minimal: enqueue assets, register patterns, theme support |
| `inc/` | PHP includes (colour helpers, core block styles, size-matched font fallbacks and first-paint font preloads, shop filter and toolbar settings, the fallback meta description and sharing tags) |
| `assets/css/` | Stylesheets: core-block overrides, critical-path subset, dark mode, `type-scale.css` (per-device font-size ladder), utilities, `woocommerce.css` (Spec 27 Part 3) |
| `assets/js/` | Vanilla JS: dark-mode toggle, nav accessibility, smooth scroll, viewport width, overlay scrollbar (Spec 32 FR-32-26), shop filter scripts (Spec 27 Part 3) |
| `assets/fonts/` | Self-hosted font files (WOFF2) |
| `templates/` | Block templates (index, front-page, home, page, single, archive, 404, search, and the WooCommerce templates of Spec 27 Part 3) |
| `parts/` | Template parts: `header.html` (a one-line `wp:pattern` reference to `framework-header-default`, search-free; hosts `sgs/site-header` and `sgs/nav-bar-menu`), `footer.html` (hosts `sgs/site-footer`), and the WooCommerce parts of Spec 27 Part 3 |
| `patterns/` | Block patterns by category: content, footers, headers (`sgs-headers`), drawers, mega panels. List: `git ls-files theme/sgs-theme/patterns` or the framework DB |
| `styles/` | Empty by design: per-client snapshots live at `sites/<client>/theme-snapshot.json` (see §Per-site theme.json Model) |

The files in `assets/css/` and `assets/js/` keep their comments in git; the deploy ships them minified (`plugins/sgs-blocks/scripts/deploy_minify.py`: csso for CSS, terser removing only comments and whitespace for JS), so a live file differs from its source in layout only. The root `style.css` ships as written, because WordPress reads the theme header from it.

The theme prints a page's meta description only when no SEO plugin does (`inc/meta-description.php::seo_plugin_prints_description`): the posts page and a static front page use their own page's excerpt (else the site tagline), a post or page its opening words, else its excerpt when its words live in block settings (`theme/sgs-theme/tests/run-meta-description-standalone.php`, fast gate tier).

The theme also prints the sharing tags (`og:type`, `og:title`, `og:description`, `og:url`, `og:site_name`, `og:locale`, `og:image` with width, height and alt, and `twitter:card`) through `inc/share-tags.php::share_tags`. The description is the meta description's (`inc/meta-description.php::page_description`); the title is the page's own, or the site name on the front page. The picture (`inc/share-picture.php::share_picture`) is, in order: the featured image; the first suitable photo in the page content (JPEG, PNG or WebP, at least 600 x 315, no logos or strips, a light landscape one preferred); the sharing picture chosen in SGS > Site Info (`share_image`); the site icon. The uploaded file is offered, never an AVIF copy, and a file over 600 KB (WhatsApp's limit) gives way to a lighter uncropped safe-format copy when one exists. Nothing prints on 404 or search pages, when an SEO plugin prints its own tags (`seo_plugin_prints_share_tags`, filter `sgs_seo_plugin_prints_share_tags`), or when the product configurator has printed the product's (`sgs_share_tags_printed`, Spec 27 FR-27-E3). A noindex page still gets them; a password-protected page gets no description or content photo. Test: `theme/sgs-theme/tests/run-share-tags-standalone.php`, fast gate tier.

`templates/home.html` (the blog posts index, the page assigned as `page_for_posts`) carries a LITERAL "Blogs" `sgs/heading` as its h1, not `core/query-title`: `query-title type="archive"` returns empty on a posts index, because core gates it on `is_archive()` and a posts page is `is_home()`. Header and footer content is specified in §Header/Footer/Nav Block System below; Spec 37 owns the block FRs. Spacing on an `sgs/` block in a template or part is saved in the block's tier-of-boxes shape (`"padding":{"desktop":{"top":…}}`); a flat `{top,bottom}` box emits no rule, and `plugins/sgs-blocks/scripts/check-tier-storage-shape.py --check` fails on one.

---

## theme.json Structure

### Design Tokens (Settings)

There are no WP style variations: per-client palette and typography overrides live at `sites/<client>/theme-snapshot.json` and are pushed to each live site's `theme.json` via `push-theme-snapshot.py`. The framework `theme.json` is the SGS default only. Requires **WordPress 7.0+** for native pseudo-element support in `styles.elements.button` and the AI Connectors API.

The authoritative token set is `theme/sgs-theme/theme.json` (read it; never cache a copy here). Shape rules that hold: `version` 3; `defaultPalette`, `defaultGradients`, `defaultDuotone` and `defaultFontSizes` false (the first three are enforced in every snapshot by `check-snapshot-palette-roster.py`); `color.custom`, `customGradient`, `customDuotone` and `spacing.customSpacingSize` true so controls accept raw values; the numeric spacing slug ladder `10` to `80`; per-client values come from `sites/<client>/theme-snapshot.json`.

### Type scale

The preset list is not reproduced here; a copy of a generated ladder rots. Presets and per-device sizes: `theme/sgs-theme/theme.json` `settings.typography.fontSizes` and `theme/sgs-theme/assets/css/type-scale.css`. Per-client display tiers: Spec 32 Part C.

**Binding decision: draft type is copied as written.** The framework's own sizes are explicit per device via the SGS tier system (`plugins/sgs-blocks/includes/helpers-responsive.php`: base rule, `@media (max-width:1023px)` tablet, `@media (max-width:767px)` mobile). WordPress's fluid type engine is off in the framework theme and every client snapshot (`settings.typography.fluid: false`, Bean 2026-11-03; gate `plugins/sgs-blocks/scripts/check-no-fluid-typography.py`): with it on, WordPress rewrites every literal px font size into a `clamp()` that shrinks on phones and makes every preset without `fluid: false` a viewport curve. A cloned client's draft font size, including a pure-`vw` `clamp()` such as `clamp(42px, 4.4vw, 72px)`, is copied exactly as the draft writes it into the preset's own `size` (Bean, 2026-11-09): no rewriting to a `rem`-plus-`vw` curve, and browser zoom is not a design constraint on draft type. Per-preset `fluid` min/max objects stay refused. `theme/sgs-theme/assets/css/type-scale.css` steps the framework ladder down on tablet and mobile but leaves a client preset whose size is already fluid alone (Spec 32 FR-32-16): `theme/sgs-theme/inc/type-scale-ranges.php::type_scale_ranges_css` keeps a bare viewport-unit length and any `clamp()`, `min()`, `max()` or `calc()` that uses a viewport or container unit, and steps a plain `rem` or `px` preset down. The trade-off: viewport-unit sizes do not grow with browser zoom (WCAG 1.4.4), which Bean accepted for draft fidelity on 2026-11-09 and which is revisited per public-sector client, as the project `CLAUDE.md` says.

**Ladder shape.** There is no `x-small` (12, zero uses), `medium` (18, too close to 16 to be a distinguishable choice) or `display` (120, a single use). One use is a reason to write an explicit value, not to carry a permanent row in every client's font-size picker, so `templates/404.html` carries `{"desktop":120,"tablet":80,"mobile":56}` on the block itself (the mechanism for one-off responsive values). Reading sizes never shrink across devices; only the top three presets compress, and the ratio widens with size.

A preset moved off fluid needs a media-query override in the same change, or it silently stops being responsive: a preset with `fluid: false` and no override renders flat at its desktop size at every width.

**Mechanism: `theme/sgs-theme/assets/css/type-scale.css`.** A theme.json preset holds ONE value; WordPress has no per-breakpoint preset. The three display presets' generated custom properties are redefined inside `@media`. The selector is `:root:root` (0,2,0) so it wins on specificity, not enqueue order. It is loaded via `add_editor_style()` too, or the canvas would show desktop sizes at every width while the published page shrank them.

WordPress still lists three extra entries (`normal`, `huge`, a fluid `medium`) in the editor font-size picker even though `settings.typography.defaultFontSizes` is false; nothing in the framework references them and nothing renders wrong (Bean accepted this). Our own slugs mask the same-named core defaults, which is why only three show; naming the 16px rung `regular` rather than `medium` leaves one more visible than `medium` would have, a deliberate trade against the CSS-keyword risk below.

**Rationale for the reading floor:** 16px is both the WCAG-comfortable body size and the iOS Safari form-input auto-zoom threshold, and the framework ships form blocks.

The base body size is routed through a **non-fluid preset** rather than a px literal: WordPress rewrites a px literal into `clamp(14px, …, 16px)`, which violates FR-33-4 ("never recomputed via WP's fluid formula").

**Decisions in force:**
1. **The 16px slug is `regular`** (Bean's pick). Chosen over `medium` because `medium`/`small`/`large`/`x-large` are all real CSS font-size keywords that resolve to a browser keyword if a slug leaks the length sanitiser; a live near-miss occurred in `plugins/sgs-blocks/includes/helpers-typography.php`.
2. **There is no `medium` preset.** `sgs/heading` + `medium` maps to `large` (a sub-heading stays above body size); `sgs/text` and `sgs/business-info` map to `regular`. A dangling preset reference (theme.json's own `styles.elements` h5 and button included) resolves to an undefined custom property and the declaration is dropped SILENTLY.
3. **Footer copy is body size.** `copyright` and `attribution` KEEP `small`: fine print at 14px is convention, and Bean's objection was to readable footer CONTENT being shrunk, not the legal line.

**Slugs are the permanent interface; the pixel values are per-client and already swappable** via `sites/<client>/theme-snapshot.json`. Adding a slug is safe; renaming or removing one is a migration across every pattern declaration AND every shipped client's `post_content`. The framework is pre-production, which is the only reason removal is cheap right now.

---

## Templates

### Header Template Part (`parts/header.html`)

Standard header with:
- Site logo (left)
- Navigation menu (centre or right, configurable via block settings)
- CTA button (right, accent colour)
- Sticky and scroll behaviour modes (static, sticky, transparent, transparent-sticky, smart-reveal, shrink, hidden) — see Spec 37 for the full mode reference
- Mobile: hamburger menu with slide-out drawer (`sgs/nav-drawer`)
- Announcement bar slot above header (optional, toggled via customiser or block)
- The header content is composed of `sgs/site-header` (3 named rows: top utility / middle primary / bottom message) + `sgs/nav-bar-menu` inside it — see §Header/Footer/Nav Block System.

### Footer Template Part (`parts/footer.html`)

Standard footer with:
- 3-4 column layout (configurable via pattern)
- Company info, nav links, contact details, social icons
- Copyright line with dynamic year
- WhatsApp floating button (optional, configured per site)
- The footer content is composed of `sgs/site-footer` (named rows + up-to-N columns) — see §Header/Footer/Nav Block System.

---

## Header/Footer/Nav Block System

> Block-level FRs, block roster detail, structure/row model, and per-breakpoint override mechanics are **owned by [Spec 37 — Header/Footer Builder](37-HEADER-FOOTER-BUILDER.md)**; the drawer a11y contract is owned by **Spec 36** (Navigation System). This section documents only the THEME's responsibilities: what lives in the template parts, and what the theme provides as shared defaults.

### Architecture — template parts, not a monolithic header block

The theme provides the header/footer as WordPress **template parts** (`parts/header.html` / `parts/footer.html`, the `sgs_header`/`sgs_footer` CPT + rules engine, Spec 37). Inside those parts, specialised **container blocks** (modelled on `sgs/card-grid`/`sgs/feature-grid`, not a header-replaces-FSE block) replace the plain `core/group` wrapper:

| Block | Role | Renders via |
|---|---|---|
| `sgs/site-header` | Header shell — 3 optional named rows (top utility / middle primary / bottom message) | `SGS_Container_Wrapper` (KIND: section) |
| `sgs/site-footer` | Footer shell — named rows + up-to-N columns | `SGS_Container_Wrapper` (KIND: section) |
| `sgs/nav-bar-menu` | One nav-bar↔burger menu, 4-tier breakpoint | block-private root (not `SGS_Container_Wrapper`) + nav logic |
| `sgs/nav-drawer` | Off-canvas drawer | own render.php |

A block that *subsumes* the template-part/Site-Info/rules system remains forbidden, as do bare `header`/`footer`/`nav` block slugs; only the specialised containers `src/blocks/{site-header,site-footer,nav-bar-menu,nav-drawer-menu,nav-drawer}/` are permitted.

### Theme-owned defaults — global styles + Site Info

Every element in `sgs/site-header`, `sgs/site-footer`, and `sgs/nav-bar-menu`/`sgs/nav-drawer-menu` defaults from two theme-owned sources, so branding/contact data is entered once and stays consistent across header AND footer:

1. **Global style tokens** — the framework `theme/sgs-theme/theme.json` settings and, for cloned sites, the Spec 48 §11 draft-extracted `sites/<client>/theme-snapshot.json`. Colours, typography, and spacing flow to header/footer elements as defaults; per-instance overrides remain available in the block inspector.
2. **SGS Site Info store** (Spec 36, `sgs_site_info` `wp_options` via the `sgs/site-info` block-bindings source) — logo, phone, email, address, hours, socials, copyright, attribution link. Both header and footer bind to the same store.

### Responsive model (never-overflow) + the drawer a11y contract

The header/footer never overflow at any width down to 320px by construction — a Cluster layout (`flex-wrap` + `min-width:0` + fluid `clamp()` spacing) plus a per-breakpoint override model (768/1024 + a custom-px 4th tier, shared source per FP-1) rather than per-element overflow hacks. The off-canvas drawer is the a11y benchmark (focus trap, ESC-to-close, backdrop dismiss, body-scroll-lock). Full mechanics: Spec 37 (never-overflow layout) + Spec 36 (drawer a11y).

## WooCommerce Layer (Spec 27 Part 3)

The theme provides a full WC block-theme layer declared via `add_theme_support('woocommerce')` in `functions.php`. It is a first-class framework feature.

### WC theme support declarations (`functions.php`)

```php
add_theme_support( 'woocommerce' );
add_theme_support( 'wc-product-gallery-zoom' );
add_theme_support( 'wc-product-gallery-lightbox' );
add_theme_support( 'wc-product-gallery-slider' );
```

### WC template override priority

`archive-product.html` and `single-product.html` are registered as theme templates. WordPress's `get_block_template()` returns the theme source, so the theme overrides WC's injected defaults.

**Note:** WC 10 ships with `woocommerce_coming_soon=yes` by default, which masks all store pages behind a Coming Soon template. This must be set to `no` at go-live (tracked in FR-30-13 go-live checklist).

### WC template parts

| Part | Purpose |
|------|---------|
| `breadcrumbs.html` | The look of the site's breadcrumb trail (SGS > Breadcrumbs, Spec 02 FR-2-63): one `sgs/breadcrumbs`; no template places the part |
| `sgs-archive-toolbar.html` | The breadcrumb trail above the shop, archive, blog and search lists |
| `sgs-pdp-buybox.html` | PDP option pickers → cart bridge (`sgs/buybox`); variation manifest; add-to-cart |
| `sgs-pdp-content.html` | PDP description, `sgs/tabs` (Description/Ingredients/Nutritional/Allergens), collapsible SEO copy (`sgs/collapsible-text`) |

### WC assets

| Asset | Purpose |
|-------|---------|
| `assets/css/woocommerce.css` | WC block theme styles: shop grid equal-height cards, `.sgs-shop-layout`-scoped baseline CTA alignment (`margin-top: auto`), mini-cart drawer width custom-prop, cart/checkout brand pass, PDP band layout |
| `assets/js/sgs-shop-filters.js` | Accessible mobile filter drawer — toggle with `aria-expanded`, focus-trap, primary-button token for the "Filter" trigger |

### `sgs/collapsible-text` block

Operator SEO copy with accessible read-more. Full text is always server-side-rendered (CSS `line-clamp`, not `display:none`) so search crawlers see the full copy. Empty content renders nothing. Labels (`data-read-more` / `data-read-less`) are i18n'd via server-emitted data attributes. Lives in `plugins/sgs-blocks` but is documented here because its primary use site is `sgs-pdp-content.html`.

### Compatibility check

There is no WooCommerce version-band runtime self-check and no dependency manifest. The framework is pre-production, so no live client site needs protecting from an unexpected WooCommerce upgrade; review happens before each deploy.

---

## Patterns

### Header patterns (category: `sgs-headers`)

Three operator-selectable header alternatives that embed the `sgs/product-search` block. All are registered with `Block Types: core/template-part/header` so they appear in the Site Editor header-part selector.

| Pattern | Search placement | Mini-cart |
|---------|-----------------|-----------|
| `header-search-bar-above.php` | Full search bar in its own row **above** the logo/nav row | Yes |
| `header-search-bar-below.php` | Full search bar in its own row **below** the logo/nav row | Yes |
| `header-search-icon.php` | Compact icon-only trigger in the nav bar | No (icon only) |

The default `parts/header.html` remains **search-free**. Search patterns are opt-in at go-live.

### Mega panel starter patterns (Post Types: `sgs_mega_menu`)

Starter patterns for the `sgs_mega_menu` CPT (Spec 36) are the `theme/sgs-theme/patterns/mega-*.php` files (`git ls-files theme/sgs-theme/patterns`).

### Typography helper (`plugins/sgs-blocks/includes/helpers-typography.php`)

The `sgs_typography_css_rule()` PHP helper (auto-loaded via `render-helpers.php`) and the shared `TypographyControls` JS component (`src/components/TypographyControls.js`) define the canonical SGS typography control pattern: responsive RangeControl + unit dropdown for font size; weight/style dropdowns; line-height. Both are block-plugin concerns, but the token contract (font-size slugs, weight values) is defined by `theme.json` tokens set in `theme/sgs-theme/theme.json`. Any new block **must** use `TypographyControls` rather than freeform controls (documented in `plugins/sgs-blocks/CLAUDE.md`).

---

## Performance Strategy

### CSS
- **Critical CSS inlined** in `<head>` via `wp_add_inline_style()` for above-the-fold content
- **Block CSS loaded conditionally** — only load CSS for blocks actually on the page (WordPress 6.9 does this automatically for core blocks; our custom blocks use `wp_enqueue_block_style()`)
- **No external font CDN** — fonts self-hosted as WOFF2 with `font-display: swap`
- **Utility-first where sensible** — `.sr-only`, `.container`, `.text-centre` in `utilities.css`, not a full utility framework

### JavaScript
- **No jQuery dependency** — vanilla JS only
- **Script modules** via `viewScriptModule` in block.json (native ES modules, deferred by default)
- **Intersection Observer** for scroll-triggered animations (no heavy animation libraries **at Tier V — the default tier for all motion. Tier G (GSAP) is the bounded exception for effects vanilla/CSS genuinely cannot reach, Tier H is a CLOSED list of single-purpose helpers (currently Lenis alone, for site-level smooth scrolling), and Tier W is WebGL (Spec 38 §1). All npm-bundled, conditionally loaded, zero bytes when unused**)
- **< 5KB total JS** for a typical page without interactive blocks

### Images
- **WebP/AVIF** via WordPress native image handling (6.1+)
- **Loading and priority** per media slot from `includes/media/class-sgs-media-priority.php::resolve` (Spec 49 §7.7): images above the fold load eagerly, the page's lead image takes `fetchpriority="high"`, every other image is `loading="lazy"`
- **Explicit width/height** on all images to prevent CLS
- **SVG support** (BUILT, in the blocks plugin: `plugins/sgs-blocks/includes/svg-upload.php`) — uploads are rebuilt from an XML parse (`plugins/sgs-blocks/includes/helpers-svg-document.php::sgs_svg_sanitise_document`) that keeps an SVG's own animation (`animate`, `animateTransform`, `animateMotion`, `set`, `mpath`, `<style>` with `@keyframes`) and mesh gradients; it refuses, with its reason, everything the route's screen refuses (`scripts/computed-route/lib/svg-screen.mjs::svgProblem`: `javascript:`, `@import`, a DOCTYPE with entities, foreign elements, `on…` attributes, an animation rewriting a link, off-file links and CSS `url()`), refuses any parser error and any comment inside `<style>`, and strips `<script>`, comments and editor metadata; the shared `sgs_svg_kses_allowed_tags` list keeps only its original `<animate>`. Trust follows the uploader: an SVG a user with `unfiltered_html` uploads directly (never a sideload) keeps its scripts, exact duplicate scripts kept once, and carries a `_sgs_svg_trusted` mark (sha256 and uploader) that `plugins/sgs-blocks/includes/helpers-svg-trust.php::sgs_svg_attachment_is_trusted` re-verifies at every inline print (file unchanged, uploader still holds the capability); such an SVG prints inline as uploaded, keeping its ids. `.svgz` and gzipped files are refused for everyone, and every `.svg` in uploads is served with a CSP `sandbox` header (`plugins/sgs-blocks/includes/svg-htaccess-guard.php`), so a directly opened file never runs script. A button's custom icon (`sgs/button` `iconSvg`) is filtered through `plugins/sgs-blocks/includes/helpers-button-inner-kses.php::sgs_button_icon_svg_allowed`: a narrower tag set (shapes and a title) with each tag's attributes taken from `sgs_svg_kses_allowed_tags`, so an outline icon keeps `stroke-width`, `stroke-linecap` and `fill` on its shapes (`d976224be`; `plugins/sgs-blocks/tests/php/ButtonIconSvgAllowlistTest.php`).

### Fonts
- **Two font files maximum** per site (heading + body)
- **Variable fonts** where available (single file for all weights)
- **Preload the first screen's fonts** via `<link rel="preload">`, printed on `wp_head` by `theme/sgs-theme/inc/font-fallback.php::preload_first_paint_fonts`: the h1 font and the body font, then every font preset a block above the fold names (the `sgs_first_paint_font_slugs` filter, filled by sgs-blocks' `includes/class-sgs-first-paint-fonts.php::Sgs_First_Paint_Fonts` from the blocks `Sgs_Motion_Fold` places above the fold; template parts are not read); a role preset that only names a font (`display` naming "Fraunces") preloads the file of the family it names; at most four files (`FIRST_PAINT_FONT_LIMIT`), since each preload competes with the lead image. Tests: `php theme/sgs-theme/tests/run-font-fallback-standalone.php` and `vendor/bin/phpunit --filter FirstPaintFontsTest` (in `plugins/sgs-blocks/`)
- **font-display: swap** to prevent FOIT
- **Size-matched fallback on every font preset** so text does not reflow when the web font arrives: `theme/sgs-theme/inc/font-fallback.php::print_font_fallback_css` prints an `@font-face` "<Family> Fallback" (a local system font with `size-adjust` and ascent, descent and line-gap overrides from `assets/fonts/fallback-metrics.json`, limited by `FONT_FALLBACK_RANGE` to letters, digits, punctuation and currency, so a symbol the web font lacks, such as an arrow, comes from the next font of the stack), and `font_fallback_preset_overrides` re-declares each `--wp--preset--font-family--<slug>` whose first font has such a face, from any origin (a role preset such as `body` that only names the font, or a family saved in the site's global styles), with the fallback inserted after the font, attached after the global styles. Measured 2026-11-19 with fonts held back 1.5 s: Mama's Home layout shift 0.162 to 0.024, the canary Shop 0.110 to 0.000. Test: `php theme/sgs-theme/tests/run-font-fallback-standalone.php` (fast gate `font-fallback-standalone`)

---

## Browser/Device Support

- Chrome/Edge 90+ (last 2 years)
- Firefox 90+
- Safari 15+
- iOS Safari 15+
- Samsung Internet 18+
- No IE11 support

---

## WordPress Requirements

- WordPress 6.7+ (theme.json v3) and PHP 8.0+, as declared in `theme/sgs-theme/style.css` (`Requires at least` / `Requires PHP`)
- WooCommerce 9.9+ — **required** for shop/PDP templates (Spec 27 Part 3). There is no runtime version-check or admin notice (see "Compatibility check" above). Verify the WC version manually (`wp plugin get woocommerce --field=version`) before a build touches shop/PDP templates. The theme still activates cleanly on non-WC installs — WC template parts simply go unused.
- No page builder plugin dependency

---

## Per-Site Customisation Points

When deploying to a new client site, only these elements change:

1. **Per-site theme.json snapshot** — colours, fonts, spacing overrides (see §Per-site theme.json model below)
2. **Font files** — add client-specific WOFF2 files to `assets/fonts/`
3. **Logo/favicon** — uploaded via WordPress Site Editor
4. **Header/footer patterns** — choose from available patterns or create site-specific ones
5. **Homepage template** — may use a site-specific template if the layout is unique

Everything else (block styles, responsive behaviour, performance optimisations, accessibility) is inherited from the framework.

---

## Per-site theme.json Model

Each site has ONE `theme.json`. The local repo holds per-client snapshots in `sites/<client>/theme-snapshot.json` that are pushed to specific sites via a CLI. There is no WP style-variation overlay system: the Browse Styles UI would show every client's variation to every site's admin (a privacy leak), so `theme/sgs-theme/styles/` is **empty** and framework deploys contain zero client-specific variation files.

**Untouched by this model:**
- `theme/sgs-theme/parts/header.html` + `footer.html` — brand-agnostic template parts
- All header/footer patterns — brand-agnostic starting templates
- Block-level variations (`register_block_variation()`) — e.g. sgs/button primary/secondary/outline
- Template part seeder, resetter, meta, header rules, footer rules, behaviours, sgs_header/sgs_footer CPTs

### Local snapshot workflow

Per-client visual snapshots live at `sites/<client>/theme-snapshot.json` (per-site dir, stays in the local repo):

- one full `theme.json` copy per client, e.g. `sites/<client>/theme-snapshot.json`

Snapshot format: **full `theme.json` copy** (not a diff). File is ~5–20 KB; simplicity of a 1:1 overwrite outweighs bandwidth savings of a diff.

### Push-theme-snapshot CLI

`.claude/dev-setup.md` documents `plugins/sgs-blocks/scripts/push-theme-snapshot.py`.

### Live-style precedence (see Spec 32 Part B for the canonical mental model)

> **Framing note:** [Spec 32 Part B](32-COMPONENT-STYLING-TOKEN-CONTRACT.md) owns the conceptual model — a data-layer merge: `wp_global_styles` is where a site's live styles live and `theme.json` is the factory-default seed, not a thing being overridden. The operational facts below (the post wins wherever both define a property) are the day-to-day guidance.

WordPress compiles the page's `global-styles-inline-css` by merging the `wp_global_styles` post (the Site-Editor USER layer) **on top of** `theme.json`. Wherever both define a property, **the post wins**. Consequence: a change written ONLY to `theme.json` on disk, including a `push-theme-snapshot.py` push, has **no live effect** for any property the post also defines. It is not a conflict, it is a deterministic override.

**To change live per-client styles, update BOTH:**
1. `sites/<client>/theme-snapshot.json` (`styles.css` field) — the version-controlled source of truth, AND
2. the live `wp_global_styles` post via REST: `POST /wp-json/wp/v2/global-styles/<id>` (app-password Basic auth). Then bump `theme/sgs-theme/style.css` `Version:` to bust WP's compiled-styles cache.

### theme.json raw custom values + overridable defaults

`settings.color.custom` / `customGradient` / `customDuotone` and `settings.spacing.customSpacingSize` are `true`, and `settings.spacing.units` covers `px / em / rem / % / vw / vh`. This lets every block colour/spacing control accept **raw** values (hex, raw px), not only token presets — fixing the recurring "control rejected raw px" class. Framework default colour pairings are WCAG-safe; every framework default colour/spacing is an **overridable CSS custom property** (`property: var(--sgs-x, <default>)`) the editor controls can set per-instance.

### Hide Browse-styles UI

The WP Browse-styles picker is hidden unless `apply_filters( 'sgs_show_browse_styles', false )` returns true (`theme/sgs-theme/functions.php`), so the picker does not confuse operators on single-stylesheet installs.

### WP 7.0 button preset alignment

WP 7.0 adds native pseudo-element support for `core/button` at theme.json level: `styles.elements.button:hover`, `:focus`, `:focus-visible`, `:active`. The Customiser panel `sgs_button_presets` (`plugins/sgs-blocks/includes/class-button-presets-customiser.php`) edits the three `sgs/button` presets' roles and stores them in the `wp_global_styles` user layer (`settings.custom.buttonPresets`). Spec 11 owns the button architecture.

## Requirements

- **FR-1-1 — Text on Mac browsers matches the drafts' weight.** `theme/sgs-theme/assets/css/core-blocks-critical.css` sets `-webkit-font-smoothing: antialiased` and `-moz-osx-font-smoothing: grayscale` on `html`, always on: Mac browsers then draw text slightly thinner and lighter, as the drafts do; other platforms ignore it. *Done when:* `npx wp-scripts test-unit-js tests/js/font-smoothing.test.js` passes (in `plugins/sgs-blocks/`).

  Status: built (2df8b1670; deployed to sandybrown in 13d04b31f). Proof: `npx wp-scripts test-unit-js tests/js/font-smoothing.test.js` passes; live on the canary `getComputedStyle(document.body).webkitFontSmoothing` is `antialiased` at 375, 768 and 1440.

- **FR-1-2 — An uploaded SVG keeps its own animation and is refused, with the reason, when it holds anything the route's SVG screen refuses.** *Done when:* `php plugins/sgs-blocks/tests/php/run-svg-document-standalone.php` passes (142 checks, MUST FAIL cases red under mutation).

  Status: built (be8340127, 7d50cba34, 5eeebb3db), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-svg-document-standalone.php` passes.

- **FR-1-3: High-contrast preference support.** The theme honours `prefers-contrast: more` (stronger borders, text and focus colours drawn from the palette tokens).

  Status: not built.

- **FR-1-4: Light and dark palettes through `light-dark()`.** `dark-mode.css` and `dark-mode.js` are scaffolded; the palette tokens resolve through `light-dark()` so one declaration serves both schemes.

  Status: not built (`dark-mode.css` and `dark-mode.js` are scaffolds).
