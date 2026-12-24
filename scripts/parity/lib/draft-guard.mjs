// Holds one draft page of a walk to what Fill holds its reads to (computed-route/lib/draft-boot.mjs): every load is proved to
// have come up, and nothing is read from, or kept of, one that did not. A request that fails between two loads (a state that
// brings in a child component or a font) is found when the page's states are done.
import { loadDraft, watchLoads } from '../../computed-route/lib/draft-boot.mjs';

export function guardDraft( page, { what, log = console.warn } ) {
	const failed = new Set();
	const pictures = new Set();
	const keep = ( set, entries ) => entries.forEach( ( e ) => set.add( e ) );
	let loads = watchLoads( page );
	const collect = () => {
		keep( failed, loads.critical() );
		keep( pictures, loads.pictures() );
		loads.stop();
	};
	return {
		// Runs `act`, which loads the page, and returns what it returned once the draft is up; a second failure throws.
		async load( act ) {
			collect();
			let value;
			try {
				const got = await loadDraft( page, async () => ( value = await act() ), { what, log } );
				keep( pictures, got.pictures );
			} finally {
				loads = watchLoads( page );
			}
			return value;
		},
		// Once the page's states are read: throws when something it runs on never arrived, else the pictures that did not.
		done() {
			collect();
			if ( failed.size ) {
				throw new Error( `${ what }: files the page runs on did not arrive (${ [ ...failed ].slice( 0, 4 ).join( ', ' ) }), so nothing is read from it` );
			}
			return [ ...pictures ];
		},
	};
}

// A block-by-block pair finds its draft element by the runtime's own name for it ({ tpl: 'Root/12#0' }), which holds only
// for a draft served as the site run serves it (its folder, its index file at the root: computed-route/lib/solve-draft.mjs
// ::serveSurfaceDraft). At the file's own address the root component takes the file's name, every such block is missing,
// and the walk would read as one with nothing to compare.
const NOT_SERVED = 'the draft is not served as the site run serves it (its folder with its index file at the root, computed-route/lib/solve-draft.mjs::serveSurfaceDraft), so its block-by-block pairs match nothing';
const blockName = ( pair, side ) => pair[ side ]?.tpl?.replace( /\/\d+#\d+$/, '' ).split( '>' )[ 0 ];

// Once the draft is up: throws when the pairs name blocks of a root component the page does not mount. A page that mounts
// none at all did not load (a DraftLoadError, which the walk answers with a fresh page).
export async function assertBlockRoot( page, pairs, side, what ) {
	const names = [ ...new Set( pairs.map( ( p ) => blockName( p, side ) ).filter( Boolean ) ) ];
	if ( ! names.length ) {
		return;
	}
	const { roots, at } = await page.evaluate( () => ( { roots: [ ...document.querySelectorAll( '.sc-host' ) ].filter( ( h ) => ! h.parentElement?.closest( '.sc-host' ) ).map( ( h ) => h.dataset.scName ), at: `${ location.href }, ${ document.readyState }, ${ document.body?.childElementCount ?? 0 } elements in the body` } ) );
	if ( ! roots.length ) {
		const error = new Error( `${ what }: the draft page mounts no component (${ at }), so nothing is read from it` );
		error.name = 'DraftLoadError';
		throw error;
	}
	if ( ! names.some( ( n ) => roots.includes( n ) ) ) {
		throw new Error( `${ what }: the pairs name blocks of ${ names.join( ', ' ) } and the page mounts ${ roots.join( ', ' ) }: ${ NOT_SERVED }` );
	}
}

// Over every state read at every width: throws when block-by-block pairs were read and not one was found.
export function assertBlocksFound( pairs, walks, what ) {
	const named = new Set( pairs.filter( ( p ) => blockName( p, 'draft' ) ).map( ( p ) => p.name ) );
	const read = walks.flatMap( ( states ) => Object.values( states || {} ) ).flatMap( ( s ) => Object.entries( s.snap || {} ) ).filter( ( [ name ] ) => named.has( name ) );
	if ( read.length && read.every( ( [ , snap ] ) => snap.missing ) ) {
		throw new Error( `${ what }: none of the ${ named.size } block-by-block draft elements this walk pairs was found: ${ NOT_SERVED }` );
	}
}
