/**
 * The basket panel draws from the basket the page already holds, then corrects it with a fresh read (cart/panel-render.js).
 * A held drawing is never left as final, the pieces under the lines stay usable through a quantity change, and a gift note
 * block among the panel's inner blocks is handed the basket's own gift value.
 */
'use strict';

jest.mock( '../../src/blocks/cart/store-api', () => ( {
	fetchCart: jest.fn(),
	addCartItem: jest.fn(),
	addViaProxy: jest.fn(),
	updateCartItem: jest.fn(),
	removeCartItem: jest.fn(),
	formatMoney: jest.fn( ( minor ) => '£' + Number( minor ) / 100 ),
} ) );
jest.mock( '../../src/shared/wishlist-store', () => ( { addWishlistId: jest.fn() } ) );
jest.mock( '../../src/shared/cart-live', () => ( { publishCart: jest.fn() } ) );

const api = require( '../../src/blocks/cart/store-api' );
const { publishCart } = require( '../../src/shared/cart-live' );
const { initPanel } = require( '../../src/blocks/cart/panel-render' );
const { GIFT_EVENT, GIFT_HEADERS } = require( '../../src/blocks/cart/panel-gift' );

const markup = ( extras = '' ) => `
<div data-sgs-cart-panel>
	<h2>Basket <span data-sgs-cart-panel-count></span></h2>
	<p data-sgs-cart-status></p>
	<div data-sgs-cart-items aria-busy="true" data-empty-message="Empty" data-qty-style="stepper"></div>
	${ extras }
	<div data-sgs-cart-footer hidden><span data-sgs-cart-subtotal></span></div>
</div>`;

const item = ( key, quantity ) => ( {
	key,
	id: 7,
	name: 'Box ' + key,
	quantity,
	permalink: 'https://example.test/p/' + key,
	images: [],
	item_data: [],
	prices: { price: '500', currency_minor_unit: 2 },
	totals: { line_total: String( 500 * quantity ), line_total_tax: '0', currency_minor_unit: 2 },
} );
const basket = ( ...items ) => ( {
	items,
	items_count: items.reduce( ( n, i ) => n + i.quantity, 0 ),
	totals: { total_items: String( 500 * items.length ), currency_minor_unit: 2 },
} );

const $ = ( selector ) => document.querySelector( selector );
const rows = () => [ ...document.querySelectorAll( '.sgs-cart__item' ) ];
const panel = ( options ) => initPanel( $( '[data-sgs-cart-panel]' ), options );
const deferred = () => {
	let settle;
	const promise = new Promise( ( resolve, reject ) => ( settle = { resolve, reject } ) );
	return { promise, ...settle };
};

beforeEach( () => {
	jest.clearAllMocks();
} );

describe( 'drawing from the held basket', () => {
	test( 'the lines and subtotal are drawn before the read answers, and are not published back', () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras hidden>x</div>' );
		const read = deferred();
		api.fetchCart.mockReturnValue( read.promise );
		panel( { heldCart: () => basket( item( 'a', 1 ) ) } ).refresh();
		expect( rows() ).toHaveLength( 1 );
		// The held reading may carry no gift value: the extra pieces wait for the fresh read.
		expect( $( '[data-sgs-cart-extras]' ).hidden ).toBe( true );
		expect( $( '[data-sgs-cart-footer]' ).hidden ).toBe( false );
		expect( $( '[data-sgs-cart-items]' ).hasAttribute( 'aria-busy' ) ).toBe( false );
		expect( publishCart ).not.toHaveBeenCalled();
	} );

	test( 'the fresh read corrects what changed and is published', async () => {
		document.body.innerHTML = markup();
		api.fetchCart.mockResolvedValue( basket( item( 'a', 1 ), item( 'b', 2 ) ) );
		await panel( { heldCart: () => basket( item( 'a', 1 ) ) } ).refresh();
		expect( rows() ).toHaveLength( 2 );
		expect( publishCart ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'unchanged lines are the same nodes after the read, so focus stays', async () => {
		document.body.innerHTML = markup();
		const read = deferred();
		api.fetchCart.mockReturnValue( read.promise );
		const done = panel( { heldCart: () => basket( item( 'a', 2 ) ) } ).refresh();
		const link = rows()[ 0 ].querySelector( 'a, button, input' );
		link.focus();
		read.resolve( basket( item( 'a', 2 ) ) );
		await done;
		expect( rows()[ 0 ].contains( link ) ).toBe( true );
		expect( document.activeElement ).toBe( link );
	} );

	test( 'a failed read leaves no held line, total or checkout on screen', async () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras hidden>x</div>' );
		api.fetchCart.mockResolvedValueOnce( basket( item( 'a', 1 ) ) ).mockRejectedValue( new Error( 'offline' ) );
		const p = panel( { heldCart: () => basket( item( 'a', 1 ) ) } );
		await p.refresh();
		expect( $( '[data-sgs-cart-extras]' ).hidden ).toBe( false );
		await p.refresh();
		expect( rows() ).toHaveLength( 0 );
		expect( $( '.sgs-cart__panel-error' ) ).not.toBeNull();
		expect( $( '[data-sgs-cart-footer]' ).hidden ).toBe( true );
		expect( $( '[data-sgs-cart-extras]' ).hidden ).toBe( true );
	} );

	test( 'with nothing held, or a count-only reading, it shows loading (the opposite case)', () => {
		for ( const held of [ null, { items_count: 3 } ] ) {
			document.body.innerHTML = markup();
			api.fetchCart.mockReturnValue( deferred().promise );
			panel( { heldCart: () => held } ).refresh();
			expect( rows() ).toHaveLength( 0 );
			expect( $( '[data-sgs-cart-items]' ).getAttribute( 'aria-busy' ) ).toBe( 'true' );
		}
	} );

	test( 'priming fetches the empty picture only while the held basket has no line', () => {
		document.body.innerHTML = markup( '<template data-sgs-cart-empty-template><img src="/e.png" loading="lazy"></template>' );
		const spy = jest.spyOn( document, 'importNode' );
		panel( { heldCart: () => basket( item( 'a', 1 ) ) } ).prime();
		expect( spy ).not.toHaveBeenCalled();
		panel( { heldCart: () => basket() } ).prime();
		expect( spy ).toHaveBeenCalledTimes( 1 );
		expect( spy.mock.results[ 0 ].value.querySelector( 'img' ).getAttribute( 'loading' ) ).toBe( 'eager' );
		spy.mockRestore();
	} );
} );

describe( 'the pieces under the lines and the inner blocks', () => {
	test( 'a button under the lines is still usable after a quantity change', async () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras data-sgs-cart-after-rows hidden><button type="button" class="extra">Go</button></div>' );
		api.fetchCart.mockResolvedValue( basket( item( 'a', 1 ) ) );
		api.updateCartItem.mockResolvedValue( basket( item( 'a', 2 ) ) );
		await panel().refresh();
		expect( $( '[data-sgs-cart-extras]' ).hidden ).toBe( false );
		$( '.sgs-cart__item-qty-step--plus' ).click();
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( api.updateCartItem ).toHaveBeenCalledWith( 'a', 2 );
		expect( $( '.extra' ).disabled ).toBe( false );
	} );

	test( 'the extras area is hidden while the basket is empty', async () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras hidden>x</div>' );
		api.fetchCart.mockResolvedValue( basket() );
		await panel().refresh();
		expect( $( '[data-sgs-cart-extras]' ).hidden ).toBe( true );
	} );

	test( 'a gift note block among them is read for and handed the gift value', async () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras hidden><div class="sgs-gift-order"></div></div>' );
		api.fetchCart.mockResolvedValue( { ...basket( item( 'a', 1 ) ), extensions: { sgs_gift: { on: true, to: 'Al', message: 'Hi' } } } );
		const seen = [];
		document.addEventListener( GIFT_EVENT, ( event ) => seen.push( event.detail ) );
		await panel().refresh();
		expect( api.fetchCart ).toHaveBeenCalledWith( GIFT_HEADERS );
		expect( seen ).toHaveLength( 1 );
		expect( seen[ 0 ] ).toMatchObject( { on: true, to: 'Al', message: 'Hi' } );
	} );

	test( 'a panel with no gift box asks for no gift value (the opposite case)', async () => {
		document.body.innerHTML = markup( '<div data-sgs-cart-extras hidden><p>Free returns</p></div>' );
		api.fetchCart.mockResolvedValue( basket( item( 'a', 1 ) ) );
		await panel().refresh();
		expect( api.fetchCart ).toHaveBeenCalledWith( null );
	} );
} );
