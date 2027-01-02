# SGS Cookie Consent

A cookie banner for any WordPress site, on the SGS theme or not. Analytics, marketing and anything the owner holds back, such as maps and videos, stay off until a visitor agrees. It replaces CookieYes on client sites.

It needs the free [WP Consent API](https://wordpress.org/plugins/wp-consent-api/) plugin, which is how WooCommerce, Google for WooCommerce and other plugins learn the visitor's choice. `deploy-small-plugin.py` installs it.

## What it does

- **Asks only about what the site uses.** Settings, Cookie consent has two tick boxes, Analytics and Marketing. Holding something back adds its category by itself, including a third, Embedded content. With no category in use there is no banner. With more than one, visitors can also accept just some. A shop's order source (which link led to an order) counts as marketing where the site asks about that, and as analytics where it does not.
- **Loads the Google tag after a yes.** Enter a Tag Manager (`GTM-`) or Analytics (`G-`) number. It must not be loaded anywhere else on the site. A signed-in administrator's visits are not counted.
- **Follows the theme.** Fonts and colours come from the theme's own, and a pair too hard to read is never used. Two settings override the colours.
- **Remembers for six months**, then asks again, whether the answer was yes or no. It also asks again when the site starts asking about something new.
- **Lets people change their mind.** Any link to `#cookie-settings` reopens the banner; a page with no such link gets one at the bottom. Withdrawing deletes the tracking cookies and reloads the page.
- **Keeps a record of each yes** for 12 months: a random reference, the choice, the wording shown and the time, with no name, email or IP address. It downloads from the settings page. Someone who only rejects is not recorded. One network can add 250 records a day and a whole site 5,000; a refused post counts towards neither.

## Seeing and holding back what the site loads

1. Settings, Cookie consent, **Scan**. It takes a minute or two with the tab open.
2. The table lists each outside service, embed and cookie, naming the ones it knows (Google Maps, YouTube, Vimeo, Google Analytics, Tag Manager, Meta Pixel, Hotjar, Google Fonts, reCAPTCHA, Turnstile, Stripe and others; the list is `includes/class-services.php`). Anything else appears under its host name.
3. Give each one a category (Needed, Analytics, Marketing, Embedded content), tick **Hold back** where it must wait, and save. A new find is flagged and is never held back until someone decides.
4. Check the site, and name any company held under Analytics or Marketing in that category's wording.

A held map or video keeps its place and size and shows a button (**Load map**, **Load video**), its address where the map's own address carries it, and a plain directions or watch link. Nothing is fetched until the visitor presses the button or accepts Embedded content. Pressing the button allows that one service, is remembered in the browser for six months, and is cleared by rejecting under Cookie settings. It is not written to the consent record; a yes given in the banner is.

Holding back works on what is in the page's HTML. It cannot stop:

- what another script adds after the page loads (hold back the script that adds it, such as Tag Manager);
- a font or picture asked for from inside a stylesheet (host Google Fonts on the site instead);
- a fragment fetched later without a page load, or a cookie the server itself sends.

The scan says when a thing was only seen once the page was running. Code that expects a held script to be there already waits with it or fails until the visitor agrees, so check forms and checkout after holding a script. The scan reads pages as a signed-out visitor and then runs them in the owner's browser: it does not press buttons, submit forms or add to a basket, and it cannot see other companies' cookies or cookies hidden from scripts.

## Speed and search

The banner adds about 1 KB of styles inside the page and two small scripts at its end, so nothing waits for it. It sits over the page and moves nothing, and `data-nosnippet` keeps its wording out of Google's results. On a copy of Mama's Munches the home page dropped from 1,078 KB to 732 KB against CookieYes's set-up, with the same Lighthouse score (about 90 on the copy). On Mama's live home page Lighthouse scores 86 to 98 on a phone and 100 on desktop, and the same with the banner blocked. After a change to the banner, run Lighthouse with and without `--blocked-url-patterns="*sgs-consent*"`.

## Page caches

Every visitor gets the same page, so a page cache can keep it; the choice is read in the browser. Held things are rewritten into the page the same way for everyone, and saving the choices clears the LiteSpeed cache (clear any other cache by hand). WooCommerce would otherwise print one visitor's order-tracking choice into a cached page and serve it to the next, so `Banner::order_attribution` makes the page always say no and the script turns tracking on for a visitor who accepted.

## Where it does not fit

- A site that shows Google adverts for income (AdSense, Ad Manager) needs a [Google-certified banner](https://support.google.com/adsense/answer/13554116) for personalised adverts.
- Embedded videos and maps load freely until the owner holds them back (above). SGS media blocks use YouTube's no-cookie address.

## Moving a site from CookieYes

Do it on the client's test site first, then on the live one with their agreement.

1. Read what is in their Tag Manager container. Google's own tags obey the choice by themselves. For any other tag (Meta, TikTok), open its Consent Settings and require `ad_storage`; do the same with `analytics_storage` for a tag that counts visits. Without that, accepting one category would start a tag from the other.
2. Deploy the plugin: `python plugins/sgs-blocks/scripts/deploy-small-plugin.py --plugin sgs-consent --target <target>`.
3. In Settings, Cookie consent: tick the categories, enter the tag, and name every company that receives data in the wording.
4. If the site uses the GTM4WP plugin, set its container code placement to Off. It keeps writing its shop data, and this plugin loads the container. Google for WooCommerce also loads a container linked to it, with no setting to stop it; this plugin removes that loader and keeps the shop events it writes (`Banner::hold_other_container`).
5. Pause the CookieYes tag in Tag Manager and publish, or switch its plugin off, straight after step 4, so visitors see one banner throughout.
6. Update the privacy policy. WordPress suggests wording under Settings, Privacy, Policy guide.
7. Run the check below on the site, and on a shop place a test order.

## Sites

| Site | State | Next |
|---|---|---|
| Small Giants Studio test site (`sgs-test`) | On since 2026-12-23, with no Google tag so test visits are not counted | Goes live with the site's move to WordPress, tag `GTM-TVZZV596` |
| Eye Care test site (`eye-care-test`) | On since 2026-12-23, analytics only, no Google tag | Add the client's tag and privacy page before launch |
| Indus test site (`indus-test`) | The same | Before the launch on 18 January 2027: deploy 1.2.0, Scan, hold back Google Maps as Embedded content, then add the tag and privacy page |
| Mama's Munches (live) | On since 2026-12-23, analytics only, tag `GTM-WT3MJGK4`. CookieYes is paused in the container (version 5; version 4 is the undo) and GTM4WP's placement is Off | When Zainab's Google adverts start: tick Marketing, name Google Ads in the wording, and update the privacy policy |
| Muslims in Construction | CookieYes through Tag Manager, container loaded by GTM4WP | Only when the site moves to the SGS theme; first check who can edit its container |

All four sites run 1.1.2.

Undoing the banner on Mama's: Tag Manager container version 4, GTM4WP's container placement back to 2, and the plugin switched off. To read old settings or policy wording, use the database backup `/home/u945238940/backups/db/mamasmunches.com-20261223-221337-before-cookie-banner.sql.gz`; never restore the whole of it, because orders placed since would be lost. The previous plugin copy is `plugins/.sgs-consent.bak` (each deploy replaces it). <!-- dangling-ok: paths on the live server -->

## Checks

```bash
node plugins/sgs-consent/tests/check-consent.mjs <site address> --expect statistics,marketing --shots <folder>
node plugins/sgs-consent/tests/check-holding.mjs <site address> --shots <folder>
SGS_USER=<admin> SGS_PASS=<password> node plugins/sgs-consent/tests/check-settings.mjs http://localhost:<port> --shots <folder>
```

The first two use the site as visitors do, on any site, and add a few test rows to the consent record. `check-consent` sends nothing to Google unless given `--real-google`. `check-holding` needs something held back; it logs every request, answers analytics and advert hosts itself, and reaches Google Maps for real once a visitor has agreed. The third changes settings and runs a scan, so it refuses anything but a local copy.
