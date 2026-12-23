/**
 * The gift note block's view (src/blocks/gift-order/view.js) printed inside a cart panel: it makes no request at load, takes
 * the value the drawer's basket reading announces, and saves what is typed before the shopper leaves.
 */
'use strict';

jest.mock( '../../src/shared/rest-nonce', () => ( {
	fetchWithNonce: jest.fn( () => Promise.resolve( { ok: true, json: () => Promise.resolve( {} ) } ) ),
	primeNonce: jest.fn(),
} ) );

const config = JSON.stringify( { restUrl: '/sgs/v1/cart/gift', storeUrl: '/wc/store/v1/cart', nonce: 'n', messageLimit: 200, characterCountText: '%1$d of %2$d' } );
const box = `<div class="sgs-gift-order--product" data-config='${ config }'>
	<input type="checkbox" class="sgs-gift-order__checkbox">
	<div class="sgs-gift-order__fields" hidden><textarea class="sgs-gift-order__textarea"></textarea><span class="sgs-gift-order__count"></span></div>
	<p class="sgs-gift-order__error" hidden></p>
</div>`;

let nonce;
const load = ( html ) => {
	document.body.innerHTML = html;
	jest.isolateModules( () => {
		nonce = require( '../../src/shared/rest-nonce' );
		require( '../../src/blocks/gift-order/view.js' );
	} );
};

beforeEach( () => {
	global.fetch = jest.fn( () => Promise.resolve( { ok: true, json: () => Promise.resolve( {} ) } ) );
} );

test( 'inside a cart panel it asks for nothing at load; on a product page it reads the cart', () => {
	load( `<div data-sgs-cart-panel>${ box }</div>` );
	expect( global.fetch ).not.toHaveBeenCalled();
	load( box );
	expect( global.fetch ).toHaveBeenCalledWith( '/wc/store/v1/cart', expect.anything() );
} );

test( 'inside a cart panel it takes the announced value', () => {
	load( `<div data-sgs-cart-panel>${ box }</div>` );
	document.dispatchEvent( new CustomEvent( 'sgs:gift-changed', { detail: { on: true, message: 'Hi', to: 'Al', source: {} } } ) );
	expect( document.querySelector( '.sgs-gift-order__checkbox' ).checked ).toBe( true );
	expect( document.querySelector( '.sgs-gift-order__textarea' ).value ).toBe( 'Hi' );
} );

test( 'leaving the field or the page saves at once, with keepalive', () => {
	jest.useFakeTimers();
	load( `<div data-sgs-cart-panel>${ box }</div>` );
	const note = document.querySelector( '.sgs-gift-order__textarea' );
	document.querySelector( '.sgs-gift-order__checkbox' ).checked = true;
	note.dispatchEvent( new Event( 'focus' ) );
	expect( nonce.primeNonce ).toHaveBeenCalled();
	note.value = 'Congratulations';
	note.dispatchEvent( new Event( 'input' ) );
	expect( nonce.fetchWithNonce ).not.toHaveBeenCalled();
	note.dispatchEvent( new Event( 'blur' ) );
	expect( nonce.fetchWithNonce ).toHaveBeenCalledTimes( 1 );
	expect( nonce.fetchWithNonce.mock.calls[ 0 ][ 1 ].keepalive ).toBe( true );
	jest.useRealTimers();
} );
