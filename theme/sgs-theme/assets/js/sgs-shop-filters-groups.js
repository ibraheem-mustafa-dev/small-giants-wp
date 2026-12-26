/**
 * SGS Shop Filter Drawer — per-group looks, switched on by classes on a group's
 * heading block (its Additional CSS class):
 *   sgs-filter-count     the number of options beside the heading ("Brand 40")
 *   sgs-filter-segmented  one choice at a time as a segmented row, "All" first
 *                 (an attribute group: a segment presses WooCommerce's own chips,
 *                 so the choice applies in place like every other filter)
 * The price group also shows the highest price chosen beside its heading when the
 * price slider block words it (SETTINGS.priceHeadingValue).
 * Swatches (sgs-filter-swatches) are CSS only (woocommerce.css, inc/shop-toolbar-settings.php).
 *
 * Runs once sgs-shop-filters.js has turned the aside into its dialog and the
 * headings into <details> groups, and again on `sgs-shop-filters:rebuilt` (a
 * filter choice re-renders WooCommerce's region and the groups are rebuilt);
 * a site with none of the classes is unchanged.
 *
 * @package SGS\Theme
 */

( function () {
	'use strict';

	const SETTINGS = window.sgsShopFilters || {};
	const ITEM = '.wc-block-product-filter-chips__item, .wc-block-product-filter-checkbox-list__item';
	// Marks every node built here, so a group dissolved after WooCommerce re-renders
	// drops it rather than keeping it beside its rebuilt copy (sgs-shop-filters-accordion.js).
	const GENERATED = 'data-sgs-generated';

	function groupOf( heading ) {
		return heading.closest( '.sgs-shop-filters__group' );
	}

	function addCount( heading ) {
		const group = groupOf( heading );
		const summary = group && group.querySelector( '.sgs-shop-filters__group-summary' );
		if ( ! summary || summary.querySelector( '.sgs-shop-filters__group-count' ) ) {
			return;
		}
		const count = document.createElement( 'span' );
		count.className = 'sgs-shop-filters__group-count';
		count.setAttribute( GENERATED, '' );
		count.textContent = String( group.querySelectorAll( ITEM ).length );
		summary.appendChild( count );
	}

	// The highest price chosen, beside the price group's heading, in the price slider block's own words (`%s` is the price).
	function addPriceValue( dialog ) {
		const words = SETTINGS.priceHeadingValue || '';
		const slider = dialog.querySelector( '.wc-block-product-filter-price-slider' );
		const group = slider && slider.closest( '.sgs-shop-filters__group' );
		const summary = group && group.querySelector( '.sgs-shop-filters__group-summary' );
		if ( ! words || ! summary || summary.querySelector( '.sgs-shop-filters__group-count' ) ) {
			return;
		}
		const value = document.createElement( 'span' );
		value.className = 'sgs-shop-filters__group-count';
		value.setAttribute( GENERATED, '' );
		function write() {
			const high = slider.querySelector( '.wc-block-product-filter-price-slider__right' );
			const input = high && high.querySelector( 'input' );
			const price = input ? input.value : high && high.textContent.trim();
			value.textContent = price ? words.replace( '%s', price ) : '';
		}
		summary.appendChild( value );
		write();
		new MutationObserver( write ).observe( slider, { childList: true, subtree: true, characterData: true, attributes: true } );
		slider.addEventListener( 'input', write );
	}

	function makeSegmented( heading ) {
		const group = groupOf( heading );
		const chips = group ? Array.from( group.querySelectorAll( '.wc-block-product-filter-chips__item' ) ) : [];
		const match = chips.length ? ( chips[ 0 ].id || '' ).match( /^attribute\/(.+?)-/ ) : null;
		if ( ! match || group.querySelector( '.sgs-shop-filters__segmented' ) ) {
			return;
		}
		const param = 'filter_' + match[ 1 ];
		const current = ( new URLSearchParams( window.location.search ).get( param ) || '' ).split( ',' )[ 0 ];
		const row = document.createElement( 'div' );
		row.className = 'sgs-shop-filters__segmented';
		row.setAttribute( GENERATED, '' );
		row.setAttribute( 'role', 'group' );
		row.setAttribute( 'aria-label', heading.textContent.trim() );
		// The row stands on the same ground as the chips it replaces, when their block chose one.
		const ground = group.querySelector( '[data-custom-chip-background]' );
		if ( ground ) {
			row.style.setProperty( '--sgs-segment-ground', ground.getAttribute( 'data-custom-chip-background' ) );
		}
		const options = [ { value: '', label: SETTINGS.segmentedAllLabel || 'All' } ].concat(
			chips.map( function ( chip ) {
				return { value: chip.value, label: chip.getAttribute( 'aria-label' ) || chip.textContent.trim() };
			} )
		);
		options.forEach( function ( opt ) {
			const button = document.createElement( 'button' );
			button.type = 'button';
			button.className = 'sgs-shop-filters__segment sgs-focus--inset';
			button.textContent = opt.label;
			button.setAttribute( 'aria-pressed', opt.value === current ? 'true' : 'false' );
			button.addEventListener( 'click', function () {
				// Uncheck the chosen chip, then check the new one: WooCommerce applies
				// both through its router, so the page and the drawer stay put.
				const checked = chips.filter( function ( c ) {
					return 'true' === c.getAttribute( 'aria-checked' ) && c.value !== opt.value;
				} );
				const target = chips.find( function ( c ) {
					return opt.value && c.value === opt.value && 'true' !== c.getAttribute( 'aria-checked' );
				} );
				if ( chips.every( function ( c ) {
					return c.isConnected;
				} ) ) {
					checked.concat( target ? [ target ] : [] ).forEach( function ( c ) {
						c.click();
					} );
					return;
				}
				const url = new URL( window.location.href );
				if ( opt.value ) {
					url.searchParams.set( param, opt.value );
				} else {
					url.searchParams.delete( param );
				}
				url.searchParams.delete( 'paged' );
				window.location.assign( url.toString() );
			} );
			row.appendChild( button );
		} );
		group.classList.add( 'sgs-shop-filters__group--segmented' );
		group.querySelector( '.sgs-shop-filters__group-summary' ).insertAdjacentElement( 'afterend', row );
	}

	function run( dialog ) {
		addPriceValue( dialog );
		dialog.querySelectorAll( '.sgs-shop-filters__group-heading' ).forEach( function ( heading ) {
			if ( heading.classList.contains( 'sgs-filter-count' ) ) {
				addCount( heading );
			}
			if ( heading.classList.contains( 'sgs-filter-segmented' ) ) {
				makeSegmented( heading );
			}
		} );
	}

	function ready() {
		const el = document.getElementById( 'sgs-shop-filters' );
		return el && 'DIALOG' === el.tagName ? el : null;
	}

	function init() {
		const dialog = ready();
		if ( dialog ) {
			run( dialog );
			dialog.addEventListener( 'sgs-shop-filters:rebuilt', function () {
				run( dialog );
			} );
			return;
		}
		const observer = new MutationObserver( function () {
			const found = ready();
			if ( found ) {
				observer.disconnect();
				run( found );
				found.addEventListener( 'sgs-shop-filters:rebuilt', function () {
					run( found );
				} );
			}
		} );
		observer.observe( document.body, { childList: true, subtree: true } );
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
