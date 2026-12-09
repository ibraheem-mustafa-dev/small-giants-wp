// What a Solve's walk really compared (Spec 48 FR-48-113). A pair is compared only where both the draft and the live page show its element. A
// surface opened on the wrong page, or never opened, has every element missing on one side: it yields no difference to write, so its counts
// are all zero, which reads exactly like a perfect match.

// { total, compared, widths: { [width]: { compared, draft, live } } }: the surface's pairs over every state run of the report, with how many
// were missing on each side. A `(state)` row is the walker's own, not a pair.
export function comparedPairs( report ) {
	const out = { total: 0, compared: 0, widths: {} };
	for ( const run of ( report?.runs || [] ).filter( ( r ) => ! r.notApplicable ) ) {
		const at = ( out.widths[ run.width ] ??= { compared: 0, draft: 0, live: 0 } );
		for ( const [ name, pair ] of Object.entries( run.pairs || {} ) ) {
			if ( name.startsWith( '(' ) ) {
				continue;
			}
			const side = pair?.draft?.missing ? 'draft' : pair?.live?.missing ? 'live' : 'compared';
			at[ side ]++;
			out.total++;
			'compared' === side && out.compared++;
		}
	}
	return out;
}

// The widths the walker compared nothing at because no visitor to the draft can open the surface there (a run's `notApplicable`,
// lib/opener-offered.mjs), as the end of a line, or ''. Such a width is neither compared nor left out.
export function notApplicableWidths( report ) {
	const runs = ( report?.runs || [] ).filter( ( r ) => r.notApplicable );
	return runs.length ? `; not applicable at ${ runs.map( ( r ) => `${ r.width }px (${ r.notApplicable })` ).join( ', ' ) }` : '';
}

const why = ( w ) => [ w.draft && `${ w.draft } missing on the draft`, w.live && `${ w.live } missing on the live page` ].filter( Boolean ).join( ', ' ) || 'no pair was read';

// Why the Solve proves nothing, or null: no pair was on both pages at any width.
export function nothingCompared( report ) {
	const c = comparedPairs( report );
	return c.compared ? null : `it compared nothing, so it proves nothing: ${ Object.entries( c.widths ).map( ( [ w, x ] ) => `${ w }px: ${ why( x ) }` ).join( '; ' ) || 'the walk has no run' }${ notApplicableWidths( report ) }`;
}

// The widths a Solve that did compare something left out entirely, and those not applicable, as the end of its summary line, or ''.
export function uncomparedWidths( report ) {
	const bare = Object.entries( comparedPairs( report ).widths ).filter( ( [ , x ] ) => ! x.compared );
	return `${ bare.length ? `; nothing compared at ${ bare.map( ( [ w, x ] ) => `${ w }px (${ why( x ) })` ).join( ', ' ) }` : '' }${ notApplicableWidths( report ) }`;
}
