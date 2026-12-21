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
// { wait: <ms> } waits, { expandNth: <n>, within?: <selector | { draft, live }> } opens the nth collapsed expander inside the surface, { scrollY: <px> } scrolls the page.
export function stepsAct( steps ) {
	return async ( h ) => {
		for ( const step of steps || [] ) {
			if ( null != step.clickText ) {
				await h.clickText( step.clickText, { ...( step.within ? { within: step.within } : {} ), ...( step.tag ? { tag: step.tag } : {} ), ...( null != step.nth ? { nth: step.nth } : {} ), wait: step.wait ?? 700, optional: !! step.optional } );
			} else if ( null != step.click ) {
				await h.click( step.click, { wait: step.wait ?? 700 } );
			} else if ( null != step.expandNth ) {
				const within = 'object' === typeof step.within && step.within ? step.within[ h.side ] : step.within ?? null;
				const r = await h.page.evaluate( expanderProbe, [ within, step.expandNth ] );
				h.log.push( { type: 'click', target: `expander ${ step.expandNth } of ${ r.count }`, hit: r.clicked, optional: false } );
				h.log.push( { type: 'expanders', nth: step.expandNth, count: r.count, after: r.after, nested: Math.max( 0, r.after - r.count + 1 ), name: r.names[ step.expandNth - 1 ] ?? null } );
				await h.wait( step.wait ?? 700 );
			} else if ( null != step.scrollY ) {
				await h.page.evaluate( ( y ) => window.scrollTo( { top: y, behavior: 'instant' } ), step.scrollY );
				h.log.push( { type: 'scroll', target: step.scrollY, hit: true } );
				await h.wait( step.wait ?? 900 );
			} else if ( null != step.hover ) {
				await h.hover( step.hover, { wait: step.wait ?? 400 } );
			} else if ( null != step.wait ) {
				await h.wait( step.wait );
			} else {
				throw new Error( `a declared state step is clickText, click, expandNth, scrollY, hover or wait: ${ JSON.stringify( step ) }` );
			}
		}
	};
}

// In-page: the collapsed expanders inside `within` (a selector, or the page): a control with aria-expanded="false", the summary of a
// closed details, a popup control with no aria-expanded, each drawn. [ within, nth ]: with `nth` (1-based) the nth is clicked (an anchor's
// navigation is held off, its handlers still run). Returns { found, count, names, after, clicked }: `after` is the count once the click
// has run (a level the click opened holds more expanders than the click closed).
export function expanderProbe( [ within, nth ] ) {
	const root = within ? document.querySelector( within ) : document.body;
	if ( ! root ) {
		return { found: false, count: 0, names: [], after: 0, clicked: false };
	}
	const list = () => [ ...root.querySelectorAll( '[aria-expanded="false"], details:not([open]) > summary, [aria-haspopup]:not([aria-expanded])' ) ].filter( ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility );
	const before = list();
	const names = before.map( ( e ) => String( e.getAttribute( 'aria-label' ) || e.innerText || e.textContent || e.tagName ).replace( /\s+/g, ' ' ).trim().slice( 0, 40 ) );
	let clicked = false;
	if ( null != nth && before[ nth - 1 ] ) {
		document.addEventListener( 'click', ( ev ) => ev.target.closest?.( 'a[href]' ) && ev.preventDefault(), { capture: true, once: true } );
		before[ nth - 1 ].click();
		clicked = true;
	}
	return { found: true, count: before.length, names, after: clicked ? list().length : before.length, clicked };
}

// The states a surface's expanders make (the drawer's levels, a header's mega triggers, an accordion's rows), one `expand-<i>` per
// expander: `counts` is { [width]: { draft, live } } (expanderProbe's count on each side); the state is read at the widths where
// either side has an ith expander. `roots` is the surface's own element on each side (the walker config's auto.root).
// Returns the declared-state list declaredStates takes.
export function expanderStates( counts, roots = {} ) {
	const most = Math.max( 0, ...Object.values( counts ).flatMap( ( c ) => [ c.draft ?? 0, c.live ?? 0 ] ) );
	return Array.from( { length: most }, ( _, k ) => ( {
		name: `expand-${ k + 1 }`,
		widths: Object.keys( counts ).map( Number ).filter( ( w ) => Math.max( counts[ w ].draft ?? 0, counts[ w ].live ?? 0 ) > k ),
		steps: [ { expandNth: k + 1, within: { draft: roots.draft ?? null, live: roots.live ?? null } } ],
	} ) );
}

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
		return { name: d.name, declared: true, ...( d.live ? { live: d.live } : {} ), state: { name: d.name, ...( d.widths ? { widths: d.widths } : {} ), draft: stepsAct( d.draftSteps || both ), live: stepsAct( d.liveSteps || both ) } };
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
