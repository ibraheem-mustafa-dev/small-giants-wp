// Whether a saved view can be judged at all. A side that read nothing, or far fewer things than the other side or than the same view of the
// last run, was not read in the state its name says (a page still empty, a menu that closed, a page that failed): comparing it would call
// every fault in it cured, or every thing in it missing. Such a view is handed to a person and counts as not read.
const LEAST = 0.4;
const APART = 8;
const few = ( n, of ) => 0 === n || ( n < of * LEAST && of - n >= APART );

const countsOf = ( side ) => side?.items?.length ?? 0;
export const sizesOf = ( view ) => [ countsOf( view.draft ), countsOf( view.clone ) ];

// Why this view cannot be judged, or null. `was`: the sizes of the same view in the run it is compared with, where that view could be judged.
export function unfit( view, was = null ) {
	for ( const [ when, v ] of [ [ '', view ], [ ' before it was acted on', view.base ] ] ) {
		if ( ! v ) {
			continue;
		}
		const [ draft, clone ] = sizesOf( v );
		if ( ! draft && ! clone ) {
			return `nothing could be read on either side${ when }`;
		}
		if ( ! draft || ! clone ) {
			return `nothing could be read on the ${ draft ? 'clone' : 'draft' }${ when }, and ${ draft || clone } things on the ${ draft ? 'draft' : 'clone' }`;
		}
		if ( few( draft, clone ) || few( clone, draft ) ) {
			return `the two sides show too different an amount to be the same thing${ when }: ${ draft } things read on the draft, ${ clone } on the clone`;
		}
	}
	const now = sizesOf( view );
	const lost = was ? [ 0, 1 ].filter( ( i ) => few( now[ i ], was[ i ] ) ) : [];
	return lost.length ? `far less was read than last time: ${ lost.map( ( i ) => `${ now[ i ] } things on the ${ i ? 'clone' : 'draft' }, ${ was[ i ] } then` ).join( '; ' ) }` : null;
}

export const viewKey = ( v ) => `${ v.surface }|${ v.width }|${ v.state }`;

// The words of a page that stayed out of sight on one side or both, so they were compared in no view of it: a row only its arrows move, a
// panel that never opened. `outOfSight` gathers them view by view; `neverSeen` says what is left, a line a page and set of widths.
export function outOfSight( far, v, f ) {
	const g = far.get( `${ v.surface }|${ v.width }` ) ?? far.set( `${ v.surface }|${ v.width }`, { surface: v.surface, width: v.width, out: new Set(), met: new Set() } ).get( `${ v.surface }|${ v.width }` );
	( f.out ?? [] ).forEach( ( w ) => g.out.add( w ) );
	( f.pairs ?? [] ).forEach( ( [ d ] ) => 'words' === d.kind && g.met.add( d.name ) );
}
export function neverSeen( far ) {
	const lines = new Map();
	for ( const g of far.values() ) {
		const texts = [ ...g.out ].filter( ( w ) => ! g.met.has( w ) ).sort();
		const k = `${ g.surface }|${ texts.join( '|' ) }`;
		texts.length && ( lines.get( k ) ?? lines.set( k, { surface: g.surface, state: 'out of sight', widths: [], texts } ).get( k ) ).widths.push( g.width );
	}
	return [ ...lines.values() ].map( ( l ) => ( { ...l, why: `${ l.texts.length } texts stay out of sight at ${ l.widths.join( ', ' ) }px, in a row or panel no scrolling brings into view, so they were not compared` } ) );
}
