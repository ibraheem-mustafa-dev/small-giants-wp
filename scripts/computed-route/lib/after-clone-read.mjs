// Opens a page of the draft and the same page of the clone in one state, and reads both as a visitor sees them (parity/lib/visitor-read.mjs).
// Everything a reading depends on is made the same on both sides first: fonts there, entrances run, endless movement held at its start,
// loading placeholders gone, the page at its top, the mouse away. A page that never comes to rest says so instead of being compared.
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { guardDraft } from '../../parity/lib/draft-guard.mjs';
import { primeLive } from '../../parity/lib/prime.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { readVisitor } from '../../parity/lib/visitor-read.mjs';
import { countPage } from './after-clone-count.mjs';
import { serveInternet } from './draft-internet.mjs';
import { holdEndlessAnimations } from './ledger-page.mjs';
import { isMark, readLooks } from './after-clone-looks.mjs';

const RESOLVE = resolveFinder.toString();
const LOAD_MS = 45000;
// What the shop would store or send: a basket is the visitor's own (its requests go through); an order, a payment and a form's send are answered here.
const BASKET = /\/wc\/store\/(v1\/)?(cart|batch)|\/sgs\/v1\/cart\b|wc-ajax=(?!checkout)|add-to-cart/;
const ORDER = /\/checkout(\b|%2F)|wc-ajax=checkout|order-received/;
// Reading by POST: a list too long for an address.
const READS = /\/sgs\/v1\/[\w/-]*cards\b/;
export const ANSWER = JSON.stringify( { success: true, submissionId: 1, message: '', data: {} } );

export async function holdSends( page ) {
	await page.route( '**/*', ( route ) => {
		const q = route.request();
		const url = q.url();
		if ( /^(GET|HEAD|OPTIONS)$/.test( q.method() ) ) {
			return route.fallback();
		}
		const batch = /batch/.test( url ) && /checkout/.test( q.postData() ?? '' );
		const own = BASKET.test( `${ url } ${ q.postData()?.slice( 0, 2000 ) ?? '' }` ) && ! batch && ! ( ORDER.test( new URL( url ).pathname ) && ! /cart/.test( url ) );
		return own || READS.test( decodeURIComponent( url ) ) ? route.fallback() : route.fulfill( { status: 200, contentType: 'application/json', body: ANSWER } );
	} );
}

// In-page: marks the surface's own element as what is read, and the parts of it another surface owns.
function setRoot( [ find, not ] ) {
	const shown = ( e ) => {
		const r = e.getBoundingClientRect();
		return r.width > 0 && r.height > 0;
	};
	const all = [ ...document.querySelectorAll( find ) ];
	window.__visitorRoot = all.find( shown ) ?? null;
	const home = window.__rootHome;
	if ( window.__visitorRoot?.parentElement ) {
		window.__rootHome = { of: window.__visitorRoot.parentElement, beside: [ ...window.__visitorRoot.parentElement.children ].filter( ( e ) => e !== window.__visitorRoot ) };
	} else if ( home?.of.isConnected ) {
		// The page drew another part in the root's place (signing in does): that part is read, not what stood beside it all along.
		window.__visitorRoot = [ ...home.of.children ].filter( ( e ) => shown( e ) && ! home.beside.includes( e ) ).sort( ( a, b ) => b.getBoundingClientRect().height - a.getBoundingClientRect().height )[ 0 ] ?? null;
	}
	window.__pageRoot = window.__visitorRoot;
	window.__visitorNot = ( not ?? [] ).flatMap( ( s ) => {
		try {
			return [ ...document.querySelectorAll( s ) ];
		} catch {
			return [];
		}
	} );
	return { found: all.length, shown: !! window.__visitorRoot };
}
// A layer being read can lie inside such a part, and is read whole.
const outside = () => window.__visitorSeen.map( ( e, i ) => ( ( window.__visitorNot ?? [] ).some( ( x ) => x.contains( e ) && ! x.contains( window.__visitorRoot ) ) ? i : -1 ) ).filter( ( i ) => i >= 0 );

// In-page: what still says it is loading. A placeholder drawn for good is the page itself, so the wait has an end.
const loading = () => [ ...document.querySelectorAll( '[class*="skeleton"],[aria-busy="true"],[class*="is-loading"]' ) ].filter( ( e ) => {
	const r = e.getBoundingClientRect();
	return r.width > 4 && r.height > 4 && 'hidden' !== getComputedStyle( e ).visibility;
} ).length;

// In-page, before the page's own scripts: what a page does by itself every few seconds (a row that turns to its next card) can be held.
function holdable() {
	const every = window.setInterval.bind( window );
	window.setInterval = ( run, ms, ...rest ) => every( 'function' === typeof run && ms >= 2500 ? ( ...a ) => ( window.__held ? undefined : run( ...a ) ) : run, ms, ...rest );
}
// In-page: holds it, and puts every sideways row back at its start, so that both sides show the same cards.
async function startRows() {
	window.__held = true;
	const rows = [ ...document.querySelectorAll( '*' ) ].filter( ( e ) => e.scrollLeft && e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test( getComputedStyle( e ).overflowX ) );
	rows.forEach( ( e ) => e.scrollTo( { left: 0, behavior: 'instant' } ) );
	rows.length && await new Promise( ( r ) => setTimeout( r, 150 ) );
}

// While locked, a press that would take the page elsewhere leaves it where it is. The same page asked for again with another choice in its
// address (a shop's filter) is the press's own answer and goes through.
const samePage = ( to, now ) => {
	const [ a, b ] = [ new URL( to ), new URL( now ) ];
	return a.origin === b.origin && a.pathname.replace( /\/$/, '' ) === b.pathname.replace( /\/$/, '' );
};
const locks = new WeakMap();
export const setLock = async ( page, on ) => {
	if ( ! locks.has( page ) ) {
		await page.route( '**/*', ( route ) => ( locks.get( page ) && route.request().isNavigationRequest() && route.request().frame() === page.mainFrame() && ! ( 'GET' === route.request().method() && samePage( route.request().url(), page.url() ) ) ? route.abort( 'aborted' ) : route.fallback() ) );
	}
	locks.set( page, on );
};

// The requests a page has out: a press that changes the basket shows its result only once the shop has answered.
const out = new WeakMap();
const countRequests = ( page ) => {
	out.set( page, 0 );
	const own = ( q ) => /^(fetch|xhr)$/.test( q.resourceType() ) || ( q.isNavigationRequest() && q.frame() === page.mainFrame() );
	page.on( 'request', ( q ) => own( q ) && out.set( page, out.get( page ) + 1 ) );
	const back = ( q ) => own( q ) && out.set( page, Math.max( 0, out.get( page ) - 1 ) );
	page.on( 'requestfinished', back );
	page.on( 'requestfailed', back );
};
export async function answered( page, { quiet = 600, most = 12000 } = {} ) {
	const till = Date.now() + most;
	for ( let since = Date.now(); Date.now() < till && Date.now() - since < quiet; ) {
		await page.waitForTimeout( 80 );
		// A page being loaded anew cannot be asked yet.
		if ( out.get( page ) || await page.evaluate( loading ).catch( () => 1 ) ) {
			since = Date.now();
		}
	}
}

// Movement with an end is let run to it. A busy machine draws its first frame late, and a movement only starts with one: two frames are waited for,
// then whatever is running by then, for as long as it says it still has to run. What starts over and over later is not waited for.
// Then the part that is read has to hold one place, and everything in it one size, from one drawn frame to the next, whatever moves it: a script that
// slides a panel in runs no animation. A part that is itself carried by a movement without an end is held to its sizes alone, and `hold` is the limit.
export const still = ( page, most = 6000, hold = 1500 ) => page.evaluate( async ( { most, hold } ) => {
	const wait = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );
	const frames = () => Promise.race( [ new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) ), wait( 2000 ) ] );
	const ends = ( a ) => a.timeline === document.timeline && 'running' === a.playState && Number.isFinite( a.effect?.getComputedTiming?.().endTime ?? Infinity );
	const till = performance.now() + most;
	// A second look meets what the end of the first set going.
	for ( let look = 0; look < 2; look++ ) {
		await frames();
		const ran = document.getAnimations().filter( ends );
		while ( ran.some( ends ) && performance.now() < till ) {
			await wait( 50 );
		}
		if ( ! ran.length ) {
			break;
		}
	}
	const top = window.__visitorRoot?.isConnected ? window.__visitorRoot : document.body;
	const loops = ( a ) => 'running' === a.playState && Infinity === a.effect?.getComputedTiming?.().endTime && a.effect.target?.contains( top );
	const carried = document.getAnimations().some( loops );
	const print = () => {
		const r = top.getBoundingClientRect();
		return [ ...( carried ? [] : [ r.x, r.y, r.width, r.height ].map( ( v ) => v.toFixed( 1 ) ) ), ...[ ...top.querySelectorAll( '*' ) ].map( ( e ) => `${ e.offsetWidth }x${ e.offsetHeight }` ) ].join();
	};
	const end = performance.now() + hold;
	for ( let was = print(), same = 0; same < 2 && performance.now() < end; ) {
		await Promise.race( [ new Promise( ( r ) => requestAnimationFrame( r ) ), wait( 1000 ) ] );
		const now = print();
		same = now === was ? same + 1 : 0;
		was = now;
	}
}, { most, hold } );
export const quiet = async ( page, least = 200, most = 6000 ) => {
	await page.waitForTimeout( least );
	await still( page, most );
};

export async function settle( page, { scroll = true } = {} ) {
	await page.evaluate( async ( scroll ) => {
		await Promise.race( [ Promise.all( [ ...document.fonts ].map( ( f ) => f.load().catch( () => {} ) ) ), new Promise( ( r ) => setTimeout( r, 5000 ) ) ] );
		// A picture fetched only once it is near is waited for where it stands: arriving later it would push down what is under it, as if a press had.
		const till = performance.now() + 8000;
		const pictures = async () => {
			const [ list, near ] = [ [ ...document.images ].filter( ( i ) => ! i.complete ), ( r ) => r.bottom >= 0 && r.top <= innerHeight && r.right >= 0 && r.left <= innerWidth ];
			while ( performance.now() < till && list.some( ( i ) => ! i.complete && i.checkVisibility() && near( i.getBoundingClientRect() ) ) ) {
				await new Promise( ( r ) => setTimeout( r, 50 ) );
			}
		};
		if ( scroll ) {
			// What comes in when it is scrolled to is told so by a drawn frame: a busy machine draws none for a while, so each stop waits for two.
			const drawn = () => Promise.race( [ new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) ), new Promise( ( r ) => setTimeout( r, 2000 ) ) ] );
			for ( let y = 0; y < document.documentElement.scrollHeight; y += 600 ) {
				window.scrollTo( { top: y, behavior: 'instant' } );
				await Promise.all( [ drawn(), new Promise( ( r ) => setTimeout( r, 60 ) ) ] );
				await pictures();
			}
			window.scrollTo( { top: 0, behavior: 'instant' } );
		}
		await pictures();
	}, scroll );
	scroll && await page.mouse.move( 0, 0 );
	let busy = 0;
	for ( let i = 0; i < 30 && ( busy = await page.evaluate( loading ) ); i++ ) {
		await page.waitForTimeout( 500 );
	}
	await page.evaluate( startRows );
	await quiet( page, 250 );
	await page.evaluate( holdEndlessAnimations );
	await page.evaluate( `window.__readVisitor = ${ readVisitor.toString() }` );
	return { busy };
}

// In-page: the shape the mouse takes over each thing read.
const pointers = () => {
	const shape = ( e ) => {
		const c = getComputedStyle( e ).cursor;
		return /^(auto|default|text|initial)$/.test( c ) ? 'plain' : c;
	};
	// A link laid over the whole of the card it is in gives its own shape to everything in the card.
	const sheets = [ ...document.querySelectorAll( 'a[href]' ) ].flatMap( ( a ) => {
		const covers = ( c ) => 'absolute' === c.position && [ c.top, c.left, c.right, c.bottom ].every( ( v ) => 0 === parseFloat( v ) );
		const whole = covers( getComputedStyle( a ) );
		const z = whole || [ '::after', '::before' ].map( ( k ) => getComputedStyle( a, k ) ).some( ( c ) => 'none' !== c.content && covers( c ) );
		let card = whole ? a.parentElement : z ? a : null;
		while ( card && 'static' === getComputedStyle( card ).position ) {
			card = card.parentElement;
		}
		return card && card !== a ? [ [ card, shape( a ) ] ] : [];
	} );
	return window.__visitorSeen.map( ( e ) => {
		const own = shape( e );
		return 'plain' === own ? sheets.find( ( [ card ] ) => card.contains( e ) )?.[ 1 ] ?? own : own;
	} );
};

// In-page: every panel and row that scrolls on its own is run to its end and back once, so what loads or fades in on the way is drawn.
const runPanels = async () => {
	const top = window.__visitorRoot?.isConnected ? window.__visitorRoot : document.body;
	const done = ( window.__visitorRun ??= new WeakSet() );
	const scrolls = ( e ) => {
		const c = getComputedStyle( e );
		return ( /auto|scroll/.test( c.overflowY ) && e.scrollHeight > e.clientHeight + 2 ) || ( /auto|scroll/.test( c.overflowX ) && e.scrollWidth > e.clientWidth + 2 );
	};
	const panels = [ top, ...top.querySelectorAll( '*' ) ].filter( ( e ) => e !== document.body && ! done.has( e ) && e.checkVisibility() && scrolls( e ) );
	await Promise.all( panels.map( async ( e ) => {
		done.add( e );
		const [ left, up ] = [ e.scrollLeft, e.scrollTop ];
		const steps = Math.min( 12, Math.ceil( Math.max( e.scrollHeight / Math.max( 1, e.clientHeight ), e.scrollWidth / Math.max( 1, e.clientWidth ) ) ) );
		for ( let i = 1; i <= steps; i++ ) {
			e.scrollTo( { left: ( e.scrollWidth - e.clientWidth ) * i / steps, top: ( e.scrollHeight - e.clientHeight ) * i / steps, behavior: 'instant' } );
			await new Promise( ( r ) => setTimeout( r, 50 ) );
		}
		e.scrollTo( { left, top: up, behavior: 'instant' } );
	} ) );
	return panels.length;
};

// In-page: a thing once seen moving by itself (a row that steps along, then rests) counts as moving in every later reading of the page, with all
// that stands in it. `ns`: the item numbers seen moving just now. Gives the numbers of all of them.
export const movers = ( ns ) => {
	const known = ( window.__movers ||= new WeakSet() );
	ns.forEach( ( n ) => window.__visitorSeen[ n ] && known.add( window.__visitorSeen[ n ] ) );
	const moves = ( e ) => !! e && ( known.has( e ) || moves( e.parentElement ) );
	return window.__visitorSeen.flatMap( ( e, n ) => ( moves( e ) ? [ n ] : [] ) );
};
export const markMoving = async ( page, view ) => {
	const all = new Set( await page.evaluate( movers, view.items.filter( ( i ) => i.moving && undefined !== i.n ).map( ( i ) => i.n ) ) );
	view.items.forEach( ( i ) => all.has( i.n ) && ( i.moving = true ) );
	return view;
};

// In-page: the parts that hold words, have their place in the page and are drawn see-through: what comes in only once it is scrolled to. Each is
// gone to (`go`) and given time to come in; what stays unseen is told, so that nobody calls it missing. A part gone to is not gone to again.
export const comeIn = async ( go ) => {
	const top = window.__visitorRoot?.isConnected ? window.__visitorRoot : document.body;
	const been = ( window.__visitorBeen ??= new WeakSet() );
	const thin = ( e ) => +getComputedStyle( e ).opacity < 0.02;
	const faint = () => {
		const all = [ ...top.querySelectorAll( '*' ) ].filter( ( e ) => e.textContent.trim() && ! e.closest( 'svg' ) && thin( e ) && e.checkVisibility( { visibilityProperty: true } ) );
		return all.filter( ( e ) => ! all.some( ( o ) => o !== e && o.contains( e ) ) && e.getBoundingClientRect().height > 2 );
	};
	const [ x, y ] = [ scrollX, scrollY ];
	// Going to a card turns the row it stands in, too: every row and panel on the way is put back where it was.
	const turned = new Map();
	const round = ( e ) => {
		for ( let r = e.parentElement; r && r !== document.documentElement && r !== document.body; r = r.parentElement ) {
			( r.scrollWidth > r.clientWidth + 2 || r.scrollHeight > r.clientHeight + 2 ) && ! turned.has( r ) && turned.set( r, [ r.scrollLeft, r.scrollTop ] );
		}
	};
	const drawn = () => Promise.race( [ new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) ), new Promise( ( r ) => setTimeout( r, 1000 ) ) ] );
	const till = performance.now() + 8000;
	let came = false;
	for ( let left = go ? faint() : []; ( left = left.filter( ( e ) => ! been.has( e ) && thin( e ) ) ).length && performance.now() < till; ) {
		round( left[ 0 ] );
		left[ 0 ].scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
		const here = left.filter( ( e, i ) => {
			const r = e.getBoundingClientRect();
			return ! i || ( r.top >= 0 && r.bottom <= innerHeight );
		} );
		here.forEach( ( e ) => been.add( e ) );
		for ( const end = performance.now() + 700; performance.now() < end && here.some( thin ); ) {
			await drawn();
		}
		came ||= ! here.every( thin );
	}
	const back = [ ...turned ].filter( ( [ r, [ l, t ] ] ) => r.scrollLeft !== l || r.scrollTop !== t );
	back.forEach( ( [ r, [ l, t ] ] ) => r.scrollTo( { left: l, top: t, behavior: 'instant' } ) );
	if ( back.length || scrollX !== x || scrollY !== y ) {
		window.scrollTo( { left: x, top: y, behavior: 'instant' } );
		await drawn();
	}
	const runs = () => document.getAnimations().some( ( a ) => a.timeline === document.timeline && 'running' === a.playState && Infinity !== a.effect?.getComputedTiming?.().iterations );
	while ( came && runs() && performance.now() < till + 3000 ) {
		await drawn();
	}
	return faint().map( ( e ) => [ ...new Set( e.innerText.split( /\n/ ).map( ( t ) => t.replace( /[‘’]/g, "'" ).replace( /\s+/g, ' ' ).trim() ).filter( Boolean ) ) ] ).filter( ( t ) => t.length );
};

const PLACES = [ 'x', 'y', 'w', 'h' ];
// A thing on its way in or over to another look has not reached its end: its words, colours and see-through are watched with its place.
const LOOKS = [ 'name', 'opacity', 'colour', 'ground', 'border', 'shadow' ];
export const changing = ( now, was ) => PLACES.some( ( p ) => Math.abs( now[ p ] - was[ p ] ) > 0.2 ) || LOOKS.some( ( p ) => now[ p ] !== was[ p ] );
// Reads until two readings agree; what still moves after that is marked, and its place takes no part.
export async function readPage( page, { looks = true, quick = false } = {} ) {
	await page.evaluate( runPanels );
	await page.evaluate( comeIn, ! quick );
	// What moves without end can start after the page has settled (once it is scrolled to, or after a press): it is held at its start again.
	await page.evaluate( holdEndlessAnimations );
	let was = await page.evaluate( readVisitor, { full: true } );
	let now = was;
	for ( let i = 0; i < 9; i++ ) {
		await page.waitForTimeout( quick ? 120 : 250 );
		now = await page.evaluate( readVisitor, { full: true } );
		const level = was.items.length === now.items.length;
		const moving = level ? now.items.filter( ( n, k ) => changing( n, was.items[ k ] ) ) : now.items;
		if ( level && ( ! moving.length || i >= 5 ) ) {
			moving.forEach( ( n ) => ( n.moving = true ) );
			now.moving = moving.length;
			break;
		}
		was = now;
		now.moving = moving.length;
	}
	await markMoving( page, now );
	now.unread = await page.evaluate( comeIn, false );
	now.count = await page.evaluate( countPage );
	const not = new Set( await page.evaluate( outside ) );
	now.items = now.items.filter( ( i ) => ! not.has( i.n ) );
	const shapes = await page.evaluate( pointers );
	now.items.forEach( ( i ) => shapes[ i.n ] && ( i[ 'mouse shape' ] = shapes[ i.n ] ) );
	if ( looks ) {
		const drawn = now.items.filter( ( i ) => undefined !== i.n && ( /^(picture|icon)$/.test( i.kind ) || isMark( i ) ) );
		const seen = await page.evaluate( readLooks, drawn.map( ( i ) => ( { n: i.n, turn: i.turn ?? 0, mark: 'words' === i.kind ? i.name : '' } ) ) );
		for ( const i of drawn ) {
			const { lies = null, ...look } = seen[ i.n ] ?? {};
			Object.assign( i, look );
			// A picture that does not fill its element is where, and as large as, the picture itself is drawn.
			if ( lies ) {
				const [ x, y ] = [ i.x + i.w / 2 + lies.dx, i.y + i.h / 2 + lies.dy ];
				Object.assign( i, { x: x - lies.w / 2, y: y - lies.h / 2, w: lies.w, h: lies.h } );
			}
		}
	}
	return now;
}

// One side of one surface, opened. `open` describes it: { cfg (walker config), url, side: 'draft' | 'live', width, state (a state of the config, or
// null), before (what is done before the page is loaded: an async function of the page), storage (a browser's saved storage: a filled basket), empty, cookies, first (what is done in
// the draft before its state is set) }. Returns { page, h, close, missing }.
export async function openSide( browser, { cfg, url, side, width, state = null, before = null, storage = null, empty = false, cookies = null, first = null } ) {
	for ( let i = 1; ; i++ ) {
		const ctx = await browser.newContext( { viewport: { width, height: width < 500 ? 812 : 900 }, ...( storage ? { storageState: storage } : {} ) } );
		try {
			const draft = 'draft' === side;
			await ctx.addInitScript( holdable );
			if ( draft ) {
				await serveInternet( ctx );
				await ctx.addInitScript( () => {
					Math.random = () => 0.5;
				} );
			}
			cookies && ! draft && await ctx.addCookies( cookies );
			// A machine short of memory can start no process for the page, and says nothing: the browser is given up, and with it this opening.
			const late = setTimeout( () => browser.close().catch( () => {} ), LOAD_MS );
			const page = await ctx.newPage().finally( () => clearTimeout( late ) );
			page.setDefaultTimeout( 15000 );
			page.setDefaultNavigationTimeout( LOAD_MS );
			await holdSends( page );
			countRequests( page );
			const h = makeHelpers( page, side, { cb: ( u ) => u, RESOLVE, onAction: null } );
			if ( draft ) {
				const guard = guardDraft( page, { what: `${ cfg.name } ${ width }px draft`, log: () => {} } );
				const goto = h.goto;
				h.goto = ( to ) => guard.load( () => goto( to ) );
			} else if ( cfg.live.prime && ! storage && ! empty ) {
				await primeLive( page, cfg.live.prime, url );
			}
			before && await before( page, h );
			await h.goto( url );
			const missing = await page.evaluate( async () => {
				await Promise.race( [ Promise.all( [ ...document.fonts ].map( ( f ) => f.load().catch( () => {} ) ) ), new Promise( ( r ) => setTimeout( r, 15000 ) ) ] );
				return [ ...new Set( [ ...document.fonts ].filter( ( f ) => /^(error|loading)$/.test( f.status ) ).map( ( f ) => `${ f.family } ${ f.weight }` ) ) ];
			} );
			if ( missing.length && i < 3 ) {
				await ctx.close();
				continue;
			}
			cfg[ side ].open && await cfg[ side ].open( h );
			draft && first && await first( page, h );
			state?.[ side ] && await state[ side ]( h );
			return { page, h, side, missing, close: () => ctx.close().catch( () => {} ) };
		} catch ( e ) {
			await ctx.close().catch( () => {} );
			if ( i >= 2 ) {
				throw new Error( `${ side }: ${ String( e.message ).split( '\n' )[ 0 ] }` );
			}
		}
	}
}

export async function rootOf( opened, cfg ) {
	const { page, side } = opened;
	const find = cfg.auto?.root?.[ side ];
	return find ? page.evaluate( setRoot, [ find, cfg.auto.exclude?.[ side ] ?? [] ] ) : { found: 1, shown: true };
}

// What was on show when a page was read, in words another run can be held to: the headings, how many words and the number of listed things.
export const signature = ( reading ) => ( {
	words: reading.items.filter( ( i ) => 'words' === i.kind ).length,
	first: reading.items.filter( ( i ) => 'words' === i.kind ).slice( 0, 12 ).map( ( i ) => i.name.slice( 0, 40 ) ),
	pictures: reading.items.filter( ( i ) => 'picture' === i.kind ).length,
} );
