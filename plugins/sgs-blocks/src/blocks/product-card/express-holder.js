/**
 * The buy box's holder for the payment plugin's wallet buttons (`.sgs-buybox__express`, printed by
 * buybox/extras.php::sgs_buybox_after_cart_form_action): when it shows, when it answers, and the note beside it.
 *
 * The plugin prints one row per wallet and hides each row whose wallet the shopper's device lacks, once it has asked. A
 * holder with every row hidden would leave an empty gap, so it is hidden until a row shows.
 */

const HOLDER = '.sgs-buybox__express';
const NOTE = '.sgs-buybox__express-note';
/** One wallet's row in Payment Plugins for Stripe's markup. */
const WALLET_ROW = '[class*="payment_method_"]';
/** The plugin's own marks for "still asking which wallets this device has". */
const ASKING = '.wc-stripe-express-loading, .wc-stripe-express-skeleton';
/** What another plugin may print in the same holder. */
const OTHER_CONTROL = 'button, a[href], iframe, img';

/** Each holder's latest state and its watcher. */
const holders = new WeakMap();

/**
 * Whether the payment plugin has finished asking and shows no wallet. A holder with no wallet rows, or with another
 * plugin's control in it, is never called empty.
 *
 * @param {HTMLElement} box The holder.
 * @return {boolean} True when nothing in it can be pressed.
 */
export function offersNothing( box ) {
	if ( box.querySelector( ASKING ) ) {
		return false;
	}
	const rows = [ ...box.querySelectorAll( WALLET_ROW ) ];
	return (
		rows.length > 0 &&
		rows.every(
			( row ) => 'none' === window.getComputedStyle( row ).display
		) &&
		! [ ...box.querySelectorAll( OTHER_CONTROL ) ].some(
			( el ) => ! el.closest( WALLET_ROW )
		)
	);
}

function show( box, note, { usable, inStock, loaded } ) {
	box.hidden = ! inStock || ( loaded && offersNothing( box ) );
	// An inert holder is invisible to assistive technology, so the reason sits beside it in a visually hidden note, shown
	// only while there are buttons to become available.
	if ( note ) {
		note.hidden = usable || box.hidden;
	}
}

/**
 * Bring the holder in step with the buy box.
 *
 * @param {HTMLElement} ref           The card root.
 * @param {Object}      state
 * @param {boolean}     state.usable  "Add to basket" would go ahead.
 * @param {boolean}     state.inStock The product can be bought.
 * @param {boolean}     state.loaded  The payment plugin's scripts are in the page.
 * @return {boolean} True when the card has a holder.
 */
export function applyHolder( ref, state ) {
	const box = ref.querySelector( HOLDER );
	if ( ! box ) {
		return false;
	}
	const note = ref.querySelector( NOTE );
	const wasInert = box.hasAttribute( 'inert' );
	box.toggleAttribute( 'inert', ! state.usable );
	box.dataset.state = state.usable ? 'ready' : 'unavailable';

	// The plugin decides row by row, after its scripts load and again when the amount changes.
	if ( ! holders.has( box ) ) {
		new window.MutationObserver( () =>
			show( box, note, holders.get( box ) )
		).observe( box, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [ 'class', 'style' ],
		} );
	}
	holders.set( box, state );
	show( box, note, state );

	// Going inert drops focus to the page body; the buy box's own Add button is where the shopper carries on.
	if (
		! state.usable &&
		! wasInert &&
		box.contains( box.ownerDocument.activeElement )
	) {
		const add = ref.querySelector( '.buybox__add-to-cart' );
		if ( add ) {
			add.focus();
		}
	}
	return true;
}
