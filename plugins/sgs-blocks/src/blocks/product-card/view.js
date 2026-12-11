/**
 * SGS Product Card — Bound-mode frontend interactivity (viewScriptModule).
 *
 * Powers the Interactivity API store for the Bound product card:
 *   - Reactive price / image / stock swapping when the visitor picks an option
 *     pill — reading ONLY the seeded per-instance data-wp-context manifest
 *     (U3). Zero network requests on pill change; all variation data is already
 *     in the page.
 *   - Add-to-cart via the WooCommerce Store API (no jQuery, no wc-blocks
 *     bundle). Cart XHR is confined to addToCart only.
 *
 * Pill-event bridge (U4): the pill block (sgs/option-picker) dispatches a
 * bubbling DOM event on change:
 *   type   : 'sgs:option-selected'
 *   detail : { typeKey (taxonomy, e.g. "pa_size"), selectedKey (term slug) }
 *
 * That event name contains a colon, which the WP Interactivity `data-wp-on--`
 * directive parser does NOT bind (verified live — the listener is silently
 * skipped). So instead of a `data-wp-on--sgs:option-selected` directive, the
 * card uses `data-wp-init="callbacks.initPillBridge"` to capture its reactive
 * context once and attach a plain `addEventListener` for the colon event. The
 * captured context is the live Interactivity proxy, so mutating its keys in the
 * listener still drives the reactive bindings — and the shared option-picker
 * block keeps its documented `sgs:option-selected` contract unchanged.
 *
 * Context shape (per card instance, seeded server-side by render.php via
 * wp_interactivity_data_wp_context — U3 manifest):
 *
 *   productId          {string}   WC product ID
 *   addToCartId        {number}   variation ID used by addToCart (U7 rewires)
 *   decimals           {number}   currency decimal places (default 2)
 *   currencySymbol     {string}   e.g. "£"
 *   combos             {Object}   keyed by comboKey → variation data
 *                                   { variationId, priceMinor, regularMinor,
 *                                     saleMinor|null, pctOff, inStock, imageUrl }
 *   axes               {Array}    [{ taxonomy, label, terms:[{slug,label}] }]
 *   selectedAxes       {Object}   { [taxonomy]: slug } — current selections
 *   selectedKey        {string}   current comboKey (sorted "tax:slug|…")
 *   selectedVariationId{number}
 *   priceDisplay       {string}   e.g. "£9.99"
 *   regularDisplay     {string}   struck-through regular price (on-sale only)
 *   pctDisplay         {string}   e.g. "20% off" (empty when not on sale)
 *   showSale           {boolean}  true when variation is on sale
 *   hideSale           {boolean}  !showSale
 *   inStock            {boolean}
 *   stockText          {string}   e.g. "Out of stock" (empty when in stock)
 *   imageSrc           {string}
 *   imageSrcset        {string}  the printed photo's srcset; a swap writes the new photo's srcset with its src (empty when only a thumbnail is known)
 *   imageAlt           {string}
 *   pending            {boolean}  true while addToCart XHR is in flight
 *
 * comboKey format (MUST match server exactly):
 *   {taxonomy}:{slug} pairs sorted ASCENDING by taxonomy, joined with "|"
 *   e.g. "pa_flavour:vanilla|pa_size:12-pack"
 *
 * No state mutation occurs for typed-mode cards — they carry no
 * data-wp-interactive attribute so this store never binds to them.
 */

import { store, getContext, getElement } from '@wordpress/interactivity';
import '../../shared/wishlist-store';
import { toastActions } from '../../shared/toast/store.js';
import { renderThumbStrip } from './thumb-strip';
import { applyPhoto } from './photo-source';
import { pulseState } from '../../shared/motion-state-publish';
import { fetchWithNonce } from '../../shared/rest-nonce';
import { instalmentMinor } from '../../shared/cart-live/instalments';

/**
 * Replay the main photo's entrance after its image changes, when the photo has a State entrance to replay.
 *
 * @param {Element|undefined} card The card or buybox root.
 */
function replayPhoto( card ) {
	if (
		card?.querySelector( '.sgs-buybox__main-photo[data-sgs-me~="state"]' )
	) {
		pulseState( card, 'image-changed' );
	}
}

/**
 * Module-level WeakMap: ctx → card ref.
 *
 * Keyed by the live Interactivity context proxy so that addToCart (which has
 * ctx but not ref) can retrieve the card element for a post-409 re-grey call.
 *
 * @type {WeakMap<Object, Element>}
 */
const cardRefByCtx = new WeakMap();

/**
 * Module-level WeakMap: card ref → ctx.
 *
 * The reverse of cardRefByCtx, for the one path that starts from the DOM rather
 * than from a directive: the document-level colour-swatch listener below finds
 * the card a clicked swatch belongs to, then needs that card's own context to
 * swap its photo. Populated by initPillBridge, so it holds an entry only for a
 * card that actually runs the Interactivity store — a card in a branch that
 * does not (read-only mode) still gets the link rewrite, just no live swap.
 *
 * @type {WeakMap<Element, Object>}
 */
const ctxByCardRef = new WeakMap();

/**
 * Parsed buybox gallery data-island, cached per card element.
 *
 * The buybox (sgs/buybox) emits ALL its variation galleries as a JSON
 * data-island (`<script class="sgs-buybox-galleries">`) inside the cardRef
 * wrapper, because seeding every per-variation gallery into data-wp-context
 * would overflow the 24 KB context cap (FR-30-10 Step-10a, all-variation fix).
 * On a pill swap, applyPillSelection reads the selected combo's gallery from
 * this island when the seeded combo gallery has < 2 images.
 *
 * Keyed by cardRef so the JSON is parsed once per element, not per swap.
 * Value: the parsed island object (comboKey -> [{url,w,h,alt},...]) or null
 * when no island is present. The product-card block emits NO island (its
 * galleries all fit the seed), so this stays null there and behaviour is
 * identical to before this change.
 *
 * @type {WeakMap<Element, (Object|null)>}
 */
const galleryIslandByRef = new WeakMap();

/**
 * Determine whether a term on a given axis has at least one in-stock combo
 * given the current selections on all OTHER axes (general case, ≥2 axes).
 *
 * A term V on axis A is available iff there exists an in-stock combo where
 * A = V AND every OTHER currently-selected axis matches its selection.
 *
 * @param {Object} combos       Combo map keyed by comboKey → { inStock, … }.
 * @param {string} axisTax      The taxonomy slug of the axis being tested.
 * @param {string} termSlug     The term slug being tested.
 * @param {Object} selectedAxes Current selections: { [taxonomy]: slug }.
 * @return {boolean}            True if at least one in-stock combo exists.
 */
function isTermAvailable( combos, axisTax, termSlug, selectedAxes ) {
	for ( const key in combos ) {
		if ( ! combos[ key ].inStock ) {
			continue;
		}
		// Parse the comboKey into a map { taxonomy: slug, … }.
		const map = {};
		for ( const part of key.split( '|' ) ) {
			const idx = part.indexOf( ':' );
			map[ part.slice( 0, idx ) ] = part.slice( idx + 1 );
		}
		// This combo must match the axis being tested.
		if ( map[ axisTax ] !== termSlug ) {
			continue;
		}
		// All OTHER selected axes must match too.
		let ok = true;
		for ( const tax in selectedAxes ) {
			if ( tax === axisTax ) {
				continue;
			}
			if ( map[ tax ] !== selectedAxes[ tax ] ) {
				ok = false;
				break;
			}
		}
		if ( ok ) {
			return true;
		}
	}
	return false;
}

/**
 * Three-state availability for a term given the current OTHER-axis selections
 * (FR-27-C2):
 *   'available'   — at least one IN-STOCK combo matches.
 *   'sold-out'    — matching combo(s) exist but ALL are out of stock.
 *   'nonexistent' — no combo exists for this term + the other selections.
 *
 * Distinguishing sold-out from nonexistent lets the picker announce
 * "(sold out)" vs "(unavailable)" with the correct screen-reader text and lets
 * demand analytics record WHY a selection was unbuyable.
 *
 * @param {Object} combos       Combo map keyed by comboKey → { inStock, … }.
 * @param {string} axisTax      The taxonomy slug of the axis being tested.
 * @param {string} termSlug     The term slug being tested.
 * @param {Object} selectedAxes Current selections: { [taxonomy]: slug }.
 * @return {'available'|'sold-out'|'nonexistent'}
 */
function termAvailability( combos, axisTax, termSlug, selectedAxes ) {
	let exists = false;
	for ( const key in combos ) {
		const map = {};
		for ( const part of key.split( '|' ) ) {
			const idx = part.indexOf( ':' );
			map[ part.slice( 0, idx ) ] = part.slice( idx + 1 );
		}
		if ( map[ axisTax ] !== termSlug ) {
			continue;
		}
		let ok = true;
		for ( const tax in selectedAxes ) {
			if ( tax === axisTax ) {
				continue;
			}
			if ( map[ tax ] !== selectedAxes[ tax ] ) {
				ok = false;
				break;
			}
		}
		if ( ! ok ) {
			continue;
		}
		exists = true;
		if ( combos[ key ].inStock ) {
			return 'available';
		}
	}
	return exists ? 'sold-out' : 'nonexistent';
}

/**
 * Apply cross-attribute availability greying to the option-picker DOM inside
 * a card. Marks unavailable options with aria-disabled + a CSS class; removes
 * the marks from available options. Announces changes via ctx.availabilityNote.
 *
 * The function reaches INTO the rendered sgs/option-picker DOM from the card
 * scope — it never edits the shared option-picker block file (scope guardrail,
 * blub.db 304). Native `disabled` is never set (FR-27-B1: options must remain
 * focusable + announced by screen-readers).
 *
 * @param {Element} ref    The card root element (.product-card--live).
 * @param {Object}  ctx    The card's live Interactivity context proxy.
 * @param {boolean} isInit True on the first paint; suppresses the live-region
 *                         announcement so the page-load is not chatty.
 */
function applyAvailability( ref, ctx, isInit ) {
	if ( ! ctx.combos || ! Array.isArray( ctx.axes ) ) {
		return;
	}

	let totalUnavailable = 0;

	// Each sgs/option-picker renders a wrapper with data-type-key (the taxonomy).
	const pickerWrappers = ref.querySelectorAll(
		'.sgs-option-picker__options[data-type-key]'
	);

	pickerWrappers.forEach( ( optionsDiv ) => {
		const tax = optionsDiv.dataset.typeKey;
		// Find the axis definition matching this picker.
		const axis = ctx.axes.find( ( a ) => a.taxonomy === tax );
		if ( ! axis ) {
			return;
		}

		for ( const term of axis.terms ) {
			const state = termAvailability(
				ctx.combos,
				tax,
				term.slug,
				ctx.selectedAxes
			);

			// Locate the radio input by its value; use CSS.escape so slugs with
			// special characters (hyphens, numbers) are handled safely.
			const input = optionsDiv.querySelector(
				'input[value="' + CSS.escape( term.slug ) + '"]'
			);
			if ( ! input ) {
				continue;
			}

			const label = input.closest( '.sgs-option-picker__option' );
			if ( ! label ) {
				continue;
			}

			if ( 'available' === state ) {
				label.classList.remove(
					'sgs-option-picker__option--unavailable'
				);
				label.classList.remove( 'sgs-option-picker__option--sold-out' );
				label.removeAttribute( 'aria-disabled' );
				// Remove the aria-label override if it was previously set.
				if ( input.dataset.sgsOriginalLabel !== undefined ) {
					input.setAttribute(
						'aria-label',
						input.dataset.sgsOriginalLabel
					);
					delete input.dataset.sgsOriginalLabel;
				} else {
					input.removeAttribute( 'aria-label' );
				}
			} else {
				// C2: distinct state — 'sold-out' (combo exists, OOS) vs
				// 'nonexistent' (combo doesn't exist). Both aria-disabled +
				// announced, with distinct screen-reader suffixes.
				const isSoldOut = 'sold-out' === state;
				label.classList.add( 'sgs-option-picker__option--unavailable' );
				label.classList.toggle(
					'sgs-option-picker__option--sold-out',
					isSoldOut
				);
				label.setAttribute( 'aria-disabled', 'true' );
				// Preserve original aria-label once so we can restore it.
				if ( input.dataset.sgsOriginalLabel === undefined ) {
					const original = input.getAttribute( 'aria-label' );
					if ( original ) {
						input.dataset.sgsOriginalLabel = original;
					}
				}
				// FR-30-7: operator-editable unavailability labels (seeded by
				// sgs/buybox). ctx.soldOutLabel / ctx.unavailableLabel are
				// OPTIONAL context keys — product-card instances do not seed
				// them, so contexts without the keys (existing cards) fall
				// back to the previous literals — byte-identical behaviour.
				input.setAttribute(
					'aria-label',
					term.label +
						' ' +
						( isSoldOut
							? ctx.soldOutLabel || '(sold out)'
							: ctx.unavailableLabel || '(unavailable)' )
				);
				totalUnavailable++;
			}
		}
	} );

	// Update the polite live region (suppressed on init to avoid page-load noise).
	if ( isInit ) {
		ctx.availabilityNote = '';
	} else {
		ctx.availabilityNote =
			totalUnavailable > 0
				? 'Some options are unavailable for this selection.'
				: '';
	}
}

/**
 * Resolve the WooCommerce Store API base URL.
 *
 * @return {string} Base REST URL with no trailing slash.
 */
function getStoreApiBase() {
	const wpRoot =
		window?.wpApiSettings?.root ||
		window?.sgsCartData?.restUrl ||
		'/wp-json';
	return wpRoot.replace( /\/$/, '' );
}

/**
 * Record a privacy-safe demand-analytics attempt (Step 7) when a shopper selects
 * a combination they cannot buy. Fire-and-forget POST to the SGS demand endpoint
 * with NO PII — just the WC product id, the combo key, and the reason. The server
 * increments an aggregate counter, rate-limits, and never stores who attempted.
 *
 * @param {Object} ctx      The card's live Interactivity context proxy.
 * @param {string} comboKey The unbuyable combo key (sorted "tax:slug|…").
 * @param {string} reason   'oos' (variation exists but out of stock) |
 *                          'nonexistent' (no matching variation).
 */
function recordDemandAttempt( ctx, comboKey, reason ) {
	const productId = parseInt( ctx.addToCartId, 10 );
	if ( ! productId || ! comboKey || ! ctx.restNonce ) {
		return;
	}
	try {
		fetchWithNonce(
			getStoreApiBase() + '/sgs/v1/demand/attempt',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( { productId, comboKey, reason } ),
			},
			ctx.restNonce
		).catch( () => {} ); // Never block or surface — analytics is best-effort.
	} catch ( e ) {
		// No-op: demand recording must never affect the shopping UI.
	}
}

/**
 * Format a minor-unit integer (e.g. 999 → "£9.99") using the card's
 * currency settings from context.
 *
 * Thousands-grouping follows the browser locale — for prices >= the thousands
 * boundary this may differ slightly from WC's server format. Acceptable for
 * Phase 1: prices are assumed < £100. The cart price is always
 * server-authoritative.
 *
 * @param {number} minor Amount in minor currency units (pence).
 * @param {Object} ctx   The card's Interactivity API context object.
 * @return {string}      Formatted price string, e.g. "£9.99".
 */
function formatPrice( minor, ctx ) {
	const decimals = typeof ctx.decimals === 'number' ? ctx.decimals : 2;
	// Whole amounts drop ".00" when the card is set to (context.trimZeros,
	// includes/price-trim-zeros.php), as wc_trim_zeros() does server-side.
	const shown =
		ctx.trimZeros && minor % Math.pow( 10, decimals ) === 0 ? 0 : decimals;
	const amount = ( minor / Math.pow( 10, decimals ) ).toLocaleString(
		undefined,
		{
			minimumFractionDigits: shown,
			maximumFractionDigits: shown,
		}
	);
	return ( ctx.currencySymbol || '' ) + amount;
}

/**
 * The current-price display string for a combo under the card's tax-display mode
 * (TAX-UI). Mirrors the PHP sgs_configurator_mode_price() so the swap value ==
 * the SSR literal.
 *
 * @param {Object} combo The selected manifest combo.
 * @param {Object} ctx   The card's live context (taxDisplayMode / priceSuffix / vatLabel).
 * @return {string}
 */
function modePrice( combo, ctx ) {
	let mode = ctx.taxDisplayMode || 'auto';
	// Defensive: a pre-v2 cached manifest (e.g. full-page-cached HTML seeded
	// before the deploy) lacks the ex/tax fields — degrade to the display price
	// rather than render "£NaN".
	if (
		mode === 'ex-plus-vat' &&
		( combo.exMinor == null || combo.taxMinor == null )
	) {
		mode = 'auto';
	}
	if ( mode === 'ex-plus-vat' ) {
		let out = formatPrice( combo.exMinor, ctx );
		if ( combo.taxMinor && combo.taxMinor > 0 ) {
			out +=
				' + ' +
				formatPrice( combo.taxMinor, ctx ) +
				' ' +
				( ctx.vatLabel || 'VAT' );
		}
		return out;
	}
	if ( mode === 'inc-suffix' && ctx.priceSuffix ) {
		return formatPrice( combo.priceMinor, ctx ) + ' ' + ctx.priceSuffix;
	}
	return formatPrice( combo.priceMinor, ctx );
}

/**
 * The struck-through regular-price display string for a combo under the tax mode.
 *
 * @param {Object} combo The selected manifest combo.
 * @param {Object} ctx   The card's live context.
 * @return {string}
 */
function modeRegular( combo, ctx ) {
	// Use the ex-VAT regular only in ex-plus-vat mode AND when the field exists
	// (pre-v2 cached manifests lack it — fall back to the display regular).
	const exMode =
		( ctx.taxDisplayMode || 'auto' ) === 'ex-plus-vat' &&
		combo.regularExMinor != null;
	return formatPrice(
		exMode ? combo.regularExMinor : combo.regularMinor,
		ctx
	);
}

/**
 * One instalment of a combo's price, e.g. "£46.33" for £139 over 3: the buy box's instalments note
 * (context.instalmentsCount, render.php's instalmentsNote). Mirrors the server's
 * sgs_configurator_format_minor( sgs_instalment_minor( priceMinor, count ) ).
 *
 * @param {Object} combo The selected manifest combo.
 * @param {Object} ctx   The card's live context.
 * @return {string} The formatted amount.
 */
function instalmentsDisplay( combo, ctx ) {
	return formatPrice(
		instalmentMinor( combo.priceMinor, ctx.instalmentsCount ),
		ctx
	);
}

/**
 * Per-unit price string for a combo, e.g. "£1.04 per bar". Mirrors PHP
 * sgs_configurator_per_unit_display() so the swap value == the SSR literal.
 * Returns '' when the combo has no divisor (>0) or no unit label.
 *
 * Locale note: the amount is formatted via formatPrice() (toLocaleString) — the
 * same accepted Phase-1 trade-off as the headline price (see line 232); a non-UK
 * browser locale could differ from PHP's wc_price() separator. Per-unit amounts
 * are well below the thousands boundary so only the decimal separator is at risk.
 * The template uses split('%s').join() — NOT replace — to match PHP sprintf()'s
 * replace-all behaviour (the template must use non-positional %s).
 *
 * @param {Object} combo The selected manifest combo.
 * @param {Object} ctx   The card's live context.
 * @return {string}
 */
function perUnitDisplay( combo, ctx ) {
	const divisor =
		typeof combo.unitDivisor === 'number'
			? combo.unitDivisor
			: parseFloat( combo.unitDivisor ) || 0;
	const label = combo.unitLabel || '';
	if ( divisor <= 0 || label === '' ) {
		return '';
	}
	const mode = ctx.taxDisplayMode || 'auto';
	const base =
		mode === 'ex-plus-vat' && combo.exMinor != null
			? combo.exMinor
			: combo.priceMinor;
	const perUnitMinor = Math.round( base / divisor );
	const template = ctx.perUnitTemplate || 'per %s';
	return (
		formatPrice( perUnitMinor, ctx ) +
		' ' +
		template.split( '%s' ).join( label )
	);
}

/**
 * Announce the card's currently-resolved product/variation/price to the rest
 * of the page (Spec 43 FR-43-20 — a `sgs/choice-flow`'s price panel and
 * add-to-bag terminal have no manifest of their own, so they read this
 * event instead). Dispatched once on init and again every time
 * `applyPillSelection()` resolves a new combo — the single place this card's
 * combo/price is re-resolved.
 *
 * @param {Object} ctx The card's live Interactivity context proxy.
 */
function dispatchVariationChange( ctx ) {
	const combo =
		ctx.combos && ctx.selectedKey ? ctx.combos[ ctx.selectedKey ] : null;
	window.dispatchEvent(
		new CustomEvent( 'sgs-variation-change', {
			detail: {
				productId: parseInt( ctx.addToCartId, 10 ) || 0,
				variationId: parseInt( ctx.selectedVariationId, 10 ) || 0,
				attributes: ctx.selectedAxes || {},
				priceMinor: combo ? combo.priceMinor : null,
				decimals: typeof ctx.decimals === 'number' ? ctx.decimals : 2,
				priceDisplay: ctx.priceDisplay || '',
			},
		} )
	);
}

/**
 * Apply a pill selection to the card's seeded context (multi-axis, SSR-safe).
 *
 * Mutates the seeded display keys on the live Interactivity proxy so the
 * data-wp-text / data-wp-bind directives re-render. Every key written here is a
 * plain seeded data key (never a JS getter) — a getter would resolve empty
 * server-side and wipe the SSR value.
 *
 * @param {Object} ctx    The card's live Interactivity context proxy.
 * @param {Object} detail The sgs:option-selected event detail { typeKey, selectedKey }.
 */
function applyPillSelection( ctx, detail ) {
	const typeKey = detail?.typeKey;
	const key = detail?.selectedKey;

	if (
		typeof typeKey !== 'string' ||
		typeKey === '' ||
		typeof key !== 'string' ||
		key === ''
	) {
		return;
	}

	// Simple / CPT card carries no manifest — nothing to swap.
	if ( ! ctx.combos ) {
		return;
	}

	// Update the selected axis immutably so the proxy detects the reference
	// change, then build the comboKey: taxonomy:slug pairs sorted ascending by
	// taxonomy, joined with "|". Must match the server format exactly.
	ctx.selectedAxes = { ...ctx.selectedAxes, [ typeKey ]: key };
	const comboKey = Object.keys( ctx.selectedAxes )
		.sort()
		.map( ( t ) => t + ':' + ctx.selectedAxes[ t ] )
		.join( '|' );

	const combo = ctx.combos[ comboKey ];

	if ( combo ) {
		// Valid combination — update all display keys.
		ctx.selectedKey = comboKey;
		ctx.selectedVariationId = combo.variationId;

		ctx.priceDisplay = modePrice( combo, ctx );

		const onSale =
			combo.saleMinor !== null && combo.saleMinor !== undefined;
		ctx.showSale = onSale;
		ctx.hideSale = ! onSale;
		ctx.regularDisplay = onSale ? modeRegular( combo, ctx ) : '';
		// Prefer the server-translated per-combo label (SSR==swap i18n parity);
		// fall back to the English recompute only if absent.
		ctx.pctDisplay =
			combo.pctDisplay != null
				? combo.pctDisplay
				: combo.pctOff > 0
				? combo.pctOff + '% off'
				: '';

		ctx.inStock = !! combo.inStock;
		ctx.stockText = combo.inStock ? '' : 'Out of stock';

		// Step 7: record a demand attempt when the selected combo EXISTS but is
		// out of stock (reason 'oos') — privacy-safe aggregate, fire-and-forget.
		if ( ! combo.inStock ) {
			recordDemandAttempt( ctx, comboKey, 'oos' );
		}

		// A4: gallery swap — update strip + main image, reset selected thumb.
		// gallery is always present in v4+ manifests; guard for pre-v4 cached HTML.
		let newGallery = combo.gallery || [];
		// FR-30-10 Step-10a (all-variation fix): if the seeded combo gallery has
		// < 2 images, try the buybox gallery data-island. The buybox seeds only
		// the default combo's gallery into context (to stay under the 24 KB cap)
		// and emits the rest as an on-page JSON island. Pure additive fallback:
		// product-card cards have no island element, so island stays null and the
		// path below is skipped — identical behaviour to before.
		if ( newGallery.length < 2 ) {
			const islandCardRef = cardRefByCtx.get( ctx );
			if ( islandCardRef ) {
				let island = galleryIslandByRef.get( islandCardRef );
				if ( island === undefined ) {
					island = null;
					const islandEl = islandCardRef.querySelector(
						'script.sgs-buybox-galleries'
					);
					if ( islandEl ) {
						try {
							island = JSON.parse( islandEl.textContent || '{}' );
						} catch ( e ) {
							island = null;
						}
					}
					galleryIslandByRef.set( islandCardRef, island );
				}
				if (
					island &&
					Array.isArray( island[ comboKey ] ) &&
					island[ comboKey ].length >= 2
				) {
					newGallery = island[ comboKey ];
				}
			}
		}
		ctx.gallery = newGallery;
		ctx.thumbsHidden = newGallery.length < 2;
		ctx.selectedThumb = 0;
		// Update main image from gallery[0] if present, else fall back to imageUrl.
		// M-C7 parity: leave current image if the variation has none at all.
		// The photo's `src` and `srcset` are written together: a `srcset` left from the
		// previous photo would outrank the new `src`, and a bare thumbnail `src` would be
		// soft on a large photo box. The buy box's images map gives the sharp pair; a
		// card with no map falls back to the thumbnail with an empty `srcset`.
		let photoChanged = false;
		if ( newGallery.length > 0 && newGallery[ 0 ].url ) {
			photoChanged = applyPhoto(
				ctx,
				cardRefByCtx.get( ctx ),
				newGallery[ 0 ].id || 0,
				newGallery[ 0 ].url
			);
		} else if ( combo.imageUrl ) {
			photoChanged = applyPhoto(
				ctx,
				cardRefByCtx.get( ctx ),
				combo.imageId || 0,
				combo.imageUrl
			);
		}
		if ( photoChanged ) {
			replayPhoto( cardRefByCtx.get( ctx ) );
		}

		// A4: rebuild the thumbnail strip for the new variation's gallery. The
		// strip is SSR-rendered for first paint (no-JS-safe), but on a pill swap
		// the image SET changes, so the buttons + images themselves must be
		// rebuilt — re-stamping aria-current alone would leave the previous
		// variation's thumbnails on screen. Rebuilt via renderThumbStrip (DOM
		// createElement, never innerHTML; clicks handled by delegation in
		// initPillBridge, so injected buttons need no data-wp-on directive).
		const cardRef = cardRefByCtx.get( ctx );
		if ( cardRef ) {
			renderThumbStrip( cardRef, newGallery, 0 );
		}

		// B3: per-unit note + discount badge (FR-27-B3).
		// perUnitDisplay() mirrors PHP sgs_configurator_per_unit_display() exactly
		// so the swap value is byte-identical to the SSR literal (SSR==swap parity).
		const puDisplay = perUnitDisplay( combo, ctx );
		ctx.perUnitDisplay = puDisplay;
		ctx.perUnitHidden = puDisplay === '';
		// The buy box's instalments note (instalmentsNote): the chosen price over the count, formatted as the price is.
		// Its context keys exist only while the note is set, so a card or a buy box without one skips this.
		// It hides at an amount of 0 (a free variation) and when the variation is out of stock, as render.php seeds it.
		if ( ctx.instalmentsCount ) {
			const minor = instalmentMinor(
				combo.priceMinor,
				ctx.instalmentsCount
			);
			ctx.instalmentsDisplay =
				minor > 0 ? instalmentsDisplay( combo, ctx ) : '';
			ctx.instalmentsHidden = minor <= 0 || ! combo.inStock;
		}
		// FP-13: an on-sale combo shows the "Sale" badge (limited-time urgency);
		// otherwise the author's cosmetic discount label (e.g. "Best value"). The
		// "Sale" literal is the server-seeded ctx.saleLabel (SSR==swap parity).
		const badgeLabel =
			combo.saleMinor !== null && combo.saleMinor !== undefined
				? ctx.saleLabel || 'Sale'
				: combo.discountLabel || '';
		ctx.discountLabel = badgeLabel;
		ctx.discountHidden = ! badgeLabel;

		// Step 6: re-highlight the active value-ladder row on pill swap (PD-11).
		// The ladder is SSR-rendered; plain DOM setAttribute, no data-wp-* directives
		// (memory: interactivity-no-bind-on-injected-nodes). cardRef already fetched
		// above; if absent or no ladder rows, silent no-op.
		if ( cardRef ) {
			const ladderRows = cardRef.querySelectorAll( '.value-ladder__row' );
			if ( ladderRows.length > 0 ) {
				// SSR writes data-pack as (int) round(unitDivisor) — normalise both
				// sides to a rounded integer string so the comparison is type-safe.
				const activePack = String( Math.round( combo.unitDivisor ) );
				ladderRows.forEach( ( row ) => {
					if ( String( row.dataset.pack ) === activePack ) {
						row.setAttribute( 'aria-current', 'true' );
					} else {
						row.removeAttribute( 'aria-current' );
					}
				} );
			}
		}

		// FR-43-20: this IS "the resolved combo changes" — the single place
		// this card's combo/price is re-resolved.
		dispatchVariationChange( ctx );
	} else {
		// Invalid/unavailable combination (U5 will pre-grey these pills).
		// Set a safe non-purchasable state; do not touch price or image.
		ctx.selectedVariationId = 0;
		ctx.inStock = false;
		ctx.stockText = 'Unavailable';

		// Step 7: record a demand attempt for a NON-EXISTENT combination
		// (reason 'nonexistent') — privacy-safe aggregate, fire-and-forget.
		recordDemandAttempt( ctx, comboKey, 'nonexistent' );
		// B3: hide per-unit and discount badge when no valid combo is selected.
		ctx.perUnitDisplay = '';
		ctx.perUnitHidden = true;
		ctx.discountLabel = '';
		ctx.discountHidden = true;
		if ( ctx.instalmentsCount ) {
			ctx.instalmentsHidden = true;
		}
	}
}

/**
 * Apply a thumbnail selection: swap the main image to gallery[idx] and move the
 * aria-current ring (A4). Used by the delegated click listener in initPillBridge
 * (works for both SSR-rendered and rebuilt thumbnail buttons).
 *
 * @param {Object}  ctx  The card's live Interactivity context proxy.
 * @param {Element} card The card root (.product-card--live).
 * @param {number}  idx  Selected thumbnail index.
 */
function selectThumbByIndex( ctx, card, idx ) {
	if (
		! Array.isArray( ctx.gallery ) ||
		! ctx.gallery[ idx ] ||
		! ctx.gallery[ idx ].url
	) {
		return;
	}
	const imageChanged = applyPhoto(
		ctx,
		card,
		ctx.gallery[ idx ].id || 0,
		ctx.gallery[ idx ].url
	);
	ctx.selectedThumb = idx;
	if ( imageChanged ) {
		replayPhoto( card );
	}
	card.querySelectorAll( '.product-card__thumb' ).forEach( ( btn ) => {
		btn.setAttribute(
			'aria-current',
			parseInt( btn.dataset.index, 10 ) === idx ? 'true' : 'false'
		);
	} );
}

/**
 * Module-level WeakSet: tracks cards whose gallery has already been prefetched.
 * Keyed by the card root element so one pointerenter/focusin is enough per card.
 *
 * @type {WeakSet<Element>}
 */
const prefetchedCards = new WeakSet();

/**
 * Rewrite this card's product links to carry the chosen option.
 *
 * Only links pointing at this card's own product are touched: the base
 * permalink comes from the swatch row's own `data-sgs-swatch-product-url`
 * (written server-side in includes/product-card-swatches.php) and a link
 * qualifies only when its origin and pathname match it. That covers the
 * stretched block-link overlay (`.sgs-block-link-overlay`, whose href IS the
 * permalink — includes/helpers-stretched-link.php hands it over) and the
 * card's own title and CTA links, and leaves anything else alone.
 *
 * sgs/buybox reads the parameter back and validates it against the product's
 * own terms (includes/helpers-preselect-url.php), so the product page opens on
 * the chosen option.
 *
 * @param {Element} card  The card root the swatch belongs to.
 * @param {string}  param Query-parameter name (`attribute_{taxonomy}`).
 * @param {string}  slug  Attribute term slug.
 */
function updateSwatchLinks( card, param, slug ) {
	const row = card.querySelector( '.sgs-product-card__swatches' );
	const base = row ? row.dataset.sgsSwatchProductUrl : '';
	if ( ! param || ! slug || ! base ) {
		return;
	}

	let baseUrl;
	try {
		baseUrl = new URL( base, window.location.href );
	} catch ( e ) {
		return;
	}

	card.querySelectorAll( 'a[href]' ).forEach( ( link ) => {
		let url;
		try {
			url = new URL( link.getAttribute( 'href' ), window.location.href );
		} catch ( e ) {
			return;
		}
		if (
			url.origin !== baseUrl.origin ||
			url.pathname !== baseUrl.pathname
		) {
			return;
		}
		url.searchParams.set( param, slug );
		link.setAttribute( 'href', url.toString() );
	} );
}

/**
 * Apply a colour-swatch press: move the pressed state, rewrite this card's
 * product links, and swap this card's photo.
 *
 * Every DOM query is scoped to `card`, and the photo swap goes through that
 * card's OWN context, so a sibling card on the same grid never moves.
 *
 * @param {Element} card The card root the swatch belongs to.
 * @param {Element} btn  The pressed swatch button.
 */
function selectSwatch( card, btn ) {
	const taxonomy = btn.dataset.sgsSwatchTaxonomy;
	const slug = btn.dataset.sgsSwatchKey;
	if ( ! taxonomy || ! slug ) {
		return;
	}

	card.querySelectorAll( '.sgs-product-card__swatch--button' ).forEach(
		( el ) => {
			el.setAttribute( 'aria-pressed', el === btn ? 'true' : 'false' );
		}
	);

	// The link rewrite runs first: it needs no manifest, so it still happens on
	// a card whose branch seeds no Interactivity context.
	updateSwatchLinks( card, btn.dataset.sgsSwatchParam, slug );

	const ctx = ctxByCardRef.get( card );
	if ( ! ctx ) {
		return;
	}

	// Identical path to a pick in sgs/option-picker — the photo, price, stock
	// and thumbnail swap already live there and are not re-implemented here.
	applyPillSelection( ctx, { typeKey: taxonomy, selectedKey: slug } );
	applyAvailability( card, ctx, false );
}

/*
 * Colour-swatch clicks, delegated once at the document.
 *
 * One listener rather than one per card, and at the document rather than on a
 * card root, because the swatch row renders in branches that seed no
 * Interactivity context and therefore never run a data-wp-init callback. The
 * handler resolves the card from the button, so a press is still confined to
 * the card it happened in.
 *
 * preventDefault() is what stops a press also navigating: a swatch sits above
 * the stretched block-link overlay (a SIBLING, so the click never bubbles
 * through it), but in a branch where the swatch row renders inside the card's
 * own product link the default action would otherwise follow that ancestor
 * anchor.
 */
document.addEventListener( 'click', ( event ) => {
	const target = event.target;
	if ( ! target || typeof target.closest !== 'function' ) {
		return;
	}
	const btn = target.closest( '.sgs-product-card__swatch--button' );
	if ( ! btn ) {
		return;
	}
	const card =
		btn.closest( '.wp-block-sgs-product-card' ) ||
		btn.closest( '.product-card' );
	if ( ! card ) {
		return;
	}
	event.preventDefault();
	event.stopPropagation();
	selectSwatch( card, btn );
} );

/**
 * The add request's payload for the card's current choices: the cart proxy's body, shared by the add button
 * (`actions.addToCart`) and the express payment buttons (`expressFields`), so the two cannot drift.
 *
 * @param {Object} ctx The card's Interactivity context.
 * @return {{id:number, body:Object}|null} Null when there is nothing to add.
 */
function buildAddBody( ctx ) {
	// Resolve the correct ID to send:
	//   variable product → selected variation ID
	//   simple / CPT    → parent product ID (addToCartId)
	const variationId = parseInt( ctx.selectedVariationId, 10 ) || 0;
	const parentId = parseInt( ctx.addToCartId, 10 ) || 0;
	const id = variationId > 0 ? variationId : parentId;

	if ( ! id ) {
		return null;
	}

	// Build the variation array using WC attribute taxonomies + term
	// slugs (M-C2 wire format). Only populated for variable products.
	const variation = [];
	if ( variationId > 0 && Array.isArray( ctx.axes ) && ctx.selectedAxes ) {
		for ( const axis of ctx.axes ) {
			const slug = ctx.selectedAxes[ axis.taxonomy ];
			if ( slug ) {
				variation.push( { attribute: axis.taxonomy, value: slug } );
			}
		}
	}

	const body = { id, quantity: 1 };
	if ( variation.length ) {
		body.variation = variation;
	}

	// Spec 43 FR-43-23 — sgs/buybox's guided layout resolves answer
	// groups (e.g. Topping, Dietary) that never enter variation
	// resolution; guided.js keeps their chosen labels as JSON on the
	// card root's data-extra-fields attribute (the smallest generic
	// extension point this store needs — read fresh on every add, so
	// a later re-answer is picked up with no extra wiring).
	const cardRefForFields = cardRefByCtx.get( ctx );
	const extraFieldsRaw = cardRefForFields
		? cardRefForFields.dataset.extraFields
		: '';
	if ( extraFieldsRaw ) {
		try {
			const extraFields = JSON.parse( extraFieldsRaw );
			if ( Array.isArray( extraFields ) && extraFields.length ) {
				body.fields = extraFields;
			}
		} catch {
			// Malformed JSON — proceed with no fields rather than failing the add.
		}
	}

	// Buy box note (Spec 27 FR-27-PS8): note-view.js keeps the text as one {label, value, note} row, which rides in `fields`
	// beside the guided answers; the server cleans and caps it (sgs_flow_fields_sanitise).
	const extraNoteRaw = cardRefForFields
		? cardRefForFields.dataset.extraNote
		: '';
	if ( extraNoteRaw ) {
		try {
			const noteRow = JSON.parse( extraNoteRaw );
			if (
				noteRow &&
				'string' === typeof noteRow.value &&
				'' !== noteRow.value
			) {
				body.fields = [ ...( body.fields || [] ), noteRow ];
			}
		} catch {
			// Malformed JSON: add without the note.
		}
	}

	// Buy box "Pick a set": configurator-view.js keeps the picks as JSON on the card root; the server checks
	// every slug and builds the cart row (Configurator_Picks), so only slugs and counts travel.
	const extraPicksRaw = cardRefForFields
		? cardRefForFields.dataset.extraPicks
		: '';
	if ( extraPicksRaw ) {
		try {
			const extraPicks = JSON.parse( extraPicksRaw );
			if ( extraPicks && 'object' === typeof extraPicks ) {
				body.picks = extraPicks;
			}
		} catch {
			// Malformed JSON: add without picks; the server refuses a product that needs them.
		}
	}
	return { id, body };
}

/* ------------------------------------------------------------------------------------------------------------------
 * Express payment buttons (Apple Pay, Google Pay)
 *
 * Payment Plugins for Stripe prints its wallet buttons under the buy box (`.sgs-buybox__express`, printed by
 * extras.php::sgs_buybox_after_cart_form_action) and adds the product on a tap through its own route, from its own idea
 * of the product (`wcStripe.product`) plus the fields its filters return. The buy box keeps the choices in this store,
 * so `applyExpress` keeps that idea in step and makes the buttons inert whenever "Add to basket" would not be allowed.
 * Everything is feature-detected: without the plugin nothing here runs.
 *
 *   wcStripe.actions.doAction( 'single_product_variation_changed', variationId, { attributes, prices, is_in_stock } )
 *       the variation, its attributes and its price, so the wallet sheet's amount follows the pack size.
 *   wcStripe.actions.addFilter( 'add_to_cart_data' )          adds `sgs_picks` and `sgs_pick_counts` to the one-tap add.
 *   wcStripe.actions.addFilter( 'cart_calculation_data' )     adds the same to the amount calculation, which adds the line
 *                                                             to a throw-away basket and so needs the picks to be accepted.
 *   wcStripe.actions.addFilter( 'cart_calculation_enabled' )  holds the calculation back while the choices are incomplete.
 *   wcStripe.cart.cartCalculation()                           re-runs the calculation when the choices become complete.
 * ---------------------------------------------------------------------------------------------------------------- */

const EXPRESS_BOX = '.sgs-buybox__express';
const EXPRESS_NOTE = '.sgs-buybox__express-note';
/** The card whose choices the payment plugin's filters read: a product page has one buy box. */
let expressActive = null;
let expressFiltersAdded = false;
let expressProductSignature = '';
let expressCalculationSignature = '';

/** The payment plugin's globals, or null while it is absent or not yet loaded. */
function expressPlugin() {
	const wc = window.wcStripe;
	return wc &&
		wc.actions &&
		wc.product &&
		wc.cart &&
		'function' === typeof wc.actions.addFilter
		? wc
		: null;
}

/**
 * The picks in the form the payment plugin's request carries them, `sgs_picks[group][]` slugs and
 * `sgs_pick_counts[group][slug]`, which the server reads like the no-JS form (Configurator_Picks::picks_from_post).
 * Built from the add request's own body, so the counts of an unequal split travel too.
 *
 * @param {Object} ctx The card's Interactivity context.
 * @return {Object} The extra request fields (empty without picks).
 */
function expressFields( ctx ) {
	const built = buildAddBody( ctx );
	// The buy box note travels as plain request fields; the server reads them like the no-JS form (sgs_buybox_note_row_from_post).
	const noteRow =
		built && Array.isArray( built.body.fields )
			? built.body.fields.find( ( row ) => row && row.note )
			: null;
	const noteFields = noteRow
		? { sgs_note: noteRow.value, sgs_note_label: noteRow.label }
		: {};
	const picks = built && built.body.picks;
	if ( ! picks ) {
		return noteFields;
	}
	const slugs = {};
	const counts = {};
	for ( const [ group, rows ] of Object.entries( picks ) ) {
		if ( Array.isArray( rows ) ) {
			slugs[ group ] = rows.map( ( row ) => row.slug );
			counts[ group ] = Object.fromEntries(
				rows.map( ( row ) => [ row.slug, row.count ] )
			);
		}
	}
	return { sgs_picks: slugs, sgs_pick_counts: counts, ...noteFields };
}

/** True when the buy box's own "Add to basket" would go ahead: in stock, nothing pending, a variation chosen (a product with options), picks complete, a compulsory note written. A simple product has no axes and adds itself. */
function expressUsable( ctx, ref ) {
	if ( ctx.pending || ! ctx.inStock || ! buildAddBody( ctx ) ) {
		return false;
	}
	if (
		Array.isArray( ctx.axes ) &&
		ctx.axes.length &&
		! ( parseInt( ctx.selectedVariationId, 10 ) > 0 )
	) {
		return false;
	}
	return (
		'0' !== ref.dataset.sgsPicksReady && '0' !== ref.dataset.sgsNoteReady
	);
}

function expressAddFilters( wc ) {
	if ( expressFiltersAdded ) {
		return;
	}
	expressFiltersAdded = true;
	const withPicks = ( data ) =>
		expressActive
			? { ...data, ...expressFields( expressActive.ctx ) }
			: data;
	wc.actions.addFilter( 'add_to_cart_data', withPicks );
	wc.actions.addFilter( 'cart_calculation_data', withPicks );
	wc.actions.addFilter(
		'cart_calculation_enabled',
		( enabled ) =>
			!! enabled &&
			!! expressActive &&
			expressUsable( expressActive.ctx, expressActive.ref ),
		20
	);
}

/** Tell the payment plugin which variation, attributes and price the buy box shows (once per change). */
function expressSyncProduct( wc, ctx ) {
	const combo = ctx.combos && ctx.combos[ ctx.selectedKey ];
	const variationId = parseInt( ctx.selectedVariationId, 10 ) || 0;
	if ( ! combo || ! variationId ) {
		return;
	}
	const attributes = {};
	for ( const axis of ctx.axes || [] ) {
		if ( ctx.selectedAxes && ctx.selectedAxes[ axis.taxonomy ] ) {
			attributes[ 'attribute_' + axis.taxonomy ] =
				ctx.selectedAxes[ axis.taxonomy ];
		}
	}
	const signature = [
		variationId,
		combo.priceMinor,
		!! combo.inStock,
		JSON.stringify( attributes ),
	].join( '|' );
	if ( signature === expressProductSignature ) {
		return;
	}
	expressProductSignature = signature;
	wc.actions.doAction( 'single_product_variation_changed', variationId, {
		attributes,
		prices: {
			price: String( combo.priceMinor ),
			currency_minor_unit: ctx.decimals ?? 2,
		},
		is_in_stock: !! combo.inStock,
	} );
}

/**
 * Bring the payment plugin and the buttons in step with the buy box. Called from the store's watch (the variation, stock
 * and pending flags) and from `sgs:picks-changed` (the picks).
 *
 * @param {Object}      ctx The card's Interactivity context.
 * @param {HTMLElement} ref The card root.
 */
function applyExpress( ctx, ref ) {
	const box = ref.querySelector( EXPRESS_BOX );
	if ( ! box ) {
		return;
	}
	const usable = expressUsable( ctx, ref );
	const wasInert = box.hasAttribute( 'inert' );
	box.hidden = ! ctx.inStock;
	box.toggleAttribute( 'inert', ! usable );
	box.dataset.state = usable ? 'ready' : 'unavailable';
	// An inert wrapper is invisible to assistive technology, so the reason sits beside it in a visually hidden note, shown
	// only while the buttons are unavailable and the product is in stock (out of stock hides the wrapper itself).
	const note = ref.querySelector( EXPRESS_NOTE );
	if ( note ) {
		note.hidden = usable || ! ctx.inStock;
	}
	// Going inert drops focus to the page body; the buy box's own Add button is where the shopper carries on.
	if ( ! usable && ! wasInert && box.contains( document.activeElement ) ) {
		const add = ref.querySelector( '.buybox__add-to-cart' );
		if ( add ) {
			add.focus();
		}
	}
	const wc = expressPlugin();
	if ( ! wc ) {
		return;
	}
	expressActive = { ctx, ref };
	expressAddFilters( wc );
	expressSyncProduct( wc, ctx );
	if ( ! usable ) {
		return;
	}
	// The amount comes from the server's calculation of this exact line. The plugin runs it on a variation change, which
	// can land while the picks are still incomplete (held back); run it again once they are complete and whenever they change.
	const signature = [
		ctx.selectedVariationId,
		JSON.stringify( expressFields( ctx ) ),
	].join( '|' );
	if ( signature !== expressCalculationSignature ) {
		expressCalculationSignature = signature;
		if (
			wc.actions.applyFilters(
				'cart_calculation_enabled',
				false,
				wc.product,
				wc.cart
			)
		) {
			wc.cart.cartCalculation();
		}
	}
}

store( 'sgs/product-card', {
	callbacks: {
		/**
		 * Bridge the option-picker's `sgs:option-selected` custom event to the
		 * store. Runs once per card via data-wp-init. Captures the live context
		 * proxy and the card element, then listens for the bubbling pill event
		 * (the colon in the event name prevents a data-wp-on directive binding).
		 *
		 * Also stores the card ref in the module WeakMap (keyed by ctx) so
		 * addToCart can retrieve it for the post-409 availability re-sync, and
		 * runs an initial availability pass (isInit=true, no announcement).
		 */
		initPillBridge() {
			const { ref } = getElement();
			if ( ! ref || ref.dataset.sgsPillBridge === '1' ) {
				return;
			}
			ref.dataset.sgsPillBridge = '1';

			const ctx = getContext();

			// Store the ref so the 409 re-sync path in addToCart can retrieve it,
			// and the reverse so the colour-swatch listener can go DOM → ctx.
			cardRefByCtx.set( ctx, ref );
			ctxByCardRef.set( ref, ctx );

			// Initial availability pass — no announcement on first paint.
			applyAvailability( ref, ctx, true );

			// FR-43-20: announce this card's initial product/variation/price once
			// on load, so a sgs/choice-flow price panel elsewhere on the page has
			// a value before the shopper ever touches a pill.
			dispatchVariationChange( ctx );

			ref.addEventListener( 'sgs:option-selected', ( event ) => {
				applyPillSelection( ctx, event.detail );
				// Re-compute and announce availability after each selection.
				applyAvailability( ref, ctx, false );
			} );

			// A4: delegated thumbnail click handler. Delegation (one listener on
			// the card) handles BOTH the SSR-rendered thumbnails and the ones
			// rebuilt imperatively on a pill swap — the Interactivity API does not
			// bind data-wp-on directives on imperatively-injected nodes, so a
			// directive on each thumb would not fire after a rebuild.
			ref.addEventListener( 'click', ( event ) => {
				const btn = event.target.closest( '.product-card__thumb' );
				if ( ! btn || ! ref.contains( btn ) ) {
					return;
				}
				const idx = parseInt( btn.dataset.index, 10 );
				if ( ! isNaN( idx ) ) {
					selectThumbByIndex( ctx, ref, idx );
				}
			} );
		},

		/**
		 * Express payment buttons: wired by the `data-wp-watch` / `data-wp-init` marker that extras.php prints beside
		 * `.sgs-buybox__express`. The watch re-runs when the variation, stock or pending flag changes.
		 */
		syncExpress() {
			const ctx = getContext();
			const ref = cardRefByCtx.get( ctx );
			if ( ref ) {
				applyExpress( ctx, ref );
			}
		},

		/**
		 * Express payment buttons: re-checks on every picks change, and waits (up to ten seconds) for the payment plugin's
		 * scripts, which load after this module on some pages.
		 */
		initExpress() {
			const ctx = getContext();
			const { ref: marker } = getElement();
			const ref =
				marker &&
				marker.closest( '[data-wp-interactive="sgs/product-card"]' );
			if ( ! ref || '1' === ref.dataset.sgsExpress ) {
				return;
			}
			ref.dataset.sgsExpress = '1';
			cardRefByCtx.set( ctx, ref );
			ref.addEventListener( 'sgs:picks-changed', () =>
				applyExpress( ctx, ref )
			);
			let tries = 0;
			const wait = () => {
				if ( expressPlugin() ) {
					applyExpress( ctx, ref );
				} else if ( ++tries < 40 ) {
					window.setTimeout( wait, 250 );
				}
			};
			wait();
			// With the buy box's `expressLoad` set to `interaction` the payment plugin's scripts arrive after the first
			// scroll, press, key or touch, usually after the ten seconds above: the loader announces when it is done.
			window.addEventListener(
				'sgs:express-loaded',
				() => applyExpress( ctx, ref ),
				{ once: true }
			);
		},
	},
	actions: {
		/**
		 * Add the selected product variation (or simple product) to the cart via
		 * the SGS secure proxy POST /sgs/v1/cart/add-item. Never posts to the WC
		 * Store API directly — all price/stock/IDOR validation is server-side.
		 *
		 * Wire format (M-C2, verified live on WC 10.8.1):
		 *   POST /sgs/v1/cart/add-item
		 *   Header: X-WP-Nonce: <wp_rest nonce seeded into ctx.restNonce, set by fetchWithNonce>
		 *   Body:   { id: <variationId|productId>, quantity: 1,
		 *             variation: [{ attribute: "pa_size", value: "12-pack" }, …] }
		 *   `attribute` = the WC attribute taxonomy (axis.taxonomy), never the
		 *                 display label; `value` = term slug.
		 *   `id`        = selected variation ID for variable products; parent
		 *                 product ID for simple / CPT products.
		 *   No price is ever sent — the proxy is the sole authority.
		 *
		 * A3 + U9: the control is a real <button type="submit"> inside a
		 * <form action=permalink> (native button = Space+Enter; WCAG 2.1.1).
		 * With no JS the form submits to the product page (graceful fallback).
		 * This action is bound to the form's submit event; it calls
		 * event.preventDefault() to stop that navigation and handles the cart
		 * add via the secure proxy instead.
		 *
		 * A4: Guarded by context.pending to prevent spam clicks. Sets pending=true
		 * before any async work and clears it in the finally clause regardless of
		 * outcome. The <a> is disabled + aria-busy while pending via data-wp-bind.
		 *
		 * Generator action: the Interactivity API awaits yielded promises.
		 *
		 * @param {Event} event The submit event from the <form> element.
		 */
		*addToCart( event ) {
			// A3/U9: prevent the no-JS form submission (page navigation) when JS
			// is active so the add is handled by the secure proxy instead.
			if ( event && typeof event.preventDefault === 'function' ) {
				event.preventDefault();
			}

			const ctx = getContext();

			const built = buildAddBody( ctx );
			if ( ! built ) {
				return;
			}
			const body = built.body;

			// A4: spam guard — bail immediately if a request is already in flight.
			if ( ctx.pending ) {
				return;
			}

			ctx.pending = true;

			try {
				const response = yield fetchWithNonce(
					getStoreApiBase() + '/sgs/v1/cart/add-item',
					{
						method: 'POST',
						credentials: 'same-origin',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify( body ),
					},
					ctx.restNonce
				);

				if ( ! response.ok ) {
					let msg =
						'Sorry, this item could not be added to your basket.';
					try {
						const j = yield response.json();
						if ( j && j.message ) {
							msg = j.message;
						}
					} catch {
						// Ignore parse errors — use the default message above.
					}
					// The toast fires ONCE, at the end of this branch: a 409
					// that re-syncs successfully REPLACES msg below, and
					// announcing the generic server message first would make
					// one failed add speak twice.

					// 409 = out of stock (post-load race). Re-fetch the availability
					// manifest and re-grey the options. The WeakMap keyed by ctx gives
					// us the card element without a DOM query dependency.
					if ( response.status === 409 && ctx.productId ) {
						try {
							const avRes = yield fetchWithNonce(
								getStoreApiBase() +
									'/sgs/v1/cart/availability/' +
									encodeURIComponent( ctx.productId ),
								{
									method: 'GET',
									credentials: 'same-origin',
								},
								ctx.restNonce
							);
							if ( avRes.ok ) {
								const avData = yield avRes.json();
								if ( avData && avData.combos ) {
									// Merge the fresh inStock flags into the existing
									// full combos — the availability endpoint returns
									// inStock ONLY (no prices), so a wholesale replace
									// would strip priceMinor/etc and break later swaps.
									// Iterate ctx.combos (not the response): a combo
									// ABSENT from the fresh response no longer exists/
									// sells → mark it OOS so it greys + cannot be
									// re-selected (avoids an infinite-409 loop on a
									// hard-removed variation).
									for ( const key in ctx.combos ) {
										ctx.combos[ key ].inStock =
											key in avData.combos
												? !! avData.combos[ key ]
														.inStock
												: false;
									}
									const cardRef = cardRefByCtx.get( ctx );
									if ( cardRef ) {
										applyAvailability(
											cardRef,
											ctx,
											false
										);
									}
									// Refresh the SELECTED combo's stock slot (top-level
									// writes the proxy observes) so it stays consistent
									// with the freshly-greyed pills.
									const currentCombo =
										ctx.combos[ ctx.selectedKey ];
									if (
										currentCombo &&
										! currentCombo.inStock
									) {
										ctx.inStock = false;
										ctx.stockText = 'Out of stock';
										if ( ctx.instalmentsCount ) {
											ctx.instalmentsHidden = true;
										}
										// The sold-out fact replaces the
										// generic server message, and only
										// when the refreshed availability
										// shows the SELECTED combination out
										// of stock: a 409 for another reason
										// (a pick group short of its minimum)
										// keeps the server's own words.
										// Deliberately NOT ctx.availabilityNote:
										// that live region's canonical purpose
										// is an option SELECTION change, and
										// writing it here would make one failed
										// add speak twice.
										msg = 'That combination just sold out.';
									}
								}
							}
						} catch {
							// Availability refresh is best-effort; do not surface
							// the refresh failure on top of the cart error.
						}
					}

					toastActions.showError( msg );
					return;
				}

				toastActions.showAdded( false );

				// Notify the sgs/cart badge to re-fetch the authoritative count.
				// WC fires this itself when its own blocks are present; we dispatch
				// it unconditionally so the badge updates even on a WC-block-free page.
				document.dispatchEvent(
					new CustomEvent( 'wc-blocks_added_to_cart' )
				);

				// FP-H buy-now: redirect to checkout immediately after a successful
				// add. context.ctaBehaviour is seeded server-side from the block attr;
				// context.checkoutUrl is the esc_url'd wc_get_checkout_url() value.
				// The form carries data-buy-now="1" as a belt-and-braces DOM signal,
				// but we read from context to stay consistent with the seeded state.
				if ( ctx.ctaBehaviour === 'buy-now' && ctx.checkoutUrl ) {
					window.location.href = ctx.checkoutUrl;
				}
			} catch {
				toastActions.showError(
					'Sorry, something went wrong adding this item.'
				);
			} finally {
				// A4: always clear pending so the button re-enables after the request.
				ctx.pending = false;
			}
		},

		/**
		 * Prefetch all gallery images for every combo on first card interaction (A4).
		 *
		 * Fires on pointerenter and focusin (bound via data-wp-on--pointerenter and
		 * data-wp-on--focusin on the card wrapper). Runs ONCE per card element,
		 * guarded by the module-level prefetchedCards WeakSet so subsequent events
		 * are instant no-ops. Creates an Image() object per URL — the browser
		 * fetches and caches each one; subsequent swaps are served from cache.
		 *
		 * Only prefetches gallery images. Never runs on the change/submit path so
		 * it cannot interfere with the add-to-cart flow.
		 */
		prefetchGallery() {
			const { ref } = getElement();
			if ( ! ref || prefetchedCards.has( ref ) ) {
				return;
			}
			prefetchedCards.add( ref );

			const ctx = getContext();
			if ( ! ctx.combos ) {
				return;
			}

			for ( const key in ctx.combos ) {
				const gallery = ctx.combos[ key ].gallery;
				if ( ! Array.isArray( gallery ) ) {
					continue;
				}
				for ( const item of gallery ) {
					if ( item && item.url ) {
						new window.Image().src = item.url;
					}
				}
			}
		},
	},
} );
