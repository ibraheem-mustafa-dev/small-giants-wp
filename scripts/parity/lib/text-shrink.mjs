// The one deliberate text size difference (Spec 48 FR-48-134): a button label the draft cuts with "…" is shrunk on the
// clone to fit instead (sgs/button "Shrink to fit, smallest size"). Each comparison accepts it only where the draft's
// words are cut there (`cut`) and the clone's label is one that was shrunk (`fit`, the setting's smallest size, read from
// a label marked `data-sgs-fitted` inside `data-sgs-text-fit`), at a size under the draft's and not under that smallest.
// The collectors read the two marks in the page (collect.mjs::collectPair, auto-collect.mjs, computed-route
// lib/sweep-visible.mjs::collectInPage).
export const SHRINK_REASON = 'Words shrunk to fit where the draft cuts them, never below the chosen smallest size (Spec 48 FR-48-134)';

// Whether the live size is the shrunk fit of the draft's cut words. draft, live: the two reads' marks, { cut } and { fit }.
export function shrunkToFit( draft, live, draftSize, liveSize ) {
	const min = parseFloat( live?.fit ) * ( /r?em$/.test( live?.fit ) ? 16 : 1 );
	return !! draft?.cut && liveSize < draftSize && liveSize >= min - 0.25;
}

// The walker's pair rows: the font size, and a line height or letter spacing that stays in the draft's proportion to it.
const FOLLOWS = [ 'line-height', 'letter-spacing' ];
export function acceptShrunk( diffs, d, l ) {
	const [ x, y ] = [ d, l ].map( ( s ) => parseFloat( s.styles?.[ 'font-size' ] ) );
	if ( shrunkToFit( d, l, x, y ) ) {
		diffs.filter( ( r ) => 'style' === r.kind && ! r.pseudo && ( 'font-size' === r.key || ( FOLLOWS.includes( r.key ) && Math.abs( parseFloat( r.draft ) / x - parseFloat( r.live ) / y ) < 0.01 ) ) )
			.forEach( ( r ) => ( r.accepted = SHRINK_REASON ) );
	}
	return diffs;
}
