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

// The order the state pass gives line-detail looks, so the first to write a resting setting (the one a clash keeps) is fixed:
// hover, then focus, active and current; any other state after them.
export const LINE_STATE_ORDER = [ 'hover', 'focus', 'active', 'current' ];

const drawsNoLine = ( v ) => /^none$/i.test( String( v ?? '' ).trim() );

// The line keywords a `text-decoration` shorthand can name (CSS Text Decoration 4 `text-decoration-line`).
const LINE_WORDS = [ 'underline', 'overline', 'line-through', 'blink', 'spelling-error', 'grammar-error' ];

// The line a value draws: a `text-decoration-line` value as it is, the line keywords of a `text-decoration` shorthand
// (`underline solid red` draws `underline`, `none solid red` draws `none`), or null when the shorthand names neither: an
// unknown line, never taken as none.
export function lineOf( prop, value ) {
	if ( 'text-decoration' !== prop ) {
		return String( value );
	}
	const words = String( value ).toLowerCase().split( /\s+/ );
	const lines = words.filter( ( w ) => LINE_WORDS.includes( w ) );
	return lines.length ? lines.join( ' ' ) : words.includes( 'none' ) ? 'none' : null;
}

// The line the draft draws at rest on a target, per read width it was read at: its read `text-decoration-line`, else the
// longhand a resting rule declares, else the line of the read or declared `text-decoration` shorthand. A width with none of
// them is left out: nothing is known there, so it is never taken as no line.
export function restLineOf( reads, id ) {
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const snap = reads.widths?.[ w ]?.[ id ];
		if ( ! snap || snap.missing ) {
			continue;
		}
		const declared = reads.declared?.[ w ]?.[ id ] || {};
		const styles = snap?.styles || {};
		const v = styles[ 'text-decoration-line' ] ?? declared[ 'text-decoration-line' ];
		const short = styles[ 'text-decoration' ] ?? declared[ 'text-decoration' ];
		const line = undefined !== v ? String( v ) : undefined !== short ? lineOf( 'text-decoration', short ) : null;
		null !== line && ( out[ w ] = line );
	}
	return out;
}

// Why a line detail's write of `value` to the resting setting `attr` clashes, or null: another state already gave it a different
// value in this pass (`earlier`), or the setting holds a different value another writer gave it (`current`). Fill builds its
// tree from the skeleton each run (fill.mjs, lib/fill-skeleton.mjs::cleanTree), and a skeleton carries no style value, so
// `current` is never left from an earlier run.
// A setting holding the property's initial value (`prop`: `auto` for a thickness or an offset) is unset: it paints what no
// setting paints.
export function lineConflict( { attr, value, current, earlier, prop = null } ) {
	const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
	const initial = prop ? initialOf( prop ) : null;
	const unset = [ undefined, null, '' ].includes( current ) || ( null != initial && String( current ).trim().toLowerCase() === String( initial ).toLowerCase() );
	if ( earlier && ! same( earlier.value, value ) ) {
		return `conflict: ${ attr } already holds ${ JSON.stringify( earlier.value ) } from the ${ earlier.state } look, and this look asks ${ JSON.stringify( value ) } of the same resting setting`;
	}
	if ( ! earlier && ! unset && ! same( current, value ) ) {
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
//   - the draft rests `prop` at its initial value at every read width (`rest`), or reads 'none', the reader's word for a link
//     that draws no line, so the write replaces no value of its own.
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
	return null !== initial && undefined !== initial && values.length > 0 && values.every( ( v ) => drawsNoLine( v ) || String( v ).trim().toLowerCase() === String( initial ).toLowerCase() );
}
