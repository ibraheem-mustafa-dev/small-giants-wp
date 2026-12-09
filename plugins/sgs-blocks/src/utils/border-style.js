/**
 * Border style resolution for the editor canvas — the twin of
 * `includes/helpers-border-style.php`. Keep the two in step: if they
 * disagree, the canvas shows a different border from the published page.
 *
 * Rule: a border the client gave a width paints SOLID unless they chose
 * another style. An explicit style (dashed, dotted, none …) always wins.
 * `BorderStyleControl` writes '' when the active option is clicked again,
 * the same as WP core's style picker, and core paints that border solid.
 */
import { boxShorthand } from './spacing-preview';
import { borderFirstValue, borderPropertyList } from './border-sides';

export const BORDER_STYLE_KEYWORDS = Object.freeze( [
	'none',
	'solid',
	'dashed',
	'dotted',
	'double',
	'groove',
	'ridge',
	'inset',
	'outset',
] );

/**
 * Resolve a stored border-style value to the keyword a width paints with. A style stored per side or per device gives its
 * first desktop side's.
 *
 * @param {*} style Stored style attribute ('' when unset).
 * @return {string} An allow-listed keyword; 'solid' when unset or unknown.
 */
export function resolveBorderStyle( style ) {
	const keyword = borderFirstValue( style, 'desktop' ).trim().toLowerCase();
	return BORDER_STYLE_KEYWORDS.includes( keyword ) ? keyword : 'solid';
}

/** One device's stored width as a box: a single length is that length on every side. */
const tierBox = ( part ) => {
	if ( 'string' === typeof part || 'number' === typeof part ) {
		return { top: part, right: part, bottom: part, left: part };
	}
	return part || {};
};

/**
 * The width box a device paints. A stored width is one length (every side), a flat `{ top, right, bottom, left }`
 * box (the desktop width) or a tier object `{ desktop, tablet, mobile }` of boxes; a
 * side a tablet or mobile box leaves out takes that side from the next device up, as the
 * published page's max-width queries do (`sgs_border_element_decls()`). A tier that holds one length has it on every side.
 *
 * @param {Object|undefined} width            Stored width: a flat box or a tier object.
 * @param {string}           [tier='desktop'] 'desktop' | 'tablet' | 'mobile'.
 * @return {Object|undefined} The box that paints on that device.
 */
export function borderWidthBoxForTier( width, tier = 'desktop' ) {
	if ( width && 'string' === typeof width ) {
		return tierBox( width );
	}
	if ( ! width || 'object' !== typeof width ) {
		return width;
	}
	const tiered = [ 'desktop', 'tablet', 'mobile' ].some(
		( key ) => key in width
	);
	if ( ! tiered ) {
		return width;
	}
	const chain = {
		desktop: [ 'desktop' ],
		tablet: [ 'tablet', 'desktop' ],
		mobile: [ 'mobile', 'tablet', 'desktop' ],
	}[ tier ] || [ 'desktop' ];
	// Side by side: a side a narrower box leaves out takes the nearest wider device's.
	const merged = {};
	chain.forEach( ( key ) => {
		const box = tierBox( width[ key ] );
		[ 'top', 'right', 'bottom', 'left' ].forEach( ( side ) => {
			const value = box[ side ];
			if (
				undefined === merged[ side ] &&
				undefined !== value &&
				null !== value &&
				'' !== value
			) {
				merged[ side ] = value;
			}
		} );
	} );
	return boxShorthand( merged ) ? merged : undefined;
}

/**
 * Canvas style for a width plus a stored style — the twin of
 * `sgs_border_box_decls()`. Empty when no side has a width or the client
 * chose `none`; unset sides render as `0`.
 *
 * @param {Object|undefined} widthBox         A flat `{ top, right, bottom, left }` box or a per-device tier object.
 * @param {*}                style            Stored style attribute: a keyword, a per-side box or a per-device object.
 * @param {string}           [tier='desktop'] Previewed device.
 * @return {{borderStyle?: string, borderWidth?: string}} React style fragment.
 */
export function borderBoxPreview( widthBox, style, tier = 'desktop' ) {
	const borderWidth = boxShorthand( borderWidthBoxForTier( widthBox, tier ) );
	const borderStyle =
		borderPropertyList( style, tier, resolveBorderStyle, 'solid' ) ||
		'solid';
	if ( ! borderWidth || /^none( none)*$/.test( borderStyle ) ) {
		return {};
	}
	return { borderStyle, borderWidth };
}

/**
 * Does a stored border width paint anything? True when any side of the flat box, or of any device's box in a tier object,
 * holds a width other than zero. A theme token or a length with a unit counts; `0`, `0px` and empty do not. The PHP twin
 * of the rule is `sgs_border_box_decls()`, which prints no border without a width.
 *
 * @param {Object|undefined} width Stored width: a flat `{ top, right, bottom, left }` box or a `{ desktop, tablet, mobile }` tier object.
 * @return {boolean} True when some side has a non-zero width.
 */
export function borderWidthIsSet( width ) {
	if ( ! width || 'object' !== typeof width ) {
		return false;
	}
	const sideSet = ( value ) => {
		if ( undefined === value || null === value ) {
			return false;
		}
		const text = String( value ).trim();
		if ( '' === text ) {
			return false;
		}
		const number = parseFloat( text );
		return ! ( Number.isFinite( number ) && 0 === number );
	};
	const boxSet = ( box ) =>
		!! box &&
		'object' === typeof box &&
		[ 'top', 'right', 'bottom', 'left' ].some( ( side ) =>
			sideSet( box[ side ] )
		);
	const tiered = [ 'desktop', 'tablet', 'mobile' ].some(
		( key ) => key in width
	);
	return tiered
		? [ width.desktop, width.tablet, width.mobile ]
				.map( tierBox )
				.some( boxSet )
		: boxSet( width );
}
