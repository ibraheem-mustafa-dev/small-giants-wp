/**
 * The elements that ride the item magnet's pull with the label (Mega-Menu Build Spec §6 row 4).
 *
 * The magnet moves the item's label; the item's own caret (the glyph beside it that opens its panel) is printed outside the
 * label in every branch (a sibling inside the button, or inside a separate toggle button for a link item), so it takes the
 * same pull as the label and the pair move as one, as they do in a label that holds its caret. A caret inside the item's
 * panel (a sub-item's own) belongs to that row and never follows.
 *
 * @package
 */

const PANEL = '.sgs-nav-bar-menu__submenu, .sgs-nav-bar-menu__mega-panel-wrap';

/**
 * The trigger carets of the item a magnet label sits in.
 *
 * @param {HTMLElement} label The magnet label.
 * @return {HTMLElement[]} The carets of the item's own trigger (none inside its panel).
 */
export function itemCarets( label ) {
	const item = label.closest( '.sgs-nav-bar-menu__item' );
	if ( ! item ) {
		return [];
	}
	return Array.from(
		item.querySelectorAll( '.sgs-nav-bar-menu__caret' )
	).filter( ( caret ) => ! caret.closest( PANEL ) );
}
