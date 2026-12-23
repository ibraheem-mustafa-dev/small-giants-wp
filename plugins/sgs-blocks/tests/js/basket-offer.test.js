/**
 * sgs/basket-offer on the page: the card shows while the basket has lines without its product, adds that product in one tap
 * and has the Cart block read the basket again.
 */
'use strict';

/* eslint-env jest */

jest.mock( '../../src/shared/cart-live', () => ( {
	onCartChange: jest.fn(),
	storeRequest: jest.fn(),
} ) );
jest.mock( '../../src/shared/cart-live/add-via-proxy', () => ( {
	addViaProxy: jest.fn(),
} ) );

const BODY = {
	id: 791,
	quantity: 1,
	variation: [ { attribute: 'pa_base', value: 'oat' } ],
	picks: {},
};
const PROXY = `data-add-body='${ JSON.stringify(
	BODY
) }' data-rest-url="/wp-json/sgs/v1/cart/add-item" data-nonce="n1"`;
const card = ( proxy = PROXY ) => `
<main><div id="column">
<div class="sgs-basket-offer" data-sgs-basket-offer data-sgs-cart-upsell="282" hidden>
	<div class="sgs-basket-offer__text"><p class="sgs-basket-offer__title">Know another?</p></div>
	<button type="button" class="sgs-basket-offer__add" data-sgs-cart-empty-add="791" ${ proxy }>Add</button>
</div>
<p class="sgs-basket-offer__status sgs-basket-offer__status--quiet" role="status"></p>
</div></main>`;

const line = ( id, productId ) => ( {
	key: 'k' + id,
	id,
	extensions: { sgs: { productId } },
} );
const flush = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

/**
 * Draw the card and run the view script against it.
 *
 * @param {string} [markup] The page.
 * @return {Object} The mocks, the card, its button and the reader's callback.
 */
function start( markup = card() ) {
	jest.resetModules();
	document.body.innerHTML = markup;
	const live = require( '../../src/shared/cart-live' );
	const proxy = require( '../../src/shared/cart-live/add-via-proxy' );
	live.storeRequest.mockResolvedValue( {} );
	proxy.addViaProxy.mockResolvedValue( {} );
	require( '../../src/blocks/basket-offer/view' );
	const read = live.onCartChange.mock.calls[ 0 ][ 0 ];
	const root = document.querySelector( '[data-sgs-basket-offer]' );
	return {
		live,
		proxy,
		root,
		button: root.querySelector( 'button' ),
		read: ( ...items ) => read( { items } ),
	};
}

afterEach( () => {
	delete window.wp;
} );

test( 'the card shows only while the basket has lines and none is its product or a variation of it', () => {
	const { root, read } = start();
	read( line( 5, 5 ) );
	expect( root.hidden ).toBe( false );
	read( line( 5, 5 ), line( 791, 282 ) );
	expect( root.hidden ).toBe( true );
	read( line( 282, 282 ) );
	expect( root.hidden ).toBe( true );
	read();
	expect( root.hidden ).toBe( true );
} );

test( 'Add sends a variation through the SGS cart route and has the Cart block read the basket again', async () => {
	const invalidate = jest.fn();
	window.wp = {
		data: {
			dispatch: () => ( {
				invalidateResolutionForStoreSelector: invalidate,
			} ),
		},
	};
	const { proxy, live, root, button, read } = start();
	const events = jest.fn();
	document.addEventListener( 'wc-blocks_added_to_cart', events );
	read( line( 5, 5 ) );
	button.focus();
	button.click();
	button.click();
	await flush();
	expect( proxy.addViaProxy ).toHaveBeenCalledTimes( 1 );
	expect( proxy.addViaProxy ).toHaveBeenCalledWith(
		'/wp-json/sgs/v1/cart/add-item',
		'n1',
		BODY
	);
	expect( live.storeRequest ).not.toHaveBeenCalled();
	expect( invalidate ).toHaveBeenCalledWith( 'getCartData' );
	// The Cart block's own reading follows, so no add event that would open the header's basket panel.
	expect( events ).not.toHaveBeenCalled();
	expect( document.querySelector( '[role="status"]' ).textContent ).toBe(
		'Added to your basket.'
	);
	read( line( 5, 5 ), line( 791, 282 ) );
	expect( root.hidden ).toBe( true );
	expect( document.activeElement ).toBe(
		document.getElementById( 'column' )
	);
	document.removeEventListener( 'wc-blocks_added_to_cart', events );
} );

test( 'Add sends a simple product through the Store API and, with no Cart block store, announces the add', async () => {
	const { live, button, read } = start( card( '' ) );
	const events = jest.fn();
	document.addEventListener( 'wc-blocks_added_to_cart', events );
	read( line( 5, 5 ) );
	button.click();
	await flush();
	expect( live.storeRequest.mock.calls ).toEqual( [
		[ '/cart' ],
		[
			'/cart/add-item',
			{ method: 'POST', body: { id: 791, quantity: 1 } },
		],
	] );
	expect( events ).toHaveBeenCalledTimes( 1 );
	document.removeEventListener( 'wc-blocks_added_to_cart', events );
} );

test( 'a refused add shows why and leaves the button usable', async () => {
	const { proxy, button, read } = start();
	proxy.addViaProxy.mockRejectedValue( new Error( 'Sold out.' ) );
	read( line( 5, 5 ) );
	button.click();
	await flush();
	const status = document.querySelector( '[role="status"]' );
	expect( status.textContent ).toBe( 'Sold out.' );
	expect(
		status.classList.contains( 'sgs-basket-offer__status--quiet' )
	).toBe( false );
	expect( button.disabled ).toBe( false );
} );
