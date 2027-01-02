// What the draft does when its own add-to-bag button is pressed (Spec 48 FR-48-87, FR-48-61), found by pressing the button and
// watching the page, never by the name of a function in the draft. One press answers: whether a drawer opens, whether a floating message
// shows (and how it looks), and, pressed a second time, whether two identical items stay two lines or merge into one.
//
//   pressPages     pure: the draft pages to press on, the product page first, each with the route that opens it
//   pageAddress    pure: the address of one of them on a served draft
//   observeAdd     opens nothing: presses the add button on a loaded page and returns what changed
//   decideLines    pure: 'separate' | 'merge' | null from the basket lists before, after one press and after two
//   runAddPress    the first page whose button adds something, read once
//   addPressWrites pure: the read as Fill's writes onto the basket block (data/shop-options.json `addPress`)
//
// The same step reads what the draft's add buttons say once the item is in (readAddedWords): the product page's button, the bar that
// floats over it and the shop's card, each with how long its words stay. Fill writes them on the buy box and the product card.
//
// The record of a run is `sites/<client>/build/add-press.json` (ADD_PRESS_FILE): Fill reads it (the basket block's settings) and the
// shop step reads it (`sgs_shop_separate_bag_lines`, lib/site-build-shop-options.mjs).
import fs from 'node:fs';
import path from 'node:path';
const chromium = { launch: async ( ...a ) => { const { chromium: real } = await import( 'playwright' ); return real.launch( ...a ); } }; // loaded when a browser is first opened
import { applyStateRoute, isEntryRoute, stateRouteHash } from './state-route.mjs';
import { hasShop } from './site-run-toast.mjs';
import { gotoRetrying } from './goto-retry.mjs';
import { loadDraft } from './draft-boot.mjs';
import { setAttr } from './tree.mjs';

export const ADD_PRESS_FILE = 'add-press.json';
export const ADD_PRESS = 'add-press';

const DECISIONS = new URL( '../data/skeleton-decisions.json', import.meta.url );
const SHOP_DATA = new URL( '../data/shop-options.json', import.meta.url );
const read = ( url ) => JSON.parse( fs.readFileSync( url, 'utf8' ) );

// The words that name an add-to-bag button, from the skeleton decisions (never typed here): { patterns, flags }.
export function addWords( decisions = read( DECISIONS ) ) {
	const words = decisions.rules?.choiceFlow?.addToBag?.words;
	return { patterns: words?.patterns || [], flags: words?.flags || 'i' };
}

// The order pages are tried in: the product page's button is the plainest add, then the shop's cards, then any other page.
const RANK = { 'single-product': 0, 'archive-product': 1 };
const rankOf = ( entry ) => ( 'product' === entry?.target?.postType ? 0 : RANK[ entry?.target?.template ] ?? 2 );

// The pages to press on: every surface whose intake record is a page with a draft, one per route, in rank order.
export function pressPages( { surfaces, skeletons = {} } ) {
	const seen = new Set();
	const pages = [];
	for ( const [ key, entry ] of Object.entries( surfaces || {} ).sort( ( a, b ) => rankOf( a[ 1 ] ) - rankOf( b[ 1 ] ) ) ) {
		const record = skeletons[ entry?.intakeSurface ];
		if ( ! entry?.draftDir || 'page' !== record?.kind ) {
			continue;
		}
		const route = record.route ?? null;
		const at = `${ entry.draftDir }|${ entry.draftIndex }|${ route }`;
		if ( ! seen.has( at ) ) {
			seen.add( at );
			pages.push( { key, entry, route, kind: [ 'product', 'shop' ][ rankOf( entry ) ] ?? 'page' } );
		}
	}
	return pages;
}

// The address of a route on a served draft: a state-page draft opens a route by its state (lib/state-route.mjs), any other by its url.
export function pageAddress( served, route, adapter ) {
	if ( isEntryRoute( route ) ) {
		return served;
	}
	return 'state-page' === adapter ? `${ served.split( '#' )[ 0 ] }#${ stateRouteHash( route ) }` : new URL( route, served ).href;
}

// In the page: whether an element is drawn and on screen.
const ON_SCREEN = `( el ) => {
	if ( ! el.getClientRects().length || 'visible' !== getComputedStyle( el ).visibility ) { return null; }
	for ( let n = el; n && 1 === n.nodeType; n = n.parentElement ) {
		if ( Number( getComputedStyle( n ).opacity ) < 0.05 ) { return null; }
	}
	const r = el.getBoundingClientRect();
	const width = Math.min( r.right, window.innerWidth ) - Math.max( r.left, 0 );
	const height = Math.min( r.bottom, window.innerHeight ) - Math.max( r.top, 0 );
	return width > 1 && height > 1 ? { width, height } : null;
}`;

// In the page: marks what floats on screen, and what the status regions already say, before the press.
export function markBefore( onScreen ) {
	const shown = eval( onScreen );
	for ( const el of document.body.querySelectorAll( '*' ) ) {
		'fixed' === getComputedStyle( el ).position && shown( el ) && el.setAttribute( 'data-sgs-before', '' );
	}
	for ( const el of document.querySelectorAll( '[role="status"], [aria-live]' ) ) {
		el.setAttribute( 'data-sgs-said', el.textContent.replace( /\s+/g, ' ' ).trim() );
	}
}

// In the page: what appeared since markBefore. A drawer is a new floating box most of the screen high that holds words; a message is a
// status region saying something new, else a new small floating box with words, outside any drawer. The message is marked for reading.
export function seenAfter( onScreen ) {
	const shown = eval( onScreen );
	const floats = ( el ) => {
		for ( let n = el; n && n !== document.body; n = n.parentElement ) {
			if ( 'fixed' === getComputedStyle( n ).position ) {
				return true;
			}
		}
		return false;
	};
	const fresh = [ ...document.body.querySelectorAll( '*' ) ].filter( ( el ) => ! el.hasAttribute( 'data-sgs-before' ) && 'fixed' === getComputedStyle( el ).position && shown( el ) && el.textContent.trim() );
	const drawer = fresh.find( ( el ) => {
		const box = shown( el );
		return box.height >= 0.6 * window.innerHeight && box.width >= 200;
	} );
	const small = ( el ) => shown( el ) && shown( el ).height < 0.4 * window.innerHeight && ! drawer?.contains( el ) && ! el.contains( drawer || null );
	const status = [ ...document.querySelectorAll( '[role="status"], [aria-live]' ) ].find( ( el ) => {
		const said = el.textContent.replace( /\s+/g, ' ' ).trim();
		return said && said !== el.getAttribute( 'data-sgs-said' ) && small( el ) && floats( el );
	} );
	const message = status || fresh.find( small );
	document.querySelectorAll( '[data-sgs-message]' ).forEach( ( el ) => el.removeAttribute( 'data-sgs-message' ) );
	message?.setAttribute( 'data-sgs-message', '' );
	return { drawer: Boolean( drawer ), message: Boolean( message ) };
}

// In the page: the marked message as computed styles of its box, its words, its action link and its icon disc. `lines`
// (lib/fill-declared.mjs::LINE_SOURCES): a line width that is a fraction of a px is read as the draft states it.
export function readMessage( { props, lines = null } ) {
	const el = document.querySelector( '[data-sgs-message]' );
	if ( ! el ) {
		return null;
	}
	// eslint-disable-next-line no-new-func
	const lineStyles = lines ? new Function( `return ( ${ lines.styles } )` )() : null;
	const style = ( e ) => {
		if ( ! e ) {
			return null;
		}
		const styles = Object.fromEntries( props.map( ( p ) => [ p, getComputedStyle( e ).getPropertyValue( p ) ] ) );
		return lineStyles ? lineStyles( e, styles, lines.line ) : styles;
	};
	const leaves = [ ...el.querySelectorAll( '*' ) ].filter( ( e ) => 0 === e.children.length && e.textContent.trim() );
	const action = [ ...el.querySelectorAll( 'a, button' ) ].find( ( e ) => e.textContent.trim().length > 1 );
	const message = leaves.find( ( e ) => e !== action && ! action?.contains( e ) && e.textContent.trim().length > 3 );
	// The icon disc: a leaf-level box beside the message with a size of its own, holding a glyph.
	const icon = [ ...el.querySelectorAll( '*' ) ].find( ( e ) => e !== message && e !== action && ! e.contains( message ) && ! e.contains( action || null ) && ( e.querySelector( 'svg' ) || e.textContent.trim().length <= 2 ) && parseFloat( getComputedStyle( e ).width ) <= 48 );
	// The glyph's own size: the picture's width, else the letter's font size.
	const glyph = icon?.querySelector( 'svg' );
	const iconSize = icon ? ( glyph ? getComputedStyle( glyph ).width : getComputedStyle( icon ).fontSize ) : null;
	// What places the message on screen: itself or the nearest fixed element round it, its distance from the bottom edge and
	// whether it sits in the lower half.
	let holder = el;
	while ( holder && holder !== document.body && 'fixed' !== getComputedStyle( holder ).position ) {
		holder = holder.parentElement;
	}
	const rect = holder?.getBoundingClientRect();
	const place = holder && holder !== document.body ? { bottom: getComputedStyle( holder ).bottom, lower: rect.top + rect.height / 2 > window.innerHeight / 2 } : null;
	// The first motion on the message or what places it: how long the draft keeps it.
	const duration = [ el, holder ].map( ( e ) => e && getComputedStyle( e ).animationDuration.split( ',' )[ 0 ].trim() ).find( ( d ) => d && '0s' !== d ) ?? '0s';
	action?.setAttribute( 'data-sgs-action', '' );
	return { text: el.textContent.replace( /\s+/g, ' ' ).trim(), words: message ? message.textContent : '', box: style( el ), message: style( message ), action: style( action ), icon: style( icon ), actionText: action ? action.textContent.trim() : '', iconSize, place, duration };
}

// In the page: presses the add button and returns its words, or null when none is drawn. The first press takes a button before a link and
// page content before anything floating. The second presses the same button, whatever it says by then, or (the page redrew it) one with
// the same words; never a different button, which would add a different item.
export function pressAdd( { patterns, flags, again } ) {
	const re = patterns.map( ( p ) => new RegExp( p, flags ) );
	const words = ( el ) => String( el.innerText || el.value || el.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const live = ( el ) => el.getClientRects().length && 'visible' === getComputedStyle( el ).visibility && ! el.disabled && 'true' !== el.getAttribute( 'aria-disabled' );
	const usable = ( el ) => live( el ) && re.some( ( r ) => r.test( words( el ) ) );
	const floating = ( el ) => {
		for ( let n = el; n && n !== document.body; n = n.parentElement ) {
			if ( 'fixed' === getComputedStyle( n ).position ) {
				return true;
			}
		}
		return false;
	};
	const rank = ( el ) => ( floating( el ) ? 2 : 0 ) + ( 'A' === el.tagName ? 1 : 0 );
	const all = [ ...document.querySelectorAll( 'button, a[href], [role="button"], input[type="submit"], input[type="button"]' ) ].filter( usable ).sort( ( a, b ) => rank( a ) - rank( b ) );
	let button = all[ 0 ];
	if ( again ) {
		const marked = document.querySelector( '[data-sgs-pressed]' );
		button = marked && live( marked ) ? marked : all.find( ( el ) => words( el ) === window.sgsPressedWords );
	}
	if ( ! button ) {
		return null;
	}
	if ( ! again ) {
		button.setAttribute( 'data-sgs-pressed', '' );
		window.sgsPressedWords = words( button );
	}
	button.click();
	return window.sgsPressedWords;
}

// In the page: notes the words of every button that names an add, drawn or not, and follows what each says from now on: the first words
// that no longer name an add (a changed price still does), and when the old words come back. Read with wordsSeen.
export function watchWords( { patterns, flags } ) {
	const re = patterns.map( ( p ) => new RegExp( p, flags ) );
	const words = ( el ) => String( el.textContent || el.value || '' ).replace( /\s+/g, ' ' ).trim();
	const names = ( text ) => re.some( ( r ) => r.test( text ) );
	const floating = ( el ) => {
		for ( let n = el; n && n !== document.body; n = n.parentElement ) {
			if ( 'fixed' === getComputedStyle( n ).position ) {
				return true;
			}
		}
		return false;
	};
	window.sgsWords = [ ...document.querySelectorAll( 'button, a[href], [role="button"], input[type="submit"], input[type="button"]' ) ]
		.filter( ( el ) => names( words( el ) ) )
		.map( ( el ) => ( { el, from: words( el ), floating: floating( el ), to: null, at: 0, back: null } ) );
	new MutationObserver( () => {
		for ( const seen of window.sgsWords ) {
			const now = words( seen.el );
			if ( null === seen.to && now && now !== seen.from && ! names( now ) ) {
				seen.to = now;
				seen.at = performance.now();
			} else if ( null !== seen.to && null === seen.back && now === seen.from ) {
				seen.back = performance.now();
			}
		}
	} ).observe( document.body, { subtree: true, childList: true, characterData: true } );
}

// In the page: the buttons that changed their words since watchWords, each { words, floating, ms }; ms null where the words have stayed.
export function wordsSeen() {
	return window.sgsWords.filter( ( s ) => null !== s.to ).map( ( s ) => ( { words: s.to, floating: s.floating, ms: null === s.back ? null : Math.round( ( s.back - s.at ) / 100 ) * 100 } ) );
}

// In the page: every list of objects the draft keeps, in its components' state and in the browser's storage, each item as its numbers.
export function snapshotLists() {
	const out = {};
	const object = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );
	const numbers = ( value, at, into, depth ) => {
		if ( 'number' === typeof value ) {
			into[ at ] = value;
		} else if ( depth < 4 && value && 'object' === typeof value ) {
			Object.keys( value ).forEach( ( k ) => numbers( value[ k ], `${ at }.${ k }`, into, depth + 1 ) );
		}
		return into;
	};
	const walk = ( value, at, depth ) => {
		if ( Array.isArray( value ) ) {
			if ( value.every( object ) ) {
				out[ at ] = value.map( ( item ) => numbers( item, '', {}, 0 ) );
			}
		} else if ( object( value ) && depth < 4 ) {
			Object.keys( value ).forEach( ( k ) => walk( value[ k ], `${ at }.${ k }`, depth + 1 ) );
		}
	};
	for ( const name of [ 'localStorage', 'sessionStorage' ] ) {
		let store = null;
		try {
			store = window[ name ];
		} catch ( e ) {
			continue; // A page with no origin of its own has no storage to keep a basket in.
		}
		for ( let i = 0; i < store.length; i++ ) {
			const key = store.key( i );
			try {
				walk( JSON.parse( store.getItem( key ) ), `${ name }:${ key }`, 0 );
			} catch ( e ) {
				continue;
			}
		}
	}
	const root = document.getElementById( 'dc-root' );
	const key = root && Object.keys( root ).find( ( k ) => k.startsWith( '__reactContainer' ) );
	const stack = key ? [ root[ key ] ] : [];
	while ( stack.length ) {
		const fibre = stack.pop();
		const logic = fibre.stateNode?.logic;
		if ( logic?.state ) {
			// Each component instance is numbered when first seen, so a component mounted by the press does not renumber the others.
			window.sgsPressCount ??= 0;
			logic.sgsPressId ??= ++window.sgsPressCount;
			walk( logic.state, `state:${ logic.sgsPressId }`, 0 );
		}
		fibre.sibling && stack.push( fibre.sibling );
		fibre.child && stack.push( fibre.child );
	}
	return out;
}

const increased = ( before, after ) => after.some( ( item, i ) => before[ i ] && Object.entries( item ).some( ( [ k, n ] ) => n > before[ i ][ k ] ) );
// Whether a press added to a list: a new item, or (same items) a number that went up.
const addedTo = ( before = [], after = [] ) => after.length > before.length || ( after.length === before.length && increased( before, after ) );

// Whether any basket list took the first press.
export const tookThePress = ( none, one ) => Object.entries( one || {} ).some( ( [ at, list ] ) => addedTo( none?.[ at ], list ) );

// The draft's lines for two identical presses: 'separate' (a second line), 'merge' (the same lines, a number up) or null (no list
// answers, or two lists disagree). `none`, `one`, `two`: snapshotLists before, after one press and after two.
export function decideLines( none, one, two ) {
	const verdicts = new Set();
	for ( const [ at, after ] of Object.entries( two || {} ) ) {
		const first = one?.[ at ];
		if ( ! first || ! addedTo( none?.[ at ], first ) ) {
			continue;
		}
		if ( after.length > first.length && first.length > ( none?.[ at ]?.length || 0 ) ) {
			verdicts.add( 'separate' );
		} else if ( after.length === first.length && increased( first, after ) ) {
			verdicts.add( 'merge' );
		}
	}
	return 1 === verdicts.size ? [ ...verdicts ][ 0 ] : null;
}

// In the page: the marked action's computed styles, read while the pointer is on it.
export function readStyles( { selector, props } ) {
	const el = document.querySelector( selector );
	return el ? Object.fromEntries( props.map( ( p ) => [ p, getComputedStyle( el ).getPropertyValue( p ) ] ) ) : null;
}

const ACTION = '[data-sgs-message] [data-sgs-action]';

// The message's action with the pointer on it (read once its own transition has run), or null where it cannot be pointed at (the
// message has closed, or it draws no action).
async function actionUnderPointer( page, props, settle = 400 ) {
	try {
		await page.hover( ACTION, { force: true, timeout: 1000 } );
		await page.waitForTimeout( settle );
		const styles = await page.evaluate( readStyles, { selector: ACTION, props } );
		await page.mouse.move( 0, 0 );
		return styles;
	} catch {
		return null;
	}
}

// Presses the add button of a loaded page and watches. `lines`: press a second time and judge the lines (false: the message only).
// Returns { found: false, why } when no button is drawn or the press adds nothing, else
// { found: true, pressed, drawerOpens, message, read, lines } (`read`: the message's styles, null with no message).
export async function observeAdd( page, { words = addWords(), props = [], lines = true, wait = 1000, lineSources = null } = {} ) {
	await page.evaluate( markBefore, ON_SCREEN );
	const none = await page.evaluate( snapshotLists );
	const pressed = await page.evaluate( pressAdd, { ...words, again: false } );
	if ( null === pressed ) {
		return { found: false, why: 'no add-to-bag button is drawn' };
	}
	// A deliberate dwell: a drawer or message the press raises is drawn within this time, so its absence is the answer.
	await page.waitForTimeout( wait );
	const seen = await page.evaluate( seenAfter, ON_SCREEN );
	const message = seen.message ? await page.evaluate( readMessage, { props, lines: lineSources } ) : null;
	// A read that asks for styles also asks how the action looks under the pointer.
	message && props.length && message.action && ( message.actionHover = await actionUnderPointer( page, props ) );
	const one = await page.evaluate( snapshotLists );
	if ( ! tookThePress( none, one ) && ( ! seen.message || seen.drawer ) ) {
		return { found: false, why: `pressing "${ pressed }" added nothing the draft keeps` };
	}
	const out = { found: true, pressed, drawerOpens: seen.drawer, message: seen.message, read: message, lines: null };
	if ( ! lines ) {
		return out;
	}
	// The draft's own message is left to close before the second press.
	await page.waitForTimeout( 2 * wait );
	await page.evaluate( pressAdd, { ...words, again: true } );
	await page.waitForTimeout( wait );
	out.lines = decideLines( none, one, await page.evaluate( snapshotLists ) );
	return out;
}

// Opens one address in a new context and observes its add button. A press that leaves the page is no answer.
export async function observeAt( browser, address, { width = 1440, settle = 3000, ...options } = {} ) {
	const context = await browser.newContext( { viewport: { width, height: 900 } } );
	try {
		const page = await context.newPage();
		await loadDraft( page, () => gotoRetrying( page, address, { waitUntil: 'load' } ), { what: `add press ${ width }px` } );
		await applyStateRoute( page );
		await page.waitForTimeout( settle );
		return await observeAdd( page, options );
	} catch ( e ) {
		// A draft that did not load says nothing about its add button.
		if ( 'DraftLoadError' === e.name ) {
			throw e;
		}
		return { found: false, why: String( e.message || e ).split( '\n' )[ 0 ] };
	} finally {
		await context.close();
	}
}

// Opens one address at one width, presses its add button and returns what wordsSeen answers, waiting up to `limit` for changed words to
// go back. No button, or a page the press leaves, answers nothing.
export async function watchAt( browser, address, { width = 1440, settle = 3000, limit = 5000, words = addWords() } = {} ) {
	let context = null;
	try {
		context = await browser.newContext( { viewport: { width, height: 900 } } );
		const page = await context.newPage();
		await loadDraft( page, () => gotoRetrying( page, address, { waitUntil: 'load' } ), { what: `added words ${ width }px` } );
		await applyStateRoute( page );
		await page.waitForTimeout( settle );
		await page.evaluate( watchWords, words );
		if ( null === await page.evaluate( pressAdd, { ...words, again: false } ) ) {
			return [];
		}
		for ( let waited = 0; waited < limit; waited += 250 ) {
			await page.waitForTimeout( 250 );
			const seen = await page.evaluate( wordsSeen );
			// Words still unchanged after a second, or changed and gone back, are the whole answer.
			if ( waited >= 750 && seen.every( ( s ) => null !== s.ms ) ) {
				break;
			}
		}
		return await page.evaluate( wordsSeen );
	} catch ( e ) {
		if ( 'DraftLoadError' === e.name ) {
			throw e;
		}
		return [];
	} finally {
		await context?.close();
	}
}

// The words the draft's add buttons say after an add: { button?, bar?, card? }, each { words, ms }. The product page is pressed at a
// phone's width, where its own button and the bar floating over it are both drawn; the shop's card at a desktop's.
export async function readAddedWords( { browser, pages, watch = watchAt } ) {
	const added = {};
	const at = ( kind ) => pages.find( ( p ) => p.kind === kind );
	for ( const { words, floating, ms } of at( 'product' ) ? await watch( browser, at( 'product' ).address, { width: 390 } ) : [] ) {
		added[ floating ? 'bar' : 'button' ] ??= { words, ms };
	}
	const card = at( 'shop' ) ? ( await watch( browser, at( 'shop' ).address, { width: 1440 } ) ).find( ( s ) => ! s.floating ) : null;
	card && ( added.card = { words: card.words, ms: card.ms } );
	return added;
}

// The first of `pages` ([ { key, address, kind } ]) whose add button adds something: { found: true, page, address, pressed, drawerOpens,
// message, lines, added, tried }; else { found: false, why, tried }.
export async function runAddPress( { browser, pages, observe = observeAt, watch = watchAt } ) {
	const tried = [];
	for ( const { key, address } of pages ) {
		const seen = await observe( browser, address, {} );
		if ( seen.found ) {
			const { read: _styles, ...answer } = seen;
			const added = await readAddedWords( { browser, pages, watch } );
			return { ...answer, page: key, address, ...( Object.keys( added ).length && { added } ), tried };
		}
		tried.push( `${ key }: ${ seen.why }` );
	}
	return { found: false, why: tried.length ? 'no draft page\'s add button added anything' : 'the draft has no page to press on', tried };
}

// What one record says, in a line.
export const pressSummary = ( r ) => ( r.found
	? `"${ r.pressed }" on ${ r.page }: drawer ${ r.drawerOpens ? 'opens' : 'stays shut' }, message ${ r.message ? 'shows' : 'does not show' }${ Object.entries( r.added || {} ).map( ( [ place, a ] ) => `, ${ place } then says "${ a.words }"` ).join( '' ) }, two identical items ${ { separate: 'stay two lines', merge: 'merge into one' }[ r.lines ] || 'could not be judged' }`
	: `${ r.why } (${ r.tried.join( '; ' ) })` );

// Whether a site run takes the read: its fill stage uses the record, and only a client with a shop has a button to press.
export const addPressDue = ( { stages, rows } ) => stages.includes( 'fill' ) && hasShop( rows );

// The step of a site run: presses on `pages` ([ { key, url } ]), writes the record and returns { ok, line }. A draft with no
// answer is not a failure of the run: the record says why and nothing is written from it.
export async function addPressStep( { buildDir, pages, launch = () => chromium.launch( { headless: true } ), press = runAddPress } ) {
	const browser = await launch();
	try {
		const record = await press( { browser, pages: pages.map( ( p ) => ( { key: p.key, kind: p.kind, address: p.url } ) ) } );
		writeAddPress( buildDir, record );
		return { ok: true, line: pressSummary( record ) };
	} finally {
		await browser.close();
	}
}

export function writeAddPress( buildDir, record ) {
	fs.mkdirSync( buildDir, { recursive: true } );
	fs.writeFileSync( path.join( buildDir, ADD_PRESS_FILE ), `${ JSON.stringify( record, null, 2 ) }\n` );
}

export function loadAddPress( buildDir ) {
	const file = path.join( buildDir, ADD_PRESS_FILE );
	return fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null;
}

// The settings the press answers, as Fill's content writes on every node of each setting's block (data/shop-options.json `addPress`):
// the basket block's switches (`settings`: the answer each follows, the answer that changes it from the block's default and the value
// then written) and the words a buy box or a product card says after an add (`words`: the place read, and for a card the setting that
// holds how long they stay). nodes, flat, refOf, attrExists, writes: as lib/fill-shop-parts.mjs::shopPartWrites. Returns
// { writes, unmapped, notes }.
export function addPressWrites( { record, nodes, flat, refOf, attrExists, writes: prior = [], table = read( SHOP_DATA ).addPress } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	if ( ! record?.found ) {
		return out;
	}
	const answers = table.settings.filter( ( s ) => record[ s.answer ] === s.when )
		.map( ( { answer, when, attr, value } ) => ( { block: table.block, attr, value, said: `${ answer } is ${ when }` } ) );
	for ( const { place, block, attr, unlessSameAs, timeAttr, timeDefault } of table.words || [] ) {
		const seen = record.added?.[ place ];
		if ( ! seen?.words || record.added[ unlessSameAs ]?.words === seen.words ) {
			continue;
		}
		const said = `the ${ place } then says "${ seen.words }"`;
		// A setting with no time of its own keeps its words until a choice changes, so words the draft takes back have no home.
		if ( ! timeAttr && null !== seen.ms ) {
			out.unmapped.push( { node: '', block, slot: '', property: '(content)', value: JSON.stringify( seen.words ), state: null, reason: `${ said } for ${ seen.ms } ms, and ${ block } keeps ${ attr } until a choice changes` } );
			continue;
		}
		answers.push( { block, attr, value: seen.words, said } );
		// 0 keeps a card's words.
		timeAttr && ( seen.ms ?? 0 ) !== timeDefault && answers.push( { block, attr: timeAttr, value: seen.ms ?? 0, said: `${ said } for ${ seen.ms ?? 'good' } ms` } );
	}
	for ( const { block, attr, value, said } of answers ) {
		for ( const home of nodes.filter( ( n ) => n.name === block ) ) {
			const node = flat[ home.index ];
			const row = { node: refOf( node ), block, slot: '', property: '(content)', value: JSON.stringify( value ), state: null };
			const note = `pressing the draft's "${ record.pressed }" button: ${ said }`;
			const held = node.attributes?.[ attr ];
			if ( ! attrExists( block, attr ) ) {
				out.unmapped.push( { ...row, reason: `${ note }, and ${ block } has no ${ attr } setting to say so` } );
			} else if ( undefined !== held && held !== value ) {
				const writer = prior.findLast( ( w ) => w.index === home.index && w.attr === attr );
				out.unmapped.push( { ...row, reason: `conflict: ${ attr } already holds ${ JSON.stringify( held ) }${ writer ? ` (written by ${ writer.how })` : '' }; ${ note }` } );
			} else if ( held !== value ) {
				const { before, after } = setAttr( node, { attr, value } );
				out.writes.push( { node: row.node, index: home.index, block, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'add-press', note } );
			}
		}
	}
	return out;
}
