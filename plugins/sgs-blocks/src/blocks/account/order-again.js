/**
 * sgs/account — "order again" on the order page.
 *
 * When a basket on the page opens on add, a press adds the order's items in place through the SGS cart proxy, keeping
 * what the basket already holds, and fires WooCommerce's `wc-blocks_added_to_cart` so that basket opens. Otherwise, or
 * when nothing could be added, the link goes to WooCommerce's own order-again address, which says why.
 */

import { addViaProxy } from '../../shared/cart-live/add-via-proxy';
import { showWords } from '../../shared/cart-live/added-words';

const LINK = '.sgs-account__od-again-link[data-sgs-again-lines]';
const OPENING_BASKET = '.sgs-cart[data-auto-open-drawer="1"]';

const announceAdded = () =>
	document.dispatchEvent(
		new window.CustomEvent( 'wc-blocks_added_to_cart' )
	);

/**
 * @param {MouseEvent} event The press.
 */
async function onPress( event ) {
	const link = event.target.closest?.( LINK );
	if (
		! link ||
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey ||
		! document.querySelector( OPENING_BASKET )
	) {
		return;
	}
	event.preventDefault();
	if ( link.getAttribute( 'aria-busy' ) === 'true' ) {
		return;
	}
	// Already added: a further press shows the basket again and adds nothing.
	if ( link.dataset.sgsAgainAdded ) {
		announceAdded();
		return;
	}

	const note = link.parentElement.querySelector(
		'.sgs-account__od-again-status'
	);
	link.setAttribute( 'aria-busy', 'true' );
	let added = 0;
	let refusal = '';
	// One at a time: each add rewrites the same basket session.
	for ( const line of JSON.parse( link.dataset.sgsAgainLines ) ) {
		try {
			await addViaProxy(
				link.dataset.sgsAgainUrl,
				link.dataset.sgsAgainNonce,
				line
			);
			added++;
		} catch ( error ) {
			refusal = error.message;
		}
	}
	link.removeAttribute( 'aria-busy' );
	if ( ! added ) {
		window.location.assign( link.href );
		return;
	}
	link.dataset.sgsAgainAdded = '1';
	showWords( link, link.dataset.sgsAgainDone );
	if ( note ) {
		note.textContent = refusal;
	}
	announceAdded();
	window.dispatchEvent( new window.CustomEvent( 'sgs-cart-updated' ) );
}

document.addEventListener( 'click', onPress );
