// The grey placeholders WooCommerce's blocks draw on a live page until the basket and the payment ways arrive. A part read while one stands
// for it is not the part, so the page is waited for and opened again; a placeholder that never goes is named, and its part is left out.
import { FONT_TRIES } from './page-fonts.mjs';

const PLACEHOLDER = '.wc-block-components-skeleton__element, .wc-block-components-loading-mask';
export const UNLOADED = 'data-unloaded-part';
const POLLS = 60;
const POLL_MS = 250;
// The parts that stayed unloaded through every try, by address: later openings of that page do not wait for them again.
const given = new Map();

// In-page. The parts still drawn as a placeholder, by the class of the nearest block around it; the known ones are marked and not listed.
function unloadedInPage( [ sel, mark, known, all ] ) {
	const names = new Set();
	for ( const e of document.querySelectorAll( sel ) ) {
		if ( ! e.getClientRects().length || 'hidden' === getComputedStyle( e ).visibility ) {
			continue;
		}
		const part = e.closest( '[class*="wp-block-"]' ) ?? e;
		const name = [ ...part.classList ].find( ( c ) => c.startsWith( 'wp-block-' ) ) ?? part.className;
		if ( all || known.includes( name ) ) {
			part.setAttribute( mark, '' );
		}
		known.includes( name ) || names.add( name );
	}
	return [ ...names ];
}

// Waits for an open live page to finish loading. `turn` is which opening this is: until the last, a page still showing a placeholder throws
// for another (`again`, lib/page-fonts.mjs::onFreshPage); on the last its parts are marked and named, and the rest of the page is read.
export async function placeholdersGone( page, { address, turn = 1, tries = FONT_TRIES, polls = POLLS, log = () => {} } ) {
	const known = [ ...( given.get( address ) ?? [] ) ];
	const left = ( all = false ) => page.evaluate( unloadedInPage, [ PLACEHOLDER, UNLOADED, known, all ] );
	let names = await left();
	for ( let i = 0; i < polls && names.length; i++ ) {
		await page.waitForTimeout( POLL_MS );
		names = await left();
	}
	if ( ! names.length ) {
		return [];
	}
	if ( turn < tries ) {
		throw Object.assign( new Error( `the live page still shows a loading placeholder for ${ names.join( ', ' ) }` ), { again: true } );
	}
	await left( true );
	given.set( address, new Set( [ ...known, ...names ] ) );
	log( `${ address }: ${ names.join( ', ' ) } still a loading placeholder after ${ tries } tries, so left out` );
	return names;
}
