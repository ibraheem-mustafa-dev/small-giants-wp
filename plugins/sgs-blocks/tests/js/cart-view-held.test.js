/**
 * sgs/cart view module: the panel code loads once the page is idle, an open draws from the basket the page holds, and an
 * add elsewhere on the page makes that basket unusable until the next reading.
 */
'use strict';

jest.mock( '@sgs/nav-store', () => ( {} ) );
jest.mock( '../../src/shared/wishlist-store', () => ( { addWishlistId: jest.fn() } ) );
jest.mock( '../../src/blocks/cart/panel-render', () => {
	const real = jest.requireActual( '../../src/blocks/cart/panel-render' );
	return {
		initPanel: ( ...args ) => {
			global.panelLoads += 1;
			return real.initPanel( ...args );
		},
	};
} );

const flush = async () => {
	for ( let i = 0; i < 6; i++ ) {
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	}
};

const held = {
	items: [ { key: 'k1', id: 7, name: 'Box', quantity: 1, permalink: '/p/', images: [], item_data: [], prices: { price: '500', currency_minor_unit: 2 }, totals: { line_total: '500', line_total_tax: '0', currency_minor_unit: 2 } } ],
	items_count: 1,
	totals: { total_items: '500', currency_minor_unit: 2 },
};

const DOM = ( mode ) => `
<div class="wp-block-sgs-cart sgs-cart" data-display-mode="${ mode }" data-count-pop="off">
	<button data-sgs-cart-trigger aria-label="View your cart"><span data-sgs-cart-count>0</span></button>
	<div data-sgs-cart-panel data-sgs-cart-mode="drawer">
		<div data-sgs-cart-items aria-busy="true"></div>
		<div data-sgs-cart-footer hidden><span data-sgs-cart-subtotal></span></div>
	</div>
</div>`;

let idle;
let answer;

const load = async ( mode = 'drawer' ) => {
	document.body.innerHTML = DOM( mode );
	jest.isolateModules( () => {
		require( '../../src/blocks/cart/view.js' );
	} );
	await flush();
};

beforeEach( () => {
	global.panelLoads = 0;
	idle = [];
	answer = true;
	window.requestIdleCallback = ( task ) => idle.push( task );
	delete window.sgsCartLive;
	delete window.wp;
	global.fetch = jest.fn( () =>
		answer
			? Promise.resolve( { ok: true, headers: { get: () => 'nonce' }, json: () => Promise.resolve( held ) } )
			: new Promise( () => {} )
	);
} );

const rows = () => document.querySelectorAll( '.sgs-cart__item' ).length;
const open = async () => {
	document.querySelector( '[data-sgs-cart-trigger]' ).click();
	await flush();
};

test( 'the panel code is not loaded during the page load, and is once the browser is idle', async () => {
	await load();
	expect( global.panelLoads ).toBe( 0 );
	expect( idle ).toHaveLength( 1 );
	idle[ 0 ]();
	await flush();
	expect( global.panelLoads ).toBe( 1 );
} );

test( 'a cart with no panel loads none (the opposite case)', async () => {
	await load( 'link' );
	idle.forEach( ( task ) => task() );
	await flush();
	expect( global.panelLoads ).toBe( 0 );
} );

test( 'opening draws the held basket while the fresh read is still out', async () => {
	await load();
	answer = false;
	await open();
	expect( rows() ).toBe( 1 );
} );

test( 'after an add elsewhere on the page the held basket is not drawn', async () => {
	await load();
	answer = false;
	document.dispatchEvent( new CustomEvent( 'wc-blocks_added_to_cart' ) );
	await open();
	expect( rows() ).toBe( 0 );
	expect( document.querySelector( '[data-sgs-cart-items]' ).getAttribute( 'aria-busy' ) ).toBe( 'true' );
} );
