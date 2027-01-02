// Reads one surface of the clone beside its draft, in every state that applies: the jobs of a surface, and what one job does. A job
// opens the page once on each side and hands back the views it read, rows of its own, and what it could not check with the reason.
import { openSide, readPage, rootOf, setLock, settle, signature } from './after-clone-read.mjs';
import { asksFor, focusTour, followTour, formSteps, hoverTour, newLayer as layersKnown, pressTour, scrolled, searchNothing, signInDraft, viewsOf } from './after-clone-act.mjs';
import { counted, showing } from './after-clone-reach.mjs';
import { isOverlay, notApplicableAt } from './ledger-states.mjs';
import { readMovement, watchMovement } from './after-clone-motion.mjs';

export const WIDTHS = [ 375, 768, 1440 ];
const ACT_WIDTHS = [ 1440, 768, 375 ];
// A visitor new to the clone has an empty basket, so the draft's own empty state needs nothing done on the clone.
const EMPTY = /^empty$/i;
// A state named for a layout is the draft's own at the widths that have it: the page is left to lay itself out by its width.
const LAYOUT = /^(mobile|tablet|desktop|phone)\b/i;
const BETWEEN_PX = 150;
const both = ( f ) => Promise.all( [ f( 'draft' ), f( 'clone' ) ] );
const sideOf = ( s ) => ( 'draft' === s ? 'draft' : 'live' );

// The widths the draft itself changes at, each read on both sides of the change.
export const ownWidths = ( intake ) => {
	const at = ( intake?.breakpoints ?? [] ).flatMap( ( b ) => ( b.thresholds ?? [] ).map( ( t ) => ( /^</.test( t.operator ?? '' ) && ! /=/.test( t.operator ) ? t.value : /^<=/.test( t.operator ?? '' ) ? t.value + 1 : t.value ) ) ).filter( ( v ) => v > 375 && v <= 1440 );
	const edges = [ ...new Set( at ) ].flatMap( ( v ) => [ v - 1, v ] );
	return [ ...new Set( edges ) ].filter( ( v ) => ! WIDTHS.includes( v ) ).sort( ( a, b ) => a - b );
};

// A width in the middle of each stretch the draft has no change in: a size that follows the window is only the draft's own at the ends otherwise.
export const between = ( list ) => {
	const at = [ ...new Set( list ) ].sort( ( a, b ) => a - b );
	return at.slice( 1 ).flatMap( ( v, i ) => ( v - at[ i ] > BETWEEN_PX ? [ Math.round( ( v + at[ i ] ) / 2 ) ] : [] ) );
};

// The filled basket the header's button opens: only a control that names the basket, in its words, its label or its part, is pressed there
// (on a phone the button may say no more than how many things are in it).
const FILLED = 'with goods in the basket';
const NOT_BAG = /check ?out|remove|clear|empty/i;
export const isBag = ( v ) => /(?<![a-z])(bag|basket|cart)(?![a-z])/i.test( [ v.d.words, v.c.words, v.d.label, v.c.label, v.d.cls, v.c.cls, v.part ].join( ' ' ) );

// Every job of a surface, the longest first.
export function jobsOf( { key, cfg, widths = WIDTHS, own = [], act = true, account = false, member = false, signedOut = false, bag = false, records = [], inEvery = false } ) {
	const jobs = [];
	const missing = [];
	const fits = ( w ) => ! notApplicableAt( cfg, w );
	const overlay = isOverlay( cfg );
	if ( act ) {
		for ( const w of ACT_WIDTHS.filter( ( x ) => widths.includes( x ) && fits( x ) ) ) {
			jobs.push( { key, kind: 'press', width: w } );
			bag && jobs.push( { key, kind: 'bag', width: w } );
			account && jobs.push( { key, kind: 'parts', width: w }, ...( member ? [ { key, kind: 'member', width: w } ] : [] ) );
			1440 === w && jobs.push( { key, kind: 'point', width: w, part: 0, parts: 2 }, { key, kind: 'point', width: w, part: 1, parts: 2 } );
		}
	}
	account && ! member && ! signedOut && missing.push( { surface: key, state: 'signed in', width: null, why: 'no practice sign-in was given (--signed-in)' } );
	// A state only the draft is put in by the walker (a component's own switch) has no second side here: where a button leads to it, pressing
	// that button on both sides reads it. A state that is another width's layout is read at that width.
	const alone = ( s ) => /^async \(\s*\w*\s*\) => \{\s*\}$/.test( String( s.live ?? 'async () => {}' ) ) && ! EMPTY.test( s.name );
	const later = cfg.states.slice( 1 );
	const wide = [ 1440, 768, 375 ].find( ( w ) => widths.includes( w ) && fits( w ) );
	later.filter( ( s ) => alone( s ) && ! LAYOUT.test( s.name ) ).forEach( ( s ) => ( act && wide ? jobs.push( { key, kind: 'alone', width: wide, state: s.name } ) : missing.push( { surface: key, state: s.name, width: null, why: 'the walker switches this state on in the draft only, and nothing was pressed in this reading' } ) ) );
	for ( const s of later.filter( ( x ) => ! alone( x ) ) ) {
		for ( const w of widths.filter( ( x ) => fits( x ) && ( ! s.widths || s.widths.includes( x ) ) ) ) {
			jobs.push( { key, kind: 'state', width: w, state: s.name } );
		}
	}
	for ( const w of [ ...widths, ...( overlay ? [] : [ ...own, ...( own.length ? between( [ ...widths, ...own ] ) : [] ) ] ) ].filter( fits ) ) {
		jobs.push( { key, kind: 'rest', width: w } );
	}
	// What moves while the page is scrolled: a part that lies over the page is not scrolled to, and one drawn on every page is read there.
	overlay || inEvery || widths.filter( fits ).forEach( ( w ) => jobs.push( { key, kind: 'moving', width: w } ) );
	// One template drawn for several records: each record with a view of its own is read at rest (lib/record-views.mjs).
	for ( const r of records ) {
		widths.filter( fits ).forEach( ( w ) => jobs.push( { key, kind: 'rest', width: w, record: r.id, state: `the ${ r.id } record` } ) );
	}
	for ( const u of cfg.unwalked ?? [] ) {
		missing.push( { surface: key, state: u.state, width: null, why: u.reason ?? 'the walker configuration leaves this state out' } );
	}
	return { jobs, missing };
}

// Opens both sides of a surface at a width, in a named state (the first when none), at rest and ready to read.
async function open( browser, surface, { width, state = null, fresh = false, member = false } ) {
	const { cfg, draftUrl, liveUrl, basket } = surface;
	const cookies = member ? surface.cookies : surface.always ?? null;
	const first = LAYOUT.test( cfg.states[ 0 ]?.name ) ? null : cfg.states[ 0 ];
	const one = async ( s, to = state ) => {
		const empty = EMPTY.test( to?.name ?? '' );
		const storage = basket && ! empty ? await basket[ s ]( browser, fresh ) : null;
		const o = await openSide( browser, { cfg, url: 'draft' === s ? draftUrl : liveUrl, side: sideOf( s ), width, state: to ?? first, storage, empty, cookies, first: empty ? null : basket?.first } );
		try {
			o.busy = ( await settle( o.page, { scroll: ! isOverlay( cfg ) } ) ).busy;
			o.root = await rootOf( o, cfg );
			return o;
		} catch ( e ) {
			await o.close();
			throw e;
		}
	};
	const opened = await Promise.allSettled( [ one( 'draft' ), one( 'clone' ) ] );
	const bad = opened.find( ( o ) => 'rejected' === o.status );
	if ( bad ) {
		await Promise.all( opened.map( ( o ) => o.value?.close() ) );
		throw bad.reason;
	}
	const pages = { draft: opened[ 0 ].value, clone: opened[ 1 ].value };
	pages.under = new URL( liveUrl ).pathname;
	pages.close = () => both( ( s ) => pages[ s ].close() );
	// Goes back to the page as it was first opened, in the same browser session.
	pages.reload = () => both( async ( s ) => {
		const o = pages[ s ];
		await setLock( o.page, false );
		await o.h.goto( 'draft' === s ? draftUrl : liveUrl );
		cfg[ sideOf( s ) ].open && await cfg[ sideOf( s ) ].open( o.h );
		'draft' === s && basket?.first && ! EMPTY.test( state?.name ?? '' ) && await basket.first( o.page, o.h );
		( state ?? first )?.[ sideOf( s ) ] && await ( state ?? first )[ sideOf( s ) ]( o.h );
		await settle( o.page, { scroll: ! isOverlay( cfg ) } );
		await rootOf( o, cfg );
	} );
	// A press that loaded the page anew (a shop's filter): it is made ready to read again, and this is true. A page still there is left as it is.
	pages.renew = async ( s ) => {
		if ( ! await pages[ s ].page.evaluate( () => !! window.__readVisitor ).catch( () => false ) ) {
			await pages[ s ].page.waitForLoadState( 'load' );
			await settle( pages[ s ].page, { scroll: ! isOverlay( cfg ) } );
			await rootOf( pages[ s ], cfg );
			await pages[ s ].page.evaluate( layersKnown, true );
			return true;
		}
		return false;
	};
	// The part to read is found again after a page was taken elsewhere or drawn anew.
	pages.reroot = () => both( ( s ) => rootOf( pages[ s ], cfg ) );
	return pages;
}

// Why two opened pages cannot be compared, or ''.
async function refusal( pages ) {
	const { draft, clone } = pages;
	const answer = clone.root.found ? 200 : await clone.page.evaluate( () => performance.getEntriesByType( 'navigation' )[ 0 ]?.responseStatus ?? 200 ).catch( () => 200 );
	return ! draft.root.shown ? 'the draft does not draw this part here' : ! clone.root.shown ? `the clone does not draw this part here (${ clone.root.found ? 'it is there and hidden' : answer >= 400 ? `it answers ${ answer } at ${ new URL( clone.page.url() ).pathname }: the page is not on this clone` : 'nothing on the page carries it' })`
		: draft.missing.length || clone.missing.length ? `fonts did not load: ${ [ ...draft.missing, ...clone.missing ].join( ', ' ) }` : clone.busy || draft.busy ? 'a part of the page was still loading after 15 seconds' : '';
}

export async function runJob( browser, surface, job, more = null ) {
	const { key, kind, width } = job;
	const out = { views: [], rows: [], missing: [], alone: [] };
	const miss = ( state, why ) => out.missing.push( { surface: key, state, width, why } );
	const record = job.record ? surface.records.find( ( r ) => r.id === job.record ) : null;
	record && ( surface = { ...surface, draftUrl: record.draftUrl, liveUrl: record.liveUrl } );
	const state = record ? record.state : job.state ? surface.cfg.states.find( ( s ) => s.name === job.state ) : null;
	const name = job.state ?? { rest: 'rest', press: 'pressing', point: 'pointing', bag: FILLED }[ kind ];
	let pages;
	if ( 'moving' === kind ) {
		// Opened afresh, so that what moves as the page opens is seen from its start.
		const { cfg, draftUrl, liveUrl, basket, always = null } = surface;
		const first = LAYOUT.test( cfg.states[ 0 ]?.name ) ? null : cfg.states[ 0 ];
		const one = async ( s ) => {
			const side = await openSide( browser, { cfg, url: 'draft' === s ? draftUrl : liveUrl, side: sideOf( s ), width, state: first, storage: basket ? await basket[ s ]( browser, false ) : null, cookies: always, first: basket?.first, before: ( page ) => page.addInitScript( watchMovement ) } );
			try {
				return await readMovement( side.page );
			} finally {
				await side.close();
			}
		};
		try {
			const [ draft, clone ] = await both( one );
			out.moves = { surface: key, width, draft, clone };
		} catch ( e ) {
			miss( 'moving', `what moves was not read: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` );
		}
		return out;
	}
	if ( 'alone' === kind ) {
		// The draft by itself, in a state only the walker can set: kept to be found among the views both sides were read in.
		const { cfg, draftUrl, basket } = surface;
		let one;
		try {
			one = await openSide( browser, { cfg, url: draftUrl, side: 'draft', width, state, storage: basket ? await basket.draft( browser, false ) : null, first: basket?.first } );
			await settle( one.page, { scroll: ! isOverlay( cfg ) } );
			const root = await rootOf( one, cfg );
			root.shown ? out.alone.push( { surface: key, width, state: name, shows: showing( await readPage( one.page ) ) } ) : miss( name, 'the draft does not draw this part in this state' );
		} catch ( e ) {
			miss( name, `the draft did not open in this state: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` );
		} finally {
			await one?.close();
		}
		return out;
	}
	try {
		pages = await open( browser, 'bag' === kind ? { ...surface, basket: surface.bag } : surface, { width, state, fresh: 'press' === kind, member: 'member' === kind } );
	} catch ( e ) {
		miss( name, `the page did not open: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` );
		return out;
	}
	try {
		const why = await refusal( pages );
		if ( why ) {
			miss( name, why );
			return out;
		}
		const [ draft, clone ] = await both( ( s ) => readPage( pages[ s ].page ) );
		const first = { draft, clone };
		if ( 'rest' === kind || 'state' === kind ) {
			out.views.push( { state: name, ...first, sign: { draft: signature( draft ), clone: signature( clone ) } } );
			return out;
		}
		if ( 'parts' === kind || 'member' === kind ) {
			const member = 'member' === kind;
			if ( member && ! await signInDraft( pages, surface.draftUrl ) ) {
				miss( 'signed in', 'the draft\'s own sign-in form did not sign in' );
				return out;
			}
			if ( member ) {
				out.views.push( { state: 'signed in', ...await viewsOf( pages ) } );
			}
			const start = async () => {
				await pages.reload();
				member && await signInDraft( pages, surface.draftUrl );
			};
			const f = await followTour( pages, { start, trail: member ? 'signed in, ' : '', point: 1440 === width ? 8 : 0 } );
			out.views.push( ...f.views );
			f.left.length && miss( member ? 'signed in' : 'parts of the page', `not opened: ${ f.left.join( '; ' ) }` );
			member && miss( 'signed in: pressing', 'on the pages of a signed-in customer only the menu and the links that open its own parts (orders, addresses, a list, one order) are pressed; every other button there would change the customer and is not' );
			return out;
		}
		if ( 'bag' === kind ) {
			const p = await pressTour( pages, first, { reload: pages.reload, never: NOT_BAG, pick: isBag, most: 1 } );
			out.views.push( ...p.views.map( ( v ) => ( { ...v, state: `${ FILLED }, ${ v.state }` } ) ) );
			out.rows.push( ...p.rows.map( ( r ) => ( { ...r, state: `${ FILLED }, ${ r.state }` } ) ) );
			miss( FILLED, p.views.length ? 'the panel the header\'s basket button opens was read once; the controls inside it (one more, one fewer, remove) were not pressed' : 'the header\'s basket button opened nothing that could be read on both sides' );
			return out;
		}
		if ( 'point' === kind ) {
			const h = await hoverTour( pages, first, { ...job, overlay: isOverlay( surface.cfg ) } );
			out.views.push( ...h.views );
			0 === job.part && h.left.length && miss( 'pointing', `past the most things pointed at on one page: ${ counted( h.left ) }` );
			if ( 0 === job.part ) {
				const f = await focusTour( pages );
				out.views.push( ...f.views );
				f.left.length && miss( 'by keyboard', `past the most things reached by keyboard on one page: ${ counted( f.left ) }` );
			}
			return out;
		}
		if ( ! job.only && ( draft.height > 1300 || 'header' === draft.items[ 0 ]?.region ) ) {
			const v = await scrolled( pages, 700 );
			out.views.push( { state: 'scrolled down', held: true, ...v } );
		}
		const p = await pressTour( pages, first, { reload: pages.reload, only: job.only, share: job.only || ! more ? null : ( lists ) => more( lists.map( ( only, i ) => ( { ...job, part: i + 1, only } ) ) ) } );
		out.views.push( ...p.views );
		out.rows.push( ...p.rows );
		out.pressed = p.pressed;
		p.left.length && miss( 'pressing', `not pressed: ${ counted( p.left ) }` );
		p.spared.forEach( ( names, why ) => miss( 'pressing', `not pressed, as ${ why }: ${ counted( [ ...names ] ) }` ) );
		if ( job.only ) {
			return out;
		}
		if ( first.draft.items.some( ( i ) => 'field' === i.kind ) && ! surface.shopForm ) {
			await pages.reload();
			out.views.push( ...await searchNothing( pages, await viewsOf( pages ) ) );
		}
		const form = first.draft.items.some( ( i ) => 'field' === i.kind && ! /search|quantity|qty/i.test( i.name ) ) && ! surface.shopForm;
		if ( form ) {
			await pages.reload();
			const asks = await Promise.all( [ 'draft', 'clone' ].map( ( s ) => pages[ s ].page.evaluate( asksFor ) ) );
			if ( asks.some( Boolean ) ) {
				try {
					const f = await formSteps( pages );
					out.views.push( ...f.views );
					f.left.forEach( ( w ) => miss( 'form', w ) );
				} catch ( e ) {
					miss( 'form', `stopped part way: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` );
				}
			}
		}
		// A part the draft shows in place where the clone has it at another address of the same page.
		const f = await followTour( pages, { start: pages.reload, most: 5, inPlace: true } );
		out.views.push( ...f.views );
		f.left.length && miss( 'parts of the page', `not opened: ${ f.left.join( '; ' ) }` );
		surface.shopForm && miss( 'form errors and order sent', 'the shop\'s own checkout: pressing its order button is never done here' );
	} catch ( e ) {
		miss( name, `stopped part way: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 200 ) }` );
	} finally {
		await pages.close();
	}
	return out;
}
