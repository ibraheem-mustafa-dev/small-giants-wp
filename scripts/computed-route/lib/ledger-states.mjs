// The clone difference ledger's states (tools/clone-ledger.mjs): a surface is read at rest and in every state the route already
// knows how to reach, on both sides, so an opened drawer, mega panel or modal, a checkout with a product in the basket, and a
// walker state (a scrolled header, a sent form) have rows like the page at rest. Nothing here opens a state of its own: the
// ways come from the walker config the Fill run wrote for the surface (<fill run>/<surface>.fill-base.mjs, lib/fill-config.mjs::
// baseConfigText), whose
//   - `<side>.open` opens the surface (lib/fill-open.mjs::openerSource for the draft, ::liveOpenerSource for the live control
//     that owns it) and is written only for a surface that exists while a state holds (an overlay);
//   - `states` list the walker's states, each with a draft and a live action (lib/walker-states.mjs), the first being the rest
//     the walker starts from;
//   - `live.prime` posts the product a basket page needs (parity/lib/prime.mjs::primeLive);
//   - `<side>.url` is the page each side is read at (a checkout, the order confirmation);
//   - `notApplicable` lists the widths the surface cannot be opened at.
// The actions run through the walker's own helpers (parity/lib/helpers.mjs::makeHelpers), so a state is reached as the walker
// reaches it.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

// The state name of a surface read at rest and of one read with its overlay open.
export const REST = 'rest';
export const OPEN = 'open';

// The walker config the Fill run wrote for the surface, or null when the run holds none or it does not load.
export async function loadWalkerConfig( fillDir, surface ) {
	const file = path.join( fillDir, `${ surface }.fill-base.mjs` );
	if ( ! fs.existsSync( file ) ) {
		return null;
	}
	try {
		return ( await import( pathToFileURL( file ).href ) ).default ?? null;
	} catch {
		return null;
	}
}

// Whether the surface exists only while a state holds: its live side opens it through the control that owns it.
export const isOverlay = ( cfg ) => 'function' === typeof cfg?.live?.open;

// The widths the walker says no visitor can open the surface at (config `notApplicable`: { "<width>": reason }).
export const notApplicableAt = ( cfg, width ) => cfg?.notApplicable?.[ width ] ?? null;

// The states a client declares for a surface in its ledger run config (qa/ledger-run.json `surfaces.<slug>.states`): a click state
// the walker config does not hold (a tab or accordion opened, a filter pop-up, a second product). Each is
//   { name, widths?, live?, steps?, draftSteps?, liveSteps? }
// `steps` run on both sides, `draftSteps` and `liveSteps` on one (they replace `steps` for it); `live` is the path the live side
// is read at when the state is another page (a named product). A step is one of the walker helpers' calls
// (parity/lib/helpers.mjs::makeHelpers): { clickText: <regex source>, within?, tag?, nth?, wait? } clicks the smallest visible
// element whose words match, { click: <selector>, wait? } clicks one element, { hover: <selector> } points the mouse at it,
// { clickName: <regex source> } clicks the smallest drawn control whose aria-label or words match (an icon button; this and a click with `expect` leave the
// pointer on the control, as a visitor's does), { wait: <ms> } waits, a click or clickText step with `expect: true` does not throw when nothing matches and reports the miss, { expandNth: <n>, within?: <selector | { draft, live }> } opens the nth collapsed expander inside the surface, { expandPath: [ n, m, ... ], within? }
// opens the nth collapsed expander, then the mth of the expanders that opening revealed, and so on down the levels (a drawer's level inside a level),
// { scrollY: <px> } scrolls the page.
// A visitor's pointer stays where they pressed, so what a state opens under it is seen with its pointer look: the press's place, null when there is none.
const restPointer = async ( h, at ) => at && h.page.mouse.move( at.x, at.y );

export function stepsAct( steps ) {
	return async ( h ) => {
		for ( const step of steps || [] ) {
			if ( null != step.clickText ) {
				await h.clickText( step.clickText, { ...( step.within ? { within: step.within } : {} ), ...( step.tag ? { tag: step.tag } : {} ), ...( null != step.nth ? { nth: step.nth } : {} ), wait: step.wait ?? 700, optional: !! step.optional || !! step.expect } );
				// `expect`: no throw when nothing matches, but the miss is reported (a click that found nothing to press), unlike `optional`.
				step.expect && h.log.length && 'click' === h.log[ h.log.length - 1 ].type && ( h.log[ h.log.length - 1 ].optional = false );
			} else if ( null != step.click ) {
				if ( step.expect ) {
					const hit = await h.page.evaluate( ( sel ) => {
						// The control a visitor sees: a page may hold a second, hidden one first (a header's desktop and phone bars each draw a basket button).
						const e = [ ...document.querySelectorAll( sel ) ].find( ( x ) => x.getClientRects().length > 0 && 'hidden' !== getComputedStyle( x ).visibility );
						const r = e?.getBoundingClientRect();
						e?.click();
						return e ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
					}, step.click );
					h.log.push( { type: 'click', target: step.click, hit: !! hit, optional: false } );
					await restPointer( h, hit );
					await h.wait( step.wait ?? 700 );
				} else {
					await h.click( step.click, { wait: step.wait ?? 700 } );
				}
			} else if ( null != step.hoverName ) {
				// A panel a pointer alone opens: the pointer is rested on the control of that name.
				const at = await h.page.evaluate( ( src ) => {
					const re = new RegExp( src, 'i' );
					const name = ( e ) => String( e.getAttribute( 'aria-label' ) || e.innerText || e.textContent || '' ).replace( /\s+/g, ' ' ).trim();
					const e = [ ...document.querySelectorAll( 'a, button, [role=button], summary' ) ].filter( ( x ) => x.getClientRects().length > 0 && 'hidden' !== getComputedStyle( x ).visibility && re.test( name( x ) ) ).sort( ( a, b ) => name( a ).length - name( b ).length )[ 0 ];
					const r = e?.getBoundingClientRect();
					return e ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
				}, step.hoverName );
				h.log.push( { type: 'click', target: `/${ step.hoverName }/ under the pointer`, hit: !! at, optional: false } );
				at && await h.page.mouse.move( at.x, at.y, { steps: 4 } );
				await h.wait( step.wait ?? 900 );
			} else if ( null != step.clickName ) {
				// The control a visitor names by what it says or what it is labelled (an icon button's aria-label): the smallest drawn link, button or summary whose name matches.
				const hit = await h.page.evaluate( ( src ) => {
					const re = new RegExp( src, 'i' );
					const name = ( e ) => String( e.getAttribute( 'aria-label' ) || e.innerText || e.textContent || '' ).replace( /\s+/g, ' ' ).trim();
					const el = [ ...document.querySelectorAll( 'a, button, [role=button], summary' ) ].filter( ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility && re.test( name( e ) ) ).sort( ( a, b ) => name( a ).length - name( b ).length )[ 0 ];
					const r = el?.getBoundingClientRect();
					el?.click();
					return el ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
				}, step.clickName );
				h.log.push( { type: 'click', target: `/${ step.clickName }/ by name`, hit: !! hit, optional: false } );
				await restPointer( h, hit );
				await h.wait( step.wait ?? 700 );
			} else if ( null != step.expandNth ) {
				const within = 'object' === typeof step.within && step.within ? step.within[ h.side ] : step.within ?? null;
				const r = await h.page.evaluate( expanderRun, [ within, step.expandNth, 'probe' ] );
				h.log.push( { type: 'click', target: `expander ${ step.expandNth } of ${ r.count }`, hit: r.clicked, optional: false } );
				h.log.push( { type: 'expanders', nth: step.expandNth, count: r.count, after: r.after, nested: Math.max( 0, r.after - r.count + 1 ), name: r.names[ step.expandNth - 1 ] ?? null } );
				await h.wait( step.wait ?? 700 );
			} else if ( Array.isArray( step.expandPath ) ) {
				const within = 'object' === typeof step.within && step.within ? step.within[ h.side ] : step.within ?? null;
				let last = null;
				let path = step.expandPath;
				if ( step.byWidth ) {
					const first = step.byWidth[ h.page.viewportSize().width ];
					path = first ? [ first, ...path.slice( 1 ) ] : [];
				}
				for ( let i = 0; i < path.length; i++ ) {
					last = await h.page.evaluate( expanderRun, [ within, path[ i ], i > 0 ? 'next' : 'step' ] );
					h.log.push( { type: 'click', target: `expander ${ path.slice( 0, i + 1 ).join( '.' ) } of ${ last.count }`, hit: last.clicked, optional: false } );
					await h.wait( step.wait ?? 700 );
					if ( ! last.clicked ) {
						break;
					}
				}
				const fresh = last?.clicked ? await h.page.evaluate( expanderRun, [ within, null, 'fresh' ] ) : { count: 0, names: [] };
				h.log.push( { type: 'expanders', path: step.expandPath, count: last?.count ?? 0, nested: fresh.count, freshNames: fresh.names, name: last?.name ?? null } );
			} else if ( null != step.scrollY ) {
				await h.page.evaluate( ( y ) => window.scrollTo( { top: y, behavior: 'instant' } ), step.scrollY );
				h.log.push( { type: 'scroll', target: step.scrollY, hit: true } );
				await h.wait( step.wait ?? 900 );
			} else if ( null != step.hover ) {
				await h.hover( step.hover, { wait: step.wait ?? 400 } );
			} else if ( null != step.wait ) {
				await h.wait( step.wait );
			} else {
				throw new Error( `a declared state step is clickText, clickName, click, expandNth, scrollY, hover or wait: ${ JSON.stringify( step ) }` );
			}
		}
	};
}

// In-page, the one place that says what a collapsed expander is and clicks it: [ within, nth, mode ] with `within` a selector (or null for the page) and
// `nth` 1-based. The expanders are, in document order and each drawn: a control with aria-expanded="false", the summary of a closed details, a popup control with
// no aria-expanded, and (the draft's own openers, which carry no aria-expanded) a control whose click handler the draft's template names for what it does
// (`openNav`, `toggleBasket`, `showMore`: open, toggle, expand, show or reveal in the name, never close, hide or dismiss), read from the template the page bridge
// serves (window.__dcAnnotatedTemplate, as lib/fill-part-look-page.mjs::handlerOfEl reads it), so the draft and the clone count the same controls.
//   'probe': count and name them; with `nth` also click the nth (an anchor's navigation is held off, its handlers still run) and report the count `after`.
//   'step':  click the nth of all of them, after marking every one seen (`data-ledger-seen`).
//   'next':  click the nth of those no earlier step has seen (the level the previous click revealed), marking all seen first.
//   'fresh': count and name those not marked seen.
// Returns { found, count (the pool's size), names, after, clicked, name }.
export function expanderRun( [ within, nth, mode = 'probe' ] ) {
	// `within` is a selector, null (the page), or [ selector, narrower ]: when the narrower element sits inside the selector's (a configured root that spans the whole page, round a header
	// that is one of its children) it is the root.
	const [ sel, narrow ] = Array.isArray( within ) ? within : [ within, null ];
	let root = sel ? document.querySelector( sel ) : document.body;
	const inner = root && narrow ? root.querySelector( narrow ) : null;
	inner && ( root = inner );
	if ( ! root ) {
		return { found: false, count: 0, names: [], after: 0, clicked: false, name: null };
	}
	const nameOf = ( e ) => String( e.getAttribute( 'aria-label' ) || e.innerText || e.textContent || e.tagName ).replace( /\s+/g, ' ' ).trim().slice( 0, 40 );
	const tplDocs = new Map();
	const handlerOf = ( el ) => {
		const n = el.getAttribute( 'data-dc-tpl' );
		if ( ! n || 'function' !== typeof window.__dcAnnotatedTemplate ) {
			return null;
		}
		const host = el.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' );
		const comp = ! host || 'Root' === host ? ( 'function' === typeof window.__dcRootName ? window.__dcRootName() : null ) : host;
		if ( ! comp ) {
			return null;
		}
		if ( ! tplDocs.has( comp ) ) {
			const t = document.createElement( 'template' );
			t.innerHTML = window.__dcAnnotatedTemplate( comp ) || '';
			tplDocs.set( comp, t.content );
		}
		const src = tplDocs.get( comp ).querySelector( `[data-dc-tpl="${ CSS.escape( n ) }"]` );
		return /^\s*\{\{\s*([^}\s]+)\s*\}\}\s*$/.exec( src?.getAttribute( 'sc-camel-on-click' ) || '' )?.[ 1 ] ?? null;
	};
	const opens = ( e ) => {
		const h = handlerOf( e );
		return !! h && /open|toggle|expand|show|reveal/i.test( h ) && ! /close|hide|dismiss/i.test( h ) && 'true' !== e.getAttribute( 'aria-expanded' ) && ! e.closest( 'details[open]' );
	};
	const COLLAPSED = '[aria-expanded="false"], details:not([open]) > summary, [aria-haspopup]:not([aria-expanded])';
	// A control that closes what is open is no opener, whatever its handler is called.
	const closes = ( e ) => /^\s*close\b/i.test( e.getAttribute( 'aria-label' ) || e.innerText || '' );
	const list = () => [ ...root.querySelectorAll( `${ COLLAPSED }, [data-dc-tpl]` ) ].filter( ( e ) => ( e.matches( COLLAPSED ) || opens( e ) ) && ! closes( e ) && e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility );
	const before = list();
	const seen = ( e ) => e.hasAttribute( 'data-ledger-seen' );
	if ( 'fresh' === mode ) {
		const fresh = before.filter( ( e ) => ! seen( e ) );
		return { found: true, count: fresh.length, names: fresh.map( nameOf ), after: fresh.length, clicked: false, name: null };
	}
	const pool = 'next' === mode ? before.filter( ( e ) => ! seen( e ) ) : before;
	'probe' !== mode && before.forEach( ( e ) => e.setAttribute( 'data-ledger-seen', '1' ) );
	const target = null != nth ? pool[ nth - 1 ] : null;
	if ( target ) {
		document.addEventListener( 'click', ( ev ) => ev.target.closest?.( 'a[href]' ) && ev.preventDefault(), { capture: true, once: true } );
		target.click();
	}
	return { found: true, count: pool.length, names: pool.map( nameOf ), after: target ? list().length : pool.length, clicked: !! target, name: target ? nameOf( target ) : null };
}

// Where each side's expanders are looked for: the walker config's `auto.root`; for a site header (surfaces.json `tree` trees/sgs_header/...) the page's header element inside that
// root, so a root that spans the page (the header's template nodes are children of the page container) does not count the product cards and save buttons below the header.
// Returns { draft, live }, each a selector, null (the whole page) or [ selector, narrower ] (lib/ledger-states.mjs::expanderRun).
export const HEADER_ROOT = 'header, [role="banner"]';
export function expanderRootsOf( cfg, tree ) {
	const header = /^trees\/sgs_header\//.test( String( tree ?? '' ) );
	const own = ( side ) => {
		const root = cfg?.auto?.root?.[ side ] ?? null;
		return header ? [ root, HEADER_ROOT ] : root;
	};
	return { draft: own( 'draft' ), live: own( 'live' ) };
}

// How deep a path of expanders is opened (a drawer's level inside a level inside a level) and how many expander states one surface reads: past either
// the surface keeps its deeper levels unread and the group sweep names them missing, never silently skipped.
export const EXPANDER_MAX_DEPTH = 4;
export const EXPANDER_MAX_STATES = 80;

// The states a surface's expanders make (the drawer's levels, a header's mega triggers, an accordion's rows), one `expand-<i>` per
// expander: `counts` is { [width]: { draft, live } } (expanderRun's count on each side); the state is read at the widths where
// the draft has an ith expander. `roots` is the surface's own element on each side (the walker config's auto.root).
// Returns the declared-state list declaredStates takes.
// An expander state exists only where the DRAFT offers the expander: a control the clone draws that the draft does not (a burger the draft's bar
// replaces at that width, the clone's own drawer toggles) has no draft state to compare, and is reported once by `cloneOnlyExpanders` instead.
// `names` ({ [width]: { draft, live } }, expanderRun's) pairs the two sides' expanders by what they are called, a number before the name left out:
// the draft may count a link among its openers that the clone draws as a link. A draft expander no clone expander is named for is opened on the draft only.
const calledAs = ( n ) => String( n ).toLowerCase().replace( /^\s*\d+\s*/, '' ).replace( /\s+/g, ' ' ).trim();
export function liveExpander( k, names ) {
	for ( const at of Object.values( names ?? {} ) ) {
		const want = calledAs( at.draft?.[ k ] ?? '' );
		if ( ! want || ! at.live?.length ) {
			continue;
		}
		const i = at.live.findIndex( ( n ) => calledAs( n ) === want );
		const near = -1 === i ? at.live.findIndex( ( n ) => calledAs( n ).includes( want ) || ( calledAs( n ) && want.includes( calledAs( n ) ) ) ) : i;
		return -1 === near ? null : near + 1;
	}
	return k + 1;
}

export function expanderStates( counts, roots = {}, names = null ) {
	const most = Math.max( 0, ...Object.values( counts ).map( ( c ) => c.draft ?? 0 ) );
	return Array.from( { length: most }, ( _, k ) => {
		const within = { draft: roots.draft ?? null, live: roots.live ?? null };
		const at = Object.keys( counts ).map( Number ).filter( ( w ) => ( counts[ w ].draft ?? 0 ) > k );
		// Which of the clone's openers the draft's k-th is differs by width (a bar of four menus on a desktop, one burger on a phone), so it is
		// paired by name at each width.
		const byWidth = Object.fromEntries( at.map( ( w ) => [ w, liveExpander( k, names && { [ w ]: names[ w ] } ) ] ) );
		const lives = [ ...new Set( Object.values( byWidth ) ) ];
		const [ live = null ] = lives;
		const one = lives.length <= 1;
		return {
			name: `expand-${ k + 1 }`,
			widths: at,
			path: [ k + 1 ],
			steps: [ { expandPath: [ k + 1 ], within } ],
			...( one && live === k + 1 ? {} : { liveSteps: one && ! live ? [ { wait: 1 } ] : [ { expandPath: [ live ?? k + 1 ], within, ...( one ? {} : { byWidth } ) } ], livePath: live ? [ live ] : null } ),
		};
	} );
}

// The expanders the clone draws and the draft does not, per width: [ { width, draft, live, names (the clone's, past the draft's count) } ]. `counts` and `names` are
// the probe's ({ [width]: { draft, live } }, { [width]: { draft: [name], live: [name] } }).
export function cloneOnlyExpanders( counts, names = {} ) {
	return Object.entries( counts ).filter( ( [ , c ] ) => ( c.live ?? 0 ) > ( c.draft ?? 0 ) ).map( ( [ w, c ] ) => ( { width: Number( w ), draft: c.draft ?? 0, live: c.live, names: ( names[ w ]?.live || [] ).slice( c.draft ?? 0 ) } ) );
}

// The states below one expander state, from what opening it revealed: `nested` is { [width]: { draft, live } } (the fresh expanders its last click
// opened on each side, the `expanders` log entry's `nested`). One state `<parent>.<j>` per revealed expander, read at the widths where the draft
// revealed a jth. Returns [] at the depth guard, and when nothing was revealed.
export function nestedStates( parent, nested, roots = {} ) {
	if ( ! parent?.path || parent.path.length >= EXPANDER_MAX_DEPTH ) {
		return [];
	}
	const most = Math.max( 0, ...Object.values( nested ).map( ( c ) => c.draft ?? 0 ) );
	// The revealed levels are paired by what they are called, as the first level is: the draft may count a link among its openers.
	const names = Object.fromEntries( Object.entries( nested ).map( ( [ w, c ] ) => [ w, { draft: c.draftNames ?? [], live: c.liveNames ?? [] } ] ) );
	return Array.from( { length: most }, ( _, j ) => {
		const path = [ ...parent.path, j + 1 ];
		const under = undefined === parent.livePath ? parent.path : parent.livePath;
		const live = liveExpander( j, names );
		const own = undefined === parent.livePath && live === j + 1;
		const livePath = under && live ? [ ...under, live ] : null;
		const within = { draft: roots.draft ?? null, live: roots.live ?? null };
		return {
			...( own ? {} : { liveSteps: livePath ? [ { expandPath: livePath, within } ] : [ { wait: 1 } ], livePath } ),
			name: `${ parent.name }.${ j + 1 }`,
			path,
			widths: Object.keys( nested ).map( Number ).filter( ( w ) => ( nested[ w ].draft ?? 0 ) > j ),
			steps: [ { expandPath: path, within: { draft: roots.draft ?? null, live: roots.live ?? null } } ],
		};
	} );
}

// The controls of a surface's root under which the pointer alone opens something: each hovered in turn on a loaded page, those after which more than
// `HOVER_OPENS` elements are newly drawn. The pointer is moved off between them. Returns their names.
export const HOVER_OPENS = 4;
export async function hoverOpeners( page, root ) {
	const found = await page.evaluate( ( r ) => {
		const [ sel, narrow ] = Array.isArray( r ) ? r : [ r, null ];
		let top = sel ? document.querySelector( sel ) : document.body;
		top = ( top && narrow && top.querySelector( narrow ) ) || ( ! top && narrow ? document.querySelector( narrow ) : top ) || document.body;
		return [ ...top.querySelectorAll( 'a, button, [role=button], summary' ) ].filter( ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility ).slice( 0, 40 ).map( ( e ) => {
			const b = e.getBoundingClientRect();
			return { name: String( e.getAttribute( 'aria-label' ) || e.innerText || '' ).replace( /\s+/g, ' ' ).trim(), x: b.x + b.width / 2, y: b.y + b.height / 2 };
		} ).filter( ( c ) => c.name && c.x > 0 && c.y > 0 && c.x < innerWidth && c.y < innerHeight );
	}, root );
	const drawn = () => page.evaluate( () => [ ...document.body.querySelectorAll( '*' ) ].filter( ( e ) => e.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) && e.getClientRects().length > 0 ).length );
	const opens = [];
	for ( const c of found ) {
		await page.mouse.move( 1, page.viewportSize().height - 2 );
		await page.waitForTimeout( 450 );
		const before = await drawn();
		await page.mouse.move( c.x, c.y, { steps: 3 } );
		await page.waitForTimeout( 700 );
		( await drawn() ) - before > HOVER_OPENS && ! opens.includes( c.name ) && opens.push( c.name );
	}
	return opens;
}

// The hover states those controls make: `hover-<name>`, read at `widths`.
export const hoverStates = ( names, widths ) => names.map( ( n ) => ( { name: `hover-${ n.toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-|-$/g, '' ).slice( 0, 24 ) }`, widths, steps: [ { hoverName: `^\\s*${ n.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ).replace( / /g, '\\s+' ) }\\s*$` } ] } ) );

// The state of a page scrolled past its top (a sticky or shrinking header, a bar that hides on scroll): `scrolled`, read on a surface that is on the
// page (an overlay is fixed to the viewport and has no scrolled state of its own).
export const SCROLLED_STATE = { name: 'scrolled', steps: [ { scrollY: 700 } ] };

// The declared states as the state list holds them: [ { name, state: { draft, live, widths }, live?, declared: true } ].
export function declaredStates( list ) {
	return ( list || [] ).map( ( d ) => {
		if ( ! d?.name || REST === d.name || OPEN === d.name ) {
			throw new Error( `a declared state needs a name of its own (not "${ REST }" or "${ OPEN }"): ${ JSON.stringify( d ) }` );
		}
		const both = d.steps || [];
		return { name: d.name, declared: true, ...( d.draftUrl ? { draftUrl: d.draftUrl } : {} ), ...( d.mockCart ? { mockCart: d.mockCart } : {} ), ...( d.path ? { path: d.path } : {} ), ...( undefined === d.livePath ? {} : { livePath: d.livePath } ), ...( d.live ? { live: d.live } : {} ), state: { name: d.name, ...( d.widths ? { widths: d.widths } : {} ), draft: stepsAct( d.draftSteps || both ), live: stepsAct( d.liveSteps || both ) } };
	} );
}

// The states a surface is read in: [ { name, state, live? } ], `state` the walker state to act on (null for the base read).
//   - an overlay: its one `open` read (the opener's ways already take the width the walker states bound);
//   - any other surface: its rest read, then each walker state but the first (the first is the rest the walker starts from),
//     those run at the width only when the state allows it (`widths`);
//   - then each state the client declares (`declared`, declaredStates), on an overlay too (a click inside the open panel).
// `only`: state names to keep (the rest read always stays when no names are given); null keeps every state.
export function surfaceStates( cfg, { only = null, declared = [] } = {} ) {
	const walker = isOverlay( cfg ) ? [ { name: OPEN, state: null } ] : [ { name: REST, state: null }, ...( cfg?.states || [] ).slice( 1 ).map( ( s ) => ( { name: s.name, state: s } ) ) ];
	const list = [ ...walker, ...declaredStates( declared ) ];
	return only ? list.filter( ( s ) => only.includes( s.name ) ) : list;
}

// Whether a state is read at a width: its own `widths` and the surface's `notApplicable` allow it.
export const stateAt = ( cfg, st, width ) => ! notApplicableAt( cfg, width ) && ( ! st.state?.widths || st.state.widths.includes( width ) );

// The `act` of lib/ledger-page.mjs::readPage for one side: opens the surface when it is an overlay, then runs the state's
// action for the side. Returns what the actions logged ({ log, missed }): a click that found nothing to press is `missed`.
// A state whose first click found nothing is run again after `retryWaitMs` (up to `retries` times): a page still loading under
// a busy machine has not drawn its control yet, and nothing was pressed, so running it again repeats nothing. Once any click has
// hit, a miss is never run again, since pressing the earlier controls twice would put them back.
export function stateAct( { cfg, st, side, retries = 2, retryWaitMs = 1200 } ) {
	if ( ! isOverlay( cfg ) && ! st.state ) {
		return null;
	}
	return async ( page ) => {
		const h = makeHelpers( page, side, { cb: ( u ) => u, RESOLVE: resolveFinder.toString(), onAction: null } );
		if ( isOverlay( cfg ) ) {
			// Both sides open the surface the same way the walker does; the draft's open is its state opener, the live's the control that owns it.
			await cfg[ side ]?.open?.( h );
		}
		const missedOf = ( log ) => log.filter( ( e ) => 'click' === e.type && false === e.hit && ! e.optional ).map( ( e ) => e.target );
		let from = 0;
		for ( let attempt = 0; ; attempt++ ) {
			from = h.log.length;
			if ( st.state?.[ side ] ) {
				await st.state[ side ]( h );
			}
			const mine = h.log.slice( from );
			if ( ! missedOf( mine ).length || attempt >= retries || mine.some( ( e ) => 'click' === e.type && e.hit ) ) {
				break;
			}
			await settleAfter( page, retryWaitMs );
		}
		return { log: h.log, missed: missedOf( h.log.slice( from ) ) };
	};
}

// The state a ledger row carries: the surface state, then the element state after it (`open`, `scrolled`, `open hover`); a
// surface at rest keeps the element state alone (`hover`) or none, so a rest row's identity is what it was before states.
export function composeState( surfaceState, elementState = null ) {
	if ( ! surfaceState || REST === surfaceState ) {
		return elementState || undefined;
	}
	return elementState ? `${ surfaceState } ${ elementState }` : surfaceState;
}

// The identity of one raw difference row at one width, for dropping what a state shares with the rest read.
const factKey = ( r ) => JSON.stringify( [ r.id, r.key, r.pseudo ?? null, r.state ?? null, r.width ] );

// The rows of a state's read that the rest read does not already show: a row whose id, property, pseudo layer, element state and
// width also stand in `base` with the same draft and live values is the page's own difference, not the state's.
// Returns { rows, shared } (`shared`: how many were dropped).
export function stateOnly( rows, base ) {
	const seen = new Map( base.map( ( r ) => [ factKey( r ), r ] ) );
	const keep = rows.filter( ( r ) => {
		const b = seen.get( factKey( r ) );
		return ! ( b && String( b.draft ) === String( r.draft ) && JSON.stringify( b.live ) === JSON.stringify( r.live ) );
	} );
	return { rows: keep, shared: rows.length - keep.length };
}
