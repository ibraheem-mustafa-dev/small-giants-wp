// A standard hero's content band (Spec 48 FR-48-8). A draft caps a standard hero's content in a centred wrapper inside the
// section's padding; the hero draws that cap on its content band (`contentWidth`), which carries the hero's side padding inside
// its width, so the setting's value at each width is the wrapper's cap plus the section's side padding there. Everything in the
// hero shares the band: its content column and whatever sits above it. A split hero's band is its two columns (no padding
// inside it) and is decided by the split's own rule.
import { pxOf } from './element-facts.mjs';

const TIERS = [ [ 'desktop', '1440' ], [ 'tablet', '768' ], [ 'mobile', '375' ] ];
const sides = ( e, w ) => [ 'padding-left', 'padding-right' ].reduce( ( sum, p ) => sum + ( pxOf( e.resolved?.[ w ]?.[ p ] ) ?? 0 ), 0 );

// The value per device ({ desktop, tablet?, mobile? }, a tier written only where it differs from the wider one), or null when
// the wrapper is not a centred, capped box whose cap the hero's band can hold. `st`: the wrapper's declared values; `byKey`:
// the inventory's elements. Nothing between the wrapper and the hero may pad it sideways: the sum would be wrong.
export function standardBand( { wrapper, hero, byKey, st } ) {
	if ( ! /\bauto\b/.test( `${ st.margin || '' } ${ st[ 'margin-inline' ] || '' } ${ st[ 'margin-left' ] || '' }` ) ) {
		return null;
	}
	for ( let x = byKey[ wrapper.parentKey ]; x && x !== hero; x = byKey[ x.parentKey ] ) {
		if ( TIERS.some( ( [ , w ] ) => sides( x, w ) > 0 ) ) {
			return null;
		}
	}
	const value = {};
	let wider = null;
	for ( const [ tier, w ] of TIERS ) {
		const cap = pxOf( wrapper.resolved?.[ w ]?.[ 'max-width' ] );
		if ( null === cap || undefined === cap || ! hero.resolved?.[ w ] ) {
			if ( 'desktop' === tier ) {
				return null;
			}
			continue;
		}
		const at = `${ Math.round( cap + sides( hero, w ) ) }px`;
		if ( at !== wider ) {
			value[ tier ] = at;
			wider = at;
		}
	}
	return value;
}
