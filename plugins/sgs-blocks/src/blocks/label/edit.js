import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	RichText,
} from '@wordpress/block-editor';
import { PanelBody, ToggleControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import {
	TypographyControls,
	ResponsiveBoxControls,
	SgsColourPanel,
	textRow,
	fillRow,
	SgsLengthControl,
	SgsBorderControl,
	LinkUnderlineControl,
	IconPicker,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	radiusTierValues,
	writeRadiusTier,
} from '../../shared/nav-menu-panels/border-radius-tier-props';
import { loadLucide } from '../../components/IconPicker';
import {
	colourVar,
	SGS_LENGTH_UNITS,
	sgsNormaliseLength,
	borderRadiusLonghands,
	resolveTextColourPreviewStyle,
	typographyPreviewStyle,
	linkUnderlinePreviewCss,
	usePreviewTier,
	tierBoxLonghands,
	isCssGradient,
	sgsBorderPreview,
} from '../../utils';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import { labelDotPreviewCss } from './dot-preview';
import EndShapePanel from './EndShapePanel';
import {
	labelEndShapeEnds,
	labelEndShapePreviewCss,
} from './end-shape-preview';
import { RICH_TEXT_LINK_ONLY } from '../../utils/rich-text-formats';
import SgsResetPanel from '../../components/SgsResetPanel';

/**
 * The typography attributes the shared panel owns, at their block.json defaults.
 * The Typography item's reset writes these; its `hasValue` compares against them.
 * `textColumns` has no default, so a reset clears it.
 */
const TYPOGRAPHY_DEFAULTS = {
	fontFamily: '',
	fontSize: { desktop: 12 },
	fontSizeUnit: 'px',
	fontWeight: '600',
	fontStyle: '',
	lineHeight: 1.2,
	lineHeightUnit: 'em',
	letterSpacing: 0.08,
	letterSpacingUnit: 'em',
	textTransform: 'uppercase',
	textDecoration: '',
	textAlign: {},
	textWrap: '',
	textColumns: undefined,
	writingMode: '',
};

/**
 * Whether any typography attribute differs from its default. fontSize is a
 * { desktop, tablet, mobile } object, so it is compared by tier.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when the Typography item holds a value.
 */
function hasTypographyValue( attributes ) {
	return Object.keys( TYPOGRAPHY_DEFAULTS ).some( ( key ) => {
		if ( 'fontSize' === key ) {
			const size =
				attributes.fontSize && 'object' === typeof attributes.fontSize
					? attributes.fontSize
					: {};
			return 12 !== size.desktop || !! size.tablet || !! size.mobile;
		}
		if ( 'textAlign' === key ) {
			return Object.values( attributes.textAlign || {} ).some( Boolean );
		}
		const value = attributes[ key ];
		const fallback = TYPOGRAPHY_DEFAULTS[ key ];
		if ( undefined === fallback ) {
			return undefined !== value && null !== value && '' !== value;
		}
		return value !== fallback;
	} );
}

/**
 * Build the editor-canvas preview style object for the label element.
 * This is editor-only convenience (mirrors sgs/heading) — the frontend
 * render.php emits every declaration into a scoped `.{uid}` <style> tag,
 * never inline (contract §A).
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Active device tier.
 * @return {Object} Style object for the label element.
 */
function buildStyle( attributes, tier ) {
	const {
		textColour,
		textColourGradient,
		backgroundColour,
		backgroundColourGradient,
		padding,
		margin,
		borderRadius,
		fullWidth,
		className,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
	} = attributes;
	const hasEndShape =
		Object.keys( labelEndShapeEnds( attributes ) ).length > 0;

	// margin and padding are TIER-OF-BOXES OBJECTS {desktop,tablet,mobile};
	// the preview shows the tier the editor is previewing.
	const marginLonghands = tierBoxLonghands( margin, tier, 'margin' );
	// Set sides only, as sgs_label_box_css_rule() prints them; an unset side keeps the stylesheet's value.
	const paddingLonghands = tierBoxLonghands( padding, tier, 'padding' );

	const previewStyle = {
		...resolveTextColourPreviewStyle(
			textColour,
			textColourGradient,
			colourVar
		),
		...typographyPreviewStyle( attributes, '', tier ),
		...marginLonghands,
		...paddingLonghands,
	};

	// Box (padding / background / radius) paints on VALUE-PRESENCE — mirrors
	// render.php's ungated helper (no pill gate). A shaped label paints its fill on
	// the cut `::after` layer instead (labelEndShapePreviewCss), so the root has none.
	if ( ! hasEndShape ) {
		previewStyle.backgroundColor =
			colourVar( backgroundColour ) || undefined;
		// Gradient sibling preview (colour-conformance FILL closeout, 2026-09-06) —
		// mirrors render.php's sgs_background_paint_decl() gradient-wins-when-set.
		if ( isCssGradient( backgroundColourGradient ) ) {
			previewStyle.backgroundImage = backgroundColourGradient;
		}
	}
	// The border, as the shared border panel's twin paints it. With an end shape the
	// root keeps its border widths with a clear colour; the border paints on the cut
	// `::after` layer (labelEndShapePreviewCss).
	Object.assign(
		previewStyle,
		sgsBorderPreview(
			{
				widthValues: borderWidth,
				styleValue: borderStyle,
				colourValue: borderColour,
				colourGradientValue: borderColourGradient,
				radiusValues: borderRadius,
			},
			tier
		)
	);
	if ( hasEndShape ) {
		delete previewStyle.borderImage;
		if ( previewStyle.borderStyle ) {
			previewStyle.borderColor = 'transparent';
		}
	}
	// The radius is the shared border panel's: a tier object of corner boxes, or the single length older content stored.
	// render.php treats a zero radius as no rounding, so the display model below does the same.
	const hasRadius = Object.values(
		borderRadiusLonghands( borderRadius, 'desktop' )
	).some( ( corner ) => 0 !== parseFloat( corner ) );

	// Display model — mirrors render.php. When an is-style-* variant class owns
	// display, emit none (the variant CSS decides). Otherwise: fullWidth →
	// block+100%, a boxed label → inline-block, a bare eyebrow → block.
	const hasStyleVariant =
		typeof className === 'string' && className.includes( 'is-style-' );
	if ( ! hasStyleVariant ) {
		// render.php's `$box_present`: a padding side, a fill, a radius or an end shape.
		const boxPresent =
			Object.keys( paddingLonghands ).length > 0 ||
			!! backgroundColour ||
			hasRadius ||
			hasEndShape;
		if ( fullWidth ) {
			previewStyle.display = 'block';
			previewStyle.width = '100%';
		} else if ( boxPresent ) {
			previewStyle.display = 'inline-block';
		} else {
			previewStyle.display = 'block';
		}
	} else if (
		hasEndShape &&
		! className.includes( 'is-style-pill-fill' ) &&
		! className.includes( 'is-style-pill-wrap' )
	) {
		// render.php's shaped root: a variant other than the pills sits inline-block.
		previewStyle.display = 'inline-block';
	}

	// Remove undefined values so the DOM stays clean.
	return Object.fromEntries(
		Object.entries( previewStyle ).filter( ( [ , v ] ) => v !== undefined )
	);
}

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		text,
		linkUnderline,
		linkUnderlineThickness,
		linkUnderlineColour,
		linkUnderlineColourHover,
		linkUnderlineOffset,
		backgroundColour,
		backgroundColourGradient,
		fullWidth,
		dot,
		dotSize,
		dotGap,
		markerShape,
		markerIcon,
		lineLength,
		lineThickness,
		lineRadius,
	} = attributes;

	// The label's own flat fill, for the border control's contrast check. This mount is radius-only (no colour row shows),
	// so the check is inert here; it is wired so every border mount takes the same props.
	const labelContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';
	const previewTier = usePreviewTier();
	const hasEndShape =
		Object.keys( labelEndShapeEnds( attributes ) ).length > 0;
	const blockProps = useBlockProps( {
		className: `sgs-lbl-ed-${ clientId }${
			hasEndShape ? ' has-end-shape' : ''
		}`,
		style: buildStyle( attributes, previewTier ),
	} );
	// How a link inside the label is underlined: the same rules render.php prints (includes/helpers-link-underline.php).
	const linkUnderlineCss = linkUnderlinePreviewCss(
		`.sgs-lbl-ed-${ clientId }`,
		{
			mode: linkUnderline,
			thickness: linkUnderlineThickness,
			colour: linkUnderlineColour,
			colourHover: linkUnderlineColourHover,
			offset: linkUnderlineOffset,
		}
	);
	// The leading dot: the same `::before` rule render.php prints, scoped to this canvas element.
	const [ markerIconSvg, setMarkerIconSvg ] = useState( '' );
	useEffect( () => {
		let live = true;
		if ( 'icon' !== markerShape || ! markerIcon ) {
			setMarkerIconSvg( '' );
			return undefined;
		}
		loadLucide()
			.then(
				( data ) =>
					live && setMarkerIconSvg( data?.map?.[ markerIcon ] || '' )
			)
			.catch( () => live && setMarkerIconSvg( '' ) );
		return () => {
			live = false;
		};
	}, [ markerShape, markerIcon ] );
	const dotCss = labelDotPreviewCss(
		`.sgs-lbl-ed-${ clientId }`,
		attributes,
		markerIconSvg
	);
	// The end shapes: the cut `::after` layer carrying the fill and the border (the rules render.php prints).
	const endShapeCss = labelEndShapePreviewCss(
		`.sgs-lbl-ed-${ clientId }`,
		attributes
	);

	const wordsProps = {
		tagName: 'span',
		onChange: ( val ) => setAttributes( { text: val } ),
		placeholder: __( 'Label text…', 'sgs-blocks' ),
	};

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel, rendered FIRST.
			   Replaces the inline DesignTokenPicker rows that used to live in
			   the "Colour" panel below. textColour gained a hover pair
			   2026-09-07 (Task 1, colour-conformance); background still has
			   none. Links to the theme palette. */ }
			<SgsColourPanel
				rows={ [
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
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						gradientCapable: true,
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
						],
					},
					dot &&
						fillRow( {
							key: 'dot',
							label: __( 'Dot colour', 'sgs-blocks' ),
							attrs: {
								base: 'dotColour',
								gradient: 'dotColourGradient',
							},
							attributes,
							setAttributes,
						} ),
				].filter( Boolean ) }
			/>
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsResetPanel
						title={ __( 'Typography', 'sgs-blocks' ) }
						items={ [
							{
								hasValue: () =>
									hasTypographyValue( attributes ),
								onDeselect: () =>
									setAttributes( { ...TYPOGRAPHY_DEFAULTS } ),
							},
						] }
						resetAll={ () =>
							setAttributes( { ...TYPOGRAPHY_DEFAULTS } )
						}
						bare
					>
						{ /* One item for the whole shared panel: font family, size (all devices),
						   weight, style, line height, letter spacing, transform, decoration,
						   alignment, wrapping, columns and writing mode. */ }

						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							prefix=""
							showSize
							showResponsive
							fontSizePresets
							showFontFamily
							showWeight
							showStyle
							showLineHeight
							showLetterSpacing
							showTransform
							showDecoration
							showTextAlign
							showTextWrap
							showTextStroke
							showNumberStyle
							showTextShadow
							showTextColumns
							showWritingMode
						/>
					</SgsResetPanel>
				</PanelBody>
				<EndShapePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* ── Settings tab (structural — no CSS property) ─────────────── */ }
			<InspectorControls>
				<PanelBody
					title={ __( 'Box', 'sgs-blocks' ) }
					initialOpen
				>
					<ToggleControl
						label={ __( 'Stretch to full width', 'sgs-blocks' ) }
						help={ __(
							'Make the label span the full width of its container (block, 100% wide) instead of hugging its text.',
							'sgs-blocks'
						) }
						checked={ !! fullWidth }
						onChange={ ( val ) =>
							setAttributes( { fullWidth: val } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Dot', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Show a dot before the text',
							'sgs-blocks'
						) }
						help={ __(
							'A small decorative dot; its colour is under Colour (it follows the text colour until you pick one).',
							'sgs-blocks'
						) }
						checked={ !! dot }
						onChange={ ( val ) => setAttributes( { dot: val } ) }
						__nextHasNoMarginBottom
					/>
					{ dot && (
						<>
							<ToggleGroupControl
								label={ __( 'Marker shape', 'sgs-blocks' ) }
								value={ markerShape || 'dot' }
								onChange={ ( val ) =>
									setAttributes( { markerShape: val } )
								}
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								<ToggleGroupControlOption
									value="dot"
									label={ __( 'Dot', 'sgs-blocks' ) }
								/>
								<ToggleGroupControlOption
									value="line"
									label={ __( 'Line', 'sgs-blocks' ) }
								/>
								<ToggleGroupControlOption
									value="icon"
									label={ __( 'Icon', 'sgs-blocks' ) }
								/>
							</ToggleGroupControl>
							{ 'line' === markerShape ? (
								<>
									<SgsLengthControl
										presets
										label={ __(
											'Line length',
											'sgs-blocks'
										) }
										value={ lineLength ?? '' }
										onChange={ ( val ) =>
											setAttributes( {
												lineLength: val ?? '',
											} )
										}
									/>
									<SgsLengthControl
										presets
										label={ __(
											'Line thickness',
											'sgs-blocks'
										) }
										value={ lineThickness ?? '' }
										onChange={ ( val ) =>
											setAttributes( {
												lineThickness: val ?? '',
											} )
										}
									/>
									<SgsBorderControl
										showWidth={ false }
										showColour={ false }
										colourLinked={ true }
										contrastAgainst={ labelContrastAgainst }
										styleOptions={ ALL_BORDER_STYLES }
										radiusLabel={ __(
											'Line corner radius',
											'sgs-blocks'
										) }
										radiusValues={ radiusTierValues(
											lineRadius
										) }
										onRadiusChange={ ( tier, next ) =>
											writeRadiusTier(
												lineRadius,
												'lineRadius',
												setAttributes,
												tier,
												next
											)
										}
									/>
								</>
							) : (
								<>
									{ 'icon' === markerShape && (
										<IconPicker
											label={ __(
												'Marker icon',
												'sgs-blocks'
											) }
											/* render.php cuts a Lucide icon out of the dot paint with a mask. */
											sources={ [ 'lucide' ] }
											value={
												markerIcon
													? {
															source: 'lucide',
															name: markerIcon,
													  }
													: null
											}
											onChange={ ( val ) =>
												setAttributes( {
													markerIcon: val
														? val.name
														: '',
												} )
											}
										/>
									) }
									<SgsLengthControl
										scale="font-size"
										label={
											'icon' === markerShape
												? __(
														'Icon size',
														'sgs-blocks'
												  )
												: __( 'Dot size', 'sgs-blocks' )
										}
										value={ dotSize ?? '' }
										units={ SGS_LENGTH_UNITS }
										onChange={ ( val ) =>
											setAttributes( {
												dotSize:
													sgsNormaliseLength( val ),
											} )
										}
										presets={ false }
									/>
								</>
							) }
							<SgsLengthControl
								presets
								label={ __(
									'Space between marker and text',
									'sgs-blocks'
								) }
								value={ dotGap ?? '' }
								onChange={ ( val ) =>
									setAttributes( { dotGap: val ?? '' } )
								}
							/>
						</>
					) }
				</PanelBody>
				<PanelBody
					title={ __( 'Links', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<LinkUnderlineControl
						mode={ linkUnderline }
						thickness={ linkUnderlineThickness }
						colour={ linkUnderlineColour }
						colourHover={ linkUnderlineColourHover }
						offset={ linkUnderlineOffset }
						onModeChange={ ( val ) =>
							setAttributes( { linkUnderline: val } )
						}
						onThicknessChange={ ( val ) =>
							setAttributes( { linkUnderlineThickness: val } )
						}
						onColourChange={ ( val ) =>
							setAttributes( { linkUnderlineColour: val } )
						}
						onColourHoverChange={ ( val ) =>
							setAttributes( { linkUnderlineColourHover: val } )
						}
						onOffsetChange={ ( val ) =>
							setAttributes( { linkUnderlineOffset: val } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			{ linkUnderlineCss && <style>{ linkUnderlineCss }</style> }
			{ dotCss && <style>{ dotCss }</style> }
			{ endShapeCss && <style>{ endShapeCss }</style> }
			{ /* With a marker the words sit in their own box beside it, as on the page. */ }
			{ attributes.dot ? (
				<span { ...blockProps }>
					<RichText
						{ ...wordsProps }
						value={ text }
						allowedFormats={ RICH_TEXT_LINK_ONLY }
						className="sgs-label__words"
					/>
				</span>
			) : (
				<RichText
					{ ...blockProps }
					{ ...wordsProps }
					value={ text }
					allowedFormats={ RICH_TEXT_LINK_ONLY }
				/>
			) }
		</>
	);
}
