// The open look of a repeated item inside a surface that is already open (Spec 48 FR-48-81): a drawer's accordion row, opened,
// shows a ring, a filled circle and a gold label that the closed rows do not. The draft binds those looks to the row's own
// state (`accRing: accOpen ? gold : white`), so no CSS pseudo-class names them and the surface's opener (lib/fill-open.mjs)
// opens the drawer with every row closed. The handoff names each such item as a record whose `parent` is the surface and whose
// kind opens (an accordion: `expanded` with `acc: 2`), so this reader opens each of those states on top of the open surface and
// compares every copy of every repeated template the page reads, before and after: the copy whose look changed is the row that
// opened, and what it declares differently is the `open` look of every target drawn from that template, in
// lib/fill-state-read.mjs::readStates' shape, which lib/fill-state.mjs::fillStates writes into the setting that holds `open`.
import { declaredValues, settleAnimations } from '../../parity/lib/devtools.mjs';
import { setDraftState, snapshotDraftState, restoreDraftState } from './intake-state.mjs';
import { renderedOf } from './fill-state-apply.mjs';
import { declaredDiff } from './fill-state-read.mjs';
import { stateWays } from './state-openers.mjs';
import { OPENABLE } from './manifest-build.mjs';
import { ROOT_HOST } from './state-route.mjs';

const SLOT = 'inner-open-read';
const MAX_COPIES = 80;

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The states of the surface's child records that open one of its items, as [{ id, name, kind, component, keys }]: a record
// (`records`: the handoff's surfaces.json) whose `parent` is the surface's record, of an open-able kind, and each of its states
// that sets keys the opener's own keys do not already hold (the closed state of an accordion holds the keys the drawer opens
// with). opener: lib/fill-open.mjs::stateOpener's result; facts, widthKeys, rootComponent as it takes them.
export function innerOpens( { opener, records, facts = null, widthKeys = null, rootComponent = null } ) {
	if ( ! opener?.id || ! opener.state ) {
		return [];
	}
	const resting = opener.ways?.[ 0 ]?.keys ?? opener.keys ?? {};
	const out = [];
	for ( const rec of ( records || [] ).filter( ( r ) => r.parent === opener.id && OPENABLE.includes( r.kind ) ) ) {
		const own = widthKeys?.get( rec.dc ) ?? new Set();
		const { ways } = stateWays( rec.states, { own, live: facts?.state?.[ rec.dc ] ?? null } );
		for ( const w of ways.filter( ( x ) => 'state' === x.via && ! x.bounds.length ) ) {
			const set = Object.fromEntries( Object.entries( w.keys ).filter( ( [ k, v ] ) => ! ( k in resting ) || ! same( resting[ k ], v ) ) );
			if ( Object.keys( set ).length ) {
				out.push( { id: rec.id, name: w.state, kind: rec.kind, component: rec.dc === rootComponent ? ROOT_HOST : rec.dc, keys: set } );
				break;
			}
		}
	}
	return out;
}

// In-page: for each template key (`<chain>/<n>`, a finder's `tpl` without its `#<copy>`) every copy the page renders as
// { [base]: [ style signature of the copy, or null when it is not drawn (no box, or hidden) ] }.
export function copySignatures( [ bases, resolveSrc, max ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const out = {};
	for ( const [ base, within ] of bases ) {
		out[ base ] = [];
		for ( let k = 0; k < max; k++ ) {
			const el = resolve( { tpl: `${ base }#${ k }`, ...( within ? { within } : {} ) } );
			if ( ! el ) {
				break;
			}
			const r = el.getBoundingClientRect();
			const cs = getComputedStyle( el );
			out[ base ].push( r.width > 0 && r.height > 0 && 'visible' === cs.visibility ? [ ...cs ].map( ( p ) => `${ p }:${ cs.getPropertyValue( p ) }` ).join( ';' ) : null );
		}
	}
	return out;
}

const split = ( tpl ) => {
	const m = /^(.+)#(\d+)$/.exec( tpl );
	return m ? { base: m[ 1 ], k: Number( m[ 2 ] ) } : null;
};

// Reads the open looks at the page's current width, the surface open: { looks: { [jobId]: [look] }, gaps: [{ ids, reason }] }.
// jobs: lib/fill-read.mjs::jobsFor; inner: innerOpens' result. Only a job whose finder is a copy of a repeated template can have
// a row that opens; a template that changes on every copy (or on its only one) is the surface's own change, not a row's.
export async function readInnerOpen( { page, cdp, jobs, inner, resolveSrc, log = () => {} } ) {
	const out = { looks: {}, gaps: [] };
	const byBase = new Map();
	for ( const job of jobs.filter( ( j ) => ! j.reveal && j.finder?.tpl ) ) {
		const s = split( job.finder.tpl );
		s && ( byBase.get( s.base ) ?? byBase.set( s.base, { within: job.finder.within ?? null, jobs: [] } ).get( s.base ) ).jobs.push( job );
	}
	if ( ! inner.length || ! byBase.size ) {
		return out;
	}
	const bases = [ ...byBase ].map( ( [ base, v ] ) => [ base, v.within ] );
	const finderOf = ( base, k ) => ( { tpl: `${ base }#${ k }`, ...( byBase.get( base ).within ? { within: byBase.get( base ).within } : {} ) } );
	const settled = new Map();
	for ( const way of inner ) {
		await snapshotDraftState( page, SLOT );
		try {
			const before = await page.evaluate( copySignatures, [ bases, resolveSrc, MAX_COPIES ] );
			const reached = await setDraftState( page, { component: way.component, keys: way.keys } ).catch( () => 0 );
			if ( ! reached ) {
				out.gaps.push( { ids: [ way.id ], reason: `the keys ${ Object.keys( way.keys ).join( ', ' ) } of ${ way.id } cannot be set: ${ way.component } is not mounted or its setState refused them` } );
				continue;
			}
			await settleAnimations( page, { floor: 400, cap: 3000 } );
			const after = await page.evaluate( copySignatures, [ bases, resolveSrc, MAX_COPIES ] );
			const opened = [];
			for ( const [ base ] of byBase ) {
				const n = before[ base ].length;
				const changed = before[ base ].map( ( sig, k ) => ( sig && after[ base ][ k ] && sig !== after[ base ][ k ] ? k : -1 ) ).filter( ( k ) => k >= 0 );
				if ( changed.length && changed.length * 2 <= n ) {
					opened.push( ...changed.map( ( k ) => [ base, k ] ) );
				}
			}
			const inState = new Map();
			for ( const [ base, k ] of opened ) {
				const declared = await declaredValues( cdp, finderOf( base, k ), resolveSrc, null, { tokens: true } ).catch( () => null );
				declared && inState.set( `${ base }#${ k }`, { declared, rendered: null } );
			}
			for ( const [ key, v ] of inState ) {
				v.rendered = await page.evaluate( renderedOf, [ finderOf( ...Object.values( split( key ) ) ), resolveSrc, Object.keys( v.declared ) ] ).catch( () => null );
			}
			await restoreDraftState( page, SLOT );
			await settleAnimations( page, { floor: 200, cap: 3000 } );
			for ( const [ key, v ] of inState ) {
				const { base, k } = split( key );
				const rest = await declaredValues( cdp, finderOf( base, k ), resolveSrc, null, { tokens: true } ).catch( () => null );
				const changed = rest ? declaredDiff( rest, v.declared ) : {};
				if ( ! Object.keys( changed ).length ) {
					continue;
				}
				const prior = settled.get( base );
				if ( prior && ! same( prior.declared, changed ) ) {
					out.gaps.push( { ids: byBase.get( base ).jobs.map( ( j ) => j.id ), reason: `open item: ${ way.id } opens a row of ${ base } that shows ${ Object.keys( changed ).join( ', ' ) } differently from the row ${ prior.way } opens, so no one open look is written` } );
					continue;
				}
				if ( ! prior ) {
					settled.set( base, { way: way.id, declared: changed, rendered: Object.fromEntries( Object.keys( changed ).map( ( p ) => [ p, v.rendered?.[ p ] ] ) ) } );
				}
			}
		} finally {
			await restoreDraftState( page, SLOT );
			await settleAnimations( page, { floor: 60, cap: 3000 } );
		}
	}
	for ( const [ base, look ] of settled ) {
		for ( const job of byBase.get( base ).jobs ) {
			( out.looks[ job.id ] ??= [] ).push( {
				states: [ 'open' ], family: 'logic', selector: `an item of the list opened inside the open surface (${ look.way })`, tokens: [], declared: { ...look.declared }, rendered: look.rendered, read: 'entered',
				logic: { id: look.way, ids: [ look.way ], keys: inner.find( ( w ) => w.id === look.way )?.keys ?? {} },
			} );
		}
		log( `open item: ${ base } rows show ${ Object.keys( look.declared ).join( ', ' ) } when ${ look.way } opens` );
	}
	return out;
}
