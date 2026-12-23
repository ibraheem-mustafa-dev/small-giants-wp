// Holds one draft page of a walk to what Fill holds its reads to (computed-route/lib/draft-boot.mjs): every load is proved to
// have come up, and nothing is read from, or kept of, one that did not. A request that fails between two loads (a state that
// brings in a child component or a font) is found when the page's states are done. What an embedded frame (a map, a video)
// asks for does not count: it changes nothing the walk compares once the draft is up.
import { loadDraft, watchLoads } from '../../computed-route/lib/draft-boot.mjs';
import { answerFromCopy, INTERNET_HOSTS } from '../../computed-route/lib/draft-internet.mjs';

// How long a fetch for the kept copy may take before the browser is left to load the file itself.
const FETCH_MS = 10000;

// The draft's internet files from the kept copy (draft-internet.mjs). One that cannot be fetched for the copy (many asked for
// at once, a slow host) is left to the browser, which loads it its own way, so a network that is really down still fails the
// request and the load check sees it.
export const serveDraftInternet = ( context ) => context.route( INTERNET_HOSTS, ( route ) => {
	const browsers = () => route.continue().catch( () => {} );
	return answerFromCopy( {
		request: () => route.request(),
		fetch: () => route.fetch( { timeout: FETCH_MS } ),
		fulfill: ( options ) => route.fulfill( options ),
		continue: browsers,
		abort: browsers,
	} ).catch( browsers );
} );

export function guardDraft( page, { what, log = console.warn } ) {
	// The addresses the draft's own frame asked for; a failure of any other is an embedded frame's.
	const asked = new Set();
	page.on( 'request', ( request ) => request.frame() === page.mainFrame() && asked.add( request.url() ) );
	const others = { has: ( url ) => ! asked.has( url ) };
	const failed = new Set();
	const pictures = new Set();
	const keep = ( set, entries ) => entries.forEach( ( e ) => set.add( e ) );
	let loads = watchLoads( page, others );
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
				const got = await loadDraft( page, async () => ( value = await act() ), { what, log, refused: others } );
				keep( pictures, got.pictures );
			} finally {
				loads = watchLoads( page, others );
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
