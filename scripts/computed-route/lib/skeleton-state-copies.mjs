// The copies of one repeated control that the draft shows in a state at rest (Spec 48 FR-48-81): a row of filter pills drawn
// by one loop, the picked one marked by its own ARIA state (`aria-pressed="true"`, `aria-selected`, `aria-checked`,
// `aria-current`) and drawn unlike the others by per-copy values the code binds. The part pairing reads one copy of a loop
// (onePerLoop), the first, so where the first copy is the picked one its picked look was read as the part's resting look and
// the block's state settings were never asked (a picked pill's shadow written as every pill's shadow, the picked colours left
// at the block's defaults).
//
// For each slot of a node read at a copy of a loop whose copies (or the copies of the control they sit in) disagree on a state the states vocabulary names (the framework
// DB `states` rows of kind `aria`: `[aria-pressed="true"]` is the state `current`), the resting slot reads the first copy in no
// state, and the same part is read once more at the first copy in the state: at another slot the block's setting record
// measured that state at for the same part (a setting whose `state` is that state and whose `slots` hold the resting slot),
// marked with the state in `draftSlotStates`, so Fill resolves that read through the state's settings first
// (lib/fill-resolve-element.mjs::fillElement). A block with no such slot keeps only the resting read, with a note. A node
// that already holds state slots (a slider's current dot, an accordion's open unit) is another rule's and is left alone.
// The copies' ARIA states are the inventory's `aria` (lib/skeleton-inventory.mjs); an inventory read before it recorded them
// holds none, and nothing changes.
import { copylessKey } from './fact-key.mjs';
import { restingCopyIndex } from './resting-copy.mjs';

// The vocabulary's ARIA tokens as matchers: [ { attr, value (null: any value but "false"), state } ].
export function ariaStates( rows = [] ) {
	return rows.filter( ( r ) => 'aria' === r.kind ).map( ( r ) => {
		const t = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec( String( r.token ?? '' ) );
		return t ? { attr: t[ 1 ], value: t[ 2 ] ?? null, state: r.state } : null;
	} ).filter( Boolean );
}

// The state an element's recorded ARIA attributes put it in, or null.
export function stateOf( e, matchers ) {
	const aria = e?.aria || {};
	const hit = matchers.find( ( x ) => Object.hasOwn( aria, x.attr ) && ( null === x.value ? 'false' !== String( aria[ x.attr ] ) : String( aria[ x.attr ] ) === x.value ) );
	return hit?.state ?? null;
}

// Rewrites node.draftSlots and node.draftSlotStates in place for every node of `nodes` ([ { key, node } ], key: the node's
// draft element). m: the inventory model;
// finder: element -> draft finder; settings: block -> its record settings ({ attr: { slot, slots, state } }); matchers:
// ariaStates( vocabulary rows ). Returns { changed: [ { key, block, slot, rest, state, at, copy } ], notes: [ { key, note } ] }.
export function stateCopySlots( { nodes, m, finder, settings, matchers } ) {
	const out = { changed: [], notes: [] };
	if ( ! matchers.length ) {
		return out;
	}
	const copiesOf = new Map();
	for ( const e of m.els ) {
		copiesOf.get( copylessKey( e.key ) )?.push( e ) ?? copiesOf.set( copylessKey( e.key ), [ e ] );
	}
	for ( const { key, node } of nodes ) {
		if ( ! node?.draftSlots || ( node.draftSlotStates && Object.keys( node.draftSlotStates ).length ) ) {
			continue;
		}
		const recorded = settings( node.name ) || {};
		for ( const [ slot, f ] of Object.entries( { ...node.draftSlots } ) ) {
			const e = f?.tpl ? m.byKey[ f.tpl ] : null;
			const copies = e ? copiesOf.get( copylessKey( e.key ) ) || [] : [];
			if ( copies.length < 2 ) {
				continue;
			}
			// A part inside the control (its label) is in the state its copy of the control is in.
			const stateFor = ( c ) => {
				for ( let x = c; x; x = x.parentKey ? m.byKey[ x.parentKey ] : null ) {
					const s = stateOf( x, matchers );
					if ( s ) {
						return s;
					}
				}
				return null;
			};
			const states = copies.map( stateFor );
			const inState = copies.filter( ( c, i ) => states[ i ] );
			const rest = copies[ restingCopyIndex( states ) ];
			const words = [ ...new Set( states.filter( Boolean ) ) ];
			if ( ! inState.length || ! rest || 1 !== words.length ) {
				words.length > 1 && out.notes.push( { key, note: `${ node.name }: the copies of ${ copylessKey( e.key ) } are in ${ words.join( ' and ' ) }, so the part is read at rest only` } );
				continue;
			}
			const [ state ] = words;
			node.draftSlots[ slot ] = finder( rest );
			// The same part measured in the state at another slot: the first such slot that no read of the node takes yet.
			const at = Object.values( recorded ).filter( ( s ) => s?.state === state && ( s.slots || [ s.slot ] ).includes( slot ) ).flatMap( ( s ) => s.slots || [ s.slot ] ).find( ( p ) => 'string' === typeof p && p !== slot && ! Object.hasOwn( node.draftSlots, p ) );
			if ( ! at ) {
				out.notes.push( { key, note: `${ node.name }: ${ inState[ 0 ].key } is drawn ${ state } and the record measures no ${ state } setting at another slot of the part ${ slot }, so its ${ state } look is not read` } );
				out.changed.push( { key, block: node.name, slot, rest: rest.key, state, at: null, copy: inState[ 0 ].key } );
				continue;
			}
			node.draftSlots[ at ] = finder( inState[ 0 ] );
			node.draftSlotStates = { ...node.draftSlotStates, [ at ]: state };
			out.changed.push( { key, block: node.name, slot, rest: rest.key, state, at, copy: inState[ 0 ].key } );
		}
	}
	return out;
}
