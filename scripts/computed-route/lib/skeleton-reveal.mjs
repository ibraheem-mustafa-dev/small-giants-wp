// Reveal states of a draft surface, the browser half (Spec 48 §3.4 step 1; the pure half is lib/reveal-merge.mjs). The
// inventory reads a draft in its opening state, which leaves out what a click shows. This finds the states that show more under
// a surface's root, from the draft's own logic and never by name, in two ways:
//   - toggles: each button or disclosure under the root is clicked through the draft's own handler, and the change to the logic
//     state it makes is kept when it shows new elements and hides none (a keyed `open` map, a step number); the state is put
//     back after each click;
//   - records: the states the handoff's surfaces.json records give for the components mounted on the page, which
//     lib/state-openers.mjs::stateWays turns into settable keys (a step of a form). A key the component's logic does not
//     hold, a width bound, a placeholder or the router's own `page` key is never set;
//   - nested: with each of those states on, the controls inside it are clicked the same way (a choice that shows an address
//     block, a business type that shows more fields); a change that shows new elements and hides none is kept as the state's
//     keys plus the change's. One level only: a nested state is never probed again, and at most MAX_NESTED are kept. A click
//     that changes what the state set, hides content and shows a button no state has read (a button shown only once a choice
//     is made, met again by stepping back) is kept too, so that button is read. On a surface over the page only (overPage).
// A state counts only when the root then holds an element (key, tag and text) the opening state does not. Every state is put
// on with lib/intake-state.mjs::setDraftState, the same path the pairing and the applier use.
import { settleWork, watchWork } from './pending-work.mjs';
import { setDraftState, reachDraftState, draftStateChanges, snapshotDraftState, restoreDraftState } from './intake-state.mjs';
import { openStates, stateWays } from './state-openers.mjs';
import { recordName, rootDraftOf } from './key-space.mjs';
import { factsFile } from './fact-record.mjs';
import { toggleStates, splitMerged, holdsAll, mergeRevealRecords, revealId } from './reveal-merge.mjs';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_PROBES = 150;
export const MAX_NESTED = 24;
export const NESTED_PROBES = 60;

// The handoff's surfaces.json records of a client (the draft's own states, lib/state-openers.mjs), or none when it has no such file.
const readIf = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : {} );
export function handoffRecords( { repo, client } ) {
	return readIf( path.join( repo, 'sites', client, 'handoff', 'surfaces.json' ) ).records ?? [];
}

// The `reveal` option of a served page's inventory read: the handoff's records, the component the served draft mounts as `Root`
// (`entry`) and each component's state keys that intake read as the viewport's width (facts.json `state`), which are never set.
export function pageReveal( { repo, client, draftIndex = null } ) {
	const drafts = readIf( path.join( repo, 'sites', client, 'handoff', 'animations.json' ) ).drafts;
	const state = readIf( factsFile( repo, client ) ).state ?? {};
	return {
		records: handoffRecords( { repo, client } ),
		entry: rootDraftOf( drafts, draftIndex )?.dc ?? null,
		widthKeys: Object.fromEntries( Object.entries( state ).map( ( [ dc, s ] ) => [ dc, s.widthKeys ?? [] ] ) ),
	};
}
const SLOT = 'reveal';
// The signature of a drawn mark (an svg and its parts): its going away is not content hidden (countSigs).
const DRAWN = /\|(svg|path|circle|line|polyline|polygon|rect|g|use)\|/;
// A signature (countSigs) of a button or summary, and a signature's shape: its template and tag, its words left out.
const CONTROL = /^[^|]*\|(button|summary)\|/;
const shapeOf = ( sig ) => sig.split( '|', 2 ).join( '|' );
const WIDTH_KEY = /^(w|width|vw)$/i;
const ROUTE_KEY = 'page';

// In-page (self-contained). How many elements of each signature (host/tpl|tag|own text) the root holds.
export function countSigs( rootSelector ) {
	const root = document.querySelector( rootSelector );
	const out = {};
	if ( ! root ) {
		return out;
	}
	const ws = ( s ) => ( s || '' ).replace( /\s+/g, ' ' ).trim();
	for ( const e of [ root, ...root.querySelectorAll( '[data-dc-tpl]' ) ] ) {
		if ( ! e.hasAttribute( 'data-dc-tpl' ) ) {
			continue;
		}
		let own = '';
		for ( const c of e.childNodes ) {
			if ( 3 === c.nodeType ) {
				own += `${ c.nodeValue } `;
			} else if ( 1 === c.nodeType && ! c.hasAttribute( 'data-dc-tpl' ) ) {
				own += `${ c.textContent } `;
			}
		}
		const host = e.parentElement ? e.parentElement.closest( '.sc-host' ) : null;
		const sig = `${ host ? host.dataset.scName : '' }/${ e.dataset.dcTpl }|${ e.tagName.toLowerCase() }|${ ws( own ) }`;
		out[ sig ] = ( out[ sig ] || 0 ) + 1;
	}
	return out;
}

// In-page. The mounted components and the state keys each one's logic holds: [ { name, keys } ].
export function mountedComponents() {
	const seen = new Map();
	for ( const host of document.querySelectorAll( '.sc-host' ) ) {
		const name = host.dataset.scName;
		const k = Object.keys( host ).find( ( x ) => x.startsWith( '__reactFiber$' ) );
		let f = k ? host[ k ] : null;
		while ( f && ! ( f.stateNode && f.stateNode.logic && f.stateNode.__name === name ) ) {
			f = f.return;
		}
		if ( f && ! seen.has( name ) ) {
			seen.set( name, Object.keys( f.stateNode.logic.state || {} ) );
		}
	}
	return [ ...seen ].map( ( [ name, keys ] ) => ( { name, keys } ) );
}

// In-page (self-contained). The controls under the root (an element with a click handler, a button, a summary, a role=button or
// aria-expanded element outside a link and not a field), by template, tag and words, sorted: two reads with the same list show
// the same controls (lib/skeleton-reveal.mjs::probeToggles reads the same controls).
export function controlsOf( rootSelector ) {
	const root = document.querySelector( rootSelector );
	const ws = ( s ) => ( s || '' ).replace( /\s+/g, ' ' ).trim();
	return root ? [ ...root.querySelectorAll( '[data-dc-tpl]' ) ].filter( ( e ) => {
		const k = Object.keys( e ).find( ( x ) => x.startsWith( '__reactProps$' ) );
		const handler = k && 'function' === typeof e[ k ].onClick;
		return ( handler || /^(button|summary)$/i.test( e.tagName ) || 'button' === e.getAttribute( 'role' ) || e.hasAttribute( 'aria-expanded' ) ) && ! e.closest( 'a[href]' ) && ! /^(input|select|textarea|a)$/i.test( e.tagName ) && 'submit' !== e.getAttribute( 'type' );
	} ).map( ( e ) => `${ e.dataset.dcTpl }|${ e.tagName.toLowerCase() }|${ ws( e.textContent ) }` ).sort() : [];
}

// In-page (self-contained). Whether the root is a surface opened over the page (a modal, a drawer): neither the page's <main> nor
// a holder of it.
export function overPage( rootSelector ) {
	const root = document.querySelector( rootSelector );
	return !! root && ! root.matches( 'main' ) && ! root.querySelector( 'main' );
}

// In-page (self-contained). Clicks, one at a time, each control under the root through the draft's own handler (the click's
// default action prevented, so a link never navigates), and records what it did: [ { label, deltas: [ { component, key, before,
// after } ], added: [ signature ], removed } ]. The logic state and the address are put back after every click. `unreached`: the
// controls of the walk a click that closed the root left out, each with that click's words. A page's own content that a click
// redraws (a navigation) is not walked further: its remaining controls are named there together.
export async function probeToggles( { rootSelector, max, choices = false } ) {
	let root = document.querySelector( rootSelector );
	if ( ! root ) {
		return { error: `no element matches ${ rootSelector }` };
	}
	// A watched page (lib/pending-work.mjs::watchWork) is waited on only while the click may still change it, `ms` at the longest.
	const wait = ( ms ) => ( window.__sgsRest ? window.__sgsRest( ms ) : new Promise( ( r ) => setTimeout( r, ms ) ) );
	const ws = ( s ) => ( s || '' ).replace( /\s+/g, ' ' ).trim();
	const logics = () => {
		const out = [];
		for ( const host of document.querySelectorAll( '.sc-host' ) ) {
			const name = host.dataset.scName;
			const k = Object.keys( host ).find( ( x ) => x.startsWith( '__reactFiber$' ) );
			let f = k ? host[ k ] : null;
			while ( f && ! ( f.stateNode && f.stateNode.logic && f.stateNode.__name === name ) ) {
				f = f.return;
			}
			f && out.push( { name, logic: f.stateNode.logic } );
		}
		return out;
	};
	const counts = () => {
		const out = {};
		for ( const e of [ root, ...root.querySelectorAll( '[data-dc-tpl]' ) ] ) {
			if ( ! e.hasAttribute( 'data-dc-tpl' ) ) {
				continue;
			}
			let own = '';
			for ( const c of e.childNodes ) {
				if ( 3 === c.nodeType ) {
					own += `${ c.nodeValue } `;
				} else if ( 1 === c.nodeType && ! c.hasAttribute( 'data-dc-tpl' ) ) {
					own += `${ c.textContent } `;
				}
			}
			const host = e.parentElement ? e.parentElement.closest( '.sc-host' ) : null;
			const sig = `${ host ? host.dataset.scName : '' }/${ e.dataset.dcTpl }|${ e.tagName.toLowerCase() }|${ ws( own ) }`;
			out[ sig ] = ( out[ sig ] || 0 ) + 1;
		}
		return out;
	};
	// `choices`: a checkbox or radio is clicked too (a choice inside a state, such as "deliver to this address").
	const clickable = ( e ) => {
		const k = Object.keys( e ).find( ( x ) => x.startsWith( '__reactProps$' ) );
		const handler = k && 'function' === typeof e[ k ].onClick;
		const choice = choices && 'input' === e.tagName.toLowerCase() && /^(checkbox|radio)$/i.test( e.getAttribute( 'type' ) || '' );
		return ( choice || ( ( handler || /^(button|summary)$/i.test( e.tagName ) || 'button' === e.getAttribute( 'role' ) || e.hasAttribute( 'aria-expanded' ) ) && ! e.closest( 'a[href]' ) && ! /^(input|select|textarea|a)$/i.test( e.tagName ) && 'submit' !== e.getAttribute( 'type' ) ) );
	};
	const list = () => [ ...root.querySelectorAll( '[data-dc-tpl]' ) ].filter( clickable );
	// The controls under the root by template, tag and words, sorted: two reads with the same list show the same controls.
	const controlSigs = () => list().map( ( e ) => `${ e.dataset.dcTpl }|${ e.tagName.toLowerCase() }|${ ws( e.textContent ) }` ).sort();
	const plain = ( v ) => {
		try {
			const t = JSON.stringify( v );
			return undefined === t ? undefined : JSON.parse( t );
		} catch {
			return undefined;
		}
	};
	const out = [];
	const hash = location.hash;
	const sigOf = ( e ) => `${ e.dataset.dcTpl }|${ e.tagName.toLowerCase() }|${ ws( e.textContent ) }`;
	// The controls to walk, as the root shows them before the first click.
	const listed = list().map( sigOf );
	const n = Math.min( listed.length, max );
	const wordsOf = ( sig ) => sig.split( '|' ).slice( 2 ).join( '|' ).slice( 0, 60 ) || `<${ sig.split( '|' )[ 1 ] }>`;
	const isPage = root.matches( 'main' ) || !! root.querySelector( 'main' );
	// A click that takes a surface over the page out of the document (a modal's close button) leaves a redrawn root once the state is put back, without
	// the mark the selector names: it is found again by its template and component, so the controls after it are still clicked. From
	// then on a listed control the root no longer shows at its place (a dialog drawn again from its first step, or not drawn again)
	// is named in `unreached`.
	const own = root.dataset.dcTpl;
	const hostOf = ( e ) => e.closest( '.sc-host' )?.dataset.scName;
	const name = hostOf( root );
	const again = () => document.querySelector( rootSelector ) || [ ...document.querySelectorAll( `[data-dc-tpl="${ own }"]` ) ].find( ( e ) => hostOf( e ) === name );
	let closedBy = null;
	let label = '';
	const unreached = [];
	for ( let i = 0; i < n; i++ ) {
		if ( ! root.isConnected ) {
			closedBy = label;
			if ( isPage ) {
				unreached.push( `"${ wordsOf( listed[ i ] ) }"${ n - i > 1 ? ` and ${ n - i - 1 } more` : '' } (after "${ closedBy }" redrew the page)` );
				break;
			}
			root = again() || root;
		}
		const el = root.isConnected ? list()[ i ] : null;
		if ( null !== closedBy && ( ! el || sigOf( el ) !== listed[ i ] ) ) {
			unreached.push( `"${ wordsOf( listed[ i ] ) }" (after "${ closedBy }" closed the surface)` );
		}
		if ( ! el ) {
			if ( null === closedBy ) {
				break;
			}
			continue;
		}
		label = ws( el.textContent ).slice( 0, 60 );
		const was = logics().map( ( x ) => ( { ...x, state: { ...x.logic.state } } ) );
		const before = counts();
		const parentsBefore = new Map( [ ...root.querySelectorAll( '[data-dc-tpl]' ) ].map( ( x ) => [ x, x.parentElement ] ) );
		const controlsBefore = controlSigs();
		const stop = ( e ) => e.preventDefault();
		window.addEventListener( 'click', stop );
		try {
			el.dispatchEvent( new MouseEvent( 'click', { bubbles: true, cancelable: true, composed: true } ) );
		} finally {
			window.removeEventListener( 'click', stop );
		}
		await wait( 250 );
		const after = counts();
		// Read before the state is put back: the elements the click took out of the page and those it put in, and the controls.
		const gone = [ ...parentsBefore.keys() ].filter( ( x ) => ! x.isConnected );
		const fresh = [ ...root.querySelectorAll( '[data-dc-tpl]' ) ].filter( ( x ) => ! parentsBefore.has( x ) );
		const sameSlot = gone.some( ( g ) => ! gone.includes( parentsBefore.get( g ) ) && fresh.some( ( f ) => ! fresh.includes( f.parentElement ) && f.parentElement === parentsBefore.get( g ) ) );
		const controlsAfter = new Set( controlSigs() );
		const controlsKept = controlsBefore.every( ( c ) => controlsAfter.has( c ) );
		const deltas = [];
		for ( const x of was ) {
			for ( const key of Object.keys( x.logic.state ) ) {
				if ( x.logic.state[ key ] !== x.state[ key ] && undefined !== plain( x.logic.state[ key ] ) ) {
					deltas.push( { component: x.name, key, before: plain( x.state[ key ] ), after: plain( x.logic.state[ key ] ) } );
				}
			}
		}
		for ( const x of was ) {
			const back = {};
			Object.keys( x.logic.state ).filter( ( k ) => x.logic.state[ k ] !== x.state[ k ] ).forEach( ( k ) => ( back[ k ] = x.state[ k ] ) );
			Object.keys( back ).length && x.logic.setState( back );
		}
		if ( location.hash !== hash ) {
			history.replaceState( null, '', `${ location.pathname }${ location.search }${ hash }` );
		}
		const added = [];
		let removed = 0;
		for ( const s of new Set( [ ...Object.keys( before ), ...Object.keys( after ) ] ) ) {
			const d = ( after[ s ] || 0 ) - ( before[ s ] || 0 );
			d > 0 && added.push( ...Array( d ).fill( s ) );
			d < 0 && ( removed -= choices ? 0 : d );
		}
		// Inside a state (`choices`) an element is hidden only when fewer elements of its template and tag remain: a drawn mark
		// that goes away (a ticked box's tick) or a status line whose text changes is not content hidden.
		if ( choices ) {
			const shape = ( c ) => Object.entries( c ).reduce( ( m, [ sig, n ] ) => m.set( sig.replace( /\|[^|]*$/, '' ), ( m.get( sig.replace( /\|[^|]*$/, '' ) ) || 0 ) + n ), new Map() );
			const was = shape( before );
			const now = shape( after );
			for ( const [ k, n ] of was ) {
				removed += /\|(svg|path|circle|line|polyline|polygon|rect|g|use)$/.test( k ) ? 0 : Math.max( 0, n - ( now.get( k ) || 0 ) );
			}
		}
		// A swap: one panel replaces another in the same place and every control that was there is still there (tabs; the new panel may
		// bring controls of its own). Elements the click took out of the page and elements it put in share a parent.
		const swap = sameSlot && added.length > 0 && removed > 0 && controlsKept;
		deltas.length && out.push( { label, deltas, added, removed, ...( swap ? { swap: true } : {} ) } );
		await wait( 150 );
	}
	return { toggles: out, unreached };
}

// Whether every element of the first read (by template and tag, not by text) is still there in the second, drawn marks aside.
const shapeKeeps = ( base, now ) => {
	const shape = ( c ) => Object.entries( c ).reduce( ( m, [ sig, n ] ) => m.set( sig.replace( /\|[^|]*$/, '' ), ( m.get( sig.replace( /\|[^|]*$/, '' ) ) || 0 ) + n ), new Map() );
	const had = shape( now );
	return [ ...shape( base ) ].every( ( [ k, n ] ) => DRAWN.test( `${ k }|` ) || ( had.get( k ) || 0 ) >= n );
};

const grew = ( base, now ) => Object.keys( now ).some( ( s ) => ( now[ s ] || 0 ) > ( base[ s ] || 0 ) );

// The states under `root` that show more than the opening state. page: the draft open in its opening state; records: the
// handoff's surfaces.json records. Returns [ { component, keys, covers?, merged?, source } ]; the page is back in its opening
// state.
export async function discoverReveals( page, { root, records = [], entry = null, widthKeys = {}, log = () => {}, reach = false, ready = null, unreached = [], unread = [] } ) {
	await page.evaluate( watchWork );
	const base = await page.evaluate( countSigs, root );
	// After each state change the page settles and `ready` (when the caller gives one) runs: a root the draft draws again when its
	// state changes (a modal that closes and opens) is marked again by the caller's own settle.
	const settleSmall = async () => {
		await settleWork( page, 400, 2500 );
		ready && await ready();
	};
	const states = [];
	const probe = await page.evaluate( probeToggles, { rootSelector: root, max: MAX_PROBES } );
	if ( probe.error ) {
		throw new Error( probe.error );
	}
	await settleSmall();
	unreached.push( ...probe.unreached );
	const toggles = probe.toggles;
	const baseControls = await page.evaluate( controlsOf, root );
	await snapshotDraftState( page, SLOT );
	// A state is a swap when it shows what the opening state does not, hides some of what the opening state shows and keeps every
	// control the opening state has (a tab: another panel in the same place, which may bring controls of its own). lib/reveal-merge.mjs::mergeRevealRecords reads it as one that adds.
	const swapOf = async ( now ) => grew( base, now ) && ! shapeKeeps( base, now ) && ( ( have ) => baseControls.every( ( c ) => have.has( c ) ) )( new Set( await page.evaluate( controlsOf, root ) ) );
	for ( const st of toggleStates( toggles ) ) {
		await setDraftState( page, st );
		await settleSmall();
		const now = await page.evaluate( countSigs, root );
		const swap = await swapOf( now );
		await restoreDraftState( page, SLOT );
		if ( ! st.merged || holdsAll( { opening: base, merged: now, toggles, covers: st.covers } ) ) {
			states.push( { ...st, source: 'toggle', ...( swap ? { swap: true } : {} ) } );
			continue;
		}
		log( `reveal: ${ st.covers.length } toggles are not all shown together; read one at a time` );
		states.push( ...splitMerged( st, toggles ).map( ( s ) => ( { ...s, source: 'toggle' } ) ) );
	}
	const mounted = await page.evaluate( mountedComponents );
	const tried = new Set( states.map( ( s ) => JSON.stringify( [ s.component, s.keys ] ) ) );
	const statesOf = ( dc ) => ( records || [] ).filter( ( r ) => r.dc === dc ).flatMap( ( r ) => r.states || [] );
	let pageRead = false;
	for ( const { name, keys } of mounted ) {
		const dc = recordName( name, entry );
		const { ways } = stateWays( openStates( statesOf( dc ) ), { own: new Set(), live: { keys, widthKeys: widthKeys[ dc ] ?? [] } } );
		for ( const way of ways ) {
			const usable = 'state' === way.via && ! way.bounds.length && ! Object.keys( way.keys ).some( ( k ) => WIDTH_KEY.test( k ) || ROUTE_KEY === k );
			const id = JSON.stringify( [ name, way.keys ] );
			pageRead ||= usable && dc === entry;
			if ( ! usable || tried.has( id ) ) {
				continue;
			}
			tried.add( id );
			await setDraftState( page, { component: name, keys: way.keys } );
			await settleSmall();
			const now = await page.evaluate( countSigs, root );
			const swap = await swapOf( now );
			await restoreDraftState( page, SLOT );
			grew( base, now ) && states.push( { component: name, keys: way.keys, covers: [], merged: false, source: 'record', label: way.state, ...( swap ? { swap: true } : {} ) } );
		}
		reach && states.push( ...await reachStates( page, { root, name, ways, base, tried, settle: settleSmall, swapOf } ) );
	}
	if ( ! pageRead && statesOf( entry ).length ) {
		unread.push( `none of the ${ statesOf( entry ).length } recorded states of ${ entry } was opened` );
	}
	const nested = await discoverNested( page, { root, parents: states, seen: tried, settle: settleSmall, log, unreached } );
	states.push( ...nested );
	await settleSmall();
	return states;
}

// The states a record's setState calls reach (`reach`: a record whose state key is a path into one object, `lens.step`, which no state key
// names, but whose how_to_reach calls setState). Each way's calls run on the mounted component through its own logic.setState
// (lib/intake-state.mjs::reachDraftState), and the keys the calls changed are the state: a plain { key: value } setState takes, as a
// click's change is, so every reader of a reveal state sets it the same way. A way is kept only when it shows an element (a
// signature) the opening state does not. A way with a width bound, a store call (a global the draft's page keeps), or one that
// changes a width or route key is never run: the viewport and the address are not the draft's content. The page is back in its
// opening state. ways: stateWays' ways of the component; base: the opening state's signatures; tried: the ids of states found.
async function reachStates( page, { root, name, ways, base, tried, settle, swapOf } ) {
	const found = [];
	for ( const way of ways ) {
		if ( 'reach' !== way.via || way.bounds.length || ! way.calls.length || way.calls.some( ( c ) => c.store ) ) {
			continue;
		}
		await reachDraftState( page, { component: name, calls: way.calls } );
		const [ keys ] = await draftStateChanges( page, { component: name, slot: SLOT } );
		await settle();
		const now = await page.evaluate( countSigs, root );
		const swap = keys ? await swapOf( now ) : false;
		await restoreDraftState( page, SLOT );
		if ( ! keys || Object.keys( keys ).some( ( k ) => WIDTH_KEY.test( k ) || ROUTE_KEY === k ) ) {
			continue;
		}
		const id = JSON.stringify( [ name, keys ] );
		if ( tried.has( id ) ) {
			continue;
		}
		tried.add( id );
		grew( base, now ) && found.push( { component: name, keys, covers: [], merged: false, source: 'reach', label: way.state, ...( swap ? { swap: true } : {} ) } );
	}
	return found;
}

// The states inside the given states: each parent is put on, the controls under the root are clicked, and a click that shows new
// elements and hides none (relative to the parent) gives the state `{ parent keys, the click's keys }`. A click that sets a key
// the parent sets, or one of another component, is not a refinement of the parent and is left out. The page is back in its
// opening state. seen: the ids ([ component, keys ] as JSON) of states already found, which a nested state must not repeat. A
// nested state is kept only when it shows an element (a signature, countSigs) that neither the opening state nor any parent shows,
// so a combination of states that only repeats what they show on their own is not a state, and only when no kept nested state adds
// the same elements. Checkboxes and radios are clicked as well as buttons.
export async function discoverNested( page, { root, parents, seen, settle, log = () => {}, unreached = [] } ) {
	const found = [];
	if ( ! parents.length ) {
		return found;
	}
	await snapshotDraftState( page, SLOT );
	const known = await page.evaluate( countSigs, root );
	// What each kept nested state adds over its parent: a state that adds the same as one kept already (the six business-type tiles
	// each show the same selected mark) is the same state.
	const adds = new Set();
	for ( const parent of parents ) {
		if ( await setDraftState( page, parent ) ) {
			await settle();
			const counts = await page.evaluate( countSigs, root );
			Object.entries( counts ).forEach( ( [ sig, n ] ) => ( known[ sig ] = Math.max( known[ sig ] || 0, n ) ) );
		}
		await restoreDraftState( page, SLOT );
	}
	// The controls read so far, by shape: a control is the same one whatever its words say in another state.
	const controls = new Set( Object.keys( known ).filter( ( sig ) => CONTROL.test( sig ) ).map( shapeOf ) );
	const stepsBack = await page.evaluate( overPage, root );
	for ( const parent of parents ) {
		if ( found.length >= MAX_NESTED ) {
			log( `reveal: nested states stop at ${ MAX_NESTED }` );
			break;
		}
		if ( ! await setDraftState( page, parent ) ) {
			continue;
		}
		await settle();
		const base = await page.evaluate( countSigs, root );
		const probe = await page.evaluate( probeToggles, { rootSelector: root, max: NESTED_PROBES, choices: true } );
		await settle();
		unreached.push( ...( probe.unreached || [] ) );
		const toggles = probe.toggles || [];
		for ( const st of toggleStates( toggles ) ) {
			const own = Object.keys( st.keys );
			if ( st.component !== parent.component || own.some( ( k ) => k in parent.keys ) ) {
				continue;
			}
			const keys = { ...parent.keys, ...st.keys };
			const id = JSON.stringify( [ parent.component, keys ] );
			if ( seen.has( id ) || found.length >= MAX_NESTED ) {
				continue;
			}
			await setDraftState( page, { component: parent.component, keys } );
			await settle();
			const now = await page.evaluate( countSigs, root );
			// Kept only when it still shows everything the parent showed and an element no known state shows.
			const keeps = shapeKeeps( base, now );
			seen.add( id );
			const addedKey = JSON.stringify( Object.keys( now ).filter( ( sig ) => ( now[ sig ] || 0 ) > ( base[ sig ] || 0 ) ).sort() );
			const fresh = keeps && grew( known, now ) && ! adds.has( addedKey );
			fresh && adds.add( addedKey );
			fresh && Object.keys( now ).filter( ( sig ) => CONTROL.test( sig ) ).forEach( ( sig ) => controls.add( shapeOf( sig ) ) );
			fresh && found.push( { component: parent.component, keys, covers: [], merged: false, source: 'nested', of: revealId( parent ), label: `${ JSON.stringify( parent.keys ) } then ${ JSON.stringify( st.keys ) }` } );
			await restoreDraftState( page, SLOT );
			await setDraftState( page, parent );
			await settle();
		}
		// A control no state has shown: a click that changes what the parent state set, takes content out and puts up a control
		// not read so far (a button the draft shows only once a choice is made, met again by stepping back to that choice) is a
		// state too, so the control is read. It replaces what the parent shows, so it is read as a state of its own and not as
		// one that adds to the parent (`of`).
		for ( const t of stepsBack ? toggles : [] ) {
			const unread = ( t.added || [] ).filter( ( sig ) => CONTROL.test( sig ) && ! controls.has( shapeOf( sig ) ) );
			const goesBack = t.deltas.some( ( d ) => d.key in parent.keys ) && t.deltas.every( ( d ) => d.component === parent.component );
			if ( ! t.removed || t.swap || ! unread.length || ! goesBack || found.length >= MAX_NESTED ) {
				continue;
			}
			const keys = { ...parent.keys, ...Object.fromEntries( t.deltas.map( ( d ) => [ d.key, d.after ] ) ) };
			const id = JSON.stringify( [ parent.component, keys ] );
			if ( seen.has( id ) || ! await setDraftState( page, { component: parent.component, keys } ) ) {
				continue;
			}
			await settle();
			const now = await page.evaluate( countSigs, root );
			const shown = Object.keys( now ).filter( ( sig ) => CONTROL.test( sig ) && ! controls.has( shapeOf( sig ) ) );
			seen.add( id );
			if ( shown.length ) {
				shown.forEach( ( sig ) => controls.add( shapeOf( sig ) ) );
				found.push( { component: parent.component, keys, covers: [], merged: false, source: 'control', label: `${ JSON.stringify( parent.keys ) } then ${ t.label }` } );
			}
			await restoreDraftState( page, SLOT );
		}
		await restoreDraftState( page, SLOT );
	}
	return found;
}

// The records each state shows, merged into the opening records. page: in its opening state; states: from discoverReveals;
// read: async () => the records of the root as the page shows it now; base: the opening state's records. Every state is put on,
// read and put back. Returns the merged records.
export async function readReveals( { page, states, read, base, log = () => {}, ready = null } ) {
	if ( ! states.length ) {
		return base;
	}
	const reads = [];
	await page.evaluate( watchWork );
	await snapshotDraftState( page, SLOT );
	for ( const st of states ) {
		if ( ! await setDraftState( page, st ) ) {
			log( `reveal ${ JSON.stringify( st.keys ) }: ${ st.component } is not mounted` );
			continue;
		}
		await settleWork( page, 500, 3000 );
		ready && await ready();
		reads.push( { reveal: { component: st.component, keys: st.keys }, records: await read(), ...( st.of ? { of: st.of } : {} ), ...( st.swap ? { swap: true } : {} ) } );
		await restoreDraftState( page, SLOT );
		await settleWork( page, 300, 2000 );
		ready && await ready();
	}
	return mergeRevealRecords( base, reads );
}
