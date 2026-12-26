import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
// WS-4: shared sgs/container wrapper editor controls (layout kind).
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import {
	PanelBody,
	SelectControl,
	RangeControl,
	TextControl,
	ToggleControl,
	Button,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { LogicalAlignControl,
	SgsColourPanel,
	SgsBorderControl,
	SgsBoxControl,
	ResponsiveBoxControl,
	SgsLengthControl,
	TypographyControls,
	BOX_UNITS,
	resolveColourToken,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { colourVar, textPaintPreview, borderPaintPreview, containerWrapperPreview, usePreviewTier, tierBoxLonghands, BandWrap } from '../../utils';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import {
	borderFirstValue,
	borderGradientForTier,
} from '../../utils/border-sides';
import { spacingAxesFor } from '../../utils/spacing-axes';
import { tabsIndicatorGradientCss, tabButtonStyle } from './preview-style';
import ScrollbarStyleControl from '../../components/ScrollbarStyleControl';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import { scrollbarCss, scrollbarStyle as scrollbarChoice } from '../../utils/scrollbar-style';
import { QUERY_MOBILE } from '../../utils/breakpoints';

const TEMPLATE = [
	[ 'sgs/tab', { label: __( 'Tab 1', 'sgs-blocks' ) } ],
	[ 'sgs/tab', { label: __( 'Tab 2', 'sgs-blocks' ) } ],
	[ 'sgs/tab', { label: __( 'Tab 3', 'sgs-blocks' ) } ],
];

const ORIENTATION_OPTIONS = [
	{ label: __( 'Horizontal', 'sgs-blocks' ), value: 'horizontal' },
	{ label: __( 'Vertical', 'sgs-blocks' ), value: 'vertical' },
];

const STYLE_OPTIONS = [
	{ label: __( 'Underline', 'sgs-blocks' ), value: 'underline' },
	{ label: __( 'Boxed', 'sgs-blocks' ), value: 'boxed' },
	{ label: __( 'Pills', 'sgs-blocks' ), value: 'pills' },
];

export default function Edit( { attributes, setAttributes, clientId, name } ) {
	const {
		blockLabel,
		orientation,
		tabAlignment,
		tabStyle,
		tabTextColour,
		tabTextColourGradient,
		tabBgColour,
		tabBgColourGradient,
		tabActiveTextColour,
		tabActiveBgColour,
		tabIndicatorColour,
		tabIndicatorColourGradient,
		tabActiveIndicatorColour,
		tabActiveIndicatorColourGradient,
		tabHoverBgColour,
		panelBgColour,
		panelBgColourGradient,
		panelBgColourHover,
		panelBgColourHoverGradient,
		panelBorderColour,
		panelBorderColourGradient,
		transitionDuration,
		hideEmptyTabs,
		mobileLayout,
		tabPadding,
		panelPadding,
		tabMinHeight,
		tabIndicatorThickness,
		tabStripLineThickness,
		tabFontSize,
		tabFontSizeUnit,
		tabFontWeight,
		tabTextTransform,
		tabLetterSpacing,
		tabLetterSpacingUnit,
	} = attributes;

	const [ activeEditorTab, setActiveEditorTab ] = useState( 0 );
	const [ colourPalette ] = useSettings( 'color.palette' );

	// Read inner block (tab) labels from the store so the nav stays in sync.
	const tabLabels = useSelect(
		( select ) => {
			const innerBlocks =
				select( 'core/block-editor' ).getBlocks( clientId );
			return innerBlocks.map(
				( block ) => block.attributes?.label || __( 'Tab', 'sgs-blocks' )
			);
		},
		[ clientId ]
	);

	// hideEmptyTabs preview: a tab with no blocks inside is dropped on the site,
	// so the editor marks its button (it stays here so it can still be filled).
	const tabIsEmpty = useSelect(
		( select ) =>
			select( 'core/block-editor' )
				.getBlocks( clientId )
				.map( ( block ) => ! ( block.innerBlocks || [] ).length ),
		[ clientId ]
	);

	const wrapperClassName = [
		'sgs-tabs',
		`sgs-tabs--${ orientation }`,
		`sgs-tabs--style-${ tabStyle }`,
		`sgs-tabs--align-${ tabAlignment }`,
		mobileLayout === 'row' ? 'sgs-tabs--mobile-row' : '',
	]
		.filter( Boolean )
		.join( ' ' );

	const cssVars = {};
	if ( tabTextColour ) {
		cssVars[ '--sgs-tab-text' ] = colourVar( tabTextColour );
	}
	if ( tabBgColour ) {
		cssVars[ '--sgs-tab-bg' ] = colourVar( tabBgColour );
	}
	if ( tabBgColourGradient ) {
		cssVars[ '--sgs-tab-bg-gradient' ] = tabBgColourGradient;
	}
	if ( tabActiveTextColour ) {
		cssVars[ '--sgs-tab-active-text' ] = colourVar( tabActiveTextColour );
	}
	if ( tabActiveBgColour ) {
		cssVars[ '--sgs-tab-active-bg' ] = colourVar( tabActiveBgColour );
	}
	if ( tabIndicatorColour ) {
		cssVars[ '--sgs-tab-indicator' ] = colourVar( tabIndicatorColour );
	}
	if ( tabActiveIndicatorColour ) {
		cssVars[ '--sgs-tab-active-indicator' ] = colourVar(
			tabActiveIndicatorColour
		);
	}
	if ( tabHoverBgColour ) {
		cssVars[ '--sgs-tab-hover-bg' ] = colourVar( tabHoverBgColour );
	}
	if ( panelBgColour ) {
		cssVars[ '--sgs-panel-bg' ] = colourVar( panelBgColour );
	}
	if ( panelBgColourGradient ) {
		cssVars[ '--sgs-panel-bg-gradient' ] = panelBgColourGradient;
	}
	// panelBgColourHover(Gradient) canvas mirror (CHECK A, 2026-09-06) —
	// style.css:255-259's `.sgs-tabs__panel:hover,:focus-visible` rule already
	// reads `--sgs-panel-bg-hover`/`-hover-gradient` (the same custom
	// properties render.php emits via sgs_custom_property_gradient_decls()).
	// This wrapper already carries `--sgs-panel-bg` as an inherited custom
	// property (no literal background-color set anywhere, so no specificity
	// conflict) — adding the hover siblings here is the whole fix, same
	// mechanism as every other var() in this block.
	if ( panelBgColourHover ) {
		cssVars[ '--sgs-panel-bg-hover' ] = colourVar( panelBgColourHover );
	}
	if ( panelBgColourHoverGradient ) {
		cssVars[ '--sgs-panel-bg-hover-gradient' ] = panelBgColourHoverGradient;
	}
	if ( transitionDuration ) {
		cssVars[ '--sgs-transition-duration' ] = `${ transitionDuration }ms`;
	}
	// tabMinHeight/tabIndicatorThickness canvas mirror (CHECK A, 2026-09-28) —
	// style.css's `.sgs-tabs__tab` min-height + every underline box-shadow/
	// ::after rule already read `--sgs-tab-min-height`/`--sgs-tab-indicator-
	// thickness` (the same custom properties render.php emits inline via
	// $css_vars). style.css is loaded into the editor canvas by block.json's
	// `style` field, so setting these two vars here is the whole fix — same
	// mechanism as every other var() on this wrapper, zero new CSS.
	if ( tabMinHeight ) {
		cssVars[ '--sgs-tab-min-height' ] = tabMinHeight;
	}
	if ( tabIndicatorThickness ) {
		cssVars[ '--sgs-tab-indicator-thickness' ] = tabIndicatorThickness;
	}

	const previewTier = usePreviewTier();
	// The stylesheet's lines take one colour; the panel's own border paints each side below.
	const panelBorder = borderFirstValue( panelBorderColour, previewTier );
	if ( panelBorder ) {
		cssVars[ '--sgs-panel-border' ] = colourVar( panelBorder );
	}
	// The tab buttons' typography and padding (render.php's scoped `.sgs-tabs__tab` rule).
	const tabButtonPreviewStyle = tabButtonStyle( attributes, previewTier );

	// The shared wrapper's paint (kind 'layout') at the previewed tier, and the
	// indicator gradients render.php scopes to this instance.
	const wrapperPreview = containerWrapperPreview( attributes, previewTier, colourPalette );
	const editorScope = `sgs-tabs-ed-${ clientId }`;
	const indicatorCss =
		tabsIndicatorGradientCss( attributes, editorScope ) +
		( 'vertical' === orientation
			? scrollbarCss( `.${ editorScope } .sgs-tabs__nav`, scrollbarChoice( attributes.scrollbarStyle, 'hidden' ), QUERY_MOBILE )
			: '' );
	const blockProps = useBlockProps( {
		className: [ wrapperClassName, wrapperPreview.className, editorScope ].filter( Boolean ).join( ' ' ),
		style: { ...wrapperPreview.style, ...cssVars },
	} );

	// Inner blocks must be children of the wrapper element (not the nav).
	// We render them conditionally via CSS display — only show the active tab.
	// `templateMode` (grid-section/card-grid presets) was removed from
	// block.json — this composite already restricts children to its own
	// structural child block (`sgs/tab`) below; a generic preset would only
	// conflict with that fixed relationship.
	// panelBorderColourGradient real mechanism: render.php scopes a
	// masked `::before` ring (`sgs_border_gradient_css()`) to `.sgs-tabs__panel`
	// — the same technique `borderPaintPreview()` already approximates via
	// `border-image` for `sgs/container` (documented deliberate approximation:
	// the real masked ring needs a `::before` pseudo-element a plain inline
	// style cannot reach). The editor never renders individual `.sgs-tabs__panel`
	// divs per tab (only the ONE visible panel's InnerBlocks, direct children of
	// `.sgs-tabs__panels`), so the preview applies to that wrapper instead — the
	// only panel-shaped element the canvas actually has.
	const panelBorderPreview = borderPaintPreview( '', borderGradientForTier( panelBorderColourGradient, previewTier, panelBorderColour ), colourPalette );

	const innerBlocksProps = useInnerBlocksProps(
		{
			className: 'sgs-tabs__panels',
			'data-active-tab': activeEditorTab,
			style: {
				...( panelBorderPreview.borderImage ? { borderImage: panelBorderPreview.borderImage } : {} ),
				...tierBoxLonghands( panelPadding && typeof panelPadding === 'object' ? panelPadding : {}, previewTier, 'padding' ),
			},
		},
		{
			allowedBlocks: [ 'sgs/tab' ],
			template: TEMPLATE,
			renderAppender: false,
		}
	);

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel (own
			   PanelBody, group="styles"), rendered FIRST so it sits at the top
			   of the Styles tab. Replaces the scattered "Colours" ToolsPanel
			   that used to sit in the Settings tab below. This is a BLOCK-LEVEL
			   repeater (uniform styling for every sgs/tab child, not per-item —
			   confirmed against render.php: tabTextColour etc. resolve to
			   `--sgs-tab-*` custom properties on the outer wrapper, read by
			   style.css for every `.sgs-tabs__tab`/`.sgs-tabs__panel`; there is
			   no per-tab colour attribute anywhere in this block or in sgs/tab's
			   own block.json). Grouped normal/hover/active per CSS property per
			   element (not per individual DB attr):
			     - Tab background: normal=tabBgColour, hover=tabHoverBgColour,
			       active=tabActiveBgColour (a genuine 3-state row — style.css
			       lines 71/100/132 all target background-color on the same
			       tab element).
			     - Tab text colour: normal=tabTextColour, active=tabActiveText
			       Colour (no hover text-colour attribute exists — style.css has
			       no color rule inside `.sgs-tabs__tab:hover`).
			     - Tab indicator/border colour: normal=tabIndicatorColour,
			       active=tabActiveIndicatorColour (no hover indicator attribute
			       exists either).
			   Panel background/border have only ONE colour attribute each
			   (panelBgColour/panelBorderColour) — `state=current` per the DB
			   census, labelled "Active" here because CSS only ever paints the
			   currently-visible panel (`.sgs-tabs__panel[hidden]` hides the
			   rest); there is no separate resting-panel colour to pair it
			   with, so these are single-state rows (still `linked: true`). */ }
			<SgsColourPanel
				rows={ [
					{
						key: 'tab-bg',
						label: __( 'Tab background', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: tabBgColour,
								onChange: ( val ) => setAttributes( { tabBgColour: val ?? '' } ),
								linked: true,
								gradientValue: tabBgColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { tabBgColourGradient: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: tabHoverBgColour,
								onChange: ( val ) => setAttributes( { tabHoverBgColour: val ?? '' } ),
								linked: true,
								// No tabHoverBgColourGradient attribute exists (out of
								// scope for this rollout) — required no-op, not a missing
								// feature (GradientCapableColourControl calls
								// onGradientChange('') on every pick for every state in a
								// gradientCapable row).
								onGradientChange: () => {},
							},
							{
								key: 'current',
								label: __( 'Current', 'sgs-blocks' ),
								value: tabActiveBgColour,
								onChange: ( val ) => setAttributes( { tabActiveBgColour: val ?? '' } ),
								linked: true,
								onGradientChange: () => {},
							},
						],
					},
					{
						key: 'tab-text',
						label: __( 'Tab text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: tabTextColour,
								onChange: ( val ) => setAttributes( { tabTextColour: val ?? '' } ),
								linked: true,
								gradientValue: tabTextColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { tabTextColourGradient: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.tabTextColourHover,
								onChange: ( val ) => setAttributes( { tabTextColourHover: val ?? '' } ),
								linked: true,
							},
							{
								key: 'current',
								label: __( 'Current', 'sgs-blocks' ),
								value: tabActiveTextColour,
								onChange: ( val ) => setAttributes( { tabActiveTextColour: val ?? '' } ),
								linked: true,
							},
						],
					},
					{
						key: 'tab-indicator',
						label: __( 'Tab indicator colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: tabIndicatorColour,
								onChange: ( val ) => setAttributes( { tabIndicatorColour: val ?? '' } ),
								linked: true,
								gradientValue: tabIndicatorColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { tabIndicatorColourGradient: val ?? '' } ),
							},
							{
								key: 'current',
								label: __( 'Current', 'sgs-blocks' ),
								value: tabActiveIndicatorColour,
								onChange: ( val ) => setAttributes( { tabActiveIndicatorColour: val ?? '' } ),
								linked: true,
								gradientValue: tabActiveIndicatorColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { tabActiveIndicatorColourGradient: val ?? '' } ),
							},
						],
					},
					{
						key: 'panel-bg',
						label: __( 'Panel background', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'current',
								label: __( 'Current', 'sgs-blocks' ),
								value: panelBgColour,
								onChange: ( val ) => setAttributes( { panelBgColour: val ?? '' } ),
								linked: true,
								gradientValue: panelBgColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { panelBgColourGradient: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: panelBgColourHover,
								onChange: ( val ) => setAttributes( { panelBgColourHover: val ?? '' } ),
								linked: true,
								gradientValue: panelBgColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( { panelBgColourHoverGradient: val ?? '' } ),
							},
						],
					},
				] }
			/>
			<InspectorControls>
				{ /* WS-4: mirrored sgs/container wrapper controls (layout kind). */ }
				<ContainerWrapperControls
					initialOpen
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
				/>
				{ /* Layout holds seven settings, so it is a ToolsPanel (Spec 35 A5, CO-3): orientation, tab
				   style and tab alignment show by default, the rest come from the "+" menu (or show
				   when set). Reset all writes each setting's block.json default. */ }
				<ToolsPanel
					label={ __( 'Layout', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							orientation: 'horizontal',
							tabAlignment: 'start',
							tabStyle: 'underline',
							transitionDuration: 200,
							hideEmptyTabs: true,
							mobileLayout: 'stack',
							scrollbarStyle: undefined,
						} )
					}
				>
					<ToolsPanelItem
						label={ __( 'Orientation', 'sgs-blocks' ) }
						hasValue={ () => 'horizontal' !== orientation }
						onDeselect={ () => setAttributes( { orientation: 'horizontal' } ) }
						isShownByDefault
					>
						<SelectControl
							label={ __( 'Orientation', 'sgs-blocks' ) }
							value={ orientation }
							options={ ORIENTATION_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { orientation: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tab alignment', 'sgs-blocks' ) }
						hasValue={ () => 'start' !== tabAlignment }
						onDeselect={ () => setAttributes( { tabAlignment: 'start' } ) }
						isShownByDefault
					>
						<LogicalAlignControl
							label={ __( 'Tab alignment', 'sgs-blocks' ) }
							value={ tabAlignment }
							withStretch
							onChange={ ( val ) =>
								setAttributes( { tabAlignment: val } )
							}
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tab style', 'sgs-blocks' ) }
						hasValue={ () => 'underline' !== tabStyle }
						onDeselect={ () => setAttributes( { tabStyle: 'underline' } ) }
						isShownByDefault
					>
						<SelectControl
							label={ __( 'Tab style', 'sgs-blocks' ) }
							value={ tabStyle }
							options={ STYLE_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { tabStyle: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Transition duration', 'sgs-blocks' ) }
						hasValue={ () => 200 !== transitionDuration }
						onDeselect={ () => setAttributes( { transitionDuration: 200 } ) }
					>
						<RangeControl
							label={ __( 'Transition duration (ms)', 'sgs-blocks' ) }
							value={ transitionDuration }
							onChange={ ( val ) =>
								setAttributes( { transitionDuration: val } )
							}
							min={ 100 }
							max={ 500 }
							step={ 50 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Hide empty tabs', 'sgs-blocks' ) }
						hasValue={ () => true !== hideEmptyTabs }
						onDeselect={ () => setAttributes( { hideEmptyTabs: true } ) }
					>
						<ToggleControl
							label={ __( 'Hide empty tabs', 'sgs-blocks' ) }
							help={ __(
								'Hide a tab whose content renders empty (no text or media), together with its button.',
								'sgs-blocks'
							) }
							checked={ hideEmptyTabs }
							onChange={ ( val ) =>
								setAttributes( { hideEmptyTabs: val } )
							}
							__nextHasNoMarginBottom
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tab layout on phones', 'sgs-blocks' ) }
						hasValue={ () => 'stack' !== ( mobileLayout || 'stack' ) }
						onDeselect={ () => setAttributes( { mobileLayout: 'stack' } ) }
					>
						<SelectControl
							label={ __( 'Tab layout on phones', 'sgs-blocks' ) }
							help={ __( 'Below 768px: stack the tabs as full-width buttons, or keep them as a row.', 'sgs-blocks' ) }
							value={ mobileLayout || 'stack' }
							options={ [
								{ label: __( 'Stacked buttons', 'sgs-blocks' ), value: 'stack' },
								{ label: __( 'Keep the tab row', 'sgs-blocks' ), value: 'row' },
							] }
							onChange={ ( val ) => setAttributes( { mobileLayout: val } ) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					{ 'vertical' === orientation && (
						<ToolsPanelItem
							label={ __( 'Tab row scrollbar', 'sgs-blocks' ) }
							hasValue={ () => undefined !== attributes.scrollbarStyle }
							onDeselect={ () => setAttributes( { scrollbarStyle: undefined } ) }
						>
							<ScrollbarStyleControl
								label={ __( 'Tab row scrollbar', 'sgs-blocks' ) }
								help={ __( 'Below 768px the vertical tab list becomes a row that scrolls sideways.', 'sgs-blocks' ) }
								value={ attributes.scrollbarStyle }
								start="hidden"
								onChange={ ( val ) => setAttributes( { scrollbarStyle: val } ) }
							/>
						</ToolsPanelItem>
					) }
				</ToolsPanel>

				<PanelBody
					title={ __( 'Accessibility', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TextControl
						label={ __(
							'Accessible label (screen readers)',
							'sgs-blocks'
						) }
						help={ __(
							"Read out by screen readers to identify this tab group. Leave blank to fall back to the first tab's label.",
							'sgs-blocks'
						) }
						value={ blockLabel }
						onChange={ ( val ) =>
							setAttributes( { blockLabel: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* Tab button typography.
				   Shared TypographyControls component + the
				   sgs_typography_css_rule() render.php helper, prefix "tab" so
				   it drives tabFontSize/tabFontWeight/tabTextTransform/
				   tabLetterSpacing (one inherited default across every tab
				   button — mirrors breadcrumbs' root-prefix call). Weight,
				   style, line-height and responsive size stay off/on per the
				   settings actually requested: size + its responsive tiers,
				   weight and letter-spacing are shown; style and line-height
				   are not (this block has no line-height/font-style control —
				   an honest gap, not an omission). */ }
				<PanelBody title={ __( 'Tab typography', 'sgs-blocks' ) } initialOpen={ false }>
					<TypographyControls showTransform showLetterSpacing
						showStyle={ false }
						showLineHeight={ true }
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="tab" showFontFamily
					/>
					{ /* tabPadding — flat box {top,right,bottom,left}, mirrors sgs/form's
					   submitPadding exactly (same SgsBoxControl, no ResponsiveOverride/
					   tiers — a single client-wide default, not per-device). */ }
					<SgsBoxControl
						label={ __( 'Tab padding', 'sgs-blocks' ) }
						values={ tabPadding && typeof tabPadding === 'object' ? tabPadding : {} }
						units={ BOX_UNITS }
						presets
						defaults={ spacingDefaultsFor( name, 'tabPadding', { attributes, tier: previewTier } ) }
						splitOnAxis={ spacingAxesFor( name, 'tabPadding' ) }
						onChange={ ( next ) => setAttributes( { tabPadding: next || {} } ) }
					/>
					<ResponsiveBoxControl
						label={ __( 'Panel padding', 'sgs-blocks' ) }
						presets
						defaults={ spacingDefaultsFor( name, 'panelPadding', { attributes, tier: previewTier } ) }
						values={ {
							base: panelPadding?.desktop ?? {},
							tablet: panelPadding?.tablet ?? {},
							mobile: panelPadding?.mobile ?? {},
						} }
						onChange={ ( tier, next ) => {
							const key = tier === 'base' ? 'desktop' : tier;
							setAttributes( { panelPadding: { ...( panelPadding || {} ), [ key ]: next } } );
						} }
					/>
					<SgsLengthControl
						label={ __( 'Tab minimum height', 'sgs-blocks' ) }
						help={ __( 'Floor height of each tab button. Empty keeps the WCAG 2.2 AA minimum (44px).', 'sgs-blocks' ) }
						value={ tabMinHeight || '' }
						onChange={ ( val ) => setAttributes( { tabMinHeight: val || '' } ) }
						presets={ false }
					/>
					<SgsLengthControl
						label={ __( 'Line under the tabs', 'sgs-blocks' ) }
						help={ __( 'Thickness of the line along the row of tabs (at its side for vertical tabs). Enter 0 for none. Empty keeps the current 2px.', 'sgs-blocks' ) }
						value={ tabStripLineThickness || '' }
						onChange={ ( val ) => setAttributes( { tabStripLineThickness: val || '' } ) }
						presets={ false }
					/>
					<SgsLengthControl
						label={ __( 'Indicator thickness', 'sgs-blocks' ) }
						help={ __( "Thickness of the underline-style active/resting indicator. Empty keeps the current 2px. Has no effect on the boxed or pills tab styles.", 'sgs-blocks' ) }
						value={ tabIndicatorThickness || '' }
						onChange={ ( val ) => setAttributes( { tabIndicatorThickness: val || '' } ) }
						presets={ false }
					/>
				</PanelBody>
				<PanelBody title={ __( 'Border', 'sgs-blocks' ) } initialOpen={ false }>
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						widthValues={ attributes.borderWidth ?? {} }
						onWidthChange={ ( next ) => setAttributes( { borderWidth: next } ) }
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) => setAttributes( { borderStyle: val } ) }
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
						radiusValues={ {
								base: attributes.borderRadius?.desktop ?? {},
								tablet: attributes.borderRadius?.tablet ?? {},
								mobile: attributes.borderRadius?.mobile ?? {},
							} }
						onRadiusChange={ ( tier, next ) => {
							const key = tier === 'base' ? 'desktop' : tier;
							setAttributes( { borderRadius: { ...attributes.borderRadius, [ key ]: next } } );
						} }
					/>
					{ /* The panel's own border: the stylesheet draws its 1px line, so width and style are not stored; colour (resting, hover, gradient) is. */ }
					<SgsBorderControl
						label={ __( 'Panel border', 'sgs-blocks' ) }
						widthValues={ {} }
						onWidthChange={ () => {} }
						disabledRows={ { width: __( 'The panel line is 1px.', 'sgs-blocks' ) } }
						colourLabel={ __( 'Panel border colour', 'sgs-blocks' ) }
						colourStates={ [
							{
								key: 'normal', label: __( 'Normal', 'sgs-blocks' ),
								value: panelBorderColour,
								onChange: ( val ) => setAttributes( { panelBorderColour: val ?? '' } ),
								gradientValue: panelBorderColourGradient,
								onGradientChange: ( val ) => setAttributes( { panelBorderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover', label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.panelBorderColourHover,
								onChange: ( val ) => setAttributes( { panelBorderColourHover: val ?? '' } ),
								gradientValue: attributes.panelBorderColourHoverGradient,
								onGradientChange: ( val ) => setAttributes( { panelBorderColourHoverGradient: val ?? '' } ),
								linked: true,
							},
						] }
					/>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ indicatorCss && <style>{ indicatorCss }</style> }
			<div { ...blockProps }>
				<BandWrap hasBandProps={ wrapperPreview.hasBandProps } bandStyle={ wrapperPreview.bandStyle }>
				{ /* Tab navigation bar — editor preview */ }
				<div
					className="sgs-tabs__nav"
					role="tablist"
					style={ tabStripLineThickness ? { [ 'vertical' === orientation ? 'borderRightWidth' : 'borderBottomWidth' ]: tabStripLineThickness } : undefined }
					aria-label={ __( 'Content tabs', 'sgs-blocks' ) }
					aria-orientation={ orientation }
				>
					{ tabLabels.map( ( label, index ) => {
						const isActive = index === activeEditorTab;
						// tabTextColourGradient (D948-follow-up) real mechanism:
						// render.php's `sgs_resolve_text_colour_or_gradient()` +
						// `sgs_text_colour_decl()` — a genuine background-clip:text
						// gradient, scoped ONLY to `:not([aria-selected='true'])`
						// (resting tabs). textPaintPreview() is the exact same
						// technique already used by sgs/container's own text-colour
						// mirror, so it applies unmodified here; the active tab is
						// deliberately excluded, matching the frontend selector.
						const textPreview = ! isActive
							? textPaintPreview( tabTextColour, tabTextColourGradient, colourPalette )
							: {};
						return (
							<Button
								key={ index }
								className={ [
									'sgs-tabs__tab',
									'sgs-focus--inset',
									isActive ? 'sgs-tabs__tab--active' : '',
									hideEmptyTabs && tabIsEmpty[ index ]
										? 'sgs-tabs__tab--hidden-when-empty'
										: '',
								]
									.filter( Boolean )
									.join( ' ' ) }
								title={
									hideEmptyTabs && tabIsEmpty[ index ]
										? __( 'Empty: hidden on the site until it has content', 'sgs-blocks' )
										: undefined
								}
								style={ { ...tabButtonPreviewStyle, ...textPreview } }
								aria-selected={ isActive }
								onClick={ () => setActiveEditorTab( index ) }
							>
								{ label }
							</Button>
						);
					} ) }
				</div>

				{ /* Tab panels — only active tab's InnerBlocks are visible */ }
				<div { ...innerBlocksProps } />
				</BandWrap>
			</div>
		</>
	);
}
