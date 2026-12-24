/**
 * Cart live: have WooCommerce's basket and checkout show the basket as it is now, without their loading placeholders.
 *
 * Asking the `wc/store/cart` store to resolve its reading again puts the whole Cart block back into its loading state
 * until the answer arrives. Reading the basket first and handing it to the store changes only what is different.
 *
 * @package
 */

import { storeRequest } from './request';

export const CART_STORE = 'wc/store/cart';

// The newest reading asked for: an older answer that arrives after it is dropped.
let newest = 0;

/**
 * Read the basket and hand it to the page's cart store.
 *
 * @param {Function} [read] Reads the Store API cart; returns a promise of it.
 * @return {Promise<boolean>} False where the page has no cart store.
 */
export async function refreshCartStore( read = () => storeRequest( '/cart' ) ) {
	let store = null;
	try {
		store = window.wp?.data?.dispatch?.( CART_STORE ) || null;
	} catch {
		// No such store on this page.
	}
	if ( ! store ) {
		return false;
	}
	if ( 'function' === typeof store.receiveCart ) {
		const mine = ++newest;
		try {
			const cart = await read();
			if ( mine === newest ) {
				store.receiveCart( cart );
			}
			return true;
		} catch {
			// The reading failed: the store's own reading below shows WooCommerce's error handling.
		}
	}
	store.invalidateResolutionForStoreSelector?.( 'getCartData' );
	return true;
}
