// The padding an edge strip was drawn over, shortened by the border that stands for it (lib/skeleton-edge-border.mjs).
//
// The draft draws the strip absolutely, over the top of its parent's content box, so the parent's height and its content's
// place never depended on it. The block draws it as a real border (`draftEdgeBorder` { side, px, inset }), which adds its
// width on that side: the first element of `inset` (the parent, then its in-flow child flush against that edge) that pads that
// side by at least the border's width at a width gives up that width there, so the content starts where the draft draws it.
// A width where none pads that much keeps its padding and is reported (the content moves by the border's width there).
// The change is made on the draft reads before Fill resolves anything (fill.mjs, beside foldLinkRoot): the computed values per
// width, the 16px sweep, and the declared values (a declared form of the shortened side is dropped: the difference is no
// value the code declares).
// Mutates `reads`; returns one line per node.

const SHORTHANDS = [ 'padding', 'padding-block', 'padding-inline' ];
const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const round = ( n ) => Math.round( n * 100 ) / 100;
const EPS = 0.01;

export function insetEdgeBorder( reads, nodes ) {
	const lines = [];
	const targets = nodes.flatMap( ( rec ) => rec.targets.filter( ( t ) => ! t.state ) );
	for ( const rec of nodes ) {
		const b = rec.node?.draftEdgeBorder;
		if ( ! b?.side || ! ( b.px > 0 ) || ! Array.isArray( b.inset ) ) {
			continue;
		}
		const prop = `padding-${ b.side }`;
		// Each inset element's read targets (an element may be read as one node's root and another's part).
		const candidates = b.inset.map( ( f ) => targets.filter( ( t ) => f?.tpl && t.finder?.tpl === f.tpl ).map( ( t ) => t.id ) ).filter( ( ids ) => ids.length );
		const at = ( w, id ) => reads.widths[ w ]?.[ id ]?.styles;
		const taken = new Map();
		const short = [];
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const ids = candidates.find( ( list ) => list.every( ( id ) => ( px( at( w, id )?.[ prop ] ) ?? 0 ) >= b.px - EPS ) );
			if ( ! ids ) {
				short.push( Number( w ) );
				continue;
			}
			for ( const id of ids ) {
				const st = at( w, id );
				st[ prop ] = `${ round( px( st[ prop ] ) - b.px ) }px`;
				const declared = reads.declared?.[ w ]?.[ id ];
				declared && [ prop, ...SHORTHANDS ].forEach( ( n ) => delete declared[ n ] );
				taken.set( id, [ ...( taken.get( id ) || [] ), Number( w ) ] );
			}
		}
		for ( const id of taken.keys() ) {
			const series = reads.sweep?.[ id ]?.[ prop ];
			Array.isArray( series ) && ( reads.sweep[ id ][ prop ] = series.map( ( s ) => ( ( px( s.value ) ?? 0 ) >= b.px - EPS ? { ...s, value: `${ round( px( s.value ) - b.px ) }px` } : s ) ) );
		}
		const said = [ ...taken ].map( ( [ id, ws ] ) => `${ id } at ${ ws.sort( ( x, y ) => x - y ).join( ', ' ) }px` );
		lines.push( `node ${ rec.index }: the ${ b.side } border (${ b.px }px) taken from the ${ prop } of ${ said.join( '; ' ) || 'nothing' }${ short.length ? `; nothing pads ${ b.px }px at ${ short.sort( ( x, y ) => x - y ).join( ', ' ) }px, so the content moves by the border there` : '' }` );
	}
	return lines;
}
