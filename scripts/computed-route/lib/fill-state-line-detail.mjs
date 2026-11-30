// A line detail set only in the state that draws the line (Spec 48 FR-48-81, Fill's state pass): an underline's thickness,
// offset or style paints nothing while no line is drawn, so a draft that underlines a link only on hover declares them only
// under :hover. A block's underline settings hold them at rest, and the block's resting rule carries them into every mode
// that draws a line (includes/helpers-link-underline.php::sgs_link_underline_css: `hover` mode prints the thickness and
// offset in the link's resting rule and turns the line on under :hover). The state's value is then the resting setting's:
// written there, it paints nothing at rest (no line) and the draft's line in the state.

import { candidates } from './db.mjs';
import { initialOf } from './css-families.mjs';

// The properties that only shape a text decoration's line: with no line drawn they paint nothing.
export const LINE_DETAILS = [ 'text-decoration-thickness', 'text-underline-offset', 'text-decoration-style' ];

const drawsNoLine = ( v ) => /^none$/i.test( String( v ?? '' ).trim() );

// Whether the draft's `state` value of `prop` on an element goes to the block's resting setting for it. All of:
//   - `prop` is a line detail (LINE_DETAILS) and `state` is a state;
//   - no setting of the block holds `prop` in `state`, and a resting one does;
//   - the draft draws no line at rest at any width it is read (`restLine`: { width: text-decoration-line }), and draws one in
//     the state at every width the state is read (`stateLine`), so the resting value of `prop` paints nothing;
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
	if ( ! restWidths.length || ! stateWidths.length || ! restWidths.every( ( w ) => drawsNoLine( restLine[ w ] ) ) || stateWidths.some( ( w ) => drawsNoLine( stateLine[ w ] ) ) ) {
		return false;
	}
	const initial = initialOf( prop );
	const values = Object.values( rest );
	return null !== initial && undefined !== initial && values.length > 0 && values.every( ( v ) => String( v ).trim().toLowerCase() === String( initial ).toLowerCase() );
}
