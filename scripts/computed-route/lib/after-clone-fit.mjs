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
