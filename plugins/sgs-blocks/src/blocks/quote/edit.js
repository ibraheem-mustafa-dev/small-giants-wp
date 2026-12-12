/**
 * edit.js — Block editor component for sgs/quote.
 *
 * ONE content model mirroring WordPress core/quote (Bean-agreed 2026-07-05):
 * - Body = InnerBlocks children (multi-paragraph, natively editable — the
 *   client types/adds/removes paragraphs the normal WP way, same as any
 *   other InnerBlocks-bearing composite).
 * - Attribution = ONE typed string attr (RichText, not a child block) with
 *   its own typography controls.
 *
 * Body typography/colour lives on the CHILD sgs/text blocks (HC2, D192:
 * "parent owns LAYOUT, child owns TYPOGRAPHY" for InnerBlocks composites) —
 * this parent has no body-slot styling controls any more.
 *
 * NO-INLINE + NO-WRAPPER (LOCKED per-block no-inline migration contract
 * §A/§B/§B3, 2026-07-09): the <blockquote> IS the block root — no wrapper
 * <div>, no SGS_Container_Wrapper delegation. Editor canvas preview mirrors
 * render.php's scoped-CSS output via inline style on the SAME root element
 * (the editor canvas is allowed to use inline style for live preview — only
 * the SAVED/RENDERED frontend output must be inline-free, and this block is
 * dynamic (render.php), so nothing here is persisted to post_content).
 *
 * Provides editing surfaces for:
 * - Body paragraphs (native InnerBlocks — sgs/text children)
 * - Attribution string (single RichText + tag select) + its typography
 * - Wrapper (background, border, radius, shadow, padding, margin, width)
 * - Hover state (scale, colour, background, shadow)
 * - Inherit style toggle
 *
 * Primary use case is converter-emitted; the editor just needs to register
 * cleanly and allow manual authoring when needed.
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	RichText,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	ResponsiveControl,
	ResponsiveOverride,
	ResponsiveBoxControl,
	SgsColourPanel,
	textRow,
	ShadowControl,
	shadowAttrKeys,
	SgsLengthControl,
	TypographyControls,
	SgsBorderControl,
	LinkUnderlineControl,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	colourVar,
	resolveTextColourPreviewStyle,
	linkColourPreviewCss,
	linkUnderlinePreviewCss,
	usePreviewTier,
	typographyPreviewStyle,
	tierBoxLonghands,
	backgroundPaintPreview,
	resolveTier,
	sgsBorderPreview,
} from '../../utils';
import { cssLengthValue } from '../../utils/css-length';
import { fontFamilyCssValue } from '../../utils/typography-preview';
import { composeShadow } from '../../utils/shadow-layers';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import { RICH_TEXT_BODY } from '../../utils/rich-text-formats';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Default InnerBlocks template — seeds one editable body paragraph. The slot
// stays OPEN (no allowedBlocks lock) so an operator, or the cloning converter
// routing a draft paragraph/heading into the quote, can add further sgs/text
// (or other text-capable) children (mirrors sgs/notice-banner's FR-22-6 model).
const QUOTE_BODY_TEMPLATE = [
	[ 'sgs/text', { text: __( 'Body paragraph…', 'sgs-blocks' ), tag: 'p' } ],
];

const ATTRIB_TAG_OPTIONS = [
	{ label: __( 'footer', 'sgs-blocks' ), value: 'footer' },
	{ label: __( 'div', 'sgs-blocks' ), value: 'div' },
	{ label: __( 'cite', 'sgs-blocks' ), value: 'cite' },
];

const MARGIN_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
];

const LENGTH_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
	{ value: '%', label: '%', default: 0 },
];

// ---------------------------------------------------------------------------
// Editor preview style builder — desktop styles only; responsive via PHP
// ---------------------------------------------------------------------------

function buildWrapperStyle( attributes, tier ) {
	const {
		padding,
		margin,
		inheritStyle,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		maxWidth,
	} = attributes;

	if ( inheritStyle ) {
		return {};
	}

	const wrapperStyle = {};

	Object.assign(
		wrapperStyle,
		backgroundPaintPreview(
			attributes.backgroundColour,
			attributes.backgroundColourGradient
		)
	);
	const shadowPreview = composeShadow(
		attributes.boxShadow,
		attributes.boxShadowColour
	);
	if ( shadowPreview ) {
		wrapperStyle.boxShadow = shadowPreview;
	}

	Object.assign(
		wrapperStyle,
		sgsBorderPreview(
			{
				widthValues: borderWidth,
				styleValue: borderStyle,
				colourValue: borderColour,
				colourGradientValue: borderColourGradient,
				radiusValues: attributes.borderRadius,
			},
			tier,
			undefined
		)
	);

	Object.assign(
		wrapperStyle,
		tierBoxLonghands( padding, tier, 'padding' ),
		tierBoxLonghands( margin, tier, 'margin' )
	);

	if ( maxWidth ) {
		wrapperStyle.maxWidth = maxWidth;
	}

	return wrapperStyle;
}

function buildAttribStyle( attributes, tier ) {
	const {
		attributionColour,
		attributionColourGradient,
		attributionMarginTop,
	} = attributes;
	const style = {
		...resolveTextColourPreviewStyle(
			attributionColour,
			attributionColourGradient,
			( val ) => ( /^#|^rgb|^hsl/.test( val ) ? val : colourVar( val ) )
		),
	};
	Object.assign(
		style,
		typographyPreviewStyle( attributes, 'attribution', tier )
	);
	// attributionMarginTop holds a length per device; a narrower device
	// inherits the wider one, as the front-end media rules do.
	const marginTop = cssLengthValue(
		resolveTier( attributionMarginTop, tier ).value
	);
	if ( '' !== marginTop ) {
		style.marginTop = marginTop;
	}
	return style;
}

// ---------------------------------------------------------------------------
// Edit component
// ---------------------------------------------------------------------------

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		style,
		attribution,
		attributionTag,
		attributionEnabled,
		quoteMarkGlyph,
		quoteMarkColour,
		quoteMarkSize,
		quoteMarkFontWeight,
		quoteMarkFontFamily,
		attributionLinkColour,
		attributionLinkColourHover,
		attributionLinkColourGradient,
		attributionLinkColourHoverGradient,
		attributionLinkUnderline,
		attributionLinkUnderlineThickness,
		attributionLinkUnderlineColour,
		attributionLinkUnderlineColourHover,
		attributionLinkUnderlineOffset,
		// attributionFontSize / attributionMarginTop are TIER OBJECTS
		// {desktop,tablet,mobile} as of Spec 35 pass 3b (2026-08-11) — the
		// *Tablet/*Mobile siblings no longer exist.
		attributionFontSize,
		attributionFontSizeUnit,
		attributionFontWeight,
		attributionFontFamily,
		attributionFontStyle,
		attributionTextDecoration,
		attributionTextTransform,
		attributionLineHeight,
		attributionLineHeightUnit,
		attributionMarginTop,
		backgroundColour,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourHover,
		borderColourHoverGradient,
		borderColourGradient,
		boxShadow,
		boxShadowHover,
		boxShadowColour,
		boxShadowColourHover,
		textColourHover,
		textColourHoverGradient,
		backgroundColourHover,
		backgroundColourGradient,
		backgroundColourHoverGradient,
		maxWidth,
		inheritStyle,
	} = attributes;

	// Contrast check for border colour — warn if border fails WCAG AA contrast
	// against the quote's own background. When the background is a gradient,
	// comparing against the flat colour would compare against a surface that
	// isn't rendered — skip the check entirely in that case.
	const quoteContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	// Contract §B3: NO wrapper <div> — the <blockquote> IS the block root
	// (matches render.php). It carries the block class + the wrapper preview
	// style, so the canvas mirrors the scoped frontend output.
	// Editor-canvas preview scope for the attribution link-colour CSS below
	// (Task 3, 2026-09-07). Extended to include gradient params (2026-09-07).
	const linkPreviewUid = `sgs-quote-link-preview-${ clientId }`;
	const linkPreviewCss =
		linkUnderlinePreviewCss(
			`.${ linkPreviewUid } .wp-block-sgs-quote__attribution`,
			{
				mode: attributionLinkUnderline,
				thickness: attributionLinkUnderlineThickness,
				colour: attributionLinkUnderlineColour,
				colourHover: attributionLinkUnderlineColourHover,
				offset: attributionLinkUnderlineOffset,
				linkGradient: attributionLinkColourGradient,
			}
		) +
		linkColourPreviewCss(
			`.${ linkPreviewUid } .wp-block-sgs-quote__attribution`,
			attributionLinkColour,
			attributionLinkColourHover,
			attributionLinkColourGradient,
			attributionLinkColourHoverGradient
		);

	const previewTier = usePreviewTier();
	const blockProps = useBlockProps( {
		as: 'blockquote',
		className: [ 'wp-block-sgs-quote', linkPreviewUid ].join( ' ' ),
		style: buildWrapperStyle( attributes, previewTier ),
	} );

	// Body = native InnerBlocks (mirrors core/quote) — the wrapping element
	// (blockquote) hosts the children directly, no extra body-row markup.
	// `children` is pulled out and rendered explicitly (see canvas below) so
	// the attribution RichText can sit alongside it as a flat sibling — a
	// literal spread would let innerBlocksProps.children silently win over
	// the RichText. blockProps goes in, so its class list, style and ref merge
	// with the inner-blocks props (a second spread would replace the root's
	// classes with the layout class alone).
	const { children: innerBlocksChildren, ...innerBlocksRest } =
		useInnerBlocksProps( blockProps, {
			template: QUOTE_BODY_TEMPLATE,
		} );

	const attribStyle = buildAttribStyle( attributes, previewTier );

	// The decorative quote mark: colour, per-device size, weight and font, as render.php prints them.
	const markStyle = {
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

	// attributionFontSize / attributionMarginTop are TIER OBJECTS as of Spec 35
	// pass 3b (2026-08-11) — ONE attr each, holding {desktop,tablet,mobile}. The
	// per-breakpoint attr-key maps that used to live here are gone with the flat
	// siblings they addressed; the controls below use <ResponsiveOverride>,
	// which reads and writes the object itself (mirrors the maxWidth control).

	// `maxWidth` is a TIER OBJECT as of Spec 35 pass 2 (2026-08-11) — ONE attr
	// holding {desktop,tablet,mobile}. The per-breakpoint attr-key map that used
	// to live here is gone with the flat siblings it addressed; the control below
	// uses <ResponsiveOverride>, which reads and writes the object itself.

	return (
		<>
			{ linkPreviewCss && <style>{ linkPreviewCss }</style> }
			{ /* D618/D609 — grouped, SGS-owned colour panel, rendered FIRST so it
			   sits at the top of the inspector (Styles tab). Replaces 5
			   scattered DesignTokenPicker rows below (Attribution's "Text
			   colour", Wrapper's "Background colour", Border's "Border
			   colour", Hover's "Text colour on hover" and "Background on
			   hover").
			   - "Background" pairs backgroundColour (normal) with
			     backgroundColourHover — both target the SAME root fill
			     (render.php: background-color on the root selector, and
			     root:hover/:focus-within for the hover rule).
			   - "Text colour (hover)" is genuinely HOVER-ONLY — textColourHover
			     has no matching base attr (body text colour is owned by the
			     child sgs/text blocks, per HC2 "parent owns layout, child owns
			     typography"; render.php only ever sets `color` inside the
			     `:hover,:focus-within` rule, never as a base declaration), so
			     this row has a single state whose key is 'hover', not 'normal'.
			   - "Attribution colour" and "Border colour" are single-state
			     (no hover pair exists for either in render.php). */ }
			{ /* Block-level "Text colour" row ADDED here (2026-08-16) — was the
			   native WP Text control (`supports.color.text`, now false so WP
			   no longer renders it as a separate panel); wired straight to
			   `style.color.text`, which render.php already reads manually
			   (lines ~225-227, wp_style_engine_get_styles(), scoped to the
			   block's own `.{uid}` root selector). Block-level "Background
			   colour" already existed below as a CUSTOM `backgroundColour`
			   attr/row (NOT the native path) — its native
			   `supports.color.background` sub-flag is also now false (it was
			   redundant with this existing row and had no render.php
			   consumer of its own), but the row itself is unchanged. */ }
			<SgsColourPanel
				rows={ [
					{
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: style?.color?.text,
								onChange: ( val ) =>
									setAttributes( {
										style: {
											...style,
											color: {
												...style?.color,
												text: val || undefined,
											},
										},
									} ),
								linked: true,
							},
						],
					},
					{
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: backgroundColour,
								onChange: ( val ) =>
									setAttributes( {
										backgroundColour: val ?? '',
									} ),
								linked: true,
								gradientValue: backgroundColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										backgroundColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: backgroundColourHover,
								onChange: ( val ) =>
									setAttributes( {
										backgroundColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: backgroundColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										backgroundColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'textColourHover',
						label: __( 'Text colour (hover)', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: textColourHover,
								onChange: ( val ) =>
									setAttributes( {
										textColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: textColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					textRow( {
						key: 'attributionColour',
						label: __( 'Attribution colour', 'sgs-blocks' ),
						attrs: {
							base: 'attributionColour',
							hover: 'attributionColourHover',
							gradient: 'attributionColourGradient',
							hoverGradient: 'attributionColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					{
						key: 'quote-mark',
						label: __( 'Quote mark colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: quoteMarkColour,
								onChange: ( val ) =>
									setAttributes( {
										quoteMarkColour: val ?? '',
									} ),
								linked: true,
							},
						],
					},
					{
						key: 'attributionLinkColour',
						label: __( 'Attribution link colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributionLinkColour,
								onChange: ( val ) =>
									setAttributes( {
										attributionLinkColour: val ?? '',
									} ),
								linked: true,
								gradientValue: attributionLinkColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										attributionLinkColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributionLinkColourHover,
								onChange: ( val ) =>
									setAttributes( {
										attributionLinkColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue:
									attributionLinkColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										attributionLinkColourHoverGradient:
											val ?? '',
									} ),
							},
						],
						after: (
							<LinkUnderlineControl
								mode={ attributionLinkUnderline }
								thickness={ attributionLinkUnderlineThickness }
								colour={ attributionLinkUnderlineColour }
								colourHover={
									attributionLinkUnderlineColourHover
								}
								offset={ attributionLinkUnderlineOffset }
								onModeChange={ ( val ) =>
									setAttributes( {
										attributionLinkUnderline: val,
									} )
								}
								onThicknessChange={ ( val ) =>
									setAttributes( {
										attributionLinkUnderlineThickness: val,
									} )
								}
								onColourChange={ ( val ) =>
									setAttributes( {
										attributionLinkUnderlineColour: val,
									} )
								}
								onColourHoverChange={ ( val ) =>
									setAttributes( {
										attributionLinkUnderlineColourHover:
											val,
									} )
								}
								onOffsetChange={ ( val ) =>
									setAttributes( {
										attributionLinkUnderlineOffset: val,
									} )
								}
							/>
						),
					},
				] }
			/>
			<InspectorControls>
				{ /* ---- Style ---- */ }
				<PanelBody initialOpen title={ __( 'Style', 'sgs-blocks' ) }>
					<ToggleControl
						label={ __(
							'Inherit parent styles (suppress wrapper styles)',
							'sgs-blocks'
						) }
						checked={ inheritStyle }
						onChange={ ( val ) =>
							setAttributes( { inheritStyle: val } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>

				{ /* ---- Attribution slot ---- */ }
				{ /* Object-valued (tiered) attrs are ordered LAST in this reset call
				   below, deliberately — a shared build-time detector
				   (check-editor-render-parity.js SIGNAL 2, checkCompanionExemption)
				   regex-parses a setAttributes() call-site's keys and cannot see
				   past a nested object-literal value. Keeping every scalar-valued
				   key ahead of the two object-valued resets lets the detector
				   correctly recognise the co-write group (attributionColour /
				   attributionMarginTop are both used outside InspectorControls, via
				   buildAttribStyle) and companion-exempt the rest — same runtime
				   result either way, order-independent. */ }
				<ToolsPanel
					label={ __( 'Attribution', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							attributionEnabled: true,
							attributionTag: 'footer',
							attributionColour: '',
							attributionColourGradient: '',
							attributionFontStyle: '',
							attributionFontWeight: '',
							attributionFontSizeUnit: 'px',
							attributionFontFamily: '',
							attributionTextDecoration: '',
							attributionTextTransform: '',
							attributionLineHeight: undefined,
							attributionLineHeightUnit: 'em',
							attributionFontSize: {},
							attributionMarginTop: {},
						} )
					}
				>
					<ToolsPanelItem
						label={ __( 'Show attribution', 'sgs-blocks' ) }
						hasValue={ () => attributionEnabled !== true }
						onDeselect={ () =>
							setAttributes( { attributionEnabled: true } )
						}
						isShownByDefault
					>
						<ToggleControl
							label={ __( 'Show attribution', 'sgs-blocks' ) }
							checked={ attributionEnabled }
							onChange={ ( val ) =>
								setAttributes( { attributionEnabled: val } )
							}
							__nextHasNoMarginBottom
						/>
					</ToolsPanelItem>
					{ attributionEnabled && (
						<>
							<ToolsPanelItem
								label={ __( 'HTML tag', 'sgs-blocks' ) }
								hasValue={ () => attributionTag !== 'footer' }
								onDeselect={ () =>
									setAttributes( {
										attributionTag: 'footer',
									} )
								}
							>
								<SelectControl
									label={ __( 'HTML tag', 'sgs-blocks' ) }
									value={ attributionTag }
									options={ ATTRIB_TAG_OPTIONS }
									onChange={ ( val ) =>
										setAttributes( { attributionTag: val } )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							</ToolsPanelItem>
							{ /* Attribution text colour moved to the top-level SgsColourPanel
							   (D618/D621) — "Attribution colour" row. */ }

							{ /* Attribution typography (font size/weight/style/family/
							   decoration/transform/line-height) — rebuilt onto the shared
							   TypographyControls component (Bean FP-13), matching
							   sgs/testimonial's `name` prefix pattern, rather than the
							   bespoke controls this used to hand-roll. One shared UI,
							   one shared render.php helper (sgs_typography_css_rule). */ }
							<ToolsPanelItem
								label={ __( 'Typography', 'sgs-blocks' ) }
								hasValue={ () =>
									!! attributionFontFamily ||
									!! attributionFontWeight ||
									!! attributionFontStyle ||
									!! attributionTextDecoration ||
									!! attributionTextTransform ||
									attributionLineHeight != null ||
									attributionFontSize?.desktop != null ||
									attributionFontSize?.tablet != null ||
									attributionFontSize?.mobile != null
								}
								onDeselect={ () =>
									setAttributes( {
										attributionFontFamily: '',
										attributionFontWeight: '',
										attributionFontStyle: '',
										attributionTextDecoration: '',
										attributionTextTransform: '',
										attributionLineHeight: undefined,
										attributionLineHeightUnit: 'em',
										attributionFontSize: {},
										attributionFontSizeUnit: 'px',
									} )
								}
								isShownByDefault
							>
								<TypographyControls
									fontSizePresets
									showLetterSpacing
									showTextAlign
									showTextWrap
									showTextStroke
									showTextColumns
									showWritingMode
									attributes={ attributes }
									setAttributes={ setAttributes }
									prefix="attribution"
									showSize
									showWeight
									showStyle
									showLineHeight
									showFontFamily
									showDecoration
									showTransform
									showResponsive
								/>
							</ToolsPanelItem>

							{ /* Attribution margin-top: one length per device (attributionMarginTop),
							   the same length box on every device. */ }
							<ToolsPanelItem
								label={ __(
									'Margin-top (gap above attribution)',
									'sgs-blocks'
								) }
								hasValue={ () =>
									attributionMarginTop?.desktop != null ||
									attributionMarginTop?.tablet != null ||
									attributionMarginTop?.mobile != null
								}
								onDeselect={ () =>
									setAttributes( {
										attributionMarginTop: {},
									} )
								}
							>
								<ResponsiveOverride
									label={ __(
										'Margin-top (gap above attribution)',
										'sgs-blocks'
									) }
									value={ attributionMarginTop }
									onChange={ ( obj ) =>
										setAttributes( {
											attributionMarginTop: obj,
										} )
									}
								>
									{ ( {
										ownValue,
										effectiveValue,
										inherited,
										setOwnValue,
									} ) => (
										<SgsLengthControl
											label={ __(
												'Margin-top',
												'sgs-blocks'
											) }
											hideLabelFromVision
											value={ ownValue || '' }
											placeholder={
												inherited
													? effectiveValue || ''
													: ''
											}
											units={ MARGIN_UNITS }
											onChange={ ( v ) =>
												setOwnValue( v || '' )
											}
											presets={ false }
										/>
									) }
								</ResponsiveOverride>
							</ToolsPanelItem>
						</>
					) }
				</ToolsPanel>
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
						onChange={ ( val ) =>
							setAttributes( { quoteMarkGlyph: val } )
						}
					/>
					<ResponsiveOverride
						label={ __( 'Quote mark size', 'sgs-blocks' ) }
						value={ quoteMarkSize }
						onChange={ ( obj ) =>
							setAttributes( { quoteMarkSize: obj } )
						}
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
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* ---- Wrapper ---- */ }
				{ ! inheritStyle && (
					<PanelBody
						title={ __( 'Wrapper', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ToolsPanel
							className="sgs-nested-tools-panel"
							label={ __( 'Wrapper', 'sgs-blocks' ) }
							resetAll={ () =>
								setAttributes( {
									backgroundColour: '',
									boxShadow: '',
									boxShadowColour: '',
									boxShadowHover: '',
									boxShadowColourHover: '',
									padding: {},
									margin: {},
									maxWidth: {},
								} )
							}
						>
							{ /* Background colour moved to the top-level SgsColourPanel
							   (D618/D621) — "Background colour" row (paired with its
							   hover state). */ }

							<ToolsPanelItem
								label={ __( 'Box shadow', 'sgs-blocks' ) }
								hasValue={ () =>
									!! boxShadow || !! attributes.boxShadowHover
								}
								onDeselect={ () =>
									setAttributes( {
										boxShadow: '',
										boxShadowColour: '',
										boxShadowHover: '',
										boxShadowColourHover: '',
									} )
								}
							>
								{ /* ONE tabbed Normal/Hover mount (Wave A1 ShadowControl
								   redesign, 2026-09-07) — replaces the two independent
								   mounts previously split across the Settings tab's
								   Hover panel and this Styles-tab Wrapper panel. Shape
								   AND colour are now per-state. */ }
								<ShadowControl
									label={ __( 'Box shadow', 'sgs-blocks' ) }
									attributes={ attributes }
									setAttributes={ setAttributes }
									attrNames={ shadowAttrKeys( 'boxShadow', {
										hover: true,
										hoverColour: true,
									} ) }
								/>
							</ToolsPanelItem>

							{ /* Width — outer maxWidth (kept-scalar, responsive) + content
							   band width (kept-scalar). Contract §C. */ }
							<ToolsPanelItem
								label={ __( 'Outer max-width', 'sgs-blocks' ) }
								hasValue={ () =>
									!! (
										maxWidth &&
										Object.values( maxWidth ).some(
											( v ) =>
												v !== undefined &&
												v !== null &&
												v !== ''
										)
									)
								}
								onDeselect={ () =>
									setAttributes( { maxWidth: {} } )
								}
							>
								<ResponsiveOverride
									label={ __(
										'Outer max-width',
										'sgs-blocks'
									) }
									value={ maxWidth }
									onChange={ ( obj ) =>
										setAttributes( { maxWidth: obj } )
									}
								>
									{ ( {
										ownValue,
										effectiveValue,
										inherited,
										setOwnValue,
									} ) => (
										<SgsLengthControl
											label={ __(
												'Max-width',
												'sgs-blocks'
											) }
											hideLabelFromVision
											value={ ownValue || '' }
											placeholder={
												inherited
													? effectiveValue || ''
													: ''
											}
											units={ LENGTH_UNITS }
											onChange={ ( val ) =>
												setOwnValue( val ?? '' )
											}
											help={ __(
												'Leave blank for no cap — on tablet or mobile, blank inherits the tier above.',
												'sgs-blocks'
											) }
											presets={ false }
										/>
									) }
								</ResponsiveOverride>
							</ToolsPanelItem>
						</ToolsPanel>
						<ResponsiveBoxControls
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					</PanelBody>
				) }

				{ /* ---- Border ---- Box-object interface contract §1/§5: borderWidth
				   is an SGS custom object attr (base only, no tiers); border-radius
				   routes to WP-native style.border.radius (base only — the block
				   declares __experimentalBorder.__experimentalSkipSerialization so it
				   serialises scoped, not inline). */ }
				{ ! inheritStyle && (
					<PanelBody
						title={ __( 'Border', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						{ /* Task 0 (2026-08-27) — one composite row (width/style/colour)
						   mirroring native's BorderBoxControl layout, matching
						   sgs/product-card. borderColour has a Hover pair on this
						   block (no hover-gradient attr), so the colour slot uses the
						   multi-state form. Border-radius stays WP-native (below,
						   unchanged) — the block declares
						   __experimentalBorder.__experimentalSkipSerialization so it
						   serialises scoped, not inline. */ }
						<SgsBorderControl
							widthValues={ borderWidth ?? {} }
							onWidthChange={ ( next ) =>
								setAttributes( { borderWidth: next } )
							}
							widthPresets={ [ '10', '20', '30' ] }
							styleValue={ borderStyle }
							onStyleChange={ ( val ) =>
								setAttributes( { borderStyle: val } )
							}
							colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
							colourStates={ [
								{
									key: 'normal',
									label: __( 'Normal', 'sgs-blocks' ),
									value: borderColour,
									onChange: ( val ) =>
										setAttributes( {
											borderColour: val ?? '',
										} ),
									linked: true,
									gradientValue: borderColourGradient,
									onGradientChange: ( val ) =>
										setAttributes( {
											borderColourGradient: val ?? '',
										} ),
								},
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: borderColourHover,
									onChange: ( val ) =>
										setAttributes( {
											borderColourHover: val ?? '',
										} ),
									linked: true,
									gradientValue: borderColourHoverGradient,
									onGradientChange: ( val ) =>
										setAttributes( {
											borderColourHoverGradient:
												val ?? '',
										} ),
								},
							] }
							styleOptions={ ALL_BORDER_STYLES }
							contrastAgainst={ quoteContrastAgainst }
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
				) }
			</InspectorControls>

			{ /* Canvas — body children (InnerBlocks) + attribution (RichText) sit as
			     FLAT siblings directly inside <blockquote>, mirroring render.php's
			     `$content . $attribution_html` structure. innerBlocksProps.children
			     is destructured out and rendered explicitly alongside the RichText
			     sibling — spreading innerBlocksProps as-is would make its internal
			     `children` win over literal JSX children and drop the RichText.
			     Contract §B3: NO wrapper div — the merged block props spread straight
			     onto the <blockquote>, which IS the block root. */ }
			<blockquote { ...innerBlocksRest }>
				{ quoteMarkGlyph && (
					<span
						className="wp-block-sgs-quote__mark"
						style={ markStyle }
						aria-hidden="true"
					>
						{ quoteMarkGlyph.trim().slice( 0, 8 ) }
					</span>
				) }
				{ innerBlocksChildren }
				{ attributionEnabled && (
					<RichText
						tagName={ attributionTag }
						className="wp-block-sgs-quote__attribution"
						style={ attribStyle }
						value={ attribution }
						onChange={ ( val ) =>
							setAttributes( { attribution: val } )
						}
						placeholder={ __( '— Attribution…', 'sgs-blocks' ) }
						allowedFormats={ RICH_TEXT_BODY }
					/>
				) }
			</blockquote>
		</>
	);
}
