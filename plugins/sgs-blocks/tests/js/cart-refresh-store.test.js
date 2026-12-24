/**
 * The basket refresh every SGS control uses after it changes the basket (`src/shared/cart-live/refresh-store.js`): the
 * fresh basket goes straight to WooCommerce's store, so the Cart block never falls back to its loading placeholders.
 */
import { refreshCartStore } from '../../src/shared/cart-live/refresh-store';

const withStore = ( store ) => {
	window.wp = { data: { dispatch: () => store } };
};

afterEach( () => {
	delete window.wp;
} );

test( 'the store is handed the reading and is not sent back to loading', async () => {
	const store = {
		receiveCart: jest.fn(),
		invalidateResolutionForStoreSelector: jest.fn(),
	};
	withStore( store );
	expect( await refreshCartStore( async () => ( { items: [ 1 ] } ) ) ).toBe(
		true
	);
	expect( store.receiveCart ).toHaveBeenCalledWith( { items: [ 1 ] } );
	expect( store.invalidateResolutionForStoreSelector ).not.toHaveBeenCalled();
} );

test( 'an older reading that arrives last is dropped', async () => {
	const store = { receiveCart: jest.fn() };
	withStore( store );
	let late;
	const first = refreshCartStore(
		() => new Promise( ( done ) => ( late = done ) )
	);
	await refreshCartStore( async () => 'new' );
	late( 'old' );
	await first;
	expect( store.receiveCart.mock.calls ).toEqual( [ [ 'new' ] ] );
} );

test( 'a failed reading, or a store that takes none, leaves it to the store', async () => {
	const invalidate = jest.fn();
	withStore( {
		receiveCart: jest.fn(),
		invalidateResolutionForStoreSelector: invalidate,
	} );
	await refreshCartStore( () => Promise.reject( new Error( 'offline' ) ) );
	withStore( { invalidateResolutionForStoreSelector: invalidate } );
	await refreshCartStore( async () => ( {} ) );
	expect( invalidate.mock.calls ).toEqual( [
		[ 'getCartData' ],
		[ 'getCartData' ],
	] );
} );

test( 'a page without the store is told so', async () => {
	expect( await refreshCartStore( async () => ( {} ) ) ).toBe( false );
} );
