/**
 * edit.js — Block editor component for sgs/product-faq.
 *
 * NO-INLINE + NO-WRAPPER (per-block no-inline migration contract §A/§B/§B3):
 * no ContainerWrapperControls. Wrapper controls are local and bind to the
 * OBJECT-shaped box families via ResponsiveBoxControl, mirroring sgs/quote +
 * sgs/brand-strip. `padding` and `margin` are each ONE tier-of-boxes object attr
 * {desktop,tablet,mobile}, each tier a {top,right,bottom,left} box.
 * Border/colour/typography stay on the native WP Border/Color/Typography
 * inspector panels.
 *
 * Editor canvas preview mirrors render.php's scoped-CSS output via inline
 * style on the SAME root element for padding/margin/border-radius/width
 * (the editor canvas is allowed to use inline style for live preview — only
 * the SAVED/RENDERED frontend output must be inline-free, and this block is
 * dynamic (render.php), so nothing here is persisted to post_content).
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	RichText,
	useSettings,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl } from '@wordpress/components';
import {
	ResponsiveBoxControl,
	SgsColourPanel,
	SgsLengthControl,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
	TypographyControls,
	ResponsiveBoxControls,
	colourRulesCss,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	backgroundPaintPreview,
	colourVar,
	resolveTextColourPreviewStyle,
	typographyPreviewStyle,
	usePreviewTier,
	textIndentPreviewCss,
	typographyPreviewCss,
	boxPreview,
} from '../../utils';
import { RICH_TEXT_FREE_TEXT_NO_LINK } from '../../utils/rich-text-formats';

const HEADING_LEVEL_OPTIONS = [
	{ label: __( 'Heading 2', 'sgs-blocks' ), value: 'h2' },
	{ label: __( 'Heading 3', 'sgs-blocks' ), value: 'h3' },
	{ label: __( 'Heading 4', 'sgs-blocks' ), value: 'h4' },
	{ label: __( 'Paragraph (not a heading)', 'sgs-blocks' ), value: 'p' },
];

const ICON_POSITION_OPTIONS = [
	{ label: __( 'Right', 'sgs-blocks' ), value: 'right' },
	{ label: __( 'Left', 'sgs-blocks' ), value: 'left' },
];

const TEMPLATE = [
	[ 'sgs/product-faq-item', {} ],
	[ 'sgs/product-faq-item', {} ],
];

const LENGTH_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
	{ value: '%', label: '%', default: 0 },
];

// Editor preview of the root element at the previewed device tier: the box
// (padding, margin, border, radius), the fill, the text colour and typography,
// plus the SGS kept-scalar width family. Mirrors render.php's scoped output.
function buildWrapperStyle( attributes, tier, palette ) {
	const {
		maxWidth,
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
	} = attributes;
	const wrapperStyle = {
		...boxPreview( attributes, tier, palette ),
		...typographyPreviewStyle( attributes, '', tier ),
		...backgroundPaintPreview(
			backgroundColour,
			backgroundColourGradient,
			palette
		),
	};

	// gap-closure — textColourGradient sibling wins when set+valid,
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

	if ( maxWidth ) {
		wrapperStyle.maxWidth = maxWidth;
		wrapperStyle.marginInline = 'auto';
	}

	return wrapperStyle;
}

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		heading,
		headingLevel,
		iconPosition,
		maxWidth,
		textColour,
		textColourGradient,
		backgroundColour,
		backgroundColourGradient,
	} = attributes;

	const ALLOWED_HEADING_LEVELS = [ 'h2', 'h3', 'h4', 'p' ];
	const HeadingTag = ALLOWED_HEADING_LEVELS.includes( headingLevel )
		? headingLevel
		: 'h2';

	// Contrast check for border colour — warn if border fails WCAG AA contrast
	// against the FAQ wrapper's own background. When the background is a gradient,
	// comparing against the flat colour would compare against a surface that
	// isn't rendered — skip the check entirely in that case.
	const faqContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	const previewTier = usePreviewTier();
	const indentPreviewCss = textIndentPreviewCss(
		attributes,
		'',
		`#block-${ clientId }`,
		previewTier
	);
	// The `question` family paints every sgs/product-faq-item <summary>, which the
	// CHILD block's canvas renders, not this one. An inline style cannot reach
	// another block's element, so the canvas gets a scoped rule instead - the same
	// reason the text-indent preview above is a rule. Mirrors render.php's own
	// `question` descendant selector.
	const questionPreviewCss = typographyPreviewCss(
		attributes,
		'question',
		`#block-${ clientId } .sgs-product-faq-item__question`,
		previewTier
	);
	const [ palette ] = useSettings( 'color.palette' );
	const itemSel = `#block-${ clientId } .sgs-product-faq-item`;
	const questionColourPreviewCss = colourRulesCss( palette, [
		[
			`${ itemSel }__question`,
			{
				color: attributes.questionColour,
				'background-color': attributes.questionBackgroundColour,
			},
		],
		[ `${ itemSel }__chevron`, { color: attributes.chevronColour } ],
	] );
	const blockProps = useBlockProps( {
		className: 'sgs-product-faq',
		style: buildWrapperStyle( attributes, previewTier, palette ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'sgs-product-faq__items' },
		{
			allowedBlocks: [ 'sgs/product-faq-item' ],
			template: TEMPLATE,
		}
	);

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
					{
						key: 'question',
						label: __( 'Question text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.questionColour,
								onChange: ( val ) =>
									setAttributes( { questionColour: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.questionColourHover,
								onChange: ( val ) =>
									setAttributes( { questionColourHover: val ?? '' } ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.questionColourOpen,
								onChange: ( val ) =>
									setAttributes( { questionColourOpen: val ?? '' } ),
							},
						],
					},
					{
						key: 'questionBackground',
						label: __( 'Question background colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.questionBackgroundColour,
								onChange: ( val ) =>
									setAttributes( { questionBackgroundColour: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.questionBackgroundColourHover,
								onChange: ( val ) =>
									setAttributes( { questionBackgroundColourHover: val ?? '' } ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.questionBackgroundColourOpen,
								onChange: ( val ) =>
									setAttributes( { questionBackgroundColourOpen: val ?? '' } ),
							},
						],
					},
					{
						key: 'chevron',
						label: __( 'Arrow colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.chevronColour,
								onChange: ( val ) =>
									setAttributes( { chevronColour: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.chevronColourHover,
								onChange: ( val ) =>
									setAttributes( { chevronColourHover: val ?? '' } ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.chevronColourOpen,
								onChange: ( val ) =>
									setAttributes( { chevronColourOpen: val ?? '' } ),
							},
						],
					},
				] }
			/>
			<InspectorControls>
				<PanelBody initialOpen title={ __( 'FAQ Settings', 'sgs-blocks' ) }>
					<SelectControl
						label={ __( 'Heading level', 'sgs-blocks' ) }
						value={ headingLevel }
						options={ HEADING_LEVEL_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { headingLevel: val } )
						}
						help={ __(
							'Pick the level that fits your page outline — usually H2 on a product page.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __( 'Icon position', 'sgs-blocks' ) }
						value={ iconPosition }
						options={ ICON_POSITION_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { iconPosition: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Structured data (SEO)', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<p className="sgs-product-faq__schema-help">
						{ __(
							'This block automatically outputs FAQPage structured data, which improves AI search citation and Bing visibility. All FAQ blocks on a page are merged into one set of structured data. Keep answers factual and descriptive.',
							'sgs-blocks'
						) }
					</p>
				</PanelBody>

				{ /* Typography — replaces the old WP-native supports.typography
				    (fontSize/lineHeight only) with the shared TypographyControls
				    component + sgs_typography_css_rule() render.php helper
				    (full-replacement track). Two targets: Content (root
				    prefix "", the section) and Question (prefix "question", every
				    question summary in this FAQ, painted by render.php through a
				    descendant selector). */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'content',
								label: __( 'Content', 'sgs-blocks' ),
								prefix: '',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showTextIndent: true,
								showWritingMode: true,
							},
							{
								key: 'question',
								label: __( 'Question', 'sgs-blocks' ),
								prefix: 'question',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
						] }
					/>
				</PanelBody>

				{ /* ---- Wrapper (width + responsive box families) ----
				   padding/margin are each a single block-owned tier-object
				   attr { desktop, tablet, mobile }, written via
				   ResponsiveOverride + SgsBoxControl; read directly by this
				   block's render.php. Border/colour stay on the native WP
				   panels. */ }
				<PanelBody
					title={ __( 'Wrapper', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsLengthControl
						presets={ false }
						label={ __( 'Outer max-width', 'sgs-blocks' ) }
						value={ maxWidth || '' }
						units={ LENGTH_UNITS }
						onChange={ ( val ) =>
							setAttributes( { maxWidth: val ?? '' } )
						}
						help={ __(
							'Exact CSS length, e.g. 1200px. Leave blank for no cap.',
							'sgs-blocks'
						) }
					/>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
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
						contrastAgainst={ faqContrastAgainst }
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

			<section { ...blockProps }>
				{ indentPreviewCss && <style>{ indentPreviewCss }</style> }
				{ questionPreviewCss && <style>{ questionPreviewCss }</style> }
				{ questionColourPreviewCss && (
					<style>{ questionColourPreviewCss }</style>
				) }
				<RichText
					tagName={ HeadingTag }
					className="sgs-product-faq__heading"
					value={ heading }
					onChange={ ( val ) => setAttributes( { heading: val } ) }
					placeholder={ __(
						'Frequently Asked Questions',
						'sgs-blocks'
					) }
					allowedFormats={ RICH_TEXT_FREE_TEXT_NO_LINK }
				/>
				<div { ...innerBlocksProps } />
			</section>
		</>
	);
}
