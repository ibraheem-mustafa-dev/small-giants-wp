// The parts a page draws only after a press (a locator's `revealedBy`, data/part-locators.json: the card a folded order summary bar opens).
// The read of the page as it opens takes nothing for such a part, whatever its structure matches there; this probe presses the revealer
// wherever it is located, reads the page again, takes each revealed part's elements that were not on show before the press, and presses the
// revealer again so the page closes. A width that draws no revealer reads no revealed part.
import { selectorOfKey } from './part-look-hover.mjs';
import { findPartsInPage } from './fill-part-look.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter, ACTION_MS } from '../../parity/lib/devtools.mjs';

// Changes `found` in place and returns the names of the parts the presses added.
export async function readReveal( { page, found, spec, names, props, pages, keyOf, settleMs = 500, find = findPartsInPage, log = () => {} } ) {
	const revealed = names.filter( ( name ) => spec.parts?.[ name ]?.revealedBy );
	revealed.forEach( ( name ) => ( found[ name ] = [] ) );
	const added = [];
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
			for ( const name of revealed.filter( ( part ) => spec.parts[ part ].revealedBy === revealer ) ) {
				const fresh = [];
				for ( const instance of again[ name ] ?? [] ) {
					const at = selectorOfKey( instance.key );
					if ( at && ! await page.locator( at ).first().evaluate( ( el ) => !! el.sgsShownBefore ) ) {
						fresh.push( instance );
					}
				}
				if ( fresh.length ) {
					found[ name ] = fresh;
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
