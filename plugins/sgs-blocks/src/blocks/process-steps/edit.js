import { __ } from '@wordpress/i18n';
import { resolveTier } from '../../utils/responsive';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	ToggleControl,
	TextControl,
	TextareaControl,
	Button,
} from '@wordpress/components';

// no JSON `enum` reliance in the UI list order; mirrors sgs/icon-list's
// allow-list exactly (render.php validates the same set independently).
const HEADING_LEVEL_OPTIONS = [
	{ label: __( 'Heading 2', 'sgs-blocks' ), value: 'h2' },
	{ label: __( 'Heading 3', 'sgs-blocks' ), value: 'h3' },
	{ label: __( 'Heading 4', 'sgs-blocks' ), value: 'h4' },
	{ label: __( 'Heading 5', 'sgs-blocks' ), value: 'h5' },
	{ label: __( 'Heading 6', 'sgs-blocks' ), value: 'h6' },
	{ label: __( 'Paragraph (not a heading)', 'sgs-blocks' ), value: 'p' },
];

import {
	ResponsiveControl,
	FlexWrapControl,
	IconPicker,
	IconPreview,
	ResponsiveBoxControl,
	fillRow,
	SgsBorderControl,
	DesignTokenPicker,
	TypographyControls,
	SgsLengthControl,
	ResponsiveOverride,
	BorderStyleControl,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	ShadowLiftControls,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToolsPanel,
	ToolsPanelItem,
} from '../../components/primitives';
import {
	backgroundPaintPreview,
	colourVar,
	resolveTextColourPreviewStyle,
	typographyPreviewStyle,
	usePreviewTier,
	boxPreview,
	patchTier,
	flattenPresetSetting,
	tierBoxLonghands,
} from '../../utils';
import { cssLengthValue } from '../../utils/css-length';
import {
	connectorLineStyleOf,
	connectorLineStyleProps,
} from '../../utils/connector-line';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import NumberBorderShadowControls, {
	numberBorderShadowPreviewStyle,
} from './number-border-shadow';

// Spec 35 Part B: 2 options, short labels → ToggleGroupControl (mirrors
// sgs/icon-list's "List content" source toggle).
const LAYOUT_OPTIONS = [
	{ label: __( 'Row', 'sgs-blocks' ), value: 'row' },
	{ label: __( 'List', 'sgs-blocks' ), value: 'list' },
];

// A step part's own margin: one per-device four-side box, shown in that part's panel. An unset side keeps the stylesheet's
// margin (block.json's numberMargin, titleMargin and descriptionMargin, printed by render.php).
function PartMarginBox( {
	blockName,
	attrName,
	label,
	attributes,
	setAttributes,
} ) {
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes[ attrName ] }
			onChange={ ( obj ) => setAttributes( { [ attrName ]: obj } ) }
		>
			{ ( { tier, ownValue, setOwnValue } ) => (
				<SgsBoxControl
					label={ label }
					values={
						ownValue && typeof ownValue === 'object' ? ownValue : {}
					}
					units={ BOX_UNITS }
					presets
					defaults={ spacingDefaultsFor( blockName, attrName, {
						attributes,
						tier,
					} ) }
					onChange={ ( next ) =>
						setOwnValue( normaliseResponsiveBox( next ) )
					}
				/>
			) }
		</ResponsiveOverride>
	);
}

// The step's alignment of its stacked parts across the step (align-items), per device; render.php allows these four values.
const STEP_ALIGN_OPTIONS = [
	{ label: __( 'Start', 'sgs-blocks' ), value: 'flex-start' },
	{ label: __( 'Centre', 'sgs-blocks' ), value: 'center' },
	{ label: __( 'End', 'sgs-blocks' ), value: 'flex-end' },
	{ label: __( 'Stretch', 'sgs-blocks' ), value: 'stretch' },
];

const CONNECTOR_OPTIONS = [
	{ label: __( 'Line', 'sgs-blocks' ), value: 'line' },
	{ label: __( 'Arrow', 'sgs-blocks' ), value: 'arrow' },
	{ label: __( 'Dots', 'sgs-blocks' ), value: 'dots' },
];

const NUMBER_STYLE_OPTIONS = [
	{ label: __( 'Circle', 'sgs-blocks' ), value: 'circle' },
	{ label: __( 'Square', 'sgs-blocks' ), value: 'square' },
	{ label: __( 'None', 'sgs-blocks' ), value: 'none' },
];

function StepEditor( { step, index, showBackground, onChange, onRemove } ) {
	const update = ( key, value ) => {
		onChange( { ...step, [ key ]: value } );
	};

	return (
		<div
			style={ {
				padding: '12px',
				border: '1px solid #ddd',
				borderRadius: '4px',
				marginBottom: '12px',
			} }
		>
			<TextControl
				label={ __( 'Step number / label', 'sgs-blocks' ) }
				value={ step.number || '' }
				onChange={ ( val ) => update( 'number', val ) }
				placeholder={ String( index + 1 ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<TextControl
				label={ __( 'Title', 'sgs-blocks' ) }
				value={ step.title || '' }
				onChange={ ( val ) => update( 'title', val ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<TextareaControl
				label={ __( 'Description', 'sgs-blocks' ) }
				value={ step.description || '' }
				onChange={ ( val ) => update( 'description', val ) }
				rows={ 2 }
				__nextHasNoMarginBottom
			/>
			<IconPicker
				label={ __( 'Icon (optional)', 'sgs-blocks' ) }
				value={ { source: 'lucide', name: step.icon || '' } }
				onChange={ ( { name } ) => update( 'icon', name ) }
				sources={ [ 'lucide' ] }
			/>
			{ /* A step's own number colours. `linked` stores the palette slug, as every other colour row does, so the colour follows the brand token (render.php resolves it through sgs_colour_value()). */ }
			{ showBackground && (
				<DesignTokenPicker
					label={ __(
						'Number background (this step)',
						'sgs-blocks'
					) }
					states={ [
						{
							key: 'normal',
							label: __( 'Normal', 'sgs-blocks' ),
							value: step.numberBackground || '',
							onChange: ( val ) =>
								update( 'numberBackground', val || '' ),
							linked: true,
						},
					] }
				/>
			) }
			<DesignTokenPicker
				label={ __( 'Number colour (this step)', 'sgs-blocks' ) }
				states={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: step.numberColour || '',
						onChange: ( val ) =>
							update( 'numberColour', val || '' ),
						linked: true,
					},
				] }
			/>
			<Button
				variant="secondary"
				isDestructive
				onClick={ onRemove }
				size="small"
				style={ { marginTop: '8px' } }
			>
				{ __( 'Remove step', 'sgs-blocks' ) }
			</Button>
		</div>
	);
}

/**
 * Effective value of a per-device length object at a tier, falling back up the
 * tiers like the frontend emitter; a bare number is a pixel length.
 *
 * @param {Object} obj  The per-device object.
 * @param {string} tier desktop, tablet or mobile.
 * @return {string|undefined} CSS length, or undefined when unset.
 */
function tierValue( obj, tier ) {
	if ( ! obj || typeof obj !== 'object' ) {
		return undefined;
	}
	const chain = [ 'mobile', 'tablet', 'desktop' ];
	const order = chain.slice( Math.max( 0, chain.indexOf( tier ) ) );
	for ( const t of order ) {
		const v = obj[ t ];
		if ( v !== undefined && v !== null && v !== '' ) {
			return /^-?\d+(\.\d+)?$/.test( String( v ) )
				? `${ v }px`
				: String( v );
		}
	}
	return undefined;
}

export default function Edit( { attributes, setAttributes, name, clientId } ) {
	const {
		steps,
		headingLevel,
		layout,
		connectorStyle,
		connectorLineStyle,
		connectorLine,
		connectorColour,
		connectorColourGradient,
		connectorThickness,
		connectorOffset,
		connectorWidth,
		connectorHidden,
		numberHoverTrigger,
		numberStyle,
		numberColour,
		numberColourHover,
		numberColourHoverGradient,
		numberBackground,
		numberGap,
		stepGap,
		numberSize,
		stepRowGap,
		stepAlignItems,
		descriptionMaxWidth,
		titleColour,
		titleColourGradient,
		titleColourHover,
		descriptionColour,
		descriptionColourGradient,
		descriptionColourHover,
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
		backgroundColourHover,
		backgroundColourHoverGradient,
		textColourHover,
		textColourHoverGradient,
		borderColourHover,
		borderColourHoverGradient,
		transitionDuration,
		transitionEasing,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		iconFontSize,
		iconFontSizeUnit,
		iconFontWeight,
		iconFontStyle,
		iconFontFamily,
		iconTextTransform,
		iconTextDecoration,
		iconLineHeight,
		iconLineHeightUnit,
		iconLetterSpacing,
		iconLetterSpacingUnit,
		iconTextAlign,
		iconTextWrap,
		iconTextStrokeWidth,
		iconTextStrokeColour,
		iconTextColumns,
		iconWritingMode,
		numberFontSize,
		numberFontSizeUnit,
		numberFontWeight,
		numberFontStyle,
		numberFontFamily,
		numberTextTransform,
		numberTextDecoration,
		numberLineHeight,
		numberLineHeightUnit,
		numberLetterSpacing,
		numberLetterSpacingUnit,
		numberTextAlign,
		numberTextWrap,
		numberTextStrokeWidth,
		numberTextStrokeColour,
		numberTextColumns,
		numberWritingMode,
		descriptionFontSize,
		descriptionFontSizeUnit,
		descriptionFontWeight,
		descriptionFontStyle,
		descriptionFontFamily,
		descriptionTextTransform,
		descriptionTextDecoration,
		descriptionLineHeight,
		descriptionLineHeightUnit,
		descriptionLetterSpacing,
		descriptionLetterSpacingUnit,
		descriptionTextAlign,
		descriptionTextWrap,
		descriptionTextStrokeWidth,
		descriptionTextStrokeColour,
		descriptionTextColumns,
		descriptionWritingMode,
	} = attributes;

	// Each element's typography attributes, enumerated by name so the canvas
	// preview reads exactly the attributes the inspector writes.
	const iconTypography = {
		iconFontSize,
		iconFontSizeUnit,
		iconFontWeight,
		iconFontStyle,
		iconFontFamily,
		iconTextTransform,
		iconTextDecoration,
		iconLineHeight,
		iconLineHeightUnit,
		iconLetterSpacing,
		iconLetterSpacingUnit,
		iconTextAlign,
		iconTextWrap,
		iconTextStrokeWidth,
		iconTextStrokeColour,
		iconTextColumns,
		iconWritingMode,
	};
	const numberTypography = {
		numberFontSize,
		numberFontSizeUnit,
		numberFontWeight,
		numberFontStyle,
		numberFontFamily,
		numberTextTransform,
		numberTextDecoration,
		numberLineHeight,
		numberLineHeightUnit,
		numberLetterSpacing,
		numberLetterSpacingUnit,
		numberTextAlign,
		numberTextWrap,
		numberTextStrokeWidth,
		numberTextStrokeColour,
		numberTextColumns,
		numberWritingMode,
	};
	const descriptionTypography = {
		descriptionFontSize,
		descriptionFontSizeUnit,
		descriptionFontWeight,
		descriptionFontStyle,
		descriptionFontFamily,
		descriptionTextTransform,
		descriptionTextDecoration,
		descriptionLineHeight,
		descriptionLineHeightUnit,
		descriptionLetterSpacing,
		descriptionLetterSpacingUnit,
		descriptionTextAlign,
		descriptionTextWrap,
		descriptionTextStrokeWidth,
		descriptionTextStrokeColour,
		descriptionTextColumns,
		descriptionWritingMode,
	};

	const className = [
		'sgs-process-steps',
		`sgs-process-steps--connector-${ connectorStyle }`,
		`sgs-process-steps--line-${ connectorLineStyleOf(
			connectorLineStyle
		) }`,
		`sgs-process-steps--number-${ numberStyle }`,
		'list' === layout ? 'sgs-process-steps--layout-list' : '',
		connectorLine && 'list' !== layout
			? 'sgs-process-steps--connector-rail'
			: '',
	]
		.filter( Boolean )
		.join( ' ' );

	// Contrast check for border colour — warn if border fails WCAG 3:1 contrast
	// against the process-steps wrapper's own background. When the background is a gradient,
	// the flat backgroundColour is not rendered, so skip the check in that case.
	const processStepsContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	// Box-object interface contract §5: editor-canvas preview of the box families
	// and the wrapper fill at the previewed device tier, mirroring render.php's
	// scoped output so the canvas matches the frontend.
	const previewTier = usePreviewTier();
	const [ palette, spacingSizes ] = useSettings(
		'color.palette',
		'spacing.spacingSizes'
	);
	const spacingSlugs = flattenPresetSetting( spacingSizes ).map(
		( size ) => size.slug
	);

	// The continuous connector line, mirroring render.php: colour, thickness (height), offset from the top
	// (margin-top) and width. An empty value keeps the stylesheet default.
	const connectorPreviewStyle = {
		...connectorLineStyleProps( connectorLineStyle, 'horizontal', {
			colour: colourVar( connectorColour ) || '',
			gradient: connectorColourGradient || '',
			thickness: cssLengthValue( connectorThickness, spacingSlugs ) || '',
		} ),
		marginTop: cssLengthValue( connectorOffset, spacingSlugs ) || undefined,
		width: cssLengthValue( connectorWidth, spacingSlugs ) || undefined,
		left: connectorWidth ? 0 : undefined,
	};
	const wrapperPreviewStyle = {
		...boxPreview( attributes, previewTier, palette ),
		...backgroundPaintPreview(
			backgroundColour,
			backgroundColourGradient,
			palette
		),
	};

	// Wrapper text colour/gradient — CHECK A finding: textColour/textColourGradient
	// are written by the "Text & fill" panel below and consumed by render.php
	// (sgs_resolve_text_colour_or_gradient()/sgs_text_colour_decl() on $root_sel),
	// but nothing applied them to the canvas. Mirrors the existing
	// titleStyle/descStyle pattern immediately below using the SAME
	// `resolveTextColourPreviewStyle()` + `colourVar` combination already
	// established in this file, rather than introducing the palette-based
	// `textPaintPreview()` sibling used elsewhere — one resolver convention
	// per file.
	const wrapperTextStyle = resolveTextColourPreviewStyle(
		textColour,
		textColourGradient,
		colourVar
	);

	// Per-step connector colour, in whichever property the connector style draws with (render.php).
	const stepConnectorColour = colourVar( attributes.stepConnectorColour );
	let stepConnectorProp = 'color';
	if ( 'line' === connectorStyle ) {
		stepConnectorProp =
			'solid' === connectorLineStyle
				? 'background-color'
				: 'border-color';
	}
	const stepConnectorCss =
		stepConnectorColour && ! connectorLine && 'list' !== layout
			? `#block-${ clientId } .sgs-process-steps__step:not(:last-child)::after{${ stepConnectorProp }:${ stepConnectorColour };}`
			: '';

	const blockProps = useBlockProps( {
		className,
		style: {
			...wrapperPreviewStyle,
			...wrapperTextStyle,
			'--sgs-transition-duration': transitionDuration
				? `${ transitionDuration }ms`
				: undefined,
			'--sgs-transition-easing': transitionEasing || undefined,
			gap: tierValue( stepGap, previewTier ) || undefined,
			'--sgs-step-gap': tierValue( stepGap, previewTier ) || undefined,
			'--sgs-step-count': steps.length,
			rowGap: tierValue( stepRowGap, previewTier ),
			'--sgs-step-number-size': tierValue( numberSize, previewTier ),
			flexWrap: attributes.flexWrap || undefined,
		},
	} );

	const numStyle = {
		color: colourVar( numberColour ) || undefined,
		// The list layout draws no badge, so render.php drops the badge fill there.
		...( 'list' === layout
			? {}
			: backgroundPaintPreview(
					numberBackground,
					attributes.numberBackgroundGradient,
					palette
			  ) ),
		...typographyPreviewStyle( numberTypography, 'number', previewTier ),
		...tierBoxLonghands( attributes.numberMargin, previewTier, 'margin' ),
		// The number's own border and shadow, in every layout, as render.php prints them.
		...numberBorderShadowPreviewStyle( attributes, previewTier, palette ),
	};

	// A step's own number colours beat the block-wide pair for that step (the list layout draws no badge fill).
	const stepNumStyle = ( step ) => ( {
		...numStyle,
		...( step.numberColour
			? { color: colourVar( step.numberColour ) }
			: {} ),
		...( step.numberBackground && 'list' !== layout
			? {
					...backgroundPaintPreview(
						step.numberBackground,
						'',
						palette
					),
					backgroundImage: 'none',
			  }
			: {} ),
	} );

	const titleStyle = {
		...typographyPreviewStyle( attributes, 'title', previewTier ),
		...tierBoxLonghands( attributes.titleMargin, previewTier, 'margin' ),
		...resolveTextColourPreviewStyle(
			titleColour,
			titleColourGradient,
			colourVar
		),
	};

	const descStyle = {
		...typographyPreviewStyle(
			descriptionTypography,
			'description',
			previewTier
		),
		...tierBoxLonghands(
			attributes.descriptionMargin,
			previewTier,
			'margin'
		),
		maxWidth: tierValue( descriptionMaxWidth, previewTier ) || undefined,
		...resolveTextColourPreviewStyle(
			descriptionColour,
			descriptionColourGradient,
			colourVar
		),
	};

	const iconStyle = typographyPreviewStyle(
		iconTypography,
		'icon',
		previewTier
	);

	// heading level is an identity control (document-outline
	// placement), not a style control; mirrors render.php's own fallback.
	const HeadingTag = headingLevel || 'h3';

	// Wrapper normal text/background colour is the flat backgroundColour/
	// textColour attrs (block.json attrMap: "css:color":"textColour",
	// "css:background-color":"backgroundColour"). Moved off native
	// `style.color.{text,background}` 2026-08-16 — that path required
	// `supports.color.background`/`.text` to stay `true` for the
	// element-manifest checker's BASE resolution on this element's declared
	// `states.hover` to keep resolving (native attrMap only resolves when
	// the matching `supports` flag is `true`); the flat-attr form resolves
	// regardless, which is what let `supports.color.background`/`.text` flip
	// to `false` and the native Text/Background panel stop rendering.

	const updateStep = ( index, updated ) => {
		const newSteps = [ ...steps ];
		newSteps[ index ] = updated;
		setAttributes( { steps: newSteps } );
	};

	const removeStep = ( index ) => {
		setAttributes( {
			steps: steps.filter( ( _, i ) => i !== index ),
		} );
	};

	const addStep = () => {
		setAttributes( {
			steps: [
				...steps,
				{
					number: String( steps.length + 1 ),
					title: '',
					description: '',
					icon: '',
				},
			],
		} );
	};

	return (
		<>
			{ /* ONE grouped, SGS-owned colour panel, mounted FIRST.
			   Replaces the scattered "Text Styling" + "Hover States" colour
			   DesignTokenPickers below. GROUND-TRUTH (render.php + block.json
			   attrMap, this session): number/title/description are single-state
			   (no hover pair declared anywhere); background/text pair the
			   wrapper's native style.color.{text,background} (normal) with the
			   custom *Hover scalar attrs; border pairs borderColour (normal)
			   with borderColourHover. All colours are BLOCK-LEVEL (uniform
			   across every repeated step) — verified: numberColour/
			   numberBackground/titleColour/descriptionColour are flat block
			   attributes read once and applied via numStyle/titleStyle/
			   descStyle to every step in the steps.map() below, not per-item
			   fields on the `step` object (StepEditor's own fields are number/
			   title/description/icon only — no colour field). Every state sets
			   linked: true. */ }
			{ /* Spec 35 THE PLACEMENT RULE — colour splits FOUR ways across
			   the declared elements rather than one mixed "Colour" panel:
			   number colour+background+hover -> "Step number badge"; title
			   colour -> "Step title" (paired with its headingLevel content
			   control below); description colour -> "Step description";
			   wrapper text+background+hover -> the wrapper's own TIER-2
			   Text & fill family panel (the wrapper is isWrapper:true, so it
			   resolves by property-family, not a per-element panel). Built
			   directly with DesignTokenPicker (mirrors what SgsColourPanel
			   does internally) since SgsColourPanel has no per-caller title
			   override and these four panels each need a different title. */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Shadow on hover', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowLiftControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
			</InspectorControls>

			<InspectorControls group="styles">
				<PanelBody
					initialOpen={ false }
					title={ __( 'Step number badge', 'sgs-blocks' ) }
					className="sgs-colour-panel"
				>
					{ /* Moved in from the Settings-tab "Appearance" panel
					     (an element-scoped control belongs in its own
					     element's TIER 1 panel; "step number badge" is a
					     declared element whose attrMap claims numberStyle). */ }
					<SelectControl
						label={ __( 'Number style', 'sgs-blocks' ) }
						value={ numberStyle }
						options={ NUMBER_STYLE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { numberStyle: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ResponsiveControl
						label={ __( 'Number size', 'sgs-blocks' ) }
					>
						{ ( breakpoint ) => (
							<SgsLengthControl
								label={ __( 'Number size', 'sgs-blocks' ) }
								hideLabelFromVision
								value={ numberSize?.[ breakpoint ] ?? '' }
								onChange={ ( val ) =>
									patchTier(
										attributes,
										setAttributes,
										'numberSize',
										breakpoint,
										val || ''
									)
								}
								presets={ false }
							/>
						) }
					</ResponsiveControl>
					<DesignTokenPicker
						label={ __( 'Number colour', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: numberColour,
								onChange: ( val ) =>
									setAttributes( {
										numberColour: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: numberColourHover,
								onChange: ( val ) =>
									setAttributes( {
										numberColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: numberColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										numberColourHoverGradient: val ?? '',
									} ),
							},
						] }
					/>
					<ToggleGroupControl
						label={ __( 'Number hover trigger', 'sgs-blocks' ) }
						value={ numberHoverTrigger || 'step' }
						onChange={ ( val ) =>
							setAttributes( { numberHoverTrigger: val } )
						}
						help={ __(
							'What the pointer must be over to repaint the number’s hover colours.',
							'sgs-blocks'
						) }
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="step"
							label={ __( 'Whole step', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="number"
							label={ __( 'Number only', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
					{ ( () => {
						const numberBackgroundRow = fillRow( {
							key: 'numberBackground',
							label: __(
								'Number background colour',
								'sgs-blocks'
							),
							attrs: {
								base: 'numberBackground',
								hover: 'numberBackgroundHover',
								gradient: 'numberBackgroundGradient',
							},
							attributes,
							setAttributes,
						} );
						return (
							<DesignTokenPicker
								label={ numberBackgroundRow.label }
								states={ numberBackgroundRow.states }
							/>
						);
					} )() }
					<PartMarginBox
						blockName={ name }
						attrName="numberMargin"
						label={ __( 'Number margin', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<NumberBorderShadowControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
			</InspectorControls>

			<InspectorControls group="styles">
				<PanelBody
					initialOpen={ false }
					title={ __( 'Step title', 'sgs-blocks' ) }
					className="sgs-colour-panel"
				>
					{ /* Moved in from the Settings-tab "Step title" panel
					     (an element-scoped control belongs in its own
					     element's TIER 1 panel). */ }
					<SelectControl
						label={ __( 'Heading level', 'sgs-blocks' ) }
						value={ headingLevel || 'h3' }
						options={ HEADING_LEVEL_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { headingLevel: val } )
						}
						help={ __(
							'Pick the level that fits your page outline — usually H3 under a page-level H2.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<DesignTokenPicker
						label={ __( 'Title colour', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: titleColour,
								onChange: ( val ) =>
									setAttributes( { titleColour: val ?? '' } ),
								linked: true,
								gradientValue: titleColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										titleColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: titleColourHover,
								onChange: ( val ) =>
									setAttributes( {
										titleColourHover: val ?? '',
									} ),
								linked: true,
							},
						] }
					/>
					<PartMarginBox
						blockName={ name }
						attrName="titleMargin"
						label={ __( 'Title margin', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
			</InspectorControls>

			<InspectorControls group="styles">
				<PanelBody
					initialOpen={ false }
					title={ __( 'Step description', 'sgs-blocks' ) }
					className="sgs-colour-panel"
				>
					<DesignTokenPicker
						label={ __( 'Description colour', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: descriptionColour,
								onChange: ( val ) =>
									setAttributes( {
										descriptionColour: val ?? '',
									} ),
								linked: true,
								gradientValue: descriptionColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										descriptionColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: descriptionColourHover,
								onChange: ( val ) =>
									setAttributes( {
										descriptionColourHover: val ?? '',
									} ),
								linked: true,
							},
						] }
					/>
					<PartMarginBox
						blockName={ name }
						attrName="descriptionMargin"
						label={ __( 'Description margin', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<ResponsiveControl
						label={ __(
							'Description maximum width',
							'sgs-blocks'
						) }
					>
						{ ( breakpoint ) => (
							<SgsLengthControl
								scale="spacing"
								label={ __(
									'Description maximum width',
									'sgs-blocks'
								) }
								hideLabelFromVision
								help={ __(
									'Empty lets the description fill its step.',
									'sgs-blocks'
								) }
								value={
									descriptionMaxWidth?.[ breakpoint ] ?? ''
								}
								onChange={ ( val ) =>
									patchTier(
										attributes,
										setAttributes,
										'descriptionMaxWidth',
										breakpoint,
										val || ''
									)
								}
								presets={ false }
							/>
						) }
					</ResponsiveControl>
				</PanelBody>
			</InspectorControls>

			{ /* Typography — ONE panel for the four text elements, switched by the
			   target dropdown. Each target's prefix matches that element's own
			   attrMap prefix; render.php emits each family through
			   sgs_typography_css_rule(). */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'icon',
								label: __( 'Icon', 'sgs-blocks' ),
								prefix: 'icon',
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
							{
								key: 'number',
								label: __( 'Number', 'sgs-blocks' ),
								prefix: 'number',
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
							{
								key: 'title',
								label: __( 'Title', 'sgs-blocks' ),
								prefix: 'title',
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
							{
								key: 'description',
								label: __( 'Description', 'sgs-blocks' ),
								prefix: 'description',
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
			</InspectorControls>

			{ /* WRAPPER element (isWrapper:true) — TIER 2, property-family panel
			   (Text + Fill), not a per-element panel. Border/spacing (also
			   wrapper, Layout family) stay in the default Settings group
			   below, merged into ONE "Layout" panel per THE PLACEMENT RULE. */ }
			<InspectorControls group="styles">
				<PanelBody
					initialOpen={ false }
					title={ __( 'Text & fill', 'sgs-blocks' ) }
					className="sgs-colour-panel"
				>
					<DesignTokenPicker
						label={ __( 'Wrapper text colour', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: textColour,
								onChange: ( val ) =>
									setAttributes( { textColour: val ?? '' } ),
								linked: true,
								gradientValue: textColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourGradient: val ?? '',
									} ),
							},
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
						] }
					/>
					<DesignTokenPicker
						label={ __(
							'Wrapper background colour',
							'sgs-blocks'
						) }
						states={ [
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
						] }
					/>
				</PanelBody>
			</InspectorControls>

			<InspectorControls>
				<PanelBody initialOpen title={ __( 'Steps', 'sgs-blocks' ) }>
					{ steps.map( ( step, index ) => (
						<StepEditor
							key={ index }
							step={ step }
							index={ index }
							showBackground={ 'list' !== layout }
							onChange={ ( updated ) =>
								updateStep( index, updated )
							}
							onRemove={ () => removeStep( index ) }
						/>
					) ) }
					<Button variant="secondary" onClick={ addStep }>
						{ __( 'Add step', 'sgs-blocks' ) }
					</Button>
				</PanelBody>

				<PanelBody
					title={ __( 'Appearance', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToolsPanel
						label={ __( 'Layout and spacing', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								layout: 'row',
								stepGap: {},
								stepRowGap: {},
								stepAlignItems: undefined,
								flexWrap: '',
								numberGap: {},
								connectorStyle: 'line',
								connectorLineStyle: 'solid',
								connectorLine: false,
								connectorColour: '',
								connectorColourGradient: '',
								stepConnectorColour: '',
								stepConnectorColourHover: '',
								connectorThickness: '',
								connectorOffset: '',
								connectorWidth: '',
								connectorHidden: {},
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Layout', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () => 'row' !== ( layout || 'row' ) }
							onDeselect={ () =>
								setAttributes( { layout: 'row' } )
							}
						>
							<ToggleGroupControl
								label={ __( 'Layout', 'sgs-blocks' ) }
								value={ layout || 'row' }
								isBlock
								onChange={ ( val ) =>
									setAttributes( { layout: val } )
								}
								help={ __(
									'Row draws the existing badge-and-connector timeline. List stacks steps vertically with a plain number beside the text — no badge, no connector — for plain numbered copy.',
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								{ LAYOUT_OPTIONS.map( ( opt ) => (
									<ToggleGroupControlOption
										key={ opt.value }
										value={ opt.value }
										label={ opt.label }
									/>
								) ) }
							</ToggleGroupControl>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Space between steps', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () =>
								!! stepGap && Object.keys( stepGap ).length > 0
							}
							onDeselect={ () =>
								setAttributes( { stepGap: {} } )
							}
						>
							<ResponsiveControl
								label={ __(
									'Space between steps',
									'sgs-blocks'
								) }
							>
								{ ( breakpoint ) => (
									<SgsLengthControl
										label={ __(
											'Space between steps',
											'sgs-blocks'
										) }
										hideLabelFromVision
										help={ __(
											'Empty keeps the theme spacing.',
											'sgs-blocks'
										) }
										value={ stepGap?.[ breakpoint ] ?? '' }
										onChange={ ( val ) =>
											patchTier(
												attributes,
												setAttributes,
												'stepGap',
												breakpoint,
												val || ''
											)
										}
										presets={ false }
									/>
								) }
							</ResponsiveControl>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Row gap between steps',
								'sgs-blocks'
							) }
							hasValue={ () =>
								!! stepRowGap &&
								Object.keys( stepRowGap ).length > 0
							}
							onDeselect={ () =>
								setAttributes( { stepRowGap: {} } )
							}
						>
							<ResponsiveControl
								label={ __(
									'Row gap between steps',
									'sgs-blocks'
								) }
							>
								{ ( breakpoint ) => (
									<SgsLengthControl
										label={ __(
											'Row gap between steps',
											'sgs-blocks'
										) }
										hideLabelFromVision
										value={
											stepRowGap?.[ breakpoint ] ?? ''
										}
										onChange={ ( val ) =>
											patchTier(
												attributes,
												setAttributes,
												'stepRowGap',
												breakpoint,
												val || ''
											)
										}
										presets={ false }
									/>
								) }
							</ResponsiveControl>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Wrap steps', 'sgs-blocks' ) }
							hasValue={ () => !! attributes.flexWrap }
							onDeselect={ () =>
								setAttributes( { flexWrap: '' } )
							}
						>
							<FlexWrapControl
								label={ __( 'Wrap steps', 'sgs-blocks' ) }
								value={ attributes.flexWrap }
								onChange={ ( val ) =>
									setAttributes( { flexWrap: val } )
								}
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Align parts within a step',
								'sgs-blocks'
							) }
							hasValue={ () =>
								!! stepAlignItems &&
								Object.keys( stepAlignItems ).length > 0
							}
							onDeselect={ () =>
								setAttributes( { stepAlignItems: undefined } )
							}
						>
							<ResponsiveOverride
								label={ __(
									'Align parts within a step',
									'sgs-blocks'
								) }
								value={ stepAlignItems }
								onChange={ ( obj ) =>
									setAttributes( { stepAlignItems: obj } )
								}
							>
								{ ( { ownValue, setOwnValue } ) => (
									<ToggleGroupControl
										label={ __(
											'Align parts within a step',
											'sgs-blocks'
										) }
										hideLabelFromVision
										value={ ownValue || '' }
										onChange={ ( raw ) =>
											setOwnValue( raw || undefined )
										}
										isBlock
										isDeselectable
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									>
										{ STEP_ALIGN_OPTIONS.map(
											( option ) => (
												<ToggleGroupControlOption
													key={ option.value }
													value={ option.value }
													label={ option.label }
												/>
											)
										) }
									</ToggleGroupControl>
								) }
							</ResponsiveOverride>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Space between number and text',
								'sgs-blocks'
							) }
							hasValue={ () =>
								!! numberGap &&
								Object.keys( numberGap ).length > 0
							}
							onDeselect={ () =>
								setAttributes( { numberGap: {} } )
							}
						>
							<ResponsiveControl
								label={ __(
									'Space between number and text',
									'sgs-blocks'
								) }
							>
								{ ( breakpoint ) => (
									<SgsLengthControl
										label={ __(
											'Space between number and text',
											'sgs-blocks'
										) }
										hideLabelFromVision
										help={ __(
											'In the row layout this applies on phones, where the number sits beside its text. Empty keeps the theme spacing.',
											'sgs-blocks'
										) }
										value={
											numberGap?.[ breakpoint ] ?? ''
										}
										onChange={ ( val ) =>
											patchTier(
												attributes,
												setAttributes,
												'numberGap',
												breakpoint,
												val || ''
											)
										}
										presets={ false }
									/>
								) }
							</ResponsiveControl>
						</ToolsPanelItem>
						{ 'list' !== layout && (
							<ToolsPanelItem
								label={ __( 'Connector style', 'sgs-blocks' ) }
								hasValue={ () => 'line' !== connectorStyle }
								onDeselect={ () =>
									setAttributes( { connectorStyle: 'line' } )
								}
							>
								<SelectControl
									label={ __(
										'Connector type',
										'sgs-blocks'
									) }
									value={ connectorStyle }
									options={ CONNECTOR_OPTIONS }
									onChange={ ( val ) =>
										setAttributes( { connectorStyle: val } )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							</ToolsPanelItem>
						) }
						{ 'list' !== layout && (
							<ToolsPanelItem
								label={ __(
									'Connector line style',
									'sgs-blocks'
								) }
								hasValue={ () =>
									'solid' !==
									connectorLineStyleOf( connectorLineStyle )
								}
								onDeselect={ () =>
									setAttributes( {
										connectorLineStyle: 'solid',
									} )
								}
							>
								<BorderStyleControl
									label={ __(
										'Connector line style',
										'sgs-blocks'
									) }
									value={ connectorLineStyle }
									onChange={ ( val ) =>
										setAttributes( {
											connectorLineStyle: val || 'solid',
										} )
									}
								/>
								<p className="components-base-control__help">
									{ __(
										'Dashed and dotted draw a border in the connector colour and thickness, so a connector gradient is ignored (the style wins).',
										'sgs-blocks'
									) }
								</p>
							</ToolsPanelItem>
						) }
						{ 'list' !== layout && (
							<ToolsPanelItem
								label={ __(
									'Continuous connector line',
									'sgs-blocks'
								) }
								hasValue={ () => !! connectorLine }
								onDeselect={ () =>
									setAttributes( { connectorLine: false } )
								}
							>
								<ToggleControl
									label={ __(
										'Continuous connector line',
										'sgs-blocks'
									) }
									help={ __(
										'One line behind the badges as its own element, so an entrance can draw it in on scroll. Replaces the per-step line segments.',
										'sgs-blocks'
									) }
									checked={ !! connectorLine }
									onChange={ ( val ) =>
										setAttributes( {
											connectorLine: !! val,
										} )
									}
									__nextHasNoMarginBottom
								/>
							</ToolsPanelItem>
						) }
						{ 'list' !== layout && (
							<ToolsPanelItem
								label={ __( 'Hide connector', 'sgs-blocks' ) }
								hasValue={ () =>
									!! connectorHidden &&
									Object.keys( connectorHidden ).length > 0
								}
								onDeselect={ () =>
									setAttributes( { connectorHidden: {} } )
								}
							>
								<ResponsiveOverride
									label={ __(
										'Hide connector',
										'sgs-blocks'
									) }
									value={ connectorHidden }
									onChange={ ( obj ) =>
										setAttributes( {
											connectorHidden: obj,
										} )
									}
								>
									{ ( {
										tier,
										ownValue,
										effectiveValue,
										setOwnValue,
									} ) => (
										<ToggleControl
											label={ __(
												'Hide the connector on this device',
												'sgs-blocks'
											) }
											checked={
												true ===
												( '' === ownValue
													? effectiveValue
													: ownValue )
											}
											onChange={ ( value ) =>
												setOwnValue(
													value
														? true
														: 'desktop' === tier
														? undefined
														: false
												)
											}
											__nextHasNoMarginBottom
										/>
									) }
								</ResponsiveOverride>
							</ToolsPanelItem>
						) }
						{ 'list' !== layout && ! connectorLine && (
							<ToolsPanelItem
								label={ __( 'Step connector colour', 'sgs-blocks' ) }
								hasValue={ () =>
									!! attributes.stepConnectorColour ||
									!! attributes.stepConnectorColourHover
								}
								onDeselect={ () =>
									setAttributes( {
										stepConnectorColour: '',
										stepConnectorColourHover: '',
									} )
								}
							>
								<DesignTokenPicker
									label={ __( 'Step connector colour', 'sgs-blocks' ) }
									states={ [
										{
											key: 'normal',
											label: __( 'Normal', 'sgs-blocks' ),
											value: attributes.stepConnectorColour,
											onChange: ( val ) =>
												setAttributes( { stepConnectorColour: val ?? '' } ),
											linked: true,
										},
										{
											key: 'hover',
											label: __( 'Hover', 'sgs-blocks' ),
											value: attributes.stepConnectorColourHover,
											onChange: ( val ) =>
												setAttributes( {
													stepConnectorColourHover: val ?? '',
												} ),
											linked: true,
										},
									] }
								/>
							</ToolsPanelItem>
						) }
						{ 'list' !== layout && connectorLine && (
							<>
								<ToolsPanelItem
									label={ __(
										'Connector colour',
										'sgs-blocks'
									) }
									hasValue={ () =>
										!! connectorColour ||
										!! connectorColourGradient
									}
									onDeselect={ () =>
										setAttributes( {
											connectorColour: '',
											connectorColourGradient: '',
										} )
									}
								>
									<DesignTokenPicker
										label={ __(
											'Connector colour',
											'sgs-blocks'
										) }
										states={ [
											{
												key: 'normal',
												label: __(
													'Normal',
													'sgs-blocks'
												),
												value: connectorColour,
												onChange: ( val ) =>
													setAttributes( {
														connectorColour:
															val ?? '',
													} ),
												linked: true,
												gradientValue:
													connectorColourGradient,
												onGradientChange: ( val ) =>
													setAttributes( {
														connectorColourGradient:
															val ?? '',
													} ),
											},
										] }
									/>
								</ToolsPanelItem>
								<ToolsPanelItem
									label={ __(
										'Connector thickness',
										'sgs-blocks'
									) }
									hasValue={ () => !! connectorThickness }
									onDeselect={ () =>
										setAttributes( {
											connectorThickness: '',
										} )
									}
								>
									<SgsLengthControl
										label={ __(
											'Connector thickness',
											'sgs-blocks'
										) }
										help={ __(
											'Empty keeps 2px.',
											'sgs-blocks'
										) }
										value={ connectorThickness || '' }
										onChange={ ( val ) =>
											setAttributes( {
												connectorThickness: val || '',
											} )
										}
										presets={ false }
									/>
								</ToolsPanelItem>
								<ToolsPanelItem
									label={ __(
										'Connector offset from top',
										'sgs-blocks'
									) }
									hasValue={ () => !! connectorOffset }
									onDeselect={ () =>
										setAttributes( { connectorOffset: '' } )
									}
								>
									<SgsLengthControl
										label={ __(
											'Connector offset from top',
											'sgs-blocks'
										) }
										help={ __(
											'Distance from the top of the steps to the line. Empty centres it on the badges.',
											'sgs-blocks'
										) }
										value={ connectorOffset || '' }
										onChange={ ( val ) =>
											setAttributes( {
												connectorOffset: val || '',
											} )
										}
										presets={ false }
									/>
								</ToolsPanelItem>
								<ToolsPanelItem
									label={ __(
										'Connector width',
										'sgs-blocks'
									) }
									hasValue={ () => !! connectorWidth }
									onDeselect={ () =>
										setAttributes( { connectorWidth: '' } )
									}
								>
									<SgsLengthControl
										label={ __(
											'Connector width',
											'sgs-blocks'
										) }
										help={ __(
											'Empty runs the line edge to edge.',
											'sgs-blocks'
										) }
										value={ connectorWidth || '' }
										onChange={ ( val ) =>
											setAttributes( {
												connectorWidth: val || '',
											} )
										}
										presets={ false }
									/>
								</ToolsPanelItem>
							</>
						) }
					</ToolsPanel>
				</PanelBody>

				<PanelBody
					title={ __( 'Hover States', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TextControl
						label={ __( 'Transition duration (ms)', 'sgs-blocks' ) }
						value={ transitionDuration }
						onChange={ ( val ) =>
							setAttributes( { transitionDuration: val } )
						}
						help={ __(
							'Duration of all hover transitions in milliseconds. Default: 300.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __( 'Transition easing', 'sgs-blocks' ) }
						value={ transitionEasing }
						options={ [
							{
								label: __( 'Ease', 'sgs-blocks' ),
								value: 'ease',
							},
							{
								label: __( 'Ease in', 'sgs-blocks' ),
								value: 'ease-in',
							},
							{
								label: __( 'Ease out', 'sgs-blocks' ),
								value: 'ease-out',
							},
							{
								label: __( 'Ease in\u2013out', 'sgs-blocks' ),
								value: 'ease-in-out',
							},
							{
								label: __( 'Linear', 'sgs-blocks' ),
								value: 'linear',
							},
						] }
						onChange={ ( val ) =>
							setAttributes( { transitionEasing: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				{ /* ── Layout panel (wrapper TIER-2 family) ── Border + spacing merged
				   into ONE panel per THE PLACEMENT RULE: both are `layout`-cluster
				   members on the `wrapper` element (block.json attrMap), so they
				   share the same property-family panel rather than two separate
				   catch-all panels. Box-object interface contract §1/§5: borderWidth
				   is an SGS custom object attr (base only, no tiers); border-radius
				   routes to WP-native style.border.radius (skip-serialised → scoped,
				   matches sgs/heading + sgs/quote). */ }
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Task 0 codemod (migrate-border-control.js) -- one composite row
					   (width/style/colour) mirroring native's BorderBoxControl layout,
					   matching sgs/product-card + sgs/quote. Border-radius is unchanged
					   (stays WP-native). */ }
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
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
										borderColourHoverGradient: val ?? '',
									} ),
							},
						] }
						contrastAgainst={ processStepsContrastAgainst }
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
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				{ stepConnectorCss && <style>{ stepConnectorCss }</style> }
				{ connectorLine &&
					'list' !== layout &&
					true !==
						resolveTier( connectorHidden, previewTier, false )
							.value && (
						<span
							className="sgs-process-steps__connector"
							style={ connectorPreviewStyle }
							aria-hidden="true"
						/>
					) }
				{ steps.map( ( step, index ) => (
					<div
						key={ index }
						className="sgs-process-steps__step"
						style={ {
							...( ( 'list' === layout || 'mobile' === previewTier ) &&
							numberGap
								? {
										columnGap: tierValue(
											numberGap,
											previewTier
										),
								  }
								: {} ),
							alignItems:
								tierValue( stepAlignItems, previewTier ) ||
								undefined,
						} }
					>
						{ step.icon && (
							<span
								className="sgs-process-steps__icon"
								aria-hidden="true"
								data-icon={ step.icon }
								style={ iconStyle }
							>
								<IconPreview
									source="lucide"
									name={ step.icon }
									size={ 24 }
								/>
							</span>
						) }
						{ numberStyle !== 'none' && (
							<span
								className="sgs-process-steps__number"
								style={ stepNumStyle( step ) }
							>
								{ step.number || index + 1 }
							</span>
						) }
						<HeadingTag
							className="sgs-process-steps__title"
							style={ titleStyle }
						>
							{ step.title || __( 'Step title', 'sgs-blocks' ) }
						</HeadingTag>
						{ step.description && (
							<p
								className="sgs-process-steps__description"
								style={ descStyle }
							>
								{ step.description }
							</p>
						) }
					</div>
				) ) }
			</div>
		</>
	);
}
