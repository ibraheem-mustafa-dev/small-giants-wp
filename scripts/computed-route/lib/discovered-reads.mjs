// The one reader of a discovered setting's recorded reads (the site look's `discovered`, lib/calibrate.mjs::discoverEffects,
// tools/site-look-bridge.mjs::foldReadings, plugins/sgs-blocks/scripts/site-look/site_look.py::fold).
//
// A record is discovered[attr][prop] = { slots, values, state?, tier? }. `slots` are the shallowest elements a value changes `prop` on;
// `values[value]` is what that value read painting there. Each slot keeps its own read, because two elements of one block can paint
// one property differently under one value (a brand strip's items read `max-width: none` where its root keeps a computed cap):
//
//   values[ value ][ slot ] = { width: read }
//
// Records written before that shape kept one read per value for all the slots together, values[ value ] = { width: read }; a record
// of that shape still answers (every slot gets the read it had), so a site look not yet rebuilt keeps working. Every reader goes
// through this module; tools/check-discovered-reads.mjs fails on one that reaches into `values` itself.

import { keyOfSlot } from './slot-key.mjs';

const isObj = ( v ) => !! v && 'object' === typeof v && ! Array.isArray( v );
// A width key: the old shape's `values[ value ]` holds widths (375, 768, 1440), the new one holds slots (a selector path, or '' for the root).
const WIDTH_KEY = /^\d+$/;

// Whether a value's record is the old one-read-for-all-slots shape.
export const isLegacyRead = ( rec ) => isObj( rec ) && Object.keys( rec ).length > 0 && Object.keys( rec ).every( ( k ) => WIDTH_KEY.test( k ) );

// The value names an entry records.
export const valueNames = ( entry ) => Object.keys( entry?.values || {} );

// Whether the entry records anything for `value`.
export const hasValue = ( entry, value ) => !! entry?.values?.[ value ];

// What `value` read painting the property at `slot`: { width: read }, or undefined where no read was taken at that slot. `lp` is the slot comparison
// (a callers' `LOOSE` where the node's slot may be a repetition of the one calibration read).
export function readAt( entry, value, slot, lp = ( p ) => String( p ?? '' ) ) {
	const rec = entry?.values?.[ value ];
	if ( ! isObj( rec ) ) {
		return undefined;
	}
	if ( isLegacyRead( rec ) ) {
		return rec;
	}
	const key = keyOfSlot( rec, slot, lp );
	return undefined === key ? undefined : rec[ key ];
}

// What `value` read painting the property at any slot, one read where several slots read: { width: read }, the first slot to read a width
// keeping it. For a judgement about the value that is not about one element (a mode that lays out another axis).
export function readAny( entry, value ) {
	const rec = entry?.values?.[ value ];
	if ( ! isObj( rec ) ) {
		return undefined;
	}
	if ( isLegacyRead( rec ) ) {
		return rec;
	}
	const out = {};
	for ( const read of Object.values( rec ) ) {
		for ( const [ w, v ] of Object.entries( read || {} ) ) {
			w in out || ( out[ w ] = v );
		}
	}
	return out;
}

// Every [ value, read ] the entry holds at `slot`, a value with no read there left out.
export const readsAt = ( entry, slot, lp ) => valueNames( entry ).map( ( v ) => [ v, readAt( entry, v, slot, lp ) ] ).filter( ( [ , r ] ) => undefined !== r );

// The records an entry holds, as the one comparable thing each value recorded (the same shape and content for two values that painted alike).
export const recordsOf = ( entry ) => Object.values( entry?.values || {} );

// The entry without the named values (a view of the record the draft rules out).
export const withoutValues = ( entry, gone ) => ( { ...entry, values: Object.fromEntries( Object.entries( entry?.values || {} ).filter( ( [ v ] ) => ! gone.includes( v ) ) ) } );

// Records what `value` read painting the property, as discoverEffects returns it ( { slot: { width: read } } ).
export function setValue( entry, value, reads ) {
	entry.values[ value ] = reads;
}
