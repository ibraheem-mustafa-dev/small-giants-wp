// Layer 2 of the equivalence engine (Spec 48 FR-48-86), alignment keywords: `flex-start` and `start`, and `flex-end` and
// `end`, align an item to the same edge wherever the axis they align along is not reversed (CSS Box Alignment 3 §4.3,
// §5.1). In a grid container the `flex-*` values behave as `start` and `end`. In a flex container a cross-axis value
// (align-items, align-content) differs only under `flex-wrap: wrap-reverse`, which swaps cross-start and cross-end, and a
// main-axis value (justify-content) only under a `*-reverse` flex-direction, which swaps main-start and main-end; where the
// context that decides it is unread, the two stay different. `text-align` start and end are the line's start and end edge
// in the element's inline direction (CSS Text 3 §6.1): left and right where `direction` is ltr, the reverse where it is
// rtl, and themselves where the direction is unread. A flex container's `align-items: normal` is `stretch`. ctx: { display, 'flex-wrap', 'flex-direction', direction } of the
// element the value is declared on, each a computed value.
const CROSS = [ 'align-items', 'align-content' ];
const MAIN = [ 'justify-content' ];
const FLEX_SIDE = { 'flex-start': 'start', 'flex-end': 'end' };

// The keyword an alignment value paints as in its context: `start` or `end` for a `flex-*` value where the two agree,
// else the value itself.
export function alignmentCanon( prop, value, ctx = {} ) {
	const v = String( value ?? '' ).trim().toLowerCase();
	if ( 'text-align' === prop ) {
		const dir = String( ctx.direction ?? '' ).trim();
		const edges = { ltr: { start: 'left', end: 'right' }, rtl: { start: 'right', end: 'left' } }[ dir ];
		return edges?.[ v ] ?? v;
	}
	const display = String( ctx.display ?? '' ).trim();
	// A flex container's `align-items: normal` lays its items out as `stretch` (CSS Box Alignment 3 §6.3); a grid's `normal`
	// stays itself, as its replaced items and items with an aspect ratio start instead.
	if ( 'align-items' === prop && 'normal' === v && /(?:^|-)flex$/.test( display ) ) {
		return 'stretch';
	}
	const side = FLEX_SIDE[ v ];
	if ( ! side || ! [ ...CROSS, ...MAIN ].includes( prop ) ) {
		return v;
	}
	if ( /(?:^|-)grid$/.test( display ) ) {
		return side;
	}
	if ( ! /(?:^|-)flex$/.test( display ) ) {
		return v;
	}
	const axis = CROSS.includes( prop ) ? ctx[ 'flex-wrap' ] : ctx[ 'flex-direction' ];
	if ( undefined === axis || null === axis || '' === String( axis ).trim() ) {
		return v;
	}
	const reversed = CROSS.includes( prop ) ? 'wrap-reverse' === String( axis ).trim() : /-reverse$/.test( String( axis ).trim() );
	return reversed ? v : side;
}

// Whether two alignment values of `prop` align to the same edge in the context ctx.
export const sameAlignment = ( prop, a, b, ctx = {} ) => alignmentCanon( prop, a, ctx ) === alignmentCanon( prop, b, ctx );
