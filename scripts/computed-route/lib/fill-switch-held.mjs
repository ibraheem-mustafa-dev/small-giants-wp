// A block setting that draws one part's look onto another part (data/part-switches.json: the nav drawer menu's `caretBoxOnTrailingIcon`
// draws the expander circle round each row's trailing icon). With the switch on, the settings calibrated at the look part paint the
// target part too, so a property of the draft element read at the target part that one of those settings paints is held by that setting
// (written from the look part's own draft element), never a rule of Additional CSS beside it.
import { allSwitches } from './skeleton-part-switch.mjs';
import { paintedProps, expand } from './css-families.mjs';
import { spellingsOf } from './css-equivalence/effect.mjs';

const endsWith = ( slot, selector ) => String( slot ?? '' ).split( ' > ' ).at( -1 ) === selector;

// { attr, switch } for the look setting that paints `prop` at a slot the node's switched-on part switch draws it on, or null.
// cal: the block's calibration ({ settings }); attributes: the node's settings; switches: allSwitches().
export function switchHeldBy( { cal, block, attributes = {}, slot, prop, state = null, switches = allSwitches() } ) {
	if ( state ) {
		return null;
	}
	const names = spellingsOf( prop );
	for ( const sw of switches.filter( ( s ) => s.block === block && attributes?.[ s.switch ] === s.value && endsWith( slot, s.targetSelector ) ) ) {
		for ( const [ attr, s ] of Object.entries( cal?.settings || {} ) ) {
			const slots = s.slots?.length ? s.slots : [ s.slot ?? '' ];
			if ( ! s.state && slots.some( ( x ) => endsWith( x, sw.lookSelector ) ) && paintedProps( s ).flatMap( ( p ) => [ p, ...expand( p ) ] ).some( ( p ) => names.includes( p ) ) ) {
				return { attr, switch: sw.switch };
			}
		}
	}
	return null;
}
