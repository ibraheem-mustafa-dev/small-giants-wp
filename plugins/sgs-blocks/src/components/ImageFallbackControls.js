/**
 * The image fallback controls (`imageFallback`, `imageFallbackColour`): the switch that draws a neutral tile where a picture is
 * missing, and the tile's fill row. Offered by sgs/card-grid (a card with no photo) and sgs/testimonial (a card with no author
 * photo); the front end is `includes/helpers-image-fallback.php`.
 *
 * A block mounts `<ImageFallbackToggle>` in its own panel, spreads `imageFallbackColourRow()` into its `SgsColourPanel` rows (the
 * row is `false` while the switch is off, which `SgsColourPanel` drops), and paints the canvas tile with `imageFallbackFill()`.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';
import { colourVar } from '../utils/tokens';

/**
 * Every attribute the image fallback declares on every block that offers it, so a caller derives the names instead of typing them.
 *
 * @return {string[]} The attribute names.
 */
export function imageFallbackAttrKeys() {
	return [ 'imageFallback', 'imageFallbackColour' ];
}

/**
 * The tile's fill for the editor canvas, undefined when unset (the stylesheet default governs).
 *
 * @param {Object} attributes Block attributes.
 * @return {string|undefined} A CSS colour.
 */
export function imageFallbackFill( attributes ) {
	const colour = attributes.imageFallbackColour;
	return colour ? colourVar( colour ) || colour : undefined;
}

/**
 * The tile's fill row for the block's own `SgsColourPanel`.
 *
 * @param {Object}   args
 * @param {Object}   args.attributes    Block attributes.
 * @param {Function} args.setAttributes Block `setAttributes`.
 * @param {string}   [args.label]       Row label.
 * @return {Object|false} One row, or false while the switch is off.
 */
export function imageFallbackColourRow( {
	attributes,
	setAttributes,
	label = __( 'Image fallback background', 'sgs-blocks' ),
} ) {
	return (
		!! attributes.imageFallback && {
			key: 'image-fallback',
			label,
			states: [
				{
					key: 'normal',
					label: __( 'Colour', 'sgs-blocks' ),
					value: attributes.imageFallbackColour,
					onChange: ( val ) =>
						setAttributes( { imageFallbackColour: val ?? '' } ),
					linked: true,
				},
			],
		}
	);
}

/**
 * The switch.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @param {string}   props.label         What the switch does, in the block's own words.
 * @param {string}   props.help          What off and on look like.
 * @return {JSX.Element} The toggle.
 */
export function ImageFallbackToggle( {
	attributes,
	setAttributes,
	label,
	help,
} ) {
	return (
		<ToggleControl
			__nextHasNoMarginBottom
			label={ label }
			help={ help }
			checked={ !! attributes.imageFallback }
			onChange={ ( val ) => setAttributes( { imageFallback: !! val } ) }
		/>
	);
}
