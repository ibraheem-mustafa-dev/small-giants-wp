// A part that keeps its resting value through its row's state (Spec 48 FR-48-81): the block changes a part's property on a state by
// itself (a drawer row's trailing arrow takes the row's hover colour through inheritance), the draft's part keeps its resting value, and
// no state setting of the part's own holds it (the state setting that reaches it belongs to the row, and already carries the row's look).
// The part's own resting setting holds it: written at the draft's resting value, it paints the part itself, so the row's state colour
// no longer reaches it. A part whose property the resting pass left unwritten because it equals what the part inherits is held this way;
// the hold is read from the setting record (the resting settings painting the part), never from a list of blocks or properties.
import { resolve, LOOSE } from './resolve.mjs';
import { paintedProps } from './css-families.mjs';
import { longhands } from './calibrate-props.mjs';

// Whether the setting paints the element at `slot` itself (one setting paints every instance of a repeated part: its `slots`).
const atSlot = ( s, slot ) => ( s.slots || [ s.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) );

// A slot with its instance numbers folded: the same part of every repeated item (the arrow of each row) reads as one.
const kind = ( slot ) => String( slot ?? '' ).replace( /:nth-of-type\(\d+\)/g, ':nth-of-type(n)' );

// Whether the slot `p` is an instance of the part `slot` or the drawing inside one (an unnamed element below it: the `svg` of a caret),
// which has no value of its own in the draft's part.
const withinPart = ( p, slot ) => {
	const [ a, b ] = [ kind( LOOSE( p ) ), kind( LOOSE( slot ) ) ];
	return a === b || ( '' !== b && a.startsWith( b ) && /^(\s*>\s*|\s+)[a-z][a-z0-9]*(\s*(>\s*)?[a-z][a-z0-9]*)*$/.test( a.slice( b.length ) ) );
};

// The resting settings of the block that paint `prop` on this part and on no other (every slot of the setting is an instance of the part or
// the drawing inside it, so one value for the setting is one value for the part: a setting that also paints the row's root or another part
// would carry that element's value too).
export function ownRestingSettings( cal, slot, prop ) {
	return Object.entries( cal?.settings || {} ).filter( ( [ , s ] ) => ! s.state && atSlot( s, slot ) && ( s.slots || [ s.slot ] ).every( ( p ) => withinPart( p, slot ) ) && longhands( paintedProps( s ).join( ',' ) ).includes( prop ) ).map( ( [ attr ] ) => attr );
}

// Whether a state setting of the part's own element paints `prop` on `state` (so the part has its own state hold, and no resting hold is wanted).
export function ownStateSetting( cal, slot, prop, state ) {
	return Object.values( cal?.settings || {} ).some( ( s ) => state === s.state && atSlot( s, slot ) && longhands( paintedProps( s ).join( ',' ) ).includes( prop ) );
}

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The writes that hold the part at its resting `prop` through its own resting setting, or null where none applies: the part has a state
// setting of its own, no resting setting paints it, or the resolver would write another setting or another value than one already set.
// An empty list means the part is held already (its resting setting carries the draft's value: written by an earlier state of this pass or
// by the resting pass). { node, block, target, prop, state, perWidth (the part's resting value per width), restValue (the resolver's
// `rest`), siblings, cal, db, snapshot, taken }.
export function restHoldWrites( { node, block, target, prop, state, perWidth, restValue, siblings, cal, db, snapshot, taken } ) {
	if ( ! perWidth || ! Object.keys( perWidth ).length || ownStateSetting( cal, target.slot, prop, state ) ) {
		return null;
	}
	const own = ownRestingSettings( cal, target.slot, prop );
	const r = resolve( { block, slot: target.slot, anyIndex: false, tag: null, prop, state: null, perWidth, fontPx: {}, current: {}, variants: node.drawnVariants || [], siblings, initials: {}, ...( restValue ? { rest: restValue } : {} ) }, { db, snapshot, calibration: cal, log: [] } );
	if ( r.gap || ! r.writes?.length || ! r.writes.every( ( w ) => own.includes( w.attr ) ) ) {
		return null;
	}
	const set = ( attr ) => taken.has( attr ) ? taken.get( attr ) : node.attributes?.[ attr ];
	const unset = ( attr ) => [ undefined, null, '' ].includes( set( attr ) );
	return r.writes.every( ( w ) => unset( w.attr ) || same( set( w.attr ), w.value ) ) ? r.writes.filter( ( w ) => unset( w.attr ) ) : null;
}

// The inherited colour a state look passes down (a row's current or hover colour reaching its trailing arrow): calibration names the part
// a state setting paints, not the parts inside it that show its colour, so no default look lists them. A part the draft draws at rest in
// another colour than the painted part's state colour does not follow that colour, so it must not follow it in the clone: its own
// resting setting holds it. Compared with the state colour, not the painted part's resting one: a current row's words are read at rest
// from the other rows, so both read white there. { writes (the node's state writes so far), targets (the node's targets), restOf( target )
// → the resting draft colour per width, stateOf( target, state ) → the draft's colour of the part in that state per width, draftsState( target, state ) → whether the draft declares a colour for it in that state, args (the rest of
// restHoldWrites' argument) }. Returns [ { target, state, perWidth, writes } ].
// Only the marked item of a list shows its `current` look, so a part another draft element draws there and here (the circled
// arrow that is a plain row's trailing icon and a submenu row's expander) is judged once: its twins, the parts drawn by the
// same draft template, are held at their own resting colour as well.
const drawnBy = ( t ) => t.finder?.tpl?.replace( /#\d+$/, '' );

export function inheritedHolds( { writes, targets, restOf, stateOf, draftsState, args } ) {
	const out = [];
	const { cal } = args;
	for ( const w of writes.filter( ( x ) => x.state && 'color' === x.prop && x.attr && cal?.settings?.[ x.attr ] ) ) {
		const home = ( cal.settings[ w.attr ].slots || [ cal.settings[ w.attr ].slot ] ).filter( ( p ) => 'string' === typeof p && '' !== p ).map( LOOSE );
		// The draft templates whose part keeps its own colour through this state, with the state colour it keeps it from.
		const kept = new Map();
		const judged = new Set();
		const hold = ( target, mine, theirs ) => {
			if ( ! theirs || ! Object.keys( mine ).some( ( x ) => undefined !== theirs[ x ] && mine[ x ] !== theirs[ x ] ) || ownStateSetting( cal, target.slot, 'color', w.state ) ) {
				return;
			}
			judged.add( target );
			drawnBy( target ) && kept.set( drawnBy( target ), theirs );
			const holds = restHoldWrites( { ...args, target, prop: 'color', state: w.state, perWidth: mine, restValue: args.restValueOf?.( target ) } );
			holds?.length && out.push( { target, state: w.state, perWidth: mine, writes: holds } );
			holds?.forEach( ( h ) => args.taken.set( h.attr, h.value ) );
		};
		for ( const target of targets ) {
			// The painted part above this one, on the same item: the nearest of the node's targets that the state setting paints.
			const above = targets.filter( ( t ) => String( target.slot ).startsWith( `${ t.slot } > ` ) && home.includes( LOOSE( t.slot ) ) ).sort( ( a, b ) => b.slot.length - a.slot.length )[ 0 ];
			const mine = above && ! draftsState( target, w.state ) ? restOf( target ) : null;
			mine && hold( target, mine, stateOf( above, w.state ) );
		}
		for ( const target of targets ) {
			const theirs = 'current' === w.state && ! judged.has( target ) && ! draftsState( target, w.state ) ? kept.get( drawnBy( target ) ) : null;
			const mine = theirs ? restOf( target ) : null;
			mine && hold( target, mine, theirs );
		}
	}
	return out;
}
