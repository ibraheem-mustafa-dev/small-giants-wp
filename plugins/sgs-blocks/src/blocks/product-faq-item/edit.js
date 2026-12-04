import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	RichText,
	InspectorControls,
} from '@wordpress/block-editor';
import { PanelBody, ToggleControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import {
	SgsColourPanel,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	colourVar,
	resolveTextColourPreviewStyle,
	sgsBorderPreview,
} from '../../utils';
import { RICH_TEXT_FREE_TEXT_NO_LINK } from '../../utils/rich-text-formats';

const CHEVRON_SVG = (
	<svg
		width="20"
		height="20"
		viewBox="0 0 24 24"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<path
			d="M6 9l6 6 6-6"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	</svg>
);

// NO-INLINE migration (2026-07-10): color + __experimentalBorder now declare
// __experimentalSkipSerialization, so useBlockProps() no longer auto-applies
// them in the editor canvas either — reproduce a desktop-only preview here
// (matches sgs/quote + sgs/brand-strip's editor preview pattern).
function buildWrapperStyle( attributes ) {
	const {
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		borderRadius,
	} = attributes;
	const wrapperStyle = {};

	// D635-pattern migration: background/text preview now reads the flat
	// backgroundColour/textColour attrs (SgsColourPanel) instead of
	// style.color.background/.text (supports.color.background/.text are now
	// false). Mirrors sgs/quote's buildWrapperStyle.
	// D636 gap-closure — textColourGradient sibling wins when set+valid,
	// switching the preview to the background-clip:text shape (matches
	// render.php's sgs_resolve_text_colour_or_gradient()/sgs_text_colour_decl()).
	Object.assign(
		wrapperStyle,
		resolveTextColourPreviewStyle(
			textColour,
			textColourGradient,
			( val ) => ( /^#|^rgb|^hsl/.test( val ) ? val : colourVar( val ) )
		)
	);
	if ( backgroundColour ) {
		wrapperStyle.backgroundColor = /^#|^rgb|^hsl/.test( backgroundColour )
			? backgroundColour
			: colourVar( backgroundColour );
	}
	if ( backgroundColourGradient ) {
		wrapperStyle.backgroundImage = backgroundColourGradient;
	}

	// border* are block-private attrs (SgsBorderControl, D876/D881 standard) —
	// not WP-native style.border.* (undeclared in block.json, silently
	// discarded by WordPress — check-undeclared-attrs finding).
	Object.assign(
		wrapperStyle,
		sgsBorderPreview( {
			widthValues: borderWidth,
			styleValue: borderStyle,
			colourValue: borderColour,
			colourGradientValue: borderColourGradient,
			radiusValues: borderRadius,
		} )
	);

	return wrapperStyle;
}

export default function Edit( { attributes, setAttributes, context } ) {
	const { question, isOpen, backgroundColour, backgroundColourGradient } =
		attributes;
	// Editor-canvas desync fix (CHECK A, 2026-08-13): this used to hardcode
	// useState( true ) with a comment justifying it as "always editable" —
	// which meant the `isOpen` ("Open by default") toggle had ZERO visible
	// effect in the editor regardless of its value, while it correctly drove
	// the real frontend <details open> state. Mirrors sgs/accordion-item's
	// own `useState( isOpen )` pattern (accordion-item/edit.js) — the item
	// still starts open/closed per the operator's setting, and remains
	// click-to-toggle for editing either way.
	const [ editorOpen, setEditorOpen ] = useState( isOpen );

	const iconPosition = context[ 'sgs/productFaqIconPosition' ] || 'right';

	const blockProps = useBlockProps( {
		className: 'sgs-product-faq-item',
		style: buildWrapperStyle( attributes ),
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{
			className: 'sgs-product-faq-item__answer',
			style: { display: editorOpen ? 'block' : 'none' },
		},
		{
			template: [
				[
					'sgs/text',
					{
						placeholder: __(
							'Write a clear, factual answer…',
							'sgs-blocks'
						),
					},
				],
			],
		}
	);

	const chevron = (
		<span
			className="sgs-product-faq-item__chevron"
			style={ editorOpen ? { transform: 'rotate(180deg)' } : undefined }
		>
			{ CHEVRON_SVG }
		</span>
	);

	// Contrast check for border colour — warn if border fails WCAG AA contrast
	// against the item's own background. When the background is a gradient,
	// comparing against the flat colour would compare against a surface that
	// isn't rendered — skip the check entirely in that case.
	const faqItemContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	return (
		<>
			{ /* D635-pattern migration: native Text/Background colour panel replaced
			    by flat backgroundColour/textColour attrs surfaced via the shared
			    SgsColourPanel (matches testimonial-slider/process-steps/quote/
			    heading/card-grid/text). Background row is now the FILL variant
			    (fillRow) — gradient + hover moved off the native panel
			    (supports.color.gradients was true, competing with this SGS panel)
			    onto block-private backgroundColour{Hover,Gradient,HoverGradient}
			    attrs, so capability is moved rather than lost. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					fillRow( {
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						attrs: {
							base: 'backgroundColour',
							hover: 'backgroundColourHover',
							gradient: 'backgroundColourGradient',
							hoverGradient: 'backgroundColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						attrs: {
							base: 'textColour',
							hover: 'textColourHover',
							gradient: 'textColourGradient',
							hoverGradient: 'textColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
				] }
			/>
			<InspectorControls>
				<PanelBody initialOpen title={ __( 'FAQ Item Settings', 'sgs-blocks' ) }>
					<ToggleControl
						label={ __( 'Open by default', 'sgs-blocks' ) }
						help={ __(
							'Show this answer expanded when the page first loads.',
							'sgs-blocks'
						) }
						checked={ isOpen }
						onChange={ ( val ) => setAttributes( { isOpen: val } ) }
						__nextHasNoMarginBottom
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						widthValues={ attributes.borderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourStates={ [
							{
								key: 'normal', label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.borderColour,
								onChange: ( val ) => setAttributes( { borderColour: val ?? '' } ),
								gradientValue: attributes.borderColourGradient,
								onGradientChange: ( val ) => setAttributes( { borderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover', label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.borderColourHover,
								onChange: ( val ) => setAttributes( { borderColourHover: val ?? '' } ),
								gradientValue: attributes.borderColourHoverGradient,
								onGradientChange: ( val ) => setAttributes( { borderColourHoverGradient: val ?? '' } ),
								linked: true,
							},
						] }
						contrastAgainst={ faqItemContrastAgainst }
						radiusValues={ {
							base: attributes.borderRadius?.desktop ?? {},
							tablet: attributes.borderRadius?.tablet ?? {},
							mobile: attributes.borderRadius?.mobile ?? {},
						} }
						onRadiusChange={ ( tier, next ) => {
							const key = tier === 'base' ? 'desktop' : tier;
							setAttributes( {
								borderRadius: {
									...attributes.borderRadius,
									[ key ]: next,
								},
							} );
						} }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
				<div
					className="sgs-product-faq-item__question"
					onClick={ () => setEditorOpen( ! editorOpen ) }
				>
					{ iconPosition === 'left' && chevron }
					<RichText
						tagName="span"
						className="sgs-product-faq-item__question-text"
						value={ question }
						onChange={ ( val ) =>
							setAttributes( { question: val } )
						}
						placeholder={ __( 'Type the question…', 'sgs-blocks' ) }
						allowedFormats={ RICH_TEXT_FREE_TEXT_NO_LINK }
						onClick={ ( e ) => e.stopPropagation() }
					/>
					{ iconPosition === 'right' && chevron }
				</div>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}
