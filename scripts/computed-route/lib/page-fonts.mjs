// A page is read only with its own web fonts: a stand-in font's letters are of another width, so a width stated in letters, a line break and
// a line height would all be read wrong with nothing said. Both openers (lib/pairs-page.mjs, lib/fill-read.mjs) ask here.
import { FONT_HOSTS } from './intake-census-template.mjs';

// The web fonts a page asked for and does not have: a font service's stylesheet that never loaded, and every face that failed or is still on
// its way `wait` ms after the page was opened. lib/part-look-run.mjs hands the same function on to its readers.
export const fontsMissing = ( page, wait, hosts = FONT_HOSTS ) => page.evaluate( async ( { ms, known } ) => {
	await Promise.race( [ document.fonts?.ready, new Promise( ( r ) => setTimeout( r, ms ) ) ] );
	return [
		...[ ...document.querySelectorAll( 'link[rel~="stylesheet"]' ) ].filter( ( l ) => ! l.sheet && known.some( ( h ) => l.href.includes( `//${ h }/` ) ) ).map( ( l ) => l.href ),
		...[ ...( document.fonts ?? [] ) ].filter( ( f ) => 'error' === f.status || 'loading' === f.status ).map( ( f ) => `${ f.family } ${ f.weight }` ),
	];
}, { ms: wait, known: hosts } );

const FONT_WAIT_MS = 30000;
export const FONT_TRIES = 3;
const watched = new WeakMap();
const named = new Set();

// Notes how the page's font files and stylesheets arrive, from before it loads. Returns the page.
export function watchFonts( page ) {
	const seen = { absent: new Set(), late: new Set(), lost: new Set() };
	// A page loaded again begins its account again.
	page.on( 'request', ( r ) => r.isNavigationRequest() && r.frame() === page.mainFrame() && Object.values( seen ).forEach( ( s ) => s.clear() ) );
	const asked = ( request ) => [ 'font', 'stylesheet' ].includes( request.resourceType() );
	page.on( 'request', ( r ) => asked( r ) && seen.late.add( r.url() ) );
	page.on( 'requestfailed', ( r ) => asked( r ) && ( seen.late.delete( r.url() ), seen.absent.has( r.url() ) || seen.lost.add( r.url() ) ) );
	page.on( 'response', ( r ) => {
		if ( ! asked( r.request() ) ) {
			return;
		}
		if ( [ 404, 410 ].includes( r.status() ) ) {
			seen.late.delete( r.url() );
			seen.absent.add( r.url() );
		} else if ( r.status() >= 400 ) {
			seen.late.delete( r.url() );
			seen.lost.add( r.url() );
		}
	} );
	page.on( 'requestfinished', ( r ) => seen.late.delete( r.url() ) );
	watched.set( page, seen );
	return page;
}

// Waits for the fonts of an open page: at its opening, and again after a width or a state first draws words. Throws where a face is still
// missing (onFreshPage opens the page again). A file the page names and its server does not have (404) can never arrive: it is named once,
// and the page is read as it shows.
export async function fontsArrived( page, { what = 'the page', log = () => {}, wait = FONT_WAIT_MS, missingOn = fontsMissing } = {} ) {
	const missing = [ ...new Set( ( await missingOn( page, wait ) ) ?? [] ) ];
	if ( ! missing.length ) {
		return;
	}
	const seen = watched.get( page );
	if ( seen?.absent.size && ! seen.late.size && ! seen.lost.size ) {
		for ( const url of [ ...seen.absent ].filter( ( u ) => ! named.has( u ) ) ) {
			named.add( url );
			log( `${ what }: a font file it names does not exist, so it is read as it shows: ${ url }` );
		}
		return;
	}
	throw Object.assign( new Error( `${ what }: web fonts are missing: ${ missing.join( '; ' ) }` ), { fonts: missing } );
}

// Runs `read( browser, turn )` and, where the page's fonts did not arrive at any moment of it, closes what it opened and runs it again from
// the start on a fresh page; after `tries` turns the reading is refused, as a draft that did not load is. A read that asks for another turn
// for a reason of its own throws an error with `again`.
export async function onFreshPage( browser, read, { tries = FONT_TRIES, what = 'the page', log = () => {} } = {} ) {
	for ( let turn = 1; ; turn++ ) {
		const opened = [];
		const keep = async ( made ) => {
			opened.push( await made );
			return opened.at( -1 );
		};
		try {
			return await read( { newContext: ( ...o ) => keep( browser.newContext( ...o ) ), newPage: ( ...o ) => keep( browser.newPage( ...o ) ) }, turn );
		} catch ( e ) {
			await Promise.all( opened.map( ( o ) => o.close().catch( () => {} ) ) );
			if ( ! e.fonts && ! ( e.again && turn < tries ) ) {
				throw e;
			}
			if ( turn >= tries ) {
				throw Object.assign( new Error( `${ what }: web fonts did not load after ${ tries } tries, so nothing is read in a stand-in font: ${ e.fonts.join( '; ' ) }` ), { name: 'DraftLoadError' } );
			}
			log( `${ e.message }; opened again` );
		}
	}
}
