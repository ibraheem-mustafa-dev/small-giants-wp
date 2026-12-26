/**
 * Checkout delivery cards (assets/js/checkout-delivery-cards.js): WooCommerce's Ship / Collect toggle gains a price and a
 * description on each card, folds the rate step it duplicates and shows the one pickup address.
 * Negative control: 'folds the pickup step' fails if the single-location test is removed from the script.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const CSS = fs.readFileSync( path.join( __dirname, '../../../../theme/sgs-theme/assets/css/woocommerce.css' ), 'utf8' );

function rate( id, method, price, extra = {} ) {
	return {
		rate_id: id, method_id: method, name: id, description: '', price, selected: false,
		currency_minor_unit: 2, currency_prefix: '£', currency_suffix: '', currency_decimal_separator: '.', currency_thousand_separator: ',',
		meta_data: [], ...extra,
	};
}

function mount( { rates, selected = 0 } ) {
	const listeners = [];
	window.wp = {
		i18n: { __: ( s ) => s },
		data: {
			subscribe: ( cb ) => { listeners.push( cb ); return () => {}; },
			select: () => ( { getCartData: () => ( { shippingRates: [ { shipping_rates: rates } ] } ) } ),
		},
	};
	document.body.innerHTML = '<div class="wp-block-woocommerce-checkout">'
		+ '<fieldset class="wp-block-woocommerce-checkout-shipping-method-block"><div class="wc-block-checkout__shipping-method-container">'
		+ '<div role="radio" aria-checked="' + ( 0 === selected ) + '" class="wc-block-checkout__shipping-method-option"><span class="wc-block-checkout__shipping-method-option-title-wrapper"><span class="wc-block-checkout__shipping-method-option-title">Ship</span></span></div>'
		+ '<div role="radio" aria-checked="' + ( 1 === selected ) + '" class="wc-block-checkout__shipping-method-option"><span class="wc-block-checkout__shipping-method-option-title-wrapper"><span class="wc-block-checkout__shipping-method-option-title">Collect</span></span></div>'
		+ '</div></fieldset>'
		+ '<fieldset class="wp-block-woocommerce-checkout-shipping-methods-block"></fieldset>'
		+ '<fieldset class="wp-block-woocommerce-checkout-pickup-options-block"></fieldset>'
		+ '<div class="wp-block-woocommerce-checkout-order-summary-block"><div class="wc-block-components-totals-shipping"><span class="wc-block-components-totals-item__label">Post it to me</span></div></div></div>';
	jest.isolateModules( () => require( '../../assets/js/checkout-delivery-cards.js' ) );
	return { notify: () => listeners.slice().forEach( ( l ) => l() ) };
}
const q = ( s ) => document.querySelector( s );
const opts = () => document.querySelectorAll( '.wc-block-checkout__shipping-method-option' );

const SHIP = rate( 'free_shipping:5', 'free_shipping', '0', { description: 'Royal Mail Tracked 48. Free over £75.' } );
const PICK = rate( 'pickup_location:0', 'pickup_location', '0', { meta_data: [
	{ key: 'pickup_details', value: "I'll fit and adjust them to you in person." },
	{ key: 'pickup_address', value: '644 Washwood Heath Rd, Birmingham, B8 2HQ' },
] } );

describe( 'checkout delivery cards', () => {
	beforeEach( () => { delete window.sgsDeliveryCards; } );

	it( 'adds Free and the description to each card', () => {
		mount( { rates: [ SHIP, PICK ] } );
		const [ ship, collect ] = opts();
		expect( ship.querySelector( '.sgs-delivery-card__price' ).textContent ).toBe( 'Free' );
		expect( ship.querySelector( '.sgs-delivery-card__description' ).textContent ).toBe( 'Royal Mail Tracked 48. Free over £75.' );
		expect( collect.querySelector( '.sgs-delivery-card__price' ).textContent ).toBe( 'Free' );
		expect( collect.querySelector( '.sgs-delivery-card__description' ).textContent ).toBe( "I'll fit and adjust them to you in person." );
	} );

	const RATE_LIST = ( rates ) => rates.map( ( r ) => '<label class="wc-block-components-radio-control__option"><input type="radio" value="' + r.rate_id + '"><div class="wc-block-components-radio-control__option-layout"><div class="wc-block-components-radio-control__label-group">' + r.name + '</div></div></label>' ).join( '' );
	const TWO = [ rate( 'flat_rate:1', 'flat_rate', '395', { description: 'Arrives in <b>two</b> days' } ), rate( 'flat_rate:2', 'flat_rate', '545', { description: 'Arrives the next day' } ) ];
	const own = () => [ ...document.querySelectorAll( '.sgs-option-description' ) ].map( ( n ) => n.textContent );
	function rateList( config ) {
		window.sgsDeliveryCards = config;
		const { notify } = mount( { rates: TWO } );
		q( '.wp-block-woocommerce-checkout-shipping-methods-block' ).innerHTML = '<div class="wc-block-components-shipping-rates-control">' + RATE_LIST( TWO ) + '</div>';
		notify();
		return notify;
	}

	it( 'puts each rate description under its option while WooCommerce draws none there', () => {
		const notify = rateList( { everyDescription: true } );
		expect( own() ).toEqual( [ 'Arrives in two days', 'Arrives the next day' ] );
		// WooCommerce draws its own under the option that becomes chosen: the added copy goes.
		const chosen = document.querySelectorAll( '.wc-block-components-radio-control__option-layout' )[ 0 ];
		chosen.insertAdjacentHTML( 'beforeend', '<div class="wc-block-components-radio-control__description-group">Arrives in two days</div>' );
		notify();
		expect( own() ).toEqual( [ 'Arrives the next day' ] );
		expect( chosen.querySelectorAll( '.wc-block-components-radio-control__description-group' ).length ).toBe( 1 );
	} );

	it( 'leaves the options as WooCommerce draws them without the setting', () => {
		rateList( {} );
		expect( own() ).toEqual( [] );
	} );

	it( 'marks a free price, and only a free one, for the Free price colour', () => {
		mount( { rates: [ rate( 'flat_rate:1', 'flat_rate', '495' ), PICK ] } );
		const [ ship, collect ] = opts();
		expect( ship.querySelector( '.sgs-delivery-card__price' ).classList.contains( 'sgs-delivery-card__price--free' ) ).toBe( false );
		expect( collect.querySelector( '.sgs-delivery-card__price' ).classList.contains( 'sgs-delivery-card__price--free' ) ).toBe( true );
	} );

	it( 'prints a priced rate with its currency and decimals', () => {
		mount( { rates: [ rate( 'flat_rate:4', 'flat_rate', '495' ), PICK ] } );
		expect( opts()[ 0 ].querySelector( '.sgs-delivery-card__price' ).textContent ).toBe( '£4.95' );
	} );

	it( 'folds the rate step on Ship with one rate, and the pickup step on Collect with one location', () => {
		mount( { rates: [ SHIP, PICK ], selected: 0 } );
		expect( q( '.wp-block-woocommerce-checkout-shipping-methods-block' ).classList.contains( 'sgs-delivery-step--folded' ) ).toBe( true );
		expect( q( '.wp-block-woocommerce-checkout-pickup-options-block' ).classList.contains( 'sgs-delivery-step--folded' ) ).toBe( false );
		mount( { rates: [ SHIP, PICK ], selected: 1 } );
		expect( q( '.wp-block-woocommerce-checkout-pickup-options-block' ).classList.contains( 'sgs-delivery-step--folded' ) ).toBe( true );
	} );

	it( 'keeps the pickup step when there are two locations', () => {
		mount( { rates: [ SHIP, PICK, { ...PICK, rate_id: 'pickup_location:1' } ], selected: 1 } );
		expect( q( '.wp-block-woocommerce-checkout-pickup-options-block' ).classList.contains( 'sgs-delivery-step--folded' ) ).toBe( false );
	} );

	it( 'shows the one pickup address under the cards while Collect is chosen', () => {
		window.sgsDeliveryCards = { collectFrom: 'Collect from %s' };
		mount( { rates: [ SHIP, PICK ], selected: 1 } );
		expect( q( '.sgs-delivery-address' ).textContent ).toBe( 'Collect from 644 Washwood Heath Rd, Birmingham, B8 2HQ' );
		mount( { rates: [ SHIP, PICK ], selected: 0 } );
		expect( q( '.sgs-delivery-address' ) ).toBeNull();
	} );

	it( 'renames the summary delivery line per chosen option, and leaves it alone when unset', () => {
		const label = () => q( '.wc-block-components-totals-item__label' ).textContent;
		window.sgsDeliveryCards = { deliveryLabel: 'Delivery', collectionLabel: 'Collection' };
		mount( { rates: [ SHIP, PICK ], selected: 0 } );
		expect( label() ).toBe( 'Delivery' );
		mount( { rates: [ SHIP, PICK ], selected: 1 } );
		expect( label() ).toBe( 'Collection' );
		window.sgsDeliveryCards = {};
		mount( { rates: [ SHIP, PICK ], selected: 0 } );
		expect( label() ).toBe( 'Post it to me' );
	} );

	it( 'does nothing without the toggle', () => {
		mount( { rates: [ SHIP ] } );
		document.body.innerHTML = '<div class="wp-block-woocommerce-checkout"></div>';
		expect( () => jest.isolateModules( () => require( '../../assets/js/checkout-delivery-cards.js' ) ) ).not.toThrow();
		expect( q( '.sgs-delivery-card__price' ) ).toBeNull();
	} );

	it( 'the theme hides a folded step', () => {
		expect( CSS ).toMatch( /\.sgs-delivery-step--folded\s*\{[^}]*display:\s*none/ );
	} );
} );
