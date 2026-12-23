// Holds one draft page of a walk to what Fill holds its reads to (computed-route/lib/draft-boot.mjs): every load is proved to
// have come up, and nothing is read from, or kept of, one that did not. A request that fails between two loads (a state that
// brings in a child component or a font) is found when the page's states are done. Only the draft's own files and the
// internet files it runs on count: an embedded map or video that fails changes nothing the walk compares after the load.
import { loadDraft, watchLoads } from '../../computed-route/lib/draft-boot.mjs';
import { INTERNET_HOSTS } from '../../computed-route/lib/draft-internet.mjs';

const FONT_SHEETS = /^https:\/\/fonts\.googleapis\.com\//;

export function guardDraft( page, { url, what, log = console.warn } ) {
	const { origin } = new URL( url );
	const own = ( entry ) => entry.startsWith( `${ origin }/` ) || INTERNET_HOSTS.test( entry ) || FONT_SHEETS.test( entry );
	const failed = new Set();
	const pictures = new Set();
	const keep = ( set, entries ) => entries.filter( own ).forEach( ( e ) => set.add( e ) );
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
