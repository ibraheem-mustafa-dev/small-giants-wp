// The chosen card of a row of choice cards whose draft marks the choice by its look alone (a locator group's `probe: choose`,
// data/part-locators.json: the checkout's delivery cards, where no card carries aria-pressed, aria-checked or aria-selected). A read of
// the page as it opens finds cards that look different and cannot tell the chosen look from the resting one. The probe presses a card
// and compares the looks before and after: the card pressed takes the chosen look, and the card that gives it up was the chosen one.
// `found` gains `option-chosen`, that card as the page first showed it. Nothing is added where the draft names its chosen card, where
// the cards all look alike, or where no press moves a look from one card to another.
// Each instance in `found` carries its `key` (lib/fill-part-look-page.mjs::findPartsInPage's pathOf).
import { selectorOfKey } from './part-look-hover.mjs';
import { findPartsInPage } from './fill-part-look.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter, ACTION_MS } from '../../parity/lib/devtools.mjs';

const LOOK = [ 'background-color', 'color', 'box-shadow', 'border-top-color', 'border-top-width', 'border-top-style' ];
const lookOf = ( card ) => LOOK.map( ( p ) => card.styles[ p ] ?? '' ).join( '|' );

// The index of the card that was chosen, from every card's look before and after the card at `pressed` was pressed: the one other card
// whose look changed, when the pressed card now wears what it wore. -1 where the press says nothing (the chosen card pressed again).
export function chosenBefore( before, after, pressed ) {
	const gave = before.map( ( look, i ) => i ).filter( ( i ) => i !== pressed && before[ i ] !== after[ i ] );
	return 1 === gave.length && before.length === after.length && after[ pressed ] === before[ gave[ 0 ] ] && before[ pressed ] !== after[ pressed ] ? gave[ 0 ] : -1;
}

// Adds `option-chosen` to `found` (changed in place) when a press proved which card it is, and returns that card's index, else -1. The
// page is left pressed, so the caller reads nothing else from it afterwards.
export async function readChoose( { page, found, spec, pages, settleMs = 500, find = findPartsInPage, log = () => {} } ) {
	const cards = found.option || [];
	const before = cards.map( lookOf );
	if ( cards.length < 2 || found[ 'option-chosen' ]?.length || 1 === new Set( before ).size ) {
		return -1;
	}
	for ( const [ i, card ] of cards.entries() ) {
		const selector = selectorOfKey( card.key );
		if ( ! selector ) {
			continue;
		}
		try {
			await page.locator( selector ).first().click( { timeout: ACTION_MS } );
			// The pointer leaves the card, so the look read is the chosen one and not the hovered one.
			await page.mouse.move( 0, 0 );
			await settleAfter( page, settleMs );
			const again = await page.evaluate( find, { spec, names: [ 'option' ], props: LOOK, pages, pxTol: PX_TOL } );
			const chosen = chosenBefore( before, ( again.option || [] ).map( lookOf ), i );
			if ( chosen >= 0 ) {
				found[ 'option-chosen' ] = [ cards[ chosen ] ];
				return chosen;
			}
		} catch ( e ) {
			log( `press of the choice card (${ card.key }) not read: ${ e.message.split( '\n' )[ 0 ] }` );
			return -1;
		}
	}
	return -1;
}
