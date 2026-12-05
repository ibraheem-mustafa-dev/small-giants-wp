/**
 * sgsBorderPreview — the editor-canvas twin of `SgsBorderControl`: it takes the
 * same values a block hands that panel (`widthValues`, `styleValue`,
 * `colourValue`, `colourGradientValue`, `radiusValues`) and returns the border
 * the published page paints, composed from the shared border helpers.
 *
 * @package SGS\Blocks
 */

import { boxShorthand } from './spacing-preview';
import {
	borderBoxPreview,
	borderWidthBoxForTier,
	resolveBorderStyle,
} from './border-style';
import { borderPaintPreview } from './background-preview';
import { borderRadiusLonghands } from './radius-preview';
import { resolveColourToken } from '../components/DesignTokenPicker';
import {
	BORDER_SIDES,
	borderGradientForTier,
	borderSidedBoxForTier,
	borderUniformForTier,
} from './border-sides';

const cap = ( side ) => side.charAt( 0 ).toUpperCase() + side.slice( 1 );

/**
 * The radius attribute behind a panel's `radiusValues`: the panel envelope
 * `{ base, tablet, mobile }` maps to the tier object `{ desktop, tablet, mobile }`;
 * the attribute itself (tier object, flat corner box or uniform string) passes through.
 *
 * @param {*} radiusValues Panel radius values, or the radius attribute.
 * @return {*} A value `borderRadiusLonghands()` reads.
 */
function radiusSource( radiusValues ) {
	if (
		radiusValues &&
		'object' === typeof radiusValues &&
		'base' in radiusValues
	) {
		return {
			desktop: radiusValues.base,
			tablet: radiusValues.tablet,
			mobile: radiusValues.mobile,
		};
	}
	return radiusValues;
}

/**
 * Border width, style, paint and radius for one element.
 *
 * By default the border paints only beside a real width (`borderBoxPreview()`'s
 * rule: a width with no style paints solid, `none` paints nothing) and its
 * colour rides with it. `defaultBorder` is for an element whose own stylesheet
 * already paints a border: a chosen style, width or colour then applies on its
 * own, overriding just that part of the stylesheet's border.
 *
 * The radius previews only the corners the client set, as render.php prints them
 * (sgs_corner_object_longhands()): an unset corner keeps the stylesheet's radius.
 *
 * @param {Object}  values
 * @param {Object}  [values.widthValues]          `{ top, right, bottom, left }` width box, or a `{ desktop, tablet, mobile }` tier object of boxes.
 * @param {*}       [values.styleValue]           Stored border-style: a keyword, a per-side box or a per-device object (`border-sides.js`).
 * @param {*}       [values.colourValue]          Stored colour (slug or CSS colour): a string, a per-side box or a per-device object.
 * @param {*}       [values.colourGradientValue]  Gradient border colour: a string or a per-device object.
 * @param {*}       [values.radiusValues]         Panel radius envelope or the radius attribute.
 * @param {string}  [tier='desktop']              Previewed device tier.
 * @param {Array}   [palette]                     Theme colour palette.
 * @param {Object}  [options]
 * @param {boolean} [options.defaultBorder=false] The element's stylesheet already paints a border.
 * @param {string}  [options.fallbackColour]      Colour painted when no flat colour is set.
 * @return {Object} React style fragment; {} when nothing paints.
 */
export function sgsBorderPreview(
	{
		widthValues,
		styleValue,
		colourValue,
		colourGradientValue,
		radiusValues,
	} = {},
	tier = 'desktop',
	palette,
	{ defaultBorder = false, fallbackColour } = {}
) {
	// Style and colour are a string (every side), a box or a per-device object; the shared value is what the shorthand
	// paints, and a value that differs by side paints each side.
	const sharedStyle = borderUniformForTier( styleValue, tier );
	const sharedColour = borderUniformForTier( colourValue, tier );
	const sidedStyle = null === sharedStyle;
	const styleBox = sidedStyle ? borderSidedBoxForTier( styleValue, tier ) : {};
	let style;
	if ( defaultBorder ) {
		style = {};
		const width = boxShorthand(
			borderWidthBoxForTier( widthValues, tier )
		);
		if ( sidedStyle ) {
			// Only the sides the client styled override the stylesheet's own border.
			BORDER_SIDES.forEach( ( side ) => {
				if ( styleBox[ side ] ) {
					style[ `border${ cap( side ) }Style` ] = resolveBorderStyle(
						styleBox[ side ]
					);
				}
			} );
		} else if ( sharedStyle || width ) {
			style.borderStyle = resolveBorderStyle( sharedStyle );
		}
		if ( width ) {
			style.borderWidth = width;
		}
	} else if ( sidedStyle ) {
		// A width paints solid unless a side says otherwise; a side set to none paints nothing.
		const base = borderBoxPreview( widthValues, '', tier );
		style = {};
		if ( base.borderWidth ) {
			style.borderWidth = base.borderWidth;
			const resolved = {};
			BORDER_SIDES.forEach( ( side ) => {
				resolved[ side ] = resolveBorderStyle( styleBox[ side ] );
				style[ `border${ cap( side ) }Style` ] = resolved[ side ];
			} );
			if ( BORDER_SIDES.every( ( side ) => 'none' === resolved[ side ] ) ) {
				style = {};
			}
		}
	} else {
		style = borderBoxPreview( widthValues, sharedStyle, tier );
	}
	const painting =
		defaultBorder ||
		!! style.borderStyle ||
		BORDER_SIDES.some( ( side ) => style[ `border${ cap( side ) }Style` ] );
	if ( painting ) {
		const gradient = borderGradientForTier( colourGradientValue, tier, colourValue );
		if ( null === sharedColour ) {
			const colourBox = borderSidedBoxForTier( colourValue, tier );
			BORDER_SIDES.forEach( ( side ) => {
				const resolved = colourBox[ side ]
					? resolveColourToken( colourBox[ side ], palette )
					: '';
				if ( resolved ) {
					style[ `border${ cap( side ) }Color` ] = resolved;
				}
			} );
			Object.assign( style, borderPaintPreview( '', gradient, palette ) );
		} else {
			Object.assign(
				style,
				borderPaintPreview( sharedColour, gradient, palette )
			);
		}
		const coloured =
			style.borderColor ||
			BORDER_SIDES.some( ( side ) => style[ `border${ cap( side ) }Color` ] );
		if ( ! coloured && fallbackColour ) {
			style.borderColor = fallbackColour;
		}
	}
	return Object.assign(
		style,
		borderRadiusLonghands( radiusSource( radiusValues ), tier )
	);
}
