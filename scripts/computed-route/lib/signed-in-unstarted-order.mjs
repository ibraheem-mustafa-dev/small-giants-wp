// The unreached look of an order's progress steps (Spec 48 FR-48-136). A part whose copies take a look once reached
// (`reached` in data/part-live-selectors.json `beyondSettings`) draws the base look only on a copy the order has not got to. The
// draft's own practice orders may all be finished, so one order is also read in the first state of the draft's status table: the
// stored orders are set to that state, as a shopper's new order would be, and its steps after the first, which it has not reached,
// join the copies the look is read from. Only the looks use it: the words and the settings decided from them stay the first read's.
import { loadChromium } from './fill-read.mjs';
import { serveDraft } from './draft.mjs';
import { loadDraft as loadServed } from './draft-boot.mjs';
import { orderStatusModes } from './part-look-account-views.mjs';
import { menuInPage, openItemInPage, readView, signInDraft } from './part-look-signed-in.mjs';
import { runOpeningSteps } from './part-look-run.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

// The parts read on the unstarted order: each part whose own copies say which are reached. A part that takes its state from another
// part's copies keeps the first read's, so one part's unreached look is never written from another's.
export function reachedParts( beyond = {} ) {
	return Object.entries( beyond ).filter( ( [ part, entry ] ) => entry?.reached?.of === part ).map( ( [ part ] ) => part );
}

// The draft's status table as { first, keys }: the key of the first state in its progress order and every state's key, or null. The
// table is the one the account's status words are read from (lib/part-look-account-views.mjs::orderStatusModes).
export function orderStates( { idx, reads } ) {
	const first = orderStatusModes( { idx, reads, rows: [ { attr_name: 'orderStatusLabels' } ] } ).table?.[ 0 ]?.label;
	if ( undefined === first ) {
		return null;
	}
	const name = ( p ) => p.key?.name ?? p.key?.value;
	const labelOf = ( p ) => ( 'ArrayExpression' === p.value?.type ? p.value.elements[ 0 ]?.value : undefined );
	for ( const table of idx.all.filter( ( n ) => 'ObjectExpression' === n.type && n.properties.length >= 2 && n.properties.every( ( p ) => undefined !== labelOf( p ) ) ) ) {
		const hit = table.properties.find( ( p ) => labelOf( p ) === first );
		if ( hit ) {
			return { first: String( name( hit ) ), keys: table.properties.map( ( p ) => String( name( p ) ) ) };
		}
	}
	return null;
}

// In-page: sets every stored record holding one of the table's states to the first state. Returns how many it changed.
export function restateStoredInPage( { keys, first } ) {
	let changed = 0;
	const walk = ( value ) => {
		if ( ! value || 'object' !== typeof value ) {
			return;
		}
		for ( const [ name, held ] of Object.entries( value ) ) {
			if ( 'string' === typeof held && ! Array.isArray( value ) && keys.includes( held ) && held !== first ) {
				value[ name ] = first;
				changed++;
			} else {
				walk( held );
			}
		}
	};
	for ( const at of Object.keys( window.localStorage ) ) {
		let data = null;
		try {
			data = JSON.parse( window.localStorage.getItem( at ) );
		} catch {
			continue;
		}
		const before = changed;
		walk( data );
		changed > before && window.localStorage.setItem( at, JSON.stringify( data ) );
	}
	return changed;
}

// The looks' copies with the unstarted order's unreached ones (every step after its first) added after them, per part and width. A
// part or width the first read did not locate is left as it is. A lone unreached step is added twice, so it is never taken for the
// one copy the draft draws apart from the others (data/part-live-selectors.json `odd`).
export function withUnstarted( reads, unstarted ) {
	const out = { ...reads };
	for ( const [ width, found ] of Object.entries( unstarted || {} ) ) {
		for ( const [ part, list ] of Object.entries( found ) ) {
			const unreached = list.slice( 1 );
			if ( out[ part ]?.[ width ]?.length && unreached.length ) {
				out[ part ] = { ...out[ part ], [ width ]: [ ...out[ part ][ width ], ...unreached, ...( 1 === unreached.length ? unreached : [] ) ] };
			}
		}
	}
	return out;
}

// Reads the draft's first listed order in the first state at each of `widths`: { reads: { width: { part: [ instance ] } }, note }.
// `spec`, `parts`, `pages` are as readSignedInParts takes them; `names` is reachedParts' list and `table` orderStates' answer.
export async function readUnstartedOrder( { draftDir, mainFile, signinFile = null, signinRoute = null, spec, parts, pages, names, table, widths, log = () => {} } ) {
	const { chromium } = await loadChromium();
	const served = await serveDraft( draftDir, { index: mainFile } );
	const browser = await chromium.launch( { args: [ '--hide-scrollbars' ] } );
	const reads = {};
	let note = null;
	try {
		for ( const width of widths ) {
			const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
			try {
				const page = await ctx.newPage();
				const goto = async ( file ) => {
					await loadServed( page, () => page.goto( `${ served.url }${ encodeURIComponent( file ) }`, { waitUntil: 'load', timeout: 60000 } ), { what: `unstarted order ${ width }px`, log } );
					await settleAfter( page, 900 );
				};
				await signInDraft( { page, mainFile, signinFile, signinRoute, goto, openRoute: ( route ) => runOpeningSteps( page, { route } ) } );
				if ( ! await page.evaluate( restateStoredInPage, table ) ) {
					note = 'the draft stores no order whose state can be set to its first one, so the look of a step not yet reached is not read';
					break;
				}
				// A one-file draft comes back on its main file signed in, its account reached from the sign-in route as before.
				await goto( mainFile );
				signinRoute && await runOpeningSteps( page, { route: signinRoute } ) && log( `unstarted order ${ width }px: the account route did not open again` );
				const opened = await page.evaluate( menuInPage, { action: 'open', index: 0 } ) && ( await settleAfter( page, 700 ), await page.evaluate( openItemInPage ) );
				if ( ! opened ) {
					note = 'no order could be opened again in the draft, so the look of a step not yet reached is not read';
					break;
				}
				await settleAfter( page, 900 );
				const found = await readView( { page, width, view: 'unstarted', names, spec, parts, pages, reads: {}, filled: {}, views: {}, log } );
				reads[ width ] = Object.fromEntries( Object.entries( found ).filter( ( [ , l ] ) => l.length ) );
			} finally {
				await ctx.close();
			}
		}
	} finally {
		await browser.close();
		await served.close();
	}
	return { reads, note };
}
