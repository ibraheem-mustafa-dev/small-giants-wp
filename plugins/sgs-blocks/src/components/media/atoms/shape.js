/**
 * `shape` atom: Shape, Corners and Border (Spec 49 §7.5), logic half. PHP twin: `includes/media/atoms/shape.php`.
 *
 * Circle, ellipse and pill are `border-radius` on the surface and keep ordinary borders. Every other shape in
 * `includes/data/icon-shapes.json` is a mask on `.sgs-media-box__mask`; while a device has one, Corners is not printed
 * there, and a slot that has a mask at any device prints no border.
 *
 * @package SGS\Blocks
 */

import { sgsBorderPreview } from '../../../utils/border-preview.js';
import { MEDIA_SHAPES } from '../../../utils/icon-shapes.js';
import {
	DEVICES,
	add,
	mediaKey,
	nodes,
	own,
	resolved,
	rulesCss,
	scalar,
} from '../emit/core.js';
import {
	RADIUS_OF,
	maskShapes,
	registerMaskShapes,
	shapeAt,
	shapeHasMask,
} from '../emit/mask.js';
import { maskCss } from '../emit/mask-css.js';
import { isNumeric, mediaColour, mediaPx } from '../emit/values.js';

const CORNERS = {
	topLeft: 'border-top-left-radius',
	topRight: 'border-top-right-radius',
	bottomRight: 'border-bottom-right-radius',
	bottomLeft: 'border-bottom-left-radius',
};
/**
 * A border width (a box, or a per-device object of boxes) with each side as a CSS length: a bare number is pixels, at most 40,
 * as `sgs_media_px( $v, 40.0 )` reads it in the PHP twin.
 *
 * @param {*} value Stored width value.
 * @return {*} The same shape with lengths, or the value as it is when it is not an object.
 */
function lengthLeaves( value ) {
	if ( ! value || 'object' !== typeof value ) {
		return value;
	}
	return Object.fromEntries(
		Object.entries( value )
			.map( ( [ key, leaf ] ) => [
				key,
				leaf && 'object' === typeof leaf
					? lengthLeaves( leaf )
					: mediaPx( leaf, 40 ),
			] )
			.filter( ( [ , leaf ] ) => '' !== leaf )
	);
}

/**
 * @param {*} value Border width as `lengthLeaves()` returns it.
 * @return {boolean} Whether a side (at any device) is above zero.
 */
function hasWidth( value ) {
	if ( value && 'object' === typeof value ) {
		return Object.values( value ).some( hasWidth );
	}
	return 0 !== parseFloat( value || 0 );
}

const kebab = ( name ) =>
	name.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` );

registerMaskShapes(
	MEDIA_SHAPES.filter( ( entry ) => 'mask' === entry.paint )
);

export { shapeAt, shapeHasMask };

/**
 * The border, painted in the editor by `utils/border-preview.js` (the editor twin of `sgs_border_element_decls()`, which the
 * PHP twin calls) at each device: a property is printed at the device where its value first differs from the wider one.
 * A flat hover colour paints on hover.
 *
 * @param {Object} rules    Rule set.
 * @param {Array}  hover    Hover list.
 * @param {Object} attrs    Attributes.
 * @param {Object} slot     Slot.
 * @param {string} selector Surface selector.
 */
function addBorder( rules, hover, attrs, slot, selector ) {
	const raw = ( base ) => attrs?.[ mediaKey( slot, base ) ];
	const widths = lengthLeaves( raw( 'BorderWidth' ) );
	if ( ! hasWidth( widths ) ) {
		return;
	}
	const values = {
		widthValues: widths,
		styleValue: raw( 'BorderStyle' ),
		colourValue: raw( 'BorderColour' ),
		colourGradientValue: raw( 'BorderColourGradient' ),
	};
	let before = {};
	for ( const device of DEVICES ) {
		const painted = sgsBorderPreview( values, device );
		for ( const [ name, value ] of Object.entries( painted ) ) {
			if ( before[ name ] !== value ) {
				add( rules, selector, device, kebab( name ), String( value ) );
			}
		}
		before = painted;
	}
	const colourHover = mediaColour( scalar( attrs, slot, 'BorderColourHover' ) );
	if ( '' !== colourHover && Object.keys( before ).length ) {
		hover.push( [
			`${ selector }:hover`,
			selector,
			{ 'border-color': colourHover },
		] );
	}
}

/**
 * C3 emitter: radius shapes and corners on the surface, the mask on the mask layer, the border on the surface (the border is not
 * byte-identical to the PHP twin: see `addBorder`).
 *
 * @param {Object}  slot   Slot.
 * @param {Object}  attrs  Attributes.
 * @param {string}  uid    Scope class, without the dot.
 * @param {boolean} helper Whether the helper is printed.
 * @return {string} CSS.
 */
export function emit( slot, attrs, uid, helper ) {
	const hasMask = shapeHasMask( attrs, slot );
	const n = nodes( slot, uid, helper, hasMask );
	const rules = {};
	const hover = [];
	let prev = '';
	let prevRadius = '';
	for ( const device of DEVICES ) {
		const shape = shapeAt( attrs, slot, device );
		const now =
			'mask' === shape.kind
				? `mask:${ shape.slug }:${ shape.proportions }`
				: 'none';
		if ( now !== prev && ( 'none' !== now || '' !== prev ) ) {
			for ( const [ prop, value ] of Object.entries(
				maskCss( shape )
			) ) {
				add( rules, n.mask, device, prop, value );
			}
		}
		prev = now;
		const radius = 'radius' === shape.kind ? RADIUS_OF[ shape.slug ] : '';
		if ( '' !== radius ) {
			if ( radius !== prevRadius ) {
				add( rules, n.surface, device, 'border-radius', radius );
			}
		} else if ( 'none' === shape.kind ) {
			const corners = own( attrs, slot, 'Radius', device );
			const isBox =
				corners &&
				'object' === typeof corners &&
				! Array.isArray( corners );
			// Leaving a shape resets the corners first; each corner the slot sets prints after it.
			if ( '' !== prevRadius ) {
				add( rules, n.surface, device, 'border-radius', '0' );
			}
			for ( const [ corner, prop ] of Object.entries( CORNERS ) ) {
				const value = isBox ? mediaPx( corners[ corner ] ) : '';
				if ( '' !== value ) {
					add( rules, n.surface, device, prop, value );
				}
			}
		} else if ( '' !== prevRadius ) {
			add( rules, n.surface, device, 'border-radius', '0' );
		}
		prevRadius = radius;
	}
	if ( ! hasMask ) {
		addBorder( rules, hover, attrs, slot, n.surface );
	}
	return rulesCss( rules, hover );
}

/**
 * @param {*} value Candidate Shape value.
 * @return {string} The shape slug when it is a circle, ellipse, pill or a registry mask shape; `none` otherwise.
 */
export function validate( value ) {
	const slug = value && 'object' === typeof value ? value.shape : value;
	return RADIUS_OF[ slug ] || maskShapes()[ slug ] ? slug : 'none';
}

/**
 * C4 rule: Corners are omitted with a mask, circle, ellipse or pill; border settings are omitted with a mask, and style
 * and colour wait for a width.
 *
 * @param {Object} attrs  Attributes.
 * @param {string} device Device.
 * @param {string} prefix Slot prefix.
 * @return {Object} By base: `{ state, hiddenReason }`.
 */
export function disclosure( attrs = {}, device = 'desktop', prefix = '' ) {
	const slot = { prefix };
	const shape = shapeAt( attrs, slot, device );
	const mask = 'mask' === shape.kind;
	const shown = { state: 'shown', hiddenReason: null };
	const omitBorder = {
		state: 'omitted',
		hiddenReason:
			'Borders are not available on this shape. Choose Circle, Ellipse or Pill to keep a border.',
	};
	const widths = scalar( attrs, slot, 'BorderWidth' );
	const hasWidth =
		widths &&
		'object' === typeof widths &&
		Object.values( widths ).some(
			( w ) => isNumeric( w ) && Number( w ) > 0
		);
	const wait = {
		state: 'disabled',
		hiddenReason: 'Set a border width first.',
	};
	const after = hasWidth ? shown : wait;
	return {
		Shape: shown,
		Radius:
			'none' === shape.kind
				? shown
				: {
						state: 'omitted',
						hiddenReason: 'Corners follow the shape.',
				  },
		BorderWidth: mask ? omitBorder : shown,
		BorderStyle: mask ? omitBorder : after,
		BorderColour: mask ? omitBorder : after,
	};
}
