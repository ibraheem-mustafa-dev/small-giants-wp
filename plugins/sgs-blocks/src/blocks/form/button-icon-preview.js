/**
 * The step-button icon (navIcon / navIconSvg) in the editor canvas: the twin of the icon span
 * render.php prints inside the Submit, Next and Previous buttons, with the Submit button's own
 * colour (submitIconColour) and circle (submitIconBackground, submitIconShapeSize) on top. Hover
 * cannot show on a static canvas element, so only the resting look is previewed.
 *
 * @package SGS\Blocks
 */

import { resolveColourToken } from '../../components';
import IconPreview from '../../components/IconPicker/IconPreview';
import { tierValueOf } from '../../utils';

/**
 * The icon the form's buttons carry, in IconPreview's { source, name | svg } shape.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object|null} The icon, or null when none is set. A custom drawing takes the Lucide slug's place, as on the front end.
 */
export function formNavIcon( attributes ) {
	if ( attributes.navIconSvg ) {
		return { source: 'custom', svg: attributes.navIconSvg };
	}
	return attributes.navIcon
		? { source: 'lucide', name: attributes.navIcon }
		: null;
}

/**
 * The inline style the Submit button's icon settings add to its canvas icon span.
 *
 * @param {Object} attributes Block attributes.
 * @param {Array}  palette    The live colour palette.
 * @param {string} tier       The previewed device tier.
 * @param {number} size       The glyph size in px (navIconSize).
 * @return {Object} Style properties; empty when no Submit icon setting is set.
 */
export function submitIconPreviewStyle( attributes, palette, tier, size ) {
	const style = {};
	const colour = resolveColourToken( attributes.submitIconColour, palette );
	if ( colour ) {
		style.color = colour;
	}
	const fill = resolveColourToken( attributes.submitIconBackground, palette );
	const diameter = parseInt(
		tierValueOf( attributes.submitIconShapeSize, tier ),
		10
	);
	if ( fill || diameter > 0 ) {
		const box = diameter > 0 ? `${ diameter }px` : `calc(${ size }px*1.8)`;
		Object.assign( style, {
			alignItems: 'center',
			justifyContent: 'center',
			boxSizing: 'border-box',
			borderRadius: '50%',
			width: box,
			height: box,
		} );
		if ( fill ) {
			style.backgroundColor = fill;
		}
	}
	return style;
}

/**
 * The icon span inside a canvas step button; renders nothing while no icon is set.
 *
 * @param {Object}  props
 * @param {Object}  props.attributes Block attributes.
 * @param {Array}   props.palette    The live colour palette.
 * @param {string}  props.tier       The previewed device tier.
 * @param {boolean} [props.submit]   True on the Submit button, which takes the submitIcon* look.
 * @param {boolean} [props.mirror]   True on the Previous button, which prints the icon mirrored.
 */
export default function FormButtonIconPreview( {
	attributes,
	palette,
	tier,
	submit = false,
	mirror = false,
} ) {
	const icon = formNavIcon( attributes );
	if ( ! icon ) {
		return null;
	}
	const size = Math.max( 1, Number( attributes.navIconSize ) || 18 );
	const style = submit
		? submitIconPreviewStyle( attributes, palette, tier, size )
		: {};
	if ( mirror ) {
		style.transform = 'scaleX(-1)';
	}
	return (
		<span
			className="sgs-form__button-icon"
			style={ style }
			aria-hidden="true"
		>
			<IconPreview { ...icon } size={ size } />
		</span>
	);
}
