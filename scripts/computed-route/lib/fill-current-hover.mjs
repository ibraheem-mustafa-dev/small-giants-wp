// The hover look of a list's current item (Spec 48 FR-48-81). A block that has both a current-state setting and a hover-state setting
// for a property prints the hover colour after the current one, so the current item takes the hover colour when it is hovered: its
// own look stays only where no hover setting paints the property. A draft often keeps the current item's look on hover (a menu's
// current row stays gold under the pointer while its other rows change or hold), and no setting holds "current and hovered", so
// the look is a residual rule on the part: `<part>[aria-current]:hover { prop: value }` (lib/fill-residual-css.mjs, state
// `current+hover`).
//
// What the draft shows on the hovered current item, per property and width (hoverOfCurrent):
//   - the look a rule of the draft declares for current and hovered together (`.link[aria-current]:hover`), read as the state
//     `current+hover` (lib/fill-state-read.mjs);
//   - else, where no rule of the draft changes the property on hover at all (no `hover` look of the part declares it), the current
//     look's own value: nothing in the draft repaints the hovered current item;
//   - else nothing: a hover rule that declares the property may or may not win over the current rule in the draft's cascade, and
//     a rule is never written from a guess.
// What the clone paints on every other hovered item (hoverOfOthers): the draft's hover look where the part declares one, else the
// part's resting value (the value holdDefaults holds the block's own hover colour at).
// A rule is written only for a property where those two differ, where the block paints the property in the current state and in the
// hover state on the part, and where this node holds a setting for each (so the hover colour does win over the current one on the
// clone). Where the draft's current item takes the hover look like any other item, nothing is written.
import { READ_WIDTHS } from './fill-read.mjs';
import { paintedProps } from './css-families.mjs';
import { longhands } from './calibrate-props.mjs';
import { LOOSE } from './slot-key.mjs';
import { sameValue } from '../../parity/lib/compare.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

// The state word of a look the draft shows on the current item while it is hovered (look.states sorted and joined by `+`).
export const CURRENT_HOVER = 'current+hover';

// Whether a setting of the block for `state` that this node holds (taken: attr -> value of the node's state settings written so far)
// paints `prop` on the part at `slot` itself. A setting on a part above or below it does not count: `[aria-current]` is on the element
// the block's current settings sit on, so the rule goes there, and a part that only inherits the property from it is not its own host.
const paintsOn = ( cal, taken, slot, prop, state ) => Object.entries( cal?.settings || {} ).some( ( [ attr, s ] ) => taken.has( attr ) && state === s.state
	&& paintedProps( s ).flatMap( longhands ).includes( prop ) && ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) );

// Rows for the hovered current item of one target. Returns { unmapped, held }: `unmapped` rows (state `current+hover`) for the
// residual writer, `held` records for what is answered without a rule. drafts: lib/fill-state-reach.mjs::stateDrafts of the target;
// rest: its resting values ({ prop: { width: value } }); taken: the node's state settings written so far (attr -> value); gap: the
// reason a combined state has no setting (lib/fill-state.mjs::stateGap), for a look the draft declares that the block cannot place.
export function currentHoverRows( { ref, rec, target, cal, drafts, rest, taken, gap } ) {
	const out = { unmapped: [], held: [] };
	const list = [ ...drafts.values() ].filter( ( d ) => ! d.pseudo );
	const current = list.filter( ( d ) => 'current' === d.state );
	const together = list.filter( ( d ) => CURRENT_HOVER === d.state );
	const props = [ ...new Set( [ ...current, ...together ].map( ( d ) => d.prop ) ) ];
	if ( ! props.length ) {
		return out;
	}
	for ( const prop of props ) {
		const own = ( state ) => list.find( ( d ) => state === d.state && prop === d.prop )?.perWidth;
		const both = own( CURRENT_HOVER );
		const rested = own( 'current' );
		const hovered = own( 'hover' );
		const held = ( reason ) => ( { node: ref, slot: target.slot, prop, state: CURRENT_HOVER, reason: `current-hover: ${ reason }` } );
		if ( ! paintsOn( cal, taken, target.slot, prop, 'current' ) || ! paintsOn( cal, taken, target.slot, prop, 'hover' ) ) {
			// A look the draft declares for the two states together, which the block cannot place beside its hover look, stays the named gap.
			if ( both ) {
				out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state: CURRENT_HOVER, value: JSON.stringify( both ), reason: gap } );
				continue;
			}
			out.held.push( held( `${ rec.name } holds no current or no hover setting for ${ prop } on this very part (a part that inherits it from the one carrying aria-current is written there), so no rule is written here` ) );
			continue;
		}
		const shows = {};
		const others = {};
		for ( const w of READ_WIDTHS ) {
			const v = both?.[ w ] ?? ( undefined === hovered ? rested?.[ w ] : undefined );
			const o = hovered?.[ w ] ?? rest[ prop ]?.[ w ];
			if ( undefined !== v && undefined !== o && ! sameValue( prop, v, o, PX_TOL ) ) {
				shows[ w ] = v;
				others[ w ] = o;
			}
		}
		if ( ! Object.keys( shows ).length ) {
			out.held.push( held( `the draft's hovered current item takes the hover ${ prop } like any other item, or its look cannot be told from the draft's rules` ) );
			continue;
		}
		out.unmapped.push( {
			node: ref, block: rec.name, slot: target.slot, property: prop, state: CURRENT_HOVER, value: JSON.stringify( shows ),
			reason: `no-setting: the draft's current item keeps ${ prop } ${ Object.values( shows )[ 0 ] } while hovered, where ${ rec.name } paints the hover ${ prop } ${ Object.values( others )[ 0 ] } over its current look; no setting holds a current item's hover`,
		} );
	}
	return out;
}
