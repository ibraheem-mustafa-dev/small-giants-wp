// A part the draft draws only in a state of its own surface (Spec 48 FR-48-81): an account icon wears a dot while the visitor is
// signed in (`<sc-if value="{{ signedIn }}">` inside the account button), so the draft page Fill reads at rest has no such element and
// the block's show setting (`showSignedInDot`) and its look (`signedInDot*`) were never written. The handoff names each state of the
// surface's record with the way into it: keys to set, or a `setState` call (`L.setState({user: {...}})`) that sets them. This reader
// enters each such state on top of the resting page (lib/state-openers.mjs::stateWays, the ways the walker uses), lists the stamped
// elements that exist only there, and pairs each one that sits inside a node's own draft element with the one part of the node's block
// the record names as printed only under a boolean setting (`conditionalParts`, matched by tag; two parts of the tag, or two elements
// of it, are ambiguous and pair nothing). The pair becomes a target of the node read in that state (`reveal`, lib/fill-read.mjs::
// readRevealed), so the part's look is written like any part's, and the setting that prints the part is written on.
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { CLOSED, stateWays } from './state-openers.mjs';
import { setDraftState, reachDraftState, snapshotDraftState, restoreDraftState } from './intake-state.mjs';
import { ROOT_HOST } from './state-route.mjs';
import { LOOSE } from './slot-key.mjs';
import { pageInputs } from './fill-read-cache.mjs';

const SLOT = 'appearing-read';

// The ways into the non-default states of a surface's handoff record that hold at every width: [{ state, via ('state' | 'reach'), keys |
// calls, keep (the width keys a call leaves as they are), component }]. A state with width bounds is a layout of the page, not a state of
// what the visitor does; a state named closed or default is the page at rest. record: surfaces.json's record of the surface.
export function appearingWays( { record, facts = null, widthKeys = null, rootComponent = null } ) {
	if ( ! record ) {
		return [];
	}
	const own = widthKeys?.get( record.dc ) ?? new Set();
	const { ways } = stateWays( ( record.states || [] ).filter( ( s ) => ! CLOSED.test( s.name || '' ) ), { own, live: facts?.state?.[ record.dc ] ?? null } );
	const component = record.dc === rootComponent ? ROOT_HOST : record.dc;
	const seen = new Set();
	return ways.filter( ( w ) => ! w.bounds.length && ! seen.has( w.state ) && seen.add( w.state ) ).map( ( w ) => ( {
		state: w.state, via: w.via, component, keep: [], ...( 'reach' === w.via ? { calls: w.calls } : { keys: w.keys } ),
	} ) );
}

// In-page: every stamped element of the page as { key, tag, parent (the key of the nearest stamped element above, or null) }.
export function stampedElements( [ paintSrc ] ) {
	// eslint-disable-next-line no-new-func
	const { tplKeyOf } = new Function( `${ paintSrc }; return { tplKeyOf };` )();
	const hosted = ( el ) => !! el.closest( '.sc-host' );
	return [ ...document.querySelectorAll( '[data-dc-tpl]' ) ].filter( hosted ).map( ( el ) => {
		const up = el.parentElement?.closest( '[data-dc-tpl]' );
		return { key: tplKeyOf( el ), tag: el.tagName.toLowerCase(), parent: up && hosted( up ) ? tplKeyOf( up ) : null };
	} );
}

// The elements each way adds to the page at rest: [{ way (the way without its calls), key, tag, parent, inside (the keys of the elements
// above it) }], the outermost new element of each state only (the dot's own children are the dot's). The state is put back after each
// way. A way that cannot be entered is a gap: { ids: [], reason }.
export async function readAppearing( { page, ways, log = () => {} } ) {
	const out = { found: [], gaps: [] };
	if ( ! ways.length ) {
		return out;
	}
	const rest = await page.evaluate( stampedElements, [ PAINT_SRC ] );
	const known = new Set( rest.map( ( e ) => e.key ) );
	for ( const way of ways ) {
		await snapshotDraftState( page, SLOT );
		try {
			const reached = 'reach' === way.via
				? await reachDraftState( page, { component: way.component, calls: way.calls, keep: way.keep } ).catch( () => 0 )
				: await setDraftState( page, { component: way.component, keys: way.keys } ).catch( () => 0 );
			if ( ! reached ) {
				out.gaps.push( { state: way.state, reason: `the state "${ way.state }" cannot be entered: ${ way.component } is not mounted or its setState refused the state` } );
				continue;
			}
			await settleAnimations( page, { floor: 300, cap: 3000 } );
			const now = await page.evaluate( stampedElements, [ PAINT_SRC ] );
			const added = new Map( now.filter( ( e ) => ! known.has( e.key ) ).map( ( e ) => [ e.key, e ] ) );
			const above = ( e ) => {
				const chain = [];
				for ( let p = e.parent; p; p = now.find( ( x ) => x.key === p )?.parent ) {
					chain.push( p );
				}
				return chain;
			};
			for ( const e of added.values() ) {
				added.has( e.parent ) || out.found.push( { way, key: e.key, tag: e.tag, parent: e.parent, inside: above( e ) } );
			}
		} finally {
			await restoreDraftState( page, SLOT );
			await settleAnimations( page, { floor: 60, cap: 3000 } );
		}
	}
	found( out, log );
	return out;
}

const found = ( out, log ) => out.found.length && log( `appearing parts: ${ out.found.map( ( f ) => `${ f.key } <${ f.tag }> in "${ f.way.state }"` ).join( '; ' ) }` );

// The parts of a block's record that print only under a boolean setting that is off by default: { path: { tag, setting } }.
export function switchedParts( { cal, schema } ) {
	return Object.fromEntries( Object.entries( cal?.conditionalParts || {} ).filter( ( [ , c ] ) => {
		const def = schema?.[ c?.setting ];
		return c?.tag && [].concat( def?.type || [] ).includes( 'boolean' ) && ! def.default;
	} ).map( ( [ path, c ] ) => [ path, { tag: c.tag, setting: c.setting } ] ) );
}

// The pairs: [{ index (the node), slot (the part's path), finder ({ tpl }), reveal ({ component, keys | calls, keep }), setting }] and the
// ambiguous cases: [{ index, key, reason }]. A found element is paired when it lies inside the node's own draft element (its
// `draftRef` key), the node holds no draft element for that part yet, and exactly one switched part of the block has its tag; two
// elements of one tag inside one node pair nothing.
export function pairAppearing( { nodes, found, calFor, schemaOf } ) {
	const pairs = [];
	const ambiguous = [];
	for ( const rec of nodes ) {
		const key = rec.node.draftRef?.tpl;
		if ( ! key ) {
			continue;
		}
		const parts = switchedParts( { cal: calFor( rec.name, rec ), schema: schemaOf( rec.name ) } );
		const free = Object.entries( parts ).filter( ( [ path ] ) => ! Object.keys( rec.node.draftSlots || {} ).some( ( s ) => LOOSE( s ) === LOOSE( path ) ) );
		const mine = found.filter( ( f ) => f.inside.includes( key ) || f.parent === key );
		for ( const f of mine ) {
			const same = mine.filter( ( g ) => g.tag === f.tag );
			const fits = free.filter( ( [ , p ] ) => p.tag === f.tag );
			if ( 1 === same.length && 1 === fits.length ) {
				pairs.push( { index: rec.index, slot: fits[ 0 ][ 0 ], finder: { tpl: f.key }, reveal: revealOf( f.way ), setting: fits[ 0 ][ 1 ].setting, state: f.way.state } );
			} else if ( fits.length ) {
				ambiguous.push( { index: rec.index, key: f.key, reason: `<${ f.tag }> ${ f.key } appears in "${ f.way.state }" inside ${ rec.name } #${ rec.index }, and ${ same.length > 1 ? `${ same.length } such elements appear` : `${ fits.length } parts print as <${ f.tag }> (${ fits.map( ( [ p ] ) => p ).join( ', ' ) })` }: no part is paired` } );
			}
		}
	}
	return { pairs, ambiguous };
}

// The state a read puts the draft in to show a paired element, in readRevealed's shape.
const revealOf = ( way ) => ( { component: way.component, ...( 'reach' === way.via ? { calls: way.calls, keep: way.keep } : { keys: way.keys } ) } );

// Gives each pair's part to its node as a target read in the state that shows it (the same fields lib/fill-skeleton.mjs::skeletonNodes
// gives a draftSlots part with a draftSlotReveals entry); `draftSlots` and `draftSlotReveals` of the skeleton node name it too, so the
// block's record offers the part's settings (lib/setting-record.mjs::withNamedParts).
export function addAppearing( nodes, pairs ) {
	for ( const p of pairs ) {
		const rec = nodes[ p.index ];
		rec.node.draftSlots = { ...( rec.node.draftSlots || {} ), [ p.slot ]: p.finder };
		rec.node.draftSlotReveals = { ...( rec.node.draftSlotReveals || {} ), [ p.slot ]: p.reveal };
		rec.targets.push( { id: `${ p.index }:${ p.slot }`, index: p.index, slot: p.slot, finder: p.finder, scoped: true, state: null, reveal: p.reveal } );
	}
}

// The whole step for Fill: the parts the draft draws only in a state of the surface's record, given to their nodes as targets read in that
// state. Nothing is opened when the surface opens by state itself (a drawer) or no node holds a part that prints only under a boolean
// setting. Returns { pairs, notes } (the notes name what was found and what stayed ambiguous or unreachable).
export async function discoverAppearing( { nodes, calFor, schemaOf, record, facts = null, widthKeys = null, rootComponent = null, opener = null, read, cache = null, log = () => {} } ) {
	const out = { pairs: [], notes: [] };
	const wanted = nodes.filter( ( rec ) => rec.node.draftRef?.tpl && Object.keys( switchedParts( { cal: calFor( rec.name, rec ), schema: schemaOf( rec.name ) } ) ).length );
	const ways = opener ? [] : appearingWays( { record, facts, widthKeys, rootComponent } );
	if ( ! wanted.length || ! ways.length ) {
		return out;
	}
	const { withDraftPage } = await import( './fill-read.mjs' );
	const readIt = () => withDraftPage( read, ( page ) => readAppearing( { page, ways, log } ) );
	// The saved read (lib/fill-read-cache.mjs) holds what the draft shows in each state; the pairing below is judged afresh.
	const seen = cache ? await cache.run( 'appearing parts', { inputs: { ...pageInputs( read ), ways }, read: readIt } ) : await readIt();
	const paired = pairAppearing( { nodes: wanted, found: seen.found, calFor, schemaOf } );
	addAppearing( nodes, paired.pairs );
	out.pairs = paired.pairs;
	out.notes = [
		...paired.pairs.map( ( p ) => `appearing part: ${ p.finder.tpl } appears in "${ p.state }" inside ${ nodes[ p.index ].name } #${ p.index } and is read there as its ${ p.slot } (${ p.setting })` ),
		...paired.ambiguous.map( ( a ) => `appearing part: ${ a.reason }` ),
		...seen.gaps.map( ( g ) => `appearing part: ${ g.reason }` ),
	];
	return out;
}

// The settings a drawn part switches on: a part that prints only under a boolean setting off by default (switchedParts) is drawn by the
// draft, so its setting is written on. evidence: { path: true | false } for each part the node names (lib/fill-resolve.mjs::fillContent's
// `drawn`); attributes: what the node already holds (a skeleton's value is kept, a contradiction with the draft is a note).
// Returns { writes: [{ attr, value, merge }], unmapped: [], notes } in lib/fill-presence.mjs's shape.
export function partPresenceDecisions( { calibration, schema, attributes = {}, evidence = {} } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const drawn = Object.entries( evidence ).filter( ( [ , v ] ) => true === v ).map( ( [ p ] ) => LOOSE( p ) );
	for ( const [ path, part ] of Object.entries( switchedParts( { cal: calibration, schema } ) ) ) {
		if ( ! drawn.includes( LOOSE( path ) ) ) {
			continue;
		}
		if ( undefined === attributes[ part.setting ] ) {
			out.writes.push( { attr: part.setting, value: true, merge: 'replace' } );
		} else if ( true !== attributes[ part.setting ] ) {
			out.notes.push( `${ part.setting } is ${ JSON.stringify( attributes[ part.setting ] ) } in the skeleton; the draft draws ${ path }, which needs ${ part.setting }=true` );
		}
	}
	return out;
}
