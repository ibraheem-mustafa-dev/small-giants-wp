/**
 * SGS Choice Flow — finishing a basket line (Spec 43 FR-43-31).
 *
 * The bag's "add options" link brings the shopper here with the line's key in the address (`sgs_line`). While that line is
 * pending, the flow's add-to-bag request names it (`replaces`), so the server swaps the line instead of adding a second one.
 * The line is forgotten, and taken out of the address, once it has been replaced or the pop-up is closed, so the page's own
 * button adds a new line afterwards.
 *
 * @package SGS\Blocks
 */

const LINE_PARAM = 'sgs_line';
const LINE_PATTERN = /^[a-f0-9]{32}$/;
const MODAL_DIALOG_SELECTOR = 'dialog.sgs-modal__dialog';

let pendingLine = readLine();

/**
 * @return {string} The line named in the page address, or ''.
 */
function readLine() {
	const value =
		new URLSearchParams( window.location.search ).get( LINE_PARAM ) || '';
	return LINE_PATTERN.test( value ) ? value : '';
}

/**
 * Forget the pending line and take it (and the pop-up's `#` address) out of the page address, so a reload does not ask again.
 */
export function forgetLine() {
	if ( ! pendingLine ) {
		return;
	}
	pendingLine = '';
	const url = new URL( window.location.href );
	url.searchParams.delete( LINE_PARAM );
	url.hash = '';
	window.history.replaceState( window.history.state, '', url.toString() );
}

/**
 * The fields the add-to-bag request carries while a line is pending.
 *
 * @param {boolean} ownVariation True when the flow asked for the product option itself.
 * @return {Object} `{ replaces, own_variation }`, or `{}` when no line is pending.
 */
export function replaceFields( ownVariation ) {
	return pendingLine
		? { replaces: pendingLine, own_variation: !! ownVariation }
		: {};
}

/**
 * Forget the line when the pop-up holding the flow closes: the shopper gave up, or has finished.
 *
 * @param {HTMLElement} flowRoot Flow wrapper element.
 */
export function watchForClose( flowRoot ) {
	const dialog = flowRoot.closest( MODAL_DIALOG_SELECTOR );
	if ( dialog && pendingLine ) {
		dialog.addEventListener( 'close', forgetLine, { once: true } );
	}
}
