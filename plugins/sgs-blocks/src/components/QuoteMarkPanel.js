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
 * The mark's look as render.php prints it, for the editor canvas.
 *
 * @param {Object} attributes  Block attributes.
 * @param {string} previewTier The device tier the canvas shows.
 * @return {Object} Inline style for the canvas element.
 */
export function quoteMarkPreviewStyle( attributes, previewTier ) {
	const {
		quoteMarkColour,
		quoteMarkSize,
		quoteMarkFontWeight,
		quoteMarkFontFamily,
	} = attributes;
	return {
		...( quoteMarkColour && {
			color: colourVar( quoteMarkColour ) || quoteMarkColour,
		} ),
		fontSize:
			cssLengthValue(
				resolveTier( quoteMarkSize, previewTier, '' ).value ?? ''
			) || undefined,
		fontWeight: quoteMarkFontWeight || undefined,
		fontFamily: fontFamilyCssValue( quoteMarkFontFamily ),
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
 * The mark on the editor canvas (nothing when no glyph is set), at most 8 characters as render.php prints it.
 *
 * @param {Object} props
 * @param {Object} props.attributes  Block attributes.
 * @param {string} props.previewTier The device tier the canvas shows.
 * @param {string} props.className   The block's mark class (`sgs-testimonial__mark`).
 * @return {JSX.Element|null} The mark.
 */
export function QuoteMarkGlyph( { attributes, previewTier, className } ) {
	const { quoteMarkGlyph } = attributes;
	if ( ! quoteMarkGlyph ) {
		return null;
	}
	return (
		<span
			className={ className }
			style={ quoteMarkPreviewStyle( attributes, previewTier ) }
			aria-hidden="true"
		>
			{ quoteMarkGlyph.trim().slice( 0, 8 ) }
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
