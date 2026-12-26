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
//
// A draft that marks its picked or current copy by its own logic, not ARIA, is read the same way (Bean's IN-183, IN-118, IN-206):
// the nav item whose route is current (an `item.current` sc-if revealing its underline: `currentCopies`, from lib/fill-current-item.mjs
// ::currentItemGroups), and the chip the code picked (a bound style value that makes one clickable copy unlike every other:
// `oddCopies`). Both put the copy in the state `current`, so the resting read is a copy that is in no state and the current look is
// read at the state's own setting, as an ARIA-marked copy is.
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

// The keys of the copies the draft shows as current by its own logic: for each current-item group (lib/fill-current-item.mjs::
// currentItemGroups: an sc-if on a current-like path inside a loop, revealing an element in the copies where it holds), the copy of
// the item that holds the revealed element. groups: the groups; templateOf( element ): the element's template key in the fact
// record's key space (lib/skeleton-record.mjs::recordView's entry( element ).template.key), or null.
export function currentCopies( { m, groups, templateOf } ) {
	const keys = new Set();
	for ( const g of groups || [] ) {
		if ( ! g.markKey ) {
			continue;
		}
		for ( const mark of m.els.filter( ( x ) => templateOf( x ) === g.markKey ) ) {
			for ( let x = m.byKey[ mark.parentKey ]; x; x = x.parentKey ? m.byKey[ x.parentKey ] : null ) {
				if ( templateOf( x ) === g.itemKey ) {
					keys.add( x.key );
					break;
				}
			}
		}
	}
	return keys;
}

// The rendered style declarations of an element, in order, as one string ('' when it has none).
const styleText = ( e ) => String( e?.attrs?.style ?? '' ).replace( /\s+/g, ' ' ).trim();
// Whether the element's own template binds a value into its style (`style="background:{{ p.bg }}"`): its copies can differ by their data.
const bindsStyle = ( e ) => /\sstyle="[^"]*\{\{/.test( String( e?.snippet ?? '' ) );
// Whether the element is something a visitor presses (a button, a link, a label, a summary, or any element with a click handler).
const pressable = ( e ) => [ 'button', 'a', 'label', 'summary' ].includes( e?.tag ) || /sc-camel-on-click|onClick/.test( String( e?.snippet ?? '' ) );

// The keys of the copies one loop's code picked by a bound style value: pressable copies of one element whose
// templates bind their style, split into exactly two looks by what they render, one copy alone against two or more others (the chip the code
// chose among the others; a nav item's current colour). Two copies, or a spread of looks, tell no copy from another.
export function oddCopies( m ) {
	const loops = new Map();
	for ( const e of m.els ) {
		const k = `${ copylessKey( e.key ) }|${ e.parentKey }`;
		loops.has( k ) ? loops.get( k ).push( e ) : loops.set( k, [ e ] );
	}
	const keys = new Set();
	for ( const copies of loops.values() ) {
		if ( ! copies.every( bindsStyle ) || ! copies.every( pressable ) ) {
			continue;
		}
		const looks = new Map();
		for ( const c of copies ) {
			looks.set( styleText( c ), [ ...( looks.get( styleText( c ) ) || [] ), c ] );
		}
		const alone = [ ...looks.values() ].filter( ( l ) => 1 === l.length );
		if ( 2 === looks.size && 1 === alone.length ) {
			keys.add( alone[ 0 ][ 0 ].key );
		}
	}
	return keys;
}

// Where every copy of the part is already read at its own slot (a row of two tabs: both slots hold a read), the slot a state
// setting was measured at (its `slot`, the copy the block draws in the state) takes the state read, so long as another slot of
// the same setting still reads the loop at rest. Null where no slot can be spared.
function sharedStateSlot( { node, m, settings, loop } ) {
	const readsLoop = ( p ) => {
		const tpl = node.draftSlots[ p ]?.tpl;
		return !! ( tpl && m.byKey[ tpl ] && copylessKey( m.byKey[ tpl ].key ) === loop && ! node.draftSlotStates?.[ p ] );
	};
	return settings.find( ( s ) => readsLoop( s.slot ) && ( s.slots || [] ).some( ( q ) => q !== s.slot && readsLoop( q ) ) )?.slot ?? null;
}

// Rewrites node.draftSlots and node.draftSlotStates in place for every node of `nodes` ([ { key, node } ], key: the node's
// draft element). m: the inventory model;
// finder: element -> draft finder; settings: block -> its record settings ({ attr: { slot, slots, state } }); matchers:
// ariaStates( vocabulary rows ); currentKeys: the keys of the copies the draft's logic marks current (currentCopies), none by default.
// A copy that is the odd one of its loop by a bound style value (oddCopies) is in the state `current` too, when the vocabulary
// names that state. Returns { changed: [ { key, block, slot, rest, state, at, copy } ], notes: [ { key, note } ] }.
export function stateCopySlots( { nodes, m, finder, settings, matchers, currentKeys = new Set() } ) {
	const out = { changed: [], notes: [] };
	if ( ! matchers.length ) {
		return out;
	}
	// A copy marked without ARIA is in the state `current`, which the vocabulary's ARIA tokens name.
	const named = matchers.some( ( x ) => 'current' === x.state );
	const marked = named ? new Set( [ ...currentKeys, ...oddCopies( m ) ] ) : new Set();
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
			if ( node.draftSlotStates?.[ slot ] ) {
				continue;
			}
			const e = f?.tpl ? m.byKey[ f.tpl ] : null;
			const copies = e ? copiesOf.get( copylessKey( e.key ) ) || [] : [];
			if ( copies.length < 2 ) {
				continue;
			}
			// A part inside the control (its label) is in the state its copy of the control is in.
			const stateFor = ( c ) => {
				for ( let x = c; x; x = x.parentKey ? m.byKey[ x.parentKey ] : null ) {
					const s = stateOf( x, matchers ) ?? ( marked.has( x.key ) ? 'current' : null );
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
			// The same part measured in the state at another slot: the first such slot that no read of the node takes yet. A pseudo
			// layer is no such slot: Fill reads none from a draft element of its own.
			const settingsInState = Object.values( recorded ).filter( ( s ) => s?.state === state && ( s.slots || [ s.slot ] ).includes( slot ) );
			const at = settingsInState.flatMap( ( s ) => s.slots || [ s.slot ] ).find( ( p ) => 'string' === typeof p && p !== slot && ! p.includes( '::' ) && ! Object.hasOwn( node.draftSlots, p ) )
				?? sharedStateSlot( { node, m, settings: settingsInState, loop: copylessKey( e.key ) } );
			// A slot of the setting an earlier read of this node already holds in the state covers this part's current look.
			if ( ! at && settingsInState.some( ( st ) => ( st.slots || [ st.slot ] ).some( ( p ) => node.draftSlotStates?.[ p ] === state ) ) ) {
				continue;
			}
			if ( ! at ) {
				out.notes.push( { key, note: `${ node.name }: ${ inState[ 0 ].key } is drawn ${ state } and the record measures no ${ state } setting at another slot of the part ${ slot }, so its ${ state } look is not read` } );
				out.changed.push( { key, block: node.name, slot, rest: rest.key, state, at: null, copy: inState[ 0 ].key } );
				continue;
			}
			delete node.draftSlots[ at ];
			node.draftSlots[ at ] = finder( inState[ 0 ] );
			node.draftSlotStates = { ...node.draftSlotStates, [ at ]: state };
			out.changed.push( { key, block: node.name, slot, rest: rest.key, state, at, copy: inState[ 0 ].key } );
		}
	}
	return out;
}
