// Solve's half of the colour echo (Spec 48 FR-48-8, lib/fill-colour-echo.mjs): one colour setting paints an element and the parts it
// reaches, and the draft's own colours on them can disagree where one of them is only the browser's default (a button's text is black
// because no rule declares a colour for it, while its bars declare #141414). Fill took the declared colour for the setting and
// recorded it in the surface's origin map (`echo`: the element's slot, the property, the colour at each width). A colour row Solve
// reads on that element or a part it reaches is judged against the same choice: where the row's own draft element declares no colour,
// the target is the colour the draft declares on the parts, never the browser's default the walker measured.
import { reachedSlots } from './fill-colour-echo.mjs';
import { LOOSE } from './slot-key.mjs';

const squash = ( v ) => String( v ?? '' ).replace( /\s+/g, '' );

// The target one colour group is written to, or null where the origin map's echoes do not touch it.
//   echoes: the node's `echo` list; cal: the block's calibration; group: { path, prop, state }; perWidth: the draft's value at each width;
//   declared: the colour the row's own draft element declares at each width; rows: the group's open rows { width, live }.
// Returns { perWidth, taken: [ widths ], met: [ widths ] }: the draft values with the declared colour in place of each browser default,
// the widths replaced, and those among them whose live element already paints the declared colour (nothing to write there).
export function echoedTarget( { echoes, cal, group, perWidth, declared, rows } ) {
	if ( 'color' !== group.prop || group.state ) {
		return null;
	}
	const taken = {};
	for ( const e of echoes || [] ) {
		if ( 'color' !== e.prop || ! [ LOOSE( e.slot ), ...reachedSlots( cal, e.slot ) ].includes( LOOSE( group.path ?? '' ) ) ) {
			continue;
		}
		for ( const [ w, v ] of Object.entries( e.at || {} ) ) {
			undefined !== perWidth[ w ] && null == declared?.[ w ] && ( taken[ w ] = v );
		}
	}
	const widths = Object.keys( taken );
	if ( ! widths.length ) {
		return null;
	}
	const live = Object.fromEntries( rows.map( ( r ) => [ String( r.width ), r.live ] ) );
	return { perWidth: { ...perWidth, ...taken }, taken: widths, met: widths.filter( ( w ) => undefined !== live[ w ] && squash( live[ w ] ) === squash( taken[ w ] ) ) };
}
