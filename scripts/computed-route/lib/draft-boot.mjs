import { onClock } from './page-clock.mjs';
import { serveInternet } from './draft-internet.mjs';

// Whether a draft page came up, so that what reads missing on it is really not shown. A Claude Design draft whose runtime
// file (React, from the internet) fails to load still fires the load event, with its template hidden and nothing drawn:
// every target then reads missing, which is a failed load and never a surface hidden by design.

// In-page (self-contained): a Claude Design draft (support.js) is up when its runtime mounted its root component and the
// root draws words or a picture a person would see; any other page is up.
export function draftUp() {
	if ( ! document.querySelector( 'x-dc, #dc-root, script[src*="support.js"]' ) ) {
		return true;
	}
	return [ ...document.querySelectorAll( '#dc-root *' ) ].some( ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility && ( /^(img|svg|video|canvas|iframe|input|select|textarea)$/i.test( e.tagName ) || [ ...e.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() ) ) );
}

// Whether a failed request leaves the page unlike the draft: what the page runs or lays out with (its scripts, styles,
// fonts and child components).
const runsOn = ( request ) => [ 'document', 'script', 'stylesheet', 'font' ].includes( request.resourceType() ) || /\.dc\.html(\?|#|$)/.test( request.url() );

// Whether an embedded frame (a map, a video) asked for it: what it fails to load changes nothing the draft itself draws.
const embedded = ( page, request ) => {
	try {
		return request.frame() !== page.mainFrame();
	} catch {
		// A service worker's request has no frame.
		return false;
	}
};

// The requests of `page` that failed on the way: a network failure, a 429 or a 5xx. A 404 is a file the draft names and
// does not have, a cancelled request is a navigation's, a request of an embedded frame is not the draft's, and a request the
// route itself refused (`refused`) is the read's own rule. { critical(), pictures(), stop() }, each a list of 'url (why)'.
export function watchLoads( page, refused = null ) {
	const bad = new Map();
	const add = ( request, why ) => embedded( page, request ) || refused?.has( request.url() ) || bad.set( request.url(), { why, critical: runsOn( request ), picture: 'image' === request.resourceType() } );
	const failed = ( request ) => {
		const why = request.failure()?.errorText ?? 'failed';
		'net::ERR_ABORTED' === why || add( request, why );
	};
	const answered = ( response ) => ( 429 === response.status() || response.status() >= 500 ) && add( response.request(), `HTTP ${ response.status() }` );
	page.on( 'requestfailed', failed );
	page.on( 'response', answered );
	const listed = ( kind ) => [ ...bad ].filter( ( [ , b ] ) => b[ kind ] ).map( ( [ url, b ] ) => `${ url } (${ b.why })` );
	return {
		critical: () => listed( 'critical' ),
		pictures: () => listed( 'picture' ),
		stop: () => {
			page.off( 'requestfailed', failed );
			page.off( 'response', answered );
		},
	};
}

// Loads a draft page with `load()`, its internet files from this computer's copy (lib/draft-internet.mjs), and proves it came up: draftUp holds (waited for up to `wait` ms) and nothing it runs on
// failed to arrive. A load that does not is made once more, then thrown by name. Returns { pictures }: the pictures that
// failed, which a caller records, since a picture's own size is part of what is read.
export async function loadDraft( page, load, { what, refused = null, tries = 2, wait = 20000, log = () => {} } ) {
	await onClock( page );
	await serveInternet( page.context() );
	for ( let attempt = 1; ; attempt++ ) {
		// A second try starts from a blank page: an address that differs only by its fragment would otherwise not load again.
		attempt > 1 && await page.goto( 'about:blank' ).catch( () => {} );
		const loads = watchLoads( page, refused );
		try {
			await load();
			const up = await page.waitForFunction( draftUp, null, { timeout: wait } ).then( () => true, () => false );
			const critical = loads.critical();
			if ( up && ! critical.length ) {
				return { pictures: loads.pictures() };
			}
			const blocked = ! up && refused?.size ? `; the route blocked ${ [ ...refused ].slice( 0, 4 ).join( ', ' ) }, and a Claude Design draft loads its runtime from the internet, so run Fill with --allow-external` : '';
			const why = `${ up ? 'the page drew, but not everything it runs on arrived' : 'the draft\'s runtime never drew the page' }${ critical.length ? `: ${ critical.slice( 0, 4 ).join( ', ' ) }` : '' }${ blocked }`;
			if ( attempt >= tries ) {
				const error = new Error( `${ what }: the draft did not load after ${ tries } tries (${ why }), so nothing is read from it` );
				error.name = 'DraftLoadError';
				throw error;
			}
			log( `${ what }: the draft did not load (${ why }); loading once more` );
		} finally {
			loads.stop();
		}
	}
}
