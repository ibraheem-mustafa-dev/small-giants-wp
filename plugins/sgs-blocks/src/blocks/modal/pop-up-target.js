/**
 * Modal: which pop-up an element opens. A dependency-free module, so another surface (the nav drawer) can ask without
 * loading the modal's own scripts.
 *
 * @package SGS\Blocks
 */

/**
 * Resolve a candidate opener id (from `href="#id"` or
 * `data-sgs-modal-open="id"`) to the modal `<dialog>` it should open, or
 * `null` when the id does not point at any SGS modal — so callers can leave
 * unrelated hashes/ids alone (no preventDefault, normal browser behaviour).
 *
 * The id targets this block's WRAPPER (which carries `id="<anchor>"` via
 * native anchor support, supports.anchor:true, when the operator has set an
 * HTML anchor on the block) rather than the dialog's own internal
 * `wp_unique_id()`-based id, so a client only ever needs to know and share
 * one id: the anchor shown in the block's own inspector panel.
 *
 * @param {string} id The candidate id, without a leading '#'.
 * @return {HTMLDialogElement|null} The matching dialog, or null.
 */
export function resolveModalDialog( id ) {
	if ( ! id ) {
		return null;
	}
	const target = document.getElementById( id );
	if ( ! target ) {
		return null;
	}
	if ( target.matches( '.sgs-modal__dialog' ) ) {
		return target;
	}
	// Only the modal block's own wrapper counts. A section anchor that merely
	// CONTAINS a modal must keep its normal jump-to-section behaviour.
	if ( ! target.matches( '.sgs-modal' ) ) {
		return null;
	}
	return target.querySelector( ':scope > .sgs-modal__dialog' );
}

/**
 * The pop-up a click on an element opens, or null: `data-sgs-modal-open="<id>"` on any element, or a link whose href is
 * `#<id>`, where the id names an SGS modal.
 *
 * @param {HTMLElement} opener The clicked element.
 * @return {HTMLDialogElement|null} The dialog it opens.
 */
export function popUpOpenedBy( opener ) {
	const href = 'A' === opener.tagName ? opener.getAttribute( 'href' ) : '';
	const id =
		opener.dataset.sgsModalOpen ||
		( href && href.startsWith( '#' ) ? href.slice( 1 ) : '' );
	return resolveModalDialog( id );
}
