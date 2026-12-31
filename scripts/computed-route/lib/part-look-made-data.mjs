// A view the draft draws only for the data a visitor has made (a saved list holding items) is read by making that data the draft's own way:
// from the view while it is empty, its own button leads to the items, two are kept by the control a product card keeps one with, and the
// view is opened again and read. The data lives in the draft's memory, so this comes after every read of the view as it opens.
import { findPartsInPage } from './fill-part-look.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

// The tab whose view lists another component's cards and shows its empty state (lib/part-look-signed-in.mjs::tabRecord), or -1.
export const emptyListAt = ( tabs ) => ( tabs || [] ).findIndex( ( t ) => t.list && t.empty );

// Makes the data and reads the view. `open( i )` opens tab i, `leave( words )` presses the empty view's button, `keys()` gives the keys of
// the keep controls on the items now shown, `press( key )` presses one, `back()` returns to the account, `read()` reads the view's parts.
// Keeps `count` items (two, so a count of them reads as a plural). Returns whether the view was read; says why where it was not.
export async function readMadeList( { tabs, count, open, leave, keys, press, back, read, notes, width } ) {
	const at = emptyListAt( tabs );
	if ( at < 0 ) {
		return false;
	}
	const skip = ( why ) => {
		notes.push( `the list of tab ${ at + 1 } is not read with items in it at ${ width }px: ${ why }` );
		return false;
	};
	if ( ! await open( at ) || ! await leave( tabs[ at ].empty.at( -1 ) ) ) {
		return skip( 'its empty state has no button to press' );
	}
	let kept = 0;
	for ( const key of ( await keys() ).slice( 0, count ) ) {
		kept += await press( key ) ? 1 : 0;
	}
	if ( ! kept ) {
		return skip( 'the items its button leads to have no control that keeps one' );
	}
	await back();
	if ( ! await open( at ) ) {
		return skip( 'it could not be opened again' );
	}
	await read();
	return true;
}

// In-page: presses the shown button or link of the main content whose words are `words`. Returns whether there was one.
export function pressWordsInPage( words ) {
	const main = document.querySelector( 'main' ) || document.body;
	const el = [ ...main.querySelectorAll( 'button, a, [role=button]' ) ].find( ( c ) => c.getBoundingClientRect().height > 0 && c.textContent.replace( /\s+/g, ' ' ).trim() === words );
	el?.click();
	return !! el;
}

// The made-data read on a signed-in page of the draft. `made` is { spec, press, count }: `press` names the part of `spec` (a locator
// group's anchors and parts) that keeps an item; `run` is lib/part-look-run.mjs::runOpeningSteps. `args` are findPartsInPage's own beside the spec and names; `click( key )` presses an element by its key.
export async function makeAndRead( { page, made, run, tabs, open, click, read, args, mainFile, goto, notes, width } ) {
	const settle = () => settleAfter( page, 900 );
	return readMadeList( {
		tabs, notes, width, open, read,
		count: made.count ?? 2,
		leave: async ( words ) => {
			// Where the account is, so the page can go back to it.
			await run( page, { init: 'window.__madeFrom = L.state?.page ?? null;' } );
			const pressed = await page.evaluate( pressWordsInPage, words );
			pressed && await settle();
			return pressed;
		},
		keys: async () => ( ( await page.evaluate( findPartsInPage, { ...args, spec: made.spec, names: [ made.press ] } ) )[ made.press ] || [] ).map( ( i ) => i.key ),
		press: click,
		back: async () => {
			const from = await page.evaluate( () => window.__madeFrom ?? null );
			// A draft of one page changes view in its own logic and keeps the data; a draft of several keeps it in its storage.
			await ( from ? run( page, { init: `'function' === typeof L.go ? L.go( ${ JSON.stringify( from ) } ) : L.setState( { page: ${ JSON.stringify( from ) } } );` } ) : goto( mainFile ) );
			await settle();
		},
	} );
}
