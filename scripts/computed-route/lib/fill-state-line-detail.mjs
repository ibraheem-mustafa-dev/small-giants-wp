// A line detail set only in the state that draws the line (Spec 48 FR-48-81, Fill's state pass): an underline's thickness,
// offset or style paints nothing while no line is drawn, so a draft that underlines a link only on hover declares them only
// under :hover. A block's underline settings hold them at rest, and the block's resting rule carries them into every mode
// that draws a line (includes/helpers-link-underline.php::sgs_link_underline_css: `hover` mode prints the thickness and
// offset in the link's resting rule and turns the line on under :hover). The state's value is then the resting setting's:
// written there, it paints nothing at rest (no line) and the draft's line in the state.

import { candidates } from './db.mjs';
import { initialOf } from './css-families.mjs';
import { READ_WIDTHS } from './fill-read.mjs';

// The properties that only shape a text decoration's line: with no line drawn they paint nothing.
export const LINE_DETAILS = [ 'text-decoration-thickness', 'text-underline-offset', 'text-decoration-style' ];

const drawsNoLine = ( v ) => /^none$/i.test( String( v ?? '' ).trim() );

// The line a value draws: a `text-decoration-line` value as it is, the line keywords of a `text-decoration` shorthand
// (`underline solid red` draws `underline`; no line keyword draws `none`).
export function lineOf( prop, value ) {
	if ( 'text-decoration' !== prop ) {
		return String( value );
	}
	const lines = String( value ).toLowerCase().split( /\s+/ ).filter( ( w ) => [ 'underline', 'overline', 'line-through', 'blink' ].includes( w ) );
	return lines.length ? lines.join( ' ' ) : 'none';
}

// The line the draft draws at rest on a target, per read width it was read at: its read `text-decoration-line`, else the
// longhand a resting rule declares, else the line of the read or declared `text-decoration` shorthand. A width with none of
// them is left out: nothing is known there, so it is never taken as no line.
export function restLineOf( reads, id ) {
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const snap = reads.widths?.[ w ]?.[ id ];
		if ( snap?.missing ) {
			continue;
		}
		const declared = reads.declared?.[ w ]?.[ id ] || {};
		const styles = snap?.styles || {};
		const v = styles[ 'text-decoration-line' ] ?? declared[ 'text-decoration-line' ];
		const short = styles[ 'text-decoration' ] ?? declared[ 'text-decoration' ];
		undefined !== v ? ( out[ w ] = String( v ) ) : undefined !== short && ( out[ w ] = lineOf( 'text-decoration', short ) );
	}
	return out;
}

// Why a line detail's write of `value` to the resting setting `attr` clashes, or null: another state already gave it a different
// value in this pass (`earlier`), or the setting holds a different value another writer gave it (`current`).
export function lineConflict( { attr, value, current, earlier } ) {
	const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
	if ( earlier && ! same( earlier.value, value ) ) {
		return `conflict: ${ attr } already holds ${ JSON.stringify( earlier.value ) } from the ${ earlier.state } look, and this look asks ${ JSON.stringify( value ) } of the same resting setting`;
	}
	if ( ! earlier && ! [ undefined, null, '' ].includes( current ) && ! same( current, value ) ) {
		return `conflict: ${ attr } already holds ${ JSON.stringify( current ) } from another writer, and this look asks ${ JSON.stringify( value ) }`;
	}
	return null;
}

// Whether the draft's `state` value of `prop` on an element goes to the block's resting setting for it. All of:
//   - `prop` is a line detail (LINE_DETAILS) and `state` is a state;
//   - no setting of the block holds `prop` in `state`, and a resting one does;
//   - the draft draws no line at rest at any width it is read (`restLine`: { width: line }, restLineOf), a resting line is
//     read at every width the state is read, and the state draws one there (`stateLine`), so the resting value of `prop`
//     paints nothing;
//   - the draft rests `prop` at its initial value at every read width (`rest`), so the write replaces no value of its own.
// settingsIn( state ): the block's settings of `prop` in a state (null for rest), from the framework DB by default.
export function lineDetailAtRest( { db, block, prop, state, rest = {}, restLine = {}, stateLine = {}, settingsIn = ( s ) => candidates( db, block, prop, s ) } ) {
	if ( ! state || ! LINE_DETAILS.includes( prop ) ) {
		return false;
	}
	if ( settingsIn( state ).length || ! settingsIn( null ).length ) {
		return false;
	}
	const restWidths = Object.keys( restLine );
	const stateWidths = Object.keys( stateLine );
	if ( ! stateWidths.length || stateWidths.some( ( w ) => ! restWidths.includes( w ) ) || ! restWidths.every( ( w ) => drawsNoLine( restLine[ w ] ) ) || stateWidths.some( ( w ) => drawsNoLine( stateLine[ w ] ) ) ) {
		return false;
	}
	const initial = initialOf( prop );
	const values = Object.values( rest );
	return null !== initial && undefined !== initial && values.length > 0 && values.every( ( v ) => String( v ).trim().toLowerCase() === String( initial ).toLowerCase() );
}
