/**
 * The composite border's stored shape, read and written as the shared border control's values.
 *
 * A composite border (`badgeBorder`, `chromeRowBorder`, a divider line ...) is stored as
 * `{ desktop|tablet|mobile: { width, style, colour } }`, one CSS length, one style keyword and one colour per device, and
 * painted by `includes/helpers-tiered-border.php::sgs_tiered_border_specs`. `SgsBorderControl` edits width, style and
 * colour as per-side, per-device values (`utils/border-sides.js`). These two functions are the adapter between them, so
 * the stored shape never changes: reading gives every side the device's one value, writing keeps one value per device
 * (when the sides differ, the side the client just changed wins, which is what a linked box does).
 *
 * @package SGS\Blocks
 */
import { BORDER_SIDES, borderOwnTiers } from './border-sides';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const isSet = ( v ) => undefined !== v && null !== v && '' !== v;

/** The members the control edits, as the composite stores them. */
export const TIER_BORDER_MEMBERS = Object.freeze( [ 'width', 'style', 'colour' ] );

/**
 * The composite as the three values `SgsBorderControl` takes: width as a `{ desktop, tablet, mobile }` object of
 * four-side boxes, style and colour as `{ desktop, tablet, mobile }` objects of strings (every side).
 *
 * @param {Object} value The stored composite (anything else reads as empty).
 * @return {{width: Object, style: Object, colour: Object}} The control's values.
 */
export function tierBorderControlValues( value ) {
	const source = value && 'object' === typeof value ? value : {};
	const out = { width: {}, style: {}, colour: {} };
	TIERS.forEach( ( tier ) => {
		const own =
			source[ tier ] && 'object' === typeof source[ tier ]
				? source[ tier ]
				: {};
		if ( isSet( own.width ) ) {
			out.width[ tier ] = {
				top: own.width,
				right: own.width,
				bottom: own.width,
				left: own.width,
			};
		}
		if ( isSet( own.style ) ) {
			out.style[ tier ] = own.style;
		}
		if ( isSet( own.colour ) ) {
			out.colour[ tier ] = own.colour;
		}
	} );
	return out;
}

/** The one value a device's box holds: the shared one, or the side the client just changed. */
function oneValue( box, previous ) {
	const sides = BORDER_SIDES.filter( ( side ) => isSet( box[ side ] ) );
	if ( ! sides.length ) {
		return '';
	}
	if ( sides.every( ( side ) => box[ side ] === box[ sides[ 0 ] ] ) && 4 === sides.length ) {
		return box.top;
	}
	const changed = sides.find( ( side ) => box[ side ] !== previous?.[ side ] );
	return box[ changed || sides[ 0 ] ];
}

/**
 * The composite after the control writes one member.
 *
 * @param {Object} value     The stored composite now.
 * @param {string} member    'width', 'style' or 'colour'.
 * @param {*}      nextWhole What `SgsBorderControl` hands back: a string, a box or a `{ desktop, tablet, mobile }`
 *                           object of boxes (`onWidthChange`, `onStyleChange`, a colour state's `onChange`).
 * @return {Object} The composite to store: a device with no member left is dropped, an empty composite is `{}`.
 */
export function writeTierBorderMember( value, member, nextWhole ) {
	const source = value && 'object' === typeof value ? value : {};
	const before = tierBorderControlValues( source )[ member ];
	const previousTiers = borderOwnTiers( before );
	const nextTiers = borderOwnTiers( nextWhole );
	const out = {};
	TIERS.forEach( ( tier ) => {
		const own =
			source[ tier ] && 'object' === typeof source[ tier ]
				? { ...source[ tier ] }
				: {};
		const box = nextTiers[ tier ];
		const picked = box ? oneValue( box, previousTiers[ tier ] ) : '';
		if ( isSet( picked ) ) {
			own[ member ] = picked;
		} else if ( 'style' === member && isSet( own.style ) ) {
			// A style the client clears stays an explicit `none`: a width with no style paints nothing.
			own.style = 'none';
		} else {
			delete own[ member ];
		}
		if ( Object.keys( own ).length ) {
			out[ tier ] = own;
		}
	} );
	return out;
}
