/**
 * @jest-environment jsdom
 *
 * The checkout gift step (Spec 27 FR-30-21): the gift-only line takes a tick when `giftOnlyTick` is on, and
 * `giftAddressTitle` renames the delivery step's heading while the order is a gift, giving WooCommerce's words back after.
 */
'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock( '../../src/commerce-blocks/api', () => ( { CART_STORE: 'wc/store/cart', refreshCart: jest.fn(), saveGift: jest.fn( () => Promise.resolve( {} ) ) } ) );
const GiftOrder = require( '../../src/commerce-blocks/gift/component' ).default;

const BASE = { stepTitle: 'Who is it for?', optionMeLabel: 'For me', optionGiftLabel: 'A gift', recipientLabel: 'Name', messageLabel: 'Note', giftOnlyLine: 'No prices on the slip', characterCountText: '' };

const step = ( block, title, heading = true ) =>
	`<fieldset class="${ block } wc-block-components-checkout-step"><legend class="screen-reader-text">${ title }</legend>` +
	( heading ? `<h2 class="wc-block-components-checkout-step__title">${ title }</h2>` : '' ) + '</fieldset>';
const ADDRESS = 'wp-block-woocommerce-checkout-shipping-address-block';
const METHODS = 'wp-block-woocommerce-checkout-shipping-methods-block';

// The front-end component inside a checkout with the given steps after it.
function checkout( config, steps = step( ADDRESS, '3 · Delivery' ) ) {
	document.body.innerHTML = `<div class="wp-block-woocommerce-checkout"><div id="gift"></div>${ steps }</div>`;
	const root = createRoot( document.getElementById( 'gift' ) );
	act( () => root.render( React.createElement( GiftOrder, { config: JSON.stringify( { ...BASE, ...config } ), forcePlacement: 'checkout' } ) ) );
	const pick = async ( index ) => {
		await act( async () => document.querySelectorAll( '.sgs-gift-order__radio' )[ index ].click() );
	};
	return { pick, done: () => act( () => root.unmount() ) };
}
const words = () => [ ...document.querySelectorAll( '.wc-block-components-checkout-step:not(.sgs-gift-order) > legend, .wc-block-components-checkout-step:not(.sgs-gift-order) > h2' ) ].map( ( n ) => n.textContent );

describe( 'gift step address title', () => {
	const title = { giftAddressTitle: '3 · Her address & delivery' };

	test( 'MUST FAIL without giftAddressTitle: the heading and its screen reader legend change for a gift and come back', async () => {
		const { pick, done } = checkout( title );
		expect( words() ).toEqual( [ '3 · Delivery', '3 · Delivery' ] );
		await pick( 1 );
		expect( words() ).toEqual( [ '3 · Her address & delivery', '3 · Her address & delivery' ] );
		await pick( 0 );
		expect( words() ).toEqual( [ '3 · Delivery', '3 · Delivery' ] );
		done();
	} );

	test( 'a step drawn again by WooCommerce takes the gift words too', async () => {
		const { pick, done } = checkout( title );
		await pick( 1 );
		await act( async () => {
			document.querySelector( '.' + ADDRESS ).outerHTML = step( ADDRESS, '3 · Delivery' );
		} );
		expect( words() ).toEqual( [ '3 · Her address & delivery', '3 · Her address & delivery' ] );
		done();
	} );

	test( 'the first step with a heading takes it: delivery options drawn before an address with none', async () => {
		const { pick, done } = checkout( title, step( METHODS, '3 · Delivery' ) + step( ADDRESS, 'Address', false ) );
		await pick( 1 );
		expect( words() ).toEqual( [ '3 · Her address & delivery', '3 · Her address & delivery', 'Address' ] );
		done();
	} );

	test( 'unset: a gift leaves every heading alone', async () => {
		const { pick, done } = checkout( {} );
		await pick( 1 );
		expect( words() ).toEqual( [ '3 · Delivery', '3 · Delivery' ] );
		done();
	} );
} );

describe( 'gift-only line', () => {
	test( 'MUST FAIL without giftOnlyTick: a tick hidden from screen readers leads the line', async () => {
		const { pick, done } = checkout( { giftOnlyTick: true } );
		await pick( 1 );
		const line = document.querySelector( '.sgs-gift-order__gift-only' );
		expect( line.classList ).toContain( 'sgs-gift-order__gift-only--tick' );
		expect( line.querySelector( '.sgs-gift-order__tick' ).getAttribute( 'aria-hidden' ) ).toBe( 'true' );
		expect( line.textContent ).toContain( 'No prices on the slip' );
		done();
	} );

	test( 'unset: the line is the words alone', async () => {
		const { pick, done } = checkout( {} );
		await pick( 1 );
		const line = document.querySelector( '.sgs-gift-order__gift-only' );
		expect( line.className ).toBe( 'sgs-gift-order__gift-only' );
		expect( line.innerHTML ).toBe( 'No prices on the slip' );
		done();
	} );
} );
