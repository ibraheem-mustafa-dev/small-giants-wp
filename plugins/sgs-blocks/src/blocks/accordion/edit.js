import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	ToggleControl,
	RangeControl,
} from '@wordpress/components';
import {
	SgsColourPanel,
	DesignTokenPicker,
	IconPicker,
	SgsBorderControl,
	TypographyControls,
	ResponsiveOverride,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	SgsLengthControl,
	SGS_FONT_WEIGHT_OPTIONS,
	ShadowControl,
	shadowAttrKeys,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import { usePreviewTier } from '../../utils';
import { accordionWrapperPreview } from './preview-style';
import { partHasEntranceLayer } from '../extensions/motion/part-layer';
import FilterPanel from './FilterPanel';

import EasingAtom from '../../components/motion/EasingAtom';
import FilterCanvasBar from './FilterCanvasBar';
import SgsResetPanel from '../../components/SgsResetPanel';

const STYLE_OPTIONS = [
	{ label: __( 'Bordered', 'sgs-blocks' ), value: 'bordered' },
	{ label: __( 'Flush', 'sgs-blocks' ), value: 'flush' },
	{ label: __( 'Card', 'sgs-blocks' ), value: 'card' },
];

const ICON_POSITION_OPTIONS = [
	{ label: __( 'Right', 'sgs-blocks' ), value: 'right' },
	{ label: __( 'Left', 'sgs-blocks' ), value: 'left' },
];

const TEMPLATE = [
	[
		'sgs/accordion-item',
		{ title: __( 'Question or heading', 'sgs-blocks' ) },
	],
	[ 'sgs/accordion-item', { title: __( 'Another question', 'sgs-blocks' ) } ],
];

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		allowMultiple,
		defaultOpen,
		scrollToOpened,
		scrollToOpenedGap,
		iconPosition,
		accordionStyle,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		faqSchema,
		headerColour,
		headerColourGradient,
		headerColourHover,
		headerColourHoverGradient,
		headerBackground,
		headerBackgroundGradient,
		headerBackgroundHover,
		headerBackgroundHoverGradient,
		headerColourOpen,
		headerBackgroundOpen,
		itemBackgroundOpen,
		headerFontWeight,
		headerFontWeightOpen,
		iconColour,
		iconColourGradient,
		iconColourHover,
		iconColourHoverGradient,
		openIcon,
		closeIcon,
	} = attributes;

	const className = [
		'sgs-accordion',
		`sgs-accordion--${ accordionStyle }`,
		`sgs-accordion--icon-${ iconPosition }`,
		// Mirrors render.php: a gap parts the items, so the bordered look stops joining them.
		/^(?:0(?:\.0+)?(?:px|em|rem|%)?)?$/.test( String( attributes.gap?.desktop ?? '' ) )
			? ''
			: 'sgs-accordion--spaced',
	]
		.filter( Boolean )
		.join( ' ' );

	// `templateMode` (grid-section/card-grid presets) was removed from
	// block.json — this composite already restricts children to its own
	// structural child block (`sgs/accordion-item`) below; a generic preset
	// would only conflict with that fixed relationship.
	// Editor-canvas preview of the wrapper at the previewed device tier (layout,
	// spacing, border and corner radius, max width, content band, typography),
	// through accordionWrapperPreview() (./preview-style.js). Colours are stored
	// as palette slugs, resolved against the live palette exactly as render.php
	// resolves them via sgs_colour_value(). The items belong to the band when one
	// renders, as on the front end; useInnerBlocksProps is called once either way.
	const [ palette ] = useSettings( 'color.palette' );
	const previewTier = usePreviewTier();
	const preview = accordionWrapperPreview(
		attributes,
		previewTier,
		palette,
		`#block-${ clientId }`
	);

	const blockProps = useBlockProps( {
		className: [ className, preview.className ]
			.filter( Boolean )
			.join( ' ' ),
		style: preview.style,
		// Mirrors render.php's data-scroll-to-opened and data-scroll-gap, so the canvas carries what the front end does.
		...( scrollToOpened
			? {
					'data-scroll-to-opened': 'true',
					...( scrollToOpenedGap
						? { 'data-scroll-gap': String( scrollToOpenedGap ) }
						: {} ),
			  }
			: {} ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		preview.hasBandProps
			? { className: 'sgs-container__inner', style: preview.bandStyle }
			: blockProps,
		{
			allowedBlocks: [ 'sgs/accordion-item' ],
			template: TEMPLATE,
			renderAppender: false,
		}
	);
	const { children: innerBlocksChildren, ...innerBlocksRest } =
		innerBlocksProps;

	// A static copy of the filter bar so the canvas shows what the front end adds above the items.
	const filterBar = attributes.filterEnabled ? (
		<FilterCanvasBar
			attributes={ attributes }
			clientId={ clientId }
			palette={ palette }
			tier={ previewTier }
		/>
	) : null;

	return (
		<>
			{ /* uniformity rollout — ONE grouped, SGS-owned colour panel
          (own PanelBody, default InspectorControls group), rendered FIRST so
          it sits at the top of the inspector. Replaces the old scattered
          "Colours" PanelBody below. No hover siblings exist for these three
          attrs, so each row is single-state. */ }
			<SgsColourPanel
				rows={ [
					{
						key: 'headerText',
						label: __( 'Header text colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: headerColour,
								onChange: ( val ) =>
									setAttributes( {
										headerColour: val ?? '',
									} ),
								linked: true,
								gradientValue: headerColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										headerColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: headerColourHover,
								onChange: ( val ) =>
									setAttributes( {
										headerColourHover: val ?? '',
									} ),
								gradientValue: headerColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										headerColourHoverGradient: val ?? '',
									} ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: headerColourOpen,
								onChange: ( val ) =>
									setAttributes( {
										headerColourOpen: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'itemBackground',
						label: __( 'Item fill colour', 'sgs-blocks' ),
						states: [
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: itemBackgroundOpen,
								onChange: ( val ) =>
									setAttributes( {
										itemBackgroundOpen: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'headerBackground',
						label: __( 'Header background colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: headerBackground,
								onChange: ( val ) =>
									setAttributes( { headerBackground: val } ),
								gradientValue: headerBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										headerBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: headerBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										headerBackgroundHover: val ?? '',
									} ),
								gradientValue: headerBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										headerBackgroundHoverGradient:
											val ?? '',
									} ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: headerBackgroundOpen,
								onChange: ( val ) =>
									setAttributes( {
										headerBackgroundOpen: val ?? '',
									} ),
							},
						],
					},
				] }
			/>
			<InspectorControls>
				<PanelBody
					title={ __( 'Item shadow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowControl
						label={ __( 'Item shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'itemShadow' ) }
					/>
					<ShadowControl
						label={ __( 'Item shadow (open)', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'itemShadowOpen' ) }
					/>
				</PanelBody>
				<ContainerWrapperControls
					initialOpen
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
				/>
				<PanelBody initialOpen={ false } title={ __( 'Accordion Settings', 'sgs-blocks' ) }>
					<SelectControl
						label={ __( 'Style', 'sgs-blocks' ) }
						value={ accordionStyle }
						options={ STYLE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { accordionStyle: val } )
						}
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
					<SelectControl
						label={ __( 'Header font weight', 'sgs-blocks' ) }
						help={ __(
							'Item title weight when the item is closed.',
							'sgs-blocks'
						) }
						value={ headerFontWeight || '' }
						options={ SGS_FONT_WEIGHT_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { headerFontWeight: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __(
							'Header font weight (open)',
							'sgs-blocks'
						) }
						help={ __(
							'Item title weight when the item is expanded — kept distinct from colour alone for WCAG 1.4.1.',
							'sgs-blocks'
						) }
						value={ headerFontWeightOpen || '' }
						options={ SGS_FONT_WEIGHT_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { headerFontWeightOpen: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<DesignTokenPicker
						label={ __( 'Icon colour', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val } ),
								gradientValue: iconColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: iconColourHover,
								onChange: ( val ) =>
									setAttributes( { iconColourHover: val } ),
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						] }
					/>
					<IconPicker
						label={ __( 'Open icon', 'sgs-blocks' ) }
						value={ { source: 'lucide', name: openIcon } }
						onChange={ ( { name } ) =>
							setAttributes( { openIcon: name } )
						}
						sources={ [ 'lucide' ] }
					/>
					<IconPicker
						label={ __( 'Close icon', 'sgs-blocks' ) }
						value={ { source: 'lucide', name: closeIcon } }
						onChange={ ( { name } ) =>
							setAttributes( { closeIcon: name } )
						}
						sources={ [ 'lucide' ] }
					/>
					<ToggleControl
						label={ __( 'Allow multiple open', 'sgs-blocks' ) }
						help={ __(
							'Allow more than one item to be expanded at the same time.',
							'sgs-blocks'
						) }
						checked={ allowMultiple }
						onChange={ ( val ) =>
							setAttributes( { allowMultiple: val } )
						}
						__nextHasNoMarginBottom
					/>
					<RangeControl
						label={ __( 'Default open item', 'sgs-blocks' ) }
						help={ __(
							'-1 = all closed, 0 = first item, 1 = second, etc.',
							'sgs-blocks'
						) }
						value={ defaultOpen }
						onChange={ ( val ) =>
							setAttributes( { defaultOpen: val } )
						}
						min={ -1 }
						max={ 20 }
						step={ 1 }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __( 'Scroll to opened item', 'sgs-blocks' ) }
						help={ __(
							'When an item opens, scroll its header below the sticky site header unless it is already fully in view.',
							'sgs-blocks'
						) }
						checked={ !! scrollToOpened }
						onChange={ ( val ) =>
							setAttributes( { scrollToOpened: val } )
						}
						__nextHasNoMarginBottom
					/>
					{ scrollToOpened && (
						<SgsLengthControl
							presets
							label={ __(
								'Gap below the site header',
								'sgs-blocks'
							) }
							value={ scrollToOpenedGap ?? '' }
							onChange={ ( val ) =>
								setAttributes( { scrollToOpenedGap: val } )
							}
						/>
					) }
				</PanelBody>

				<PanelBody
					title={ __( 'Open and close motion', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsResetPanel
						title={ __( 'Answer slide', 'sgs-blocks' ) }
						items={ [
							{
								hasValue: () =>
									0 !== ( attributes.panelDuration ?? 0 ),
								onDeselect: () =>
									setAttributes( { panelDuration: 0 } ),
							},
							{
								hasValue: () =>
									'' !== ( attributes.panelEasing ?? '' ),
								onDeselect: () =>
									setAttributes( {
										panelEasing: '',
										panelEasingCustom: '',
									} ),
							},
						] }
						resetAll={ () =>
							setAttributes( {
								panelDuration: 0,
								panelEasing: '',
								panelEasingCustom: '',
							} )
						}
						nested
					>
						<RangeControl
							label={ __(
								'Slide speed (milliseconds)',
								'sgs-blocks'
							) }
							help={ __(
								'How long an answer takes to open and close. 0 keeps the theme speed.',
								'sgs-blocks'
							) }
							value={ attributes.panelDuration ?? 0 }
							min={ 0 }
							max={ 3000 }
							step={ 10 }
							onChange={ ( value ) =>
								setAttributes( {
									panelDuration:
										'number' === typeof value ? value : 0,
								} )
							}
							allowReset
							resetFallbackValue={ 0 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>

						<EasingAtom
							vocab="nav"
							label={ __( 'Slide curve', 'sgs-blocks' ) }
							value={ attributes.panelEasing }
							custom={ attributes.panelEasingCustom }
							onChange={ ( value ) =>
								setAttributes( { panelEasing: value } )
							}
							onCustomChange={ ( value ) =>
								setAttributes( {
									panelEasingCustom: value,
								} )
							}
						/>
					</SgsResetPanel>

					<SgsResetPanel
						title={ __( 'Item fade', 'sgs-blocks' ) }
						items={ [
							{
								hasValue: () =>
									0 !==
									( attributes.itemTransitionDuration ?? 0 ),
								onDeselect: () =>
									setAttributes( {
										itemTransitionDuration: 0,
									} ),
							},
							{
								hasValue: () =>
									'' !==
									( attributes.itemTransitionEasing ?? '' ),
								onDeselect: () =>
									setAttributes( {
										itemTransitionEasing: '',
										itemTransitionEasingCustom: '',
									} ),
							},
						] }
						resetAll={ () =>
							setAttributes( {
								itemTransitionDuration: 0,
								itemTransitionEasing: '',
								itemTransitionEasingCustom: '',
							} )
						}
						nested
					>
						<RangeControl
							label={ __(
								'Fade speed (milliseconds)',
								'sgs-blocks'
							) }
							help={ __(
								'How long an item takes to change its colour and shadow when it opens or closes. 0 changes them at once.',
								'sgs-blocks'
							) }
							value={ attributes.itemTransitionDuration ?? 0 }
							min={ 0 }
							max={ 3000 }
							step={ 10 }
							onChange={ ( value ) =>
								setAttributes( {
									itemTransitionDuration:
										'number' === typeof value ? value : 0,
								} )
							}
							allowReset
							resetFallbackValue={ 0 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>

						<EasingAtom
							vocab="nav"
							label={ __( 'Fade curve', 'sgs-blocks' ) }
							value={ attributes.itemTransitionEasing }
							custom={ attributes.itemTransitionEasingCustom }
							onChange={ ( value ) =>
								setAttributes( { itemTransitionEasing: value } )
							}
							onCustomChange={ ( value ) =>
								setAttributes( {
									itemTransitionEasingCustom: value,
								} )
							}
						/>
					</SgsResetPanel>
				</PanelBody>

				<FilterPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				<PanelBody
					title={ __(
						'FAQ structured data (AI search & Bing)',
						'sgs-blocks'
					) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __( 'Enable FAQ Schema', 'sgs-blocks' ) }
						help={ __(
							'Outputs schema.org FAQPage JSON-LD. Google removed the FAQ rich result (May 2026), but AI search engines (ChatGPT, Perplexity, Google AI Overviews) and Bing still use it to cite your Q&A. Only enable when items contain genuine Q&A content.',
							'sgs-blocks'
						) }
						checked={ faqSchema }
						onChange={ ( val ) =>
							setAttributes( { faqSchema: val } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* Typography — replaces the old WP-native supports.typography
            (fontSize/lineHeight only) with the shared TypographyControls
            component + sgs_typography_css_rule() render.php helper (an earlier change
            full-replacement track). Root prefix "" since this is a
            single-target block; defaults also expose weight/style, which
            native typography never offered here. */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						fontSizePresets
						showFontFamily
						showDecoration
						showTransform
						showLetterSpacing
						showTextAlign
						showTextWrap
						showTextStroke
						showTextColumns
						showTextIndent
						showWritingMode
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix=""
					/>
				</PanelBody>
				{ /* Every item's heading text: font, size, line height and letter spacing (weight and colour are the
				   header's own settings). render.php paints it through sgs_typography_css_rule( 'itemTitle' ). */ }
				<PanelBody
					title={ __( 'Item heading', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						fontSizePresets
						showFontFamily
						showWeight={ true }
						showStyle={ false }
						showLetterSpacing
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="itemTitle" showTransform
					/>
				</PanelBody>
				{ /* Every item's category line (the small line over the heading). render.php paints it through
				   sgs_typography_css_rule( 'categoryEyebrow' ) and categoryEyebrowColour. */ }
				<PanelBody
					title={ __( 'Item category line', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Show category lines with the filter off',
							'sgs-blocks'
						) }
						help={ __(
							'Each item whose "Show the category above the heading" is on prints its category over its heading, whether or not the filter is on.',
							'sgs-blocks'
						) }
						checked={ !! attributes.categoryEyebrowAlways }
						onChange={ ( val ) =>
							setAttributes( { categoryEyebrowAlways: val } )
						}
						__nextHasNoMarginBottom
					/>
					<DesignTokenPicker
						label={ __( 'Category line colour', 'sgs-blocks' ) }
						value={ attributes.categoryEyebrowColour }
						onChange={ ( val ) =>
							setAttributes( {
								categoryEyebrowColour: val ?? '',
							} )
						}
					/>
					<TypographyControls
						showFontFamily
						showStyle={ false }
						showTransform
						showLetterSpacing
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="categoryEyebrow"
					/>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				{ /* Item header, answer and toggle icon — slot settings read by every
            sgs/accordion-item through block context. Empty padding and size keep
            the stylesheet's own values; the header font size follows Typography. */ }
				<PanelBody
					title={ __( 'Header, answer & icon', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ResponsiveOverride
						label={ __( 'Header padding', 'sgs-blocks' ) }
						value={ attributes.headerPadding }
						onChange={ ( obj ) =>
							setAttributes( { headerPadding: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsBoxControl
								label={ __( 'Header padding', 'sgs-blocks' ) }
								values={
									ownValue && typeof ownValue === 'object'
										? ownValue
										: {}
								}
								units={ BOX_UNITS }
								presets
								onChange={ ( next ) =>
									setOwnValue(
										normaliseResponsiveBox( next )
									)
								}
							/>
						) }
					</ResponsiveOverride>
					<hr style={ { margin: '16px 0' } } />
					<ResponsiveOverride
						label={ __( 'Answer padding', 'sgs-blocks' ) }
						value={ attributes.contentPadding }
						onChange={ ( obj ) =>
							setAttributes( { contentPadding: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsBoxControl
								label={ __( 'Answer padding', 'sgs-blocks' ) }
								values={
									ownValue && typeof ownValue === 'object'
										? ownValue
										: {}
								}
								units={ BOX_UNITS }
								presets
								onChange={ ( next ) =>
									setOwnValue(
										normaliseResponsiveBox( next )
									)
								}
							/>
						) }
					</ResponsiveOverride>
					<hr style={ { margin: '16px 0' } } />
					<ResponsiveOverride
						label={ __( 'Header gap', 'sgs-blocks' ) }
						value={ attributes.headerGap }
						onChange={ ( obj ) =>
							setAttributes( { headerGap: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsLengthControl
								presets
								label={ __( 'Header gap', 'sgs-blocks' ) }
								value={
									'string' === typeof ownValue ? ownValue : ''
								}
								onChange={ ( val ) => setOwnValue( val ) }
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __( 'Header minimum height (px)', 'sgs-blocks' ) }
						value={ attributes.headerMinHeight }
						onChange={ ( obj ) =>
							setAttributes( { headerMinHeight: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<RangeControl
								label={ __(
									'Header minimum height (px)',
									'sgs-blocks'
								) }
								help={ __(
									'Empty keeps 44px, the recommended touch-target size.',
									'sgs-blocks'
								) }
								value={
									typeof ownValue === 'number'
										? ownValue
										: undefined
								}
								onChange={ ( val ) => setOwnValue( val ) }
								min={ 0 }
								max={ 120 }
								step={ 1 }
								allowReset
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
					<hr style={ { margin: '16px 0' } } />
					<ResponsiveOverride
						label={ __( 'Icon size (px)', 'sgs-blocks' ) }
						value={ attributes.iconSize }
						onChange={ ( obj ) =>
							setAttributes( { iconSize: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<RangeControl
								label={ __( 'Icon size (px)', 'sgs-blocks' ) }
								help={ __( 'Empty keeps 24px.', 'sgs-blocks' ) }
								value={
									typeof ownValue === 'number'
										? ownValue
										: undefined
								}
								onChange={ ( val ) => setOwnValue( val ) }
								min={ 12 }
								max={ 64 }
								step={ 1 }
								allowReset
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
					<RangeControl
						label={ __( 'Icon line thickness', 'sgs-blocks' ) }
						help={ __(
							'How thick the icon lines are. 2 is the standard; lower is finer, higher is bolder.',
							'sgs-blocks'
						) }
						value={ attributes.iconStrokeWidth ?? 2 }
						onChange={ ( val ) =>
							setAttributes( { iconStrokeWidth: val ?? 2 } )
						}
						min={ 0.25 }
						max={ 4 }
						step={ 0.05 }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ResponsiveOverride
						label={ __( 'Icon ring size (px)', 'sgs-blocks' ) }
						value={ attributes.iconCircleSize }
						onChange={ ( obj ) =>
							setAttributes( { iconCircleSize: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<RangeControl
								label={ __(
									'Icon ring size (px)',
									'sgs-blocks'
								) }
								help={ __(
									'Empty draws no sized ring. The icon keeps its own size inside it.',
									'sgs-blocks'
								) }
								value={
									typeof ownValue === 'number'
										? ownValue
										: undefined
								}
								onChange={ ( val ) => setOwnValue( val ) }
								min={ 16 }
								max={ 96 }
								step={ 1 }
								allowReset
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
					<SgsBorderControl
						label={ __( 'Icon ring border', 'sgs-blocks' ) }
						widthValues={ attributes.iconCircleBorderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { iconCircleBorderWidth: next } )
						}
						colourLabel={ __(
							'Icon ring border colour',
							'sgs-blocks'
						) }
						colourStates={ [
							{
								key: 'normal', label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.iconCircleBorderColour,
								onChange: ( val ) => setAttributes( {
								iconCircleBorderColour: val ?? '',
								} ),
								linked: true,
							},
							{
								key: 'hover', label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.iconCircleBorderColourHover,
								onChange: ( val ) => setAttributes( { iconCircleBorderColourHover: val ?? '' } ),
								linked: true,
							},
						] }
					/>
					<DesignTokenPicker
						label={ __(
							'Icon ring border colour (open)',
							'sgs-blocks'
						) }
						value={ attributes.iconCircleBorderColourOpen }
						onChange={ ( val ) =>
							setAttributes( {
								iconCircleBorderColourOpen: val ?? '',
							} )
						}
					/>
					<DesignTokenPicker
						label={ __( 'Icon ring background', 'sgs-blocks' ) }
						states={ [
							{
								key: 'normal',
								label: __( 'Closed', 'sgs-blocks' ),
								value: attributes.iconCircleBackground,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackground: val ?? '',
									} ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.iconCircleBackgroundOpen,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundOpen: val ?? '',
									} ),
							},
						] }
					/>
					{ partHasEntranceLayer( attributes, 'turning-icon' ) ? (
						<p>
							{ __(
								'The icon turn is set by the Motion panel on the Turning toggle icon part (Entrance, trigger State, state Expanded).',
								'sgs-blocks'
							) }
						</p>
					) : (
						<RangeControl
							label={ __(
								'Icon rotation when open (degrees)',
								'sgs-blocks'
							) }
							help={ __(
								'0 swaps between the open and close icons. A value such as 45 turns a plus into a cross in time with the panel.',
								'sgs-blocks'
							) }
							value={ attributes.iconRotation }
							onChange={ ( val ) =>
								setAttributes( { iconRotation: val ?? 0 } )
							}
							min={ 0 }
							max={ 360 }
							step={ 1 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</PanelBody>
				{ /* Border — block-private width/style/colour attrs (Shape B, 2026-08-30).
            Radius is deliberately NOT mounted here: it stays a WP-native support
            (`__experimentalBorder.radius`) with its own control in the Styles >
            Border panel, and accordion had no radius control of its own to move.
            Pairing radius into this control across all 10 migrated blocks is its
            own decision — see Task 2. */ }
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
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
								key: 'normal', label: __( 'Normal', 'sgs-blocks' ),
								value: borderColour,
								onChange: ( val ) => setAttributes( { borderColour: val ?? '' } ),
								gradientValue: borderColourGradient,
								onGradientChange: ( val ) => setAttributes( { borderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover', label: __( 'Hover', 'sgs-blocks' ),
								value: borderColourHover,
								onChange: ( val ) => setAttributes( { borderColourHover: val ?? '' } ),
								gradientValue: borderColourHoverGradient,
								onGradientChange: ( val ) => setAttributes( { borderColourHoverGradient: val ?? '' } ),
								linked: true,
							},
						] }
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

			{ preview.hasBandProps ? (
				<div { ...blockProps }>
					{ preview.css && <style>{ preview.css }</style> }
					{ filterBar }
					<div { ...innerBlocksProps } />
				</div>
			) : (
				<div { ...innerBlocksRest }>
					{ preview.css && <style>{ preview.css }</style> }
					{ filterBar }
					{ innerBlocksChildren }
				</div>
			) }
		</>
	);
}
