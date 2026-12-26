// The parts a page draws only after a press (a locator's `revealedBy`, data/part-locators.json: the card a folded order summary bar opens).
// The read of the page as it opens takes nothing for such a part, whatever its structure matches there; this probe presses the revealer
// wherever it is located, reads the page again, takes each revealed part's elements that were not on show before the press, and presses the
// revealer again so the page closes. A width that draws no revealer reads no revealed part.
import { selectorOfKey } from './part-look-hover.mjs';
import { findPartsInPage } from './fill-part-look.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter, ACTION_MS } from '../../parity/lib/devtools.mjs';

// The reads of the page as it opens: without what was taken only from a press for a part the opening page draws nothing for. The rules
// that judge what a draft draws (content, mode and layout settings) read these.
export const shownAsOpened = ( reads ) => Object.fromEntries( Object.entries( reads ).map( ( [ part, byWidth ] ) => [ part, Object.fromEntries( Object.entries( byWidth ).map( ( [ w, list ] ) => [ w, list.filter( ( i ) => ! i.folded ) ] ) ) ] ) );

// Changes `found` in place and returns the names of the parts the presses added.
export async function readReveal( { page, found, spec, names, props, pages, keyOf, settleMs = 500, find = findPartsInPage, log = () => {} } ) {
	const revealed = names.filter( ( name ) => spec.parts?.[ name ]?.revealedBy );
	revealed.forEach( ( name ) => ( found[ name ] = [] ) );
	const added = [];
	const unread = names.filter( ( name ) => ! revealed.includes( name ) && ! found[ name ]?.length );
	for ( const revealer of new Set( revealed.map( ( name ) => spec.parts[ name ].revealedBy ) ) ) {
		const selector = found[ revealer ]?.[ 0 ] && selectorOfKey( found[ revealer ][ 0 ].key );
		if ( ! selector ) {
			continue;
		}
		try {
			await page.evaluate( () => document.querySelectorAll( '*' ).forEach( ( el ) => ( el.sgsShownBefore = el.checkVisibility( { visibilityProperty: true } ) ) ) );
			await page.locator( selector ).first().click( { timeout: ACTION_MS } );
			await settleAfter( page, settleMs );
			const again = await page.evaluate( find, { spec, names, props, pages, pxTol: PX_TOL, keyOf } );
			const behind = revealed.filter( ( part ) => spec.parts[ part ].revealedBy === revealer );
			for ( const name of [ ...behind, ...unread.filter( ( part ) => ! added.includes( part ) ) ] ) {
				const fresh = [];
				for ( const instance of again[ name ] ?? [] ) {
					const at = selectorOfKey( instance.key );
					if ( at && ! await page.locator( at ).first().evaluate( ( el ) => !! el.sgsShownBefore ) ) {
						fresh.push( instance );
					}
				}
				// A part the draft draws as the folded card itself (`foldedAs`) takes the card where it took nothing.
				const card = fresh.length || ! unread.includes( name ) ? [] : found[ spec.parts[ name ].foldedAs ] ?? [];
				if ( ! fresh.length && card.length ) {
					fresh.push( ...card );
				}
				if ( fresh.length ) {
					found[ name ] = behind.includes( name ) ? fresh : fresh.map( ( i ) => ( { ...i, folded: true } ) );
					added.push( name );
				}
			}
			await page.locator( selector ).first().click( { timeout: ACTION_MS } );
			await settleAfter( page, settleMs );
		} catch ( e ) {
			log( `press of ${ revealer } not read: ${ e.message.split( '\n' )[ 0 ] }` );
		}
	}
	return added;
}
