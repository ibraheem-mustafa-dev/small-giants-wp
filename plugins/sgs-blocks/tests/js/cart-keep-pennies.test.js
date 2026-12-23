/**
 * The bag panel keeps pennies (`data-keep-pennies`, the Cart block's panelKeepPennies) on a site that drops ".00" from
 * whole-pound prices: line totals, subtotal and the free-delivery amount. Without it they trim, as before.
 */
'use strict';

jest.mock( '../../src/blocks/cart/store-api', () => ( {
	fetchCart: jest.fn(),
	addCartItem: jest.fn(),
	addViaProxy: jest.fn(),
	updateCartItem: jest.fn(),
	removeCartItem: jest.fn(),
	formatMoney: jest.requireActual( '../../src/shared/cart-live/money' ).formatMoney,
} ) );
jest.mock( '../../src/shared/wishlist-store', () => ( { addWishlistId: jest.fn() } ) );
jest.mock( '../../src/shared/cart-live', () => ( { publishCart: jest.fn() } ) );

const api = require( '../../src/blocks/cart/store-api' );
const { initPanel } = require( '../../src/blocks/cart/panel-render' );
const { formatMoney } = require( '../../src/shared/cart-live/money' );
const PanelItemRowControls = require( '../../src/blocks/cart/PanelItemRowControls' ).default;

const totals = { currency_minor_unit: 2, currency_prefix: '£' };
const line = { key: 'k1', id: 5, name: 'Trio', quantity: 1, prices: {}, totals: { line_total: '500' }, images: [], item_data: [], permalink: '/p/', quantity_limits: { minimum: 1, maximum: 9, multiple_of: 1 } };
const cart = { items: [ line ], totals: { ...totals, total_items: '2000', total_price: '2000' }, items_count: 1 };

async function draw( keep, instalments = false ) {
	document.body.className = 'sgs-trim-zeros';
	document.body.innerHTML = `
<div data-sgs-cart-panel>
	<div data-sgs-cart-status></div>
	<div data-sgs-cart-items data-empty-message="Empty" data-shop-url="/shop"${ keep ? ' data-keep-pennies="1"' : '' }></div>
	<div data-sgs-cart-footer hidden><span data-sgs-cart-subtotal></span>${ instalments ? '<p data-sgs-cart-note data-note-template="4 x %s" data-note-count="4" hidden></p>' : '' }</div>
</div>`;
	api.fetchCart.mockResolvedValue( cart );
	await initPanel( document.querySelector( '[data-sgs-cart-panel]' ), {
		freeDelivery: { threshold: '35', message: 'Add %s more', successMessage: 'Unlocked' },
	} ).refresh();
	return document.querySelector( '[data-sgs-cart-panel]' ).textContent.replace( /\s+/g, ' ' );
}

describe( 'formatMoney keepPennies', () => {
	beforeEach( () => ( document.body.className = 'sgs-trim-zeros' ) );
	test( 'keeps the pennies of a whole amount only when asked', () => {
		expect( formatMoney( 500, totals ) ).toBe( '£5' );
		expect( formatMoney( 500, totals, true ) ).toBe( '£5.00' );
		expect( formatMoney( 5950, totals, false ) ).toBe( '£59.50' );
	} );
} );

describe( 'the bag panel', () => {
	test( 'with the switch on, the line, the subtotal, the delivery amount and the instalment keep pennies', async () => {
		const text = await draw( true, true );
		expect( text ).toContain( '£5.00' );
		expect( text ).toContain( '£20.00' );
		expect( text ).toContain( 'Add £15.00 more' );
		expect( document.querySelector( '[data-sgs-cart-note]' ).textContent ).toBe( '4 x £5.00' );
		expect( document.querySelector( '[data-sgs-cart-subtotal]' ).textContent ).toBe( '£20.00' );
	} );

	test( 'with the switch off, a whole amount trims as before', async () => {
		const text = await draw( false, true );
		expect( text ).not.toContain( '.00' );
		expect( document.querySelector( '[data-sgs-cart-subtotal]' ).textContent ).toBe( '£20' );
	} );
} );

describe( 'the editor', () => {
	test( 'has a switch for it, off unless set', () => {
		const writes = [];
		const find = ( attributes ) =>
			[ PanelItemRowControls( { attributes, setAttributes: ( a ) => writes.push( a ), hasPanel: true } ).props.children ]
				.flat( 2 )
				.find( ( c ) => c && /pennies/i.test( c.props.label ) );
		expect( find( {} ).props.checked ).toBe( false );
		find( {} ).props.onChange( true );
		expect( writes ).toEqual( [ { panelKeepPennies: true } ] );
	} );
} );
