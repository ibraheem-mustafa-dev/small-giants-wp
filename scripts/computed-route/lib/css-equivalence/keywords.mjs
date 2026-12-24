// Layer 2 of the equivalence engine (Spec 48 FR-48-86), alignment keywords: `flex-start` and `start`, and `flex-end` and
// `end`, align an item to the same edge wherever the axis they align along is not reversed (CSS Box Alignment 3 §4.3,
// §5.1). In a grid container the `flex-*` values behave as `start` and `end`. In a flex container a cross-axis value
// (align-items, align-content) differs only under `flex-wrap: wrap-reverse`, which swaps cross-start and cross-end, and a
// main-axis value (justify-content) only under a `*-reverse` flex-direction, which swaps main-start and main-end; where the
// context that decides it is unread, the two stay different. `text-align` start and end are the line's start and end edge
// in the element's inline direction (CSS Text 3 §6.1): left and right where `direction` is ltr, the reverse where it is
// rtl, and themselves where the direction is unread. A flex container's `align-items: normal` is `stretch`, and its `justify-content: normal`
// is `flex-start` (CSS Box Alignment 3 §5.1, so `start` too where the main axis is not reversed). `align-self` lines an item up in
// the box around it, whose wrap no read carries: its `flex-*` words are the plain ones in every container but a `wrap-reverse` one,
// which no draft uses, so they count as the same edge. ctx: { display, 'flex-wrap', 'flex-direction', direction } of the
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
	const flex = /(?:^|-)flex$/.test( display );
	// A flex container's `align-items: normal` lays its items out as `stretch` (CSS Box Alignment 3 §6.3); a grid's `normal`
	// stays itself, as its replaced items and items with an aspect ratio start instead.
	if ( 'align-items' === prop && 'normal' === v && flex ) {
		return 'stretch';
	}
	// A flex container's `justify-content: normal` lays its items out from the main-start edge, as `flex-start` does (§5.1).
	const keyword = 'justify-content' === prop && 'normal' === v && flex ? 'flex-start' : v;
	const side = FLEX_SIDE[ keyword ];
	if ( side && 'align-self' === prop ) {
		return side;
	}
	if ( ! side || ! [ ...CROSS, ...MAIN ].includes( prop ) ) {
		return keyword;
	}
	if ( /(?:^|-)grid$/.test( display ) ) {
		return side;
	}
	if ( ! flex ) {
		return keyword;
	}
	const axis = CROSS.includes( prop ) ? ctx[ 'flex-wrap' ] : ctx[ 'flex-direction' ];
	if ( undefined === axis || null === axis || '' === String( axis ).trim() ) {
		return keyword;
	}
	const reversed = CROSS.includes( prop ) ? 'wrap-reverse' === String( axis ).trim() : /-reverse$/.test( String( axis ).trim() );
	return reversed ? keyword : side;
}

// Whether two alignment values of `prop` align to the same edge in the context ctx.
export const sameAlignment = ( prop, a, b, ctx = {} ) => alignmentCanon( prop, a, ctx ) === alignmentCanon( prop, b, ctx );

// The word a setting's list holds for the edge a row's `justify-content` names: `left` or `right` for its start or end (CSS Box
// Alignment 3 §5.1: `left` is the start of a row in a left-to-right page), in a list with no word of the start-and-end kind (the
// accordion's chip row holds left, center, right). undefined when the list holds no word for it, or the main axis is a column or a
// reversed row, where the start is not the left edge.
export function sideWord( prop, list, value, ctx = {} ) {
	const axis = String( ctx[ 'flex-direction' ] ?? '' ).trim();
	if ( 'justify-content' !== prop || ( axis && 'row' !== axis ) ) {
		return undefined;
	}
	const start = [ 'flex-start', 'start' ].includes( value );
	if ( ! start && ! [ 'flex-end', 'end' ].includes( value ) ) {
		return undefined;
	}
	const word = start === ( 'rtl' !== String( ctx.direction ?? '' ).trim() ) ? 'left' : 'right';
	return list.includes( word ) ? word : undefined;
}
