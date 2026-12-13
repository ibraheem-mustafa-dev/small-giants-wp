/**
 * The decorative quote mark group (quoteMarkGlyph, quoteMarkColour, quoteMarkSize, quoteMarkFontWeight, quoteMarkFontFamily) that
 * sgs/testimonial and sgs/quote offer: the "Quote mark" panel, its colour row, the canvas preview and the canvas element.
 *
 * The front end is `includes/helpers-quote-mark.php::sgs_quote_mark()`; a block that declares the five attributes mounts the
 * panel once, spreads `quoteMarkColourRow()` into its `SgsColourPanel` rows, and draws `<QuoteMarkGlyph>` where the mark goes.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { PanelBody, TextControl } from '@wordpress/components';
import ResponsiveOverride from './ResponsiveOverride';
import SgsLengthControl from './SgsLengthControl';
import TypographyControls from './TypographyControls';
import { colourVar } from '../utils/tokens';
import { resolveTier } from '../utils/responsive';
import { cssLengthValue } from '../utils/css-length';
import { fontFamilyCssValue } from '../utils/typography-preview';

/**
 * Every attribute the quote mark group declares, so a caller derives the names instead of typing them (the same pair
 * `typographyAttrKeys` is for typography).
 *
 * @return {string[]} The attribute names.
 */
export function quoteMarkAttrKeys() {
	return [
		'quoteMarkGlyph',
		'quoteMarkColour',
		'quoteMarkSize',
		'quoteMarkFontWeight',
		'quoteMarkFontFamily',
	];
}

/**
 * The mark's look as render.php prints it, for the editor canvas.
 *
 * @param {Object} look
 * @param {string} look.colour The mark colour (`quoteMarkColour`).
 * @param {Object} look.size   The per-device size (`quoteMarkSize`).
 * @param {string} look.weight The mark's weight (`quoteMarkFontWeight`).
 * @param {string} look.family The mark's font (`quoteMarkFontFamily`).
 * @param {string} previewTier The device tier the canvas shows.
 * @return {Object} Inline style for the canvas element.
 */
export function quoteMarkPreviewStyle(
	{ colour, size, weight, family },
	previewTier
) {
	return {
		...( colour && {
			color: colourVar( colour ) || colour,
		} ),
		fontSize:
			cssLengthValue( resolveTier( size, previewTier, '' ).value ?? '' ) ||
			undefined,
		fontWeight: weight || undefined,
		fontFamily: fontFamilyCssValue( family ),
	};
}

/**
 * The colour row for the block's own `SgsColourPanel`.
 *
 * @param {Object}   args
 * @param {Object}   args.attributes    Block attributes.
 * @param {Function} args.setAttributes Block `setAttributes`.
 * @return {Object} One `SgsColourPanel` row.
 */
export function quoteMarkColourRow( { attributes, setAttributes } ) {
	return {
		key: 'quote-mark',
		label: __( 'Quote mark colour', 'sgs-blocks' ),
		states: [
			{
				key: 'normal',
				label: __( 'Normal', 'sgs-blocks' ),
				value: attributes.quoteMarkColour,
				onChange: ( val ) =>
					setAttributes( { quoteMarkColour: val ?? '' } ),
				linked: true,
			},
		],
	};
}

/**
 * The mark on the editor canvas (nothing when no glyph is set), at most 8 characters as render.php prints it. The block passes the
 * five settings it reads from its own attributes, so its canvas shows what its render.php prints.
 *
 * @param {Object} props
 * @param {string} props.glyph       `quoteMarkGlyph`.
 * @param {string} props.colour      `quoteMarkColour`.
 * @param {Object} props.size        `quoteMarkSize`.
 * @param {string} props.weight      `quoteMarkFontWeight`.
 * @param {string} props.family      `quoteMarkFontFamily`.
 * @param {string} props.previewTier The device tier the canvas shows.
 * @param {string} props.className   The block's mark class (`sgs-testimonial__mark`).
 * @return {JSX.Element|null} The mark.
 */
export function QuoteMarkGlyph( {
	glyph,
	colour,
	size,
	weight,
	family,
	previewTier,
	className,
} ) {
	if ( ! glyph ) {
		return null;
	}
	return (
		<span
			className={ className }
			style={ quoteMarkPreviewStyle(
				{ colour, size, weight, family },
				previewTier
			) }
			aria-hidden="true"
		>
			{ glyph.trim().slice( 0, 8 ) }
		</span>
	);
}

/**
 * The "Quote mark" panel: glyph, per-device size, and the mark's own weight and font.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @return {JSX.Element} The panel.
 */
export default function QuoteMarkPanel( { attributes, setAttributes } ) {
	const { quoteMarkGlyph, quoteMarkSize } = attributes;
	return (
		<PanelBody
			title={ __( 'Quote mark', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Quote mark glyph', 'sgs-blocks' ) }
				help={ __(
					'A decorative mark above the quote, for example an opening curly quote. Empty shows none. The colour is under Colour; the size, weight and font are below.',
					'sgs-blocks'
				) }
				value={ quoteMarkGlyph ?? '' }
				maxLength={ 8 }
				onChange={ ( val ) => setAttributes( { quoteMarkGlyph: val } ) }
			/>
			<ResponsiveOverride
				label={ __( 'Quote mark size', 'sgs-blocks' ) }
				value={ quoteMarkSize }
				onChange={ ( obj ) => setAttributes( { quoteMarkSize: obj } ) }
			>
				{ ( { ownValue, setOwnValue } ) => (
					<SgsLengthControl
						label={ __( 'Quote mark size', 'sgs-blocks' ) }
						hideLabelFromVision
						scale="font-size"
						value={ ownValue || '' }
						onChange={ ( v ) => setOwnValue( v || '' ) }
					/>
				) }
			</ResponsiveOverride>
			<TypographyControls
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="quoteMark"
				showSize={ false }
				showWeight
				showStyle={ false }
				showLineHeight={ false }
				showFontFamily
			/>
		</PanelBody>
	);
}
