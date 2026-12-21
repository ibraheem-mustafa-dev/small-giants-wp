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

// The resting settings of the block that paint `prop` on this part and on no other (every slot of the setting is an instance of the part, so one
// value for the setting is one value for the part: a setting that also paints the row's root or another part would carry that element's value too).
export function ownRestingSettings( cal, slot, prop ) {
	return Object.entries( cal?.settings || {} ).filter( ( [ , s ] ) => ! s.state && atSlot( s, slot ) && ( s.slots || [ s.slot ] ).every( ( p ) => kind( p ) === kind( slot ) ) && longhands( paintedProps( s ).join( ',' ) ).includes( prop ) ).map( ( [ attr ] ) => attr );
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
	const r = resolve( { block, slot: target.slot, anyIndex: false, tag: null, prop, state: null, perWidth, fontPx: {}, current: {}, variants: node.drawnVariants || [], siblings, initials: {}, declaredForm: {}, ...( restValue ? { rest: restValue } : {} ) }, { db, snapshot, calibration: cal, log: [] } );
	if ( r.gap || ! r.writes?.length || ! r.writes.every( ( w ) => own.includes( w.attr ) ) ) {
		return null;
	}
	const set = ( attr ) => taken.has( attr ) ? taken.get( attr ) : node.attributes?.[ attr ];
	const unset = ( attr ) => [ undefined, null, '' ].includes( set( attr ) );
	return r.writes.every( ( w ) => unset( w.attr ) || same( set( w.attr ), w.value ) ) ? r.writes.filter( ( w ) => unset( w.attr ) ) : null;
}
