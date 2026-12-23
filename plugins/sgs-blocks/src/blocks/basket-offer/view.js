/**
 * SGS Basket Offer: shows the card while the basket has lines without its product, and adds that product in one tap.
 *
 * The markup is `sgs_cart_upsell_row()`'s (the drawer's offer row). The basket arrives from `src/shared/cart-live/`. After an
 * add the Cart block's data store reads the basket again, which carries every other live figure with it.
 *
 * @package
 */

import { onCartChange, storeRequest } from '../../shared/cart-live';
import { addViaProxy } from '../../shared/cart-live/add-via-proxy';
import { basketHasProduct } from '../../shared/cart-live/has-product';

const QUIET = 'sgs-basket-offer__status--quiet';

/**
 * Have the page read the basket again. With the Cart block's store that is the store's own reading (no add event, so the
 * header's basket panel does not open over the basket page); elsewhere the add event tells every reader.
 */
function readBasketAgain() {
	const store = window.wp?.data?.dispatch?.( 'wc/store/cart' );
	if ( store?.invalidateResolutionForStoreSelector ) {
		store.invalidateResolutionForStoreSelector( 'getCartData' );
		return;
	}
	document.dispatchEvent( new CustomEvent( 'wc-blocks_added_to_cart' ) );
}

/**
 * Wire one card.
 *
 * @param {HTMLElement} root The `[data-sgs-basket-offer]` card.
 */
function initOffer( root ) {
	const offered = Number( root.dataset.sgsCartUpsell ) || 0;
	const button = root.querySelector( 'button[data-sgs-cart-empty-add]' );
	// The announcement sits outside the card, which hides as soon as the product is in.
	const status = root.parentElement?.querySelector(
		':scope > .sgs-basket-offer__status'
	);
	let added = false;

	const say = ( message, seen ) => {
		if ( status ) {
			status.classList.toggle( QUIET, ! seen );
			status.textContent = message;
		}
	};

	onCartChange( ( cart ) => {
		const lines = Array.isArray( cart?.items ) ? cart.items : [];
		const hide = ! lines.length || basketHasProduct( cart, offered );
		root.hidden = hide;
		if ( button && ! hide ) {
			button.disabled = false;
		}
		// The pressed button went with the card: keep the keyboard where it was.
		if ( added && hide ) {
			added = false;
			const home = root.parentElement;
			home?.setAttribute( 'tabindex', '-1' );
			home?.focus( { preventScroll: true } );
		}
	} );

	button?.addEventListener( 'click', async () => {
		const id = Number( button.dataset.sgsCartEmptyAdd ) || 0;
		if ( button.disabled || id <= 0 ) {
			return;
		}
		button.disabled = true;
		say( '', false );
		try {
			if ( button.dataset.addBody ) {
				// A variation or picks: the buy box's own add route.
				await addViaProxy(
					button.dataset.restUrl,
					button.dataset.nonce,
					JSON.parse( button.dataset.addBody )
				);
			} else {
				// The reading hands over the Store API nonce the add has to carry.
				await storeRequest( '/cart' );
				await storeRequest( '/cart/add-item', {
					method: 'POST',
					body: { id, quantity: 1 },
				} );
			}
			added = true;
			say( 'Added to your basket.', false );
			readBasketAgain();
		} catch ( error ) {
			say(
				error?.message ||
					'Could not add that to your basket. Please try again.',
				true
			);
			button.disabled = false;
		}
	} );
}

document.querySelectorAll( '[data-sgs-basket-offer]' ).forEach( initOffer );
