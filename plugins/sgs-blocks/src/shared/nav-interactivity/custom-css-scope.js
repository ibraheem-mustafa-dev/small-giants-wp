/**
 * Keep a block's Custom CSS reaching an element the page moves to `<body>`.
 *
 * `includes/custom-css.php::render_custom_css` puts a per-instance scope
 * class (`sgs-c-<key>`) on the block's outer element and scopes every rule
 * under it (`.sgs-c-x.sgs-c-x .sgs-cart__item-thumb`). A drawer dialog
 * (`drawer-control.js::reparentToBody`) or a mega panel
 * (`mega-disclosure.js::reparentPanelIfNeeded`) moved to `<body>` leaves that
 * ancestor, so those rules stop matching while it is open. Copying the scope
 * classes of its ancestors onto the moved element keeps every rule aimed at
 * its contents matching; a rule aimed at the moved element itself is written
 * `&.sgs-cart__panel`.
 *
 * Beside each carried `sgs-c-<key>` the element gets the marker `sgs-cc-<key>`. The
 * scoper writes a rule whose subject is the block's own box (`& { height: 48px }`,
 * `&:hover`, a declaration outside any rule) as `<scope>:where(:not(.sgs-cc-<key>))`
 * (`includes/class-custom-css-scoper.php::own_box`), so the moved panel never takes
 * the size or look of the block it left: a basket button's 48px height stays on the
 * button, not on its drawer. A block whose own root is the moved element (the nav
 * drawer's dialog) holds its scope class itself, gets no marker for it, and keeps
 * its own rules. The marker prefix does not match `SCOPE_CLASS`, so a later carry
 * copies scope classes only.
 *
 * The motion system scopes its per-instance rules the same way, under the
 * block's `sgs-m-<hex>` class (`.sgs-m-x .sgs-cart__panel-checkout`), so that
 * class travels too: a hover or entrance set on a part inside the moved panel
 * keeps playing while it is open.
 */

const SCOPE_CLASS = /^(?:sgs-c-[a-z0-9-]+|sgs-m-[0-9a-f]+)$/;

/** The marker a carried Custom CSS scope class leaves beside it (`sgs-c-<key>` gives `sgs-cc-<key>`). */
const carriedMarker = ( cls ) =>
	cls.startsWith( 'sgs-c-' ) ? `sgs-cc-${ cls.slice( 6 ) }` : null;

/**
 * Add the Custom CSS scope classes of `el`'s ancestors to `el`. Call before the move.
 *
 * @param {HTMLElement} el Element about to be moved out of its block.
 * @return {string[]} The classes added, markers included (pass to `dropCustomCssScope` when moving it back).
 */
export function carryCustomCssScope( el ) {
	const added = [];
	for (
		let node = el.parentElement;
		node && node !== document.body;
		node = node.parentElement
	) {
		for ( const cls of node.classList ) {
			if ( SCOPE_CLASS.test( cls ) && ! el.classList.contains( cls ) ) {
				el.classList.add( cls );
				added.push( cls );
				const marker = carriedMarker( cls );
				if ( marker && ! el.classList.contains( marker ) ) {
					el.classList.add( marker );
					added.push( marker );
				}
			}
		}
	}
	return added;
}

/**
 * Remove classes `carryCustomCssScope` added, once the element is back in its block.
 *
 * @param {HTMLElement} el      The element moved back.
 * @param {string[]}    classes The classes `carryCustomCssScope` returned.
 */
export function dropCustomCssScope( el, classes ) {
	for ( const cls of classes || [] ) {
		el.classList.remove( cls );
	}
}
