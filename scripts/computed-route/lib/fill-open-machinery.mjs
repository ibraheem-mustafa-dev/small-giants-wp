// The CSS that shows and hides an element a state opens (Spec 48 FR-48-95, FR-48-109). A drawer, panel or modal surface is read
// while its draft state holds it open, and the block owns whether it shows on the page at rest, so what the open read says
// about showing (display, visibility, opacity, pointer-events, content-visibility) is never a resting rule: it would keep a
// closed surface on the page, or leave it catching clicks.
import { paintAt } from './css-equivalence/effect.mjs';

// Each property that shows or hides a whole element, with whether a value of it hides the element.
const HIDES = {
	display: ( v ) => 'none' === v,
	visibility: ( v ) => 'visible' !== v,
	opacity: ( v ) => 0 === parseFloat( v ),
	'pointer-events': ( v ) => 'none' === v,
	'content-visibility': ( v ) => 'hidden' === v,
};
const WIDTHS = [ 375, 768, 1440 ];

// Whether `prop`, read at rest on the part at `slot`, is what opens and closes a surface read open. root: the part is the
// surface's own root element. Any other part counts where the block's own default look hides that part at a width (a modal's
// dialog): what sits inside it, such as its close control, is not shown or hidden by itself. cal: the block's default look.
export function opensOrCloses( { cal, slot = '', prop, state = null, root = false } ) {
	if ( state || ! HIDES[ prop ] ) {
		return false;
	}
	return root || WIDTHS.some( ( w ) => Object.entries( HIDES ).some( ( [ p, hides ] ) => {
		const v = paintAt( cal, slot, p, w )?.value;
		return undefined !== v && null !== v && hides( String( v ).trim() );
	} ) );
}
