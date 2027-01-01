// The helpers handed to a config's open() and state actions, and the anchor-offset check,
// for draft-live-walk.mjs.
import { setTimeout as delay } from 'node:timers/promises';
import { gotoRetrying } from '../../computed-route/lib/goto-retry.mjs';
import { onClock } from '../../computed-route/lib/page-clock.mjs';
import { centreOf } from './collect.mjs';
import { settleAfter } from './devtools.mjs';
import { untilRoom } from './page-pool.mjs';

// Every goto, click, tap and hover is logged per state (h.log) for the drive check: pass
// { nav: true } on a click that only navigates (a single-page draft's menu link), so it counts
// as a URL load; { quiet: true } waits until the network is idle (an Interactivity re-render).
// onAction (the full checks) runs right after each click, tap or hover, before the settle wait, so
// motion is sampled while it plays.
// The host sometimes serves its "Checking your browser" page first, then swaps in the real one: a read from it
// compares nothing, and a read during the swap loses its context. Waits for the real page (up to 15s), then idle.
export async function waitOutHostCheck( page ) {
	for ( let t = 0; t < 50 && /checking your browser/i.test( await page.title().catch( () => 'checking your browser' ) ); t++ ) {
		// A poll interval: the host's "checking your browser" page is tried again every 300 ms, up to 15 s.
		await page.waitForTimeout( 300 );
	}
	await page.waitForLoadState( 'networkidle' ).catch( () => {} );
	await settleAfter( page, 500 );
}

// An address without its fragment, parsed so that `http://h:5000` and `http://h:5000/` are one address (page.url() always
// carries the slash a config's raw address may lack); an address that does not parse is compared as written.
const withoutFragment = ( u ) => {
	try {
		const x = new URL( String( u ) );
		x.hash = '';
		return x.href;
	} catch {
		return String( u ).split( '#' )[ 0 ];
	}
};

// Whether navigating from `from` to `to` stays in the same document: the same address up to a fragment that `to` carries
// (the HTML standard's navigate-to-a-fragment, which loads nothing).
export function sameDocument( from, to ) {
	return String( to ).includes( '#' ) && withoutFragment( from ) === withoutFragment( to );
}

export const LOAD_TRIES = 3;

// Loads `target` and waits for its load event; a load that timed out or whose connection failed is made again
// (computed-route/lib/goto-retry.mjs), LOAD_TRIES times in all, each once the machine has room for a page. A stalled request is
// transient: a draft's font sheet comes from another server, which now and then answers late. The requests still open when a load
// failed are handed to `onRetry` (the walk's log), so a stall names its cause; the last failure is thrown.
export async function loadOnce( page, target, onRetry = () => {}, { sleep = ( ms ) => delay( ms ).then( () => untilRoom() ) } = {} ) {
	const open = new Set();
	const started = ( r ) => open.add( r );
	const ended = ( r ) => open.delete( r );
	page.on( 'request', started );
	page.on( 'requestfinished', ended );
	page.on( 'requestfailed', ended );
	const again = ( e ) => {
		const stuck = [ ...open ].map( ( r ) => r.url() );
		onRetry( stuck );
		console.warn( `goto ${ target }: ${ /net::ERR_\w+/.exec( e.message )?.[ 0 ] ?? 'no load event before the timeout' }; ${ stuck.length } request(s) still open${ stuck.length ? `: ${ stuck.slice( 0, 6 ).join( ', ' ) }` : '' }; loading once more` );
		open.clear();
	};
	try {
		await gotoRetrying( page, target, { waitUntil: 'load' }, { tries: LOAD_TRIES, onRetry: again, sleep } );
	} finally {
		page.off( 'request', started );
		page.off( 'requestfinished', ended );
		page.off( 'requestfailed', ended );
	}
}

export function makeHelpers( page, side, { cb, RESOLVE, onAction } ) {
	let inflight = 0;
	page.on( 'request', () => inflight++ );
	page.on( 'requestfinished', () => inflight-- );
	page.on( 'requestfailed', () => inflight-- );
	const after = async ( opts ) => {
		const spent = onAction ? await onAction( h ) : 0;
		await settleAfter( page, Math.max( 0, ( opts.wait ?? 700 ) - spent ) );
		if ( opts.quiet ) {
			await h.quiet();
		}
	};
	const at = ( finder ) => page.evaluate( centreOf, [ finder, RESOLVE ] );
	// What a tap did: the URL changed, something opened (a dialog, an open details, an expanded
	// control, or a fixed layer grew by more than 40px), or nothing.
	const surface = () => page.evaluate( () => {
		const open = document.querySelectorAll( 'dialog[open], details[open], [aria-expanded="true"]' ).length;
		const fixed = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => getComputedStyle( e ).position === 'fixed' && e.getClientRects().length )
			.reduce( ( sum, e ) => sum + e.getBoundingClientRect().height, 0 );
		// Visible text-bearing elements: an accordion that opens inside a full-screen layer adds them.
		const shown = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => e.getClientRects().length && [ ...e.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() ) ).length;
		return { url: location.href, open, fixed, shown };
	} );
	const h = {
		page, side, log: [],
		wait: ( ms ) => settleAfter( page, ms ),
		// Resolves once no request has been in flight for 500ms (15s at most).
		quiet: async () => {
			for ( let calm = 0, t = 0; calm < 5 && t < 150; t++ ) {
				calm = inflight > 0 ? 0 : calm + 1;
				// A poll interval: the request count is read every 100 ms until it has stayed at none for 5 reads.
				await page.waitForTimeout( 100 );
			}
		},
		// Whether the page last loaded is a state-page draft's route: a `#@state/page=<route>` fragment the draft ignores,
		// set on the live logic after every load of it (goto, and the load entrances' reload through `route`).
		routed: false,
		route: async () => ( h.routed ? ( await import( '../../computed-route/lib/state-route.mjs' ) ).applyStateRoute( page ) : null ),
		// A load is always a new document: navigating to the page's own address with a fragment (a state-page draft's route) is a
		// same-document navigation that keeps the page's scroll, focus and script state, so that load goes through a blank page.
		goto: async ( url ) => {
			h.log.push( { type: 'goto', target: url } );
			await onClock( page );
			const target = cb( url );
			if ( sameDocument( page.url(), target ) ) {
				await page.goto( 'about:blank' );
			}
			// A page with a payment widget (Stripe's fraud and wallet frames) never goes network-idle,
			// so the load is the hard wait and idle is waited for as long as it comes.
			await loadOnce( page, target, ( stuck ) => h.log.push( { type: 'goto-retry', target: url, stuck } ) );
			await page.waitForLoadState( 'networkidle' ).catch( () => {} );
			await waitOutHostCheck( page );
			h.routed = 'draft' === side && String( url ).includes( '#@state/' );
			await h.route();
		},
		// Clicks the smallest visible element whose rendered text matches the regex source.
		clickText: async ( src, opts = {} ) => {
			const tryClick = () => page.evaluate( ( [ finder, res ] ) => {
				// eslint-disable-next-line no-new-func
				const el = new Function( `return (${ res });` )()( finder );
				if ( el ) {
					el.click();
				}
				return !! el;
			}, [ { text: src, tag: opts.tag || 'a,button,[role=button],[role=tab],label,summary,h3,span,div', within: opts.within, nth: opts.nth }, RESOLVE ] );
			let ok = await tryClick();
			// A required control on a slow-rendering page (the Hostinger sites sometimes paint late): up to
			// 6s more before the run fails. An optional one is judged at once (its absence is the finding).
			// A page still navigating (a redirect after load) destroys the evaluate: wait for it and look again.
			for ( let t = 0; ! ok && ! opts.optional && t < 20; t++ ) {
				await page.waitForTimeout( 300 );
				await page.waitForLoadState( 'domcontentloaded' ).catch( () => {} );
				ok = await tryClick().catch( () => false );
			}
			h.log.push( opts.nav ? { type: 'goto', target: `/${ src }/` } : { type: 'click', target: `/${ src }/`, hit: ok, optional: !! opts.optional } );
			if ( ! ok && ! opts.optional ) {
				throw new Error( `${ side }: nothing visible matches /${ src }/` );
			}
			await after( opts );
		},
		click: async ( selector, opts = {} ) => {
			h.log.push( opts.nav ? { type: 'goto', target: selector } : { type: 'click', target: selector, hit: true } );
			await page.evaluate( ( [ sel, res ] ) => {
				// eslint-disable-next-line no-new-func
				const el = new Function( `return (${ res });` )()( sel );
				if ( ! el ) {
					throw new Error( 'no visible ' + sel );
				}
				el.click();
			}, [ selector, RESOLVE ] );
			await after( opts );
		},
		// A real mouse click at the element's centre: whatever paints on top there takes it (an
		// overlay, a label that is a link). Logs what the click did, for the drive check.
		tap: async ( finder, opts = {} ) => {
			let point = await at( finder ).catch( () => null );
			// A required target gets the same 6s a required click gets: the canary's host can serve its
			// "Checking your browser" page on a load and swap in the real page a few seconds later.
			for ( let t = 0; ! point && ! opts.optional && t < 20; t++ ) {
				await page.waitForTimeout( 300 );
				await page.waitForLoadState( 'domcontentloaded' ).catch( () => {} );
				point = await at( finder ).catch( () => null );
			}
			const name = opts.name || ( typeof finder === 'string' ? finder : JSON.stringify( finder ) );
			if ( ! point ) {
				h.log.push( { type: 'click', target: name, hit: false, optional: !! opts.optional, tap: true, outcome: 'no target' } );
				if ( ! opts.optional ) {
					throw new Error( `${ side }: nothing visible to tap for ${ name }` );
				}
				return;
			}
			const before = await surface();
			await page.mouse.click( point.x, point.y );
			await after( opts );
			await page.waitForLoadState( 'domcontentloaded' ).catch( () => {} );
			const now = await surface().catch( () => ( { url: 'unknown', open: 0, fixed: 0, shown: 0 } ) );
			const outcome = now.url.split( '?' )[ 0 ] !== before.url.split( '?' )[ 0 ] ? 'navigated'
				: now.open > before.open || now.fixed - before.fixed > 40 || now.shown - before.shown >= 3 ? 'opened' : 'nothing';
			h.log.push( { type: 'click', target: name, hit: true, optional: !! opts.optional, tap: true, outcome } );
		},
		// Points the mouse at the element (a panel that opens on pointer-enter); a no-op when nothing matches.
		hover: async ( finder, opts = {} ) => {
			const point = await at( finder );
			h.log.push( { type: 'hover', target: typeof finder === 'string' ? finder : JSON.stringify( finder ), hit: !! point } );
			if ( point ) {
				await page.mouse.move( point.x, point.y, { steps: 4 } );
				await after( opts );
			}
		},
		waitFor: ( selector ) => page.waitForSelector( selector, { state: 'visible', timeout: 15000 } ),
	};
	return h;
}

// A pair with `anchor: '<pair>'` is compared on its vertical distance from that pair,
// so a missing gap or rule shows even when the pages above (a header) differ in height.
// `anchorX: true` also compares the gap from the pair's right edge to the anchor's
// (`right-from-<anchor>`): a tag pushed past its card's edge reads as a negative gap.
// `anchorLeft: true` compares the left edges (`x-from-<anchor>`): where an item sits along a bar.
export function anchorOffset( p, ds, ls, t ) {
	const a = p.anchor;
	if ( ! a || ! ds[ a ] || ! ls[ a ] || ds[ a ].missing || ls[ a ].missing || ds[ p.name ].missing || ls[ p.name ].missing ) {
		return [];
	}
	const out = [];
	const dy = ds[ p.name ].box.y - ds[ a ].box.y;
	const ly = ls[ p.name ].box.y - ls[ a ].box.y;
	if ( Math.abs( dy - ly ) > t.box ) {
		out.push( { kind: 'box', key: `y-from-${ a }`, draft: dy, live: ly } );
	}
	if ( p.anchorLeft && Math.abs( ( ds[ p.name ].box.x - ds[ a ].box.x ) - ( ls[ p.name ].box.x - ls[ a ].box.x ) ) > t.box ) {
		out.push( { kind: 'box', key: `x-from-${ a }`, draft: ds[ p.name ].box.x - ds[ a ].box.x, live: ls[ p.name ].box.x - ls[ a ].box.x } );
	}
	if ( p.anchorX ) {
		const right = ( s ) => s[ a ].box.x + s[ a ].box.w - ( s[ p.name ].box.x + s[ p.name ].box.w );
		if ( Math.abs( right( ds ) - right( ls ) ) > t.box ) {
			out.push( { kind: 'box', key: `right-from-${ a }`, draft: right( ds ), live: right( ls ) } );
		}
	}
	return out;
}

// A config measured on another copy of its live site (a local mirror of the test site, SGS_LIVE_ORIGIN): every string
// in the config that starts with the live URL's origin moves to `origin`; the draft side, finder functions and any
// other text stay as they are. No origin returns the config unchanged.
export function retargetLive( cfg, origin ) {
	if ( ! origin ) {
		return cfg;
	}
	const from = new URL( String( cfg.live.url ).replace( '{cb}', '0' ) ).origin;
	const to = String( origin ).replace( /\/+$/, '' );
	const move = ( v ) => {
		if ( 'string' === typeof v ) {
			// A URL on that origin: the origin alone, or followed by a path, query or fragment (never other text).
			return v.startsWith( from ) && /^(?:$|[/?#])/.test( v.slice( from.length ) ) ? to + v.slice( from.length ) : v;
		}
		if ( Array.isArray( v ) ) {
			return v.map( move );
		}
		if ( v && 'object' === typeof v && Object.getPrototypeOf( v ) === Object.prototype ) {
			return Object.fromEntries( Object.entries( v ).map( ( [ k, x ] ) => [ k, move( x ) ] ) );
		}
		return v;
	};
	return move( cfg );
}
