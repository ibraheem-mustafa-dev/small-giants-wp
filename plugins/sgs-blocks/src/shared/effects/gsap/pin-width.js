/**
 * A pinned block keeps the width it had.
 *
 * GSAP puts a pinned element in a spacer that takes the element's margins and width, then zeroes the element's own margin
 * and freezes its width. A block that is wider than its parent only through negative margins (a full-width row inside a
 * narrower column) is read at the parent's width and shrinks. The spacer still holds the true width, so this compares the
 * two after every refresh and, only when the block came out narrower, hands the spacer's width to the stylesheet rule
 * `.pin-spacer > [data-sgs-fx-pin-width]` (assets/css/fx-horizontal-panel.css, fx-pin-scrub.css), which out-ranks the
 * inline width GSAP rewrites on every pin change.
 */

const ATTR = 'data-sgs-fx-pin-width';
const PROP = '--sgs-fx-pin-width';

/**
 * ScrollTrigger `onRefresh`: give a pinned element back the width its spacer holds.
 *
 * @param {Object} trigger The ScrollTrigger instance.
 * @return {void}
 */
export function keepPinnedWidth( trigger ) {
	const el = trigger?.pin;
	const spacer = el?.parentElement;
	if ( ! spacer?.classList.contains( 'pin-spacer' ) ) {
		return;
	}
	el.removeAttribute( ATTR );
	const width = parseFloat( spacer.style.width );
	if ( el.offsetWidth < width - 1 ) {
		el.style.setProperty( PROP, `${ width }px` );
		el.setAttribute( ATTR, '' );
	}
}

/**
 * Undo `keepPinnedWidth` when the pin is torn down.
 *
 * @param {HTMLElement} el The pinned element.
 * @return {void}
 */
export function releasePinnedWidth( el ) {
	el.removeAttribute( ATTR );
	el.style.removeProperty( PROP );
}
