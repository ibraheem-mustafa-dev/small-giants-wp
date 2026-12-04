import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import { PanelBody, SelectControl, RangeControl } from '@wordpress/components';
import {
	TierSelectControl,
	ResponsiveOverride,
	SgsColourPanel,
	fillRow,
	textRow,
	SgsLengthControl,
	SgsBorderControl,
	resolveColourToken,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	backgroundPaintPreview,
	resolveResponsiveTier,
	textPaintPreview,
	usePreviewTier,
	wrapperPreview,
} from '../../utils';
import { cssSingleLengthValue } from '../../utils/css-length';
import { useSeparatorsCanvas } from '../../shared/separators/useSeparatorsCanvas';

const LAYOUT_MODE_OPTIONS = [
	{
		label: __( 'Auto-flex (responsive wrap)', 'sgs-blocks' ),
		value: 'auto-flex',
	},
	{
		label: __( 'Fixed columns', 'sgs-blocks' ),
		value: 'fixed-columns',
	},
];

// Units for the "Min item width" control (NOT the gap — gap is now the shared
// ContainerWrapperControls control). Restored after the gap-unit removal over-deleted it.
const UNIT_OPTIONS = [
	{ label: 'px', value: 'px' },
	{ label: 'em', value: 'em' },
	{ label: 'rem', value: 'rem' },
];

const ALIGN_OPTIONS = [
	{ label: __( 'Stretch', 'sgs-blocks' ), value: 'stretch' },
	{ label: __( 'Start', 'sgs-blocks' ), value: 'start' },
	{ label: __( 'Centre', 'sgs-blocks' ), value: 'center' },
	{ label: __( 'End', 'sgs-blocks' ), value: 'end' },
];

const TEMPLATE = [
	[ 'sgs/info-box', { showMedia: true, showTitle: true, showText: true } ],
	[ 'sgs/info-box', { showMedia: true, showTitle: true, showText: true } ],
	[ 'sgs/info-box', { showMedia: true, showTitle: true, showText: true } ],
	[ 'sgs/info-box', { showMedia: true, showTitle: true, showText: true } ],
];

/**
 * Build the live grid CSS for the editor preview.
 *
 * Mirrors the logic in render.php so what you see in the editor
 * matches the frontend output.
 *
 * gap is now a full CSS value string (e.g. "24px", "40" for preset slug).
 * Preset slugs (bare digits) are wrapped in a spacing-preset var on the
 * frontend; the editor preview passes the value through directly which is
 * good enough for layout preview purposes.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       The device the canvas previews (the minimum item width is per device).
 * @return {Object} React inline style object.
 */
function buildGridStyle( attributes, tier = 'desktop' ) {
	const {
		layoutMode,
		columns,
		minItemWidth,
		gap,
		alignItems,
		justifyItems,
		gridTemplateColumns,
	} = attributes;

	// gap is a TIER OBJECT — resolve the desktop tier (what the canvas shows)
	// before testing it, for the same reason gridTemplateColumns is resolved
	// below: String() on the raw object would yield "[object Object]".
	const gapDesktop = resolveResponsiveTier( gap, 'desktop' )?.value;
	// For editor preview: if gap looks like a bare slug (digits only), render
	// it as a spacing-preset CSS var; otherwise pass through as-is.
	const gapCss =
		gapDesktop && /^\d+$/.test( String( gapDesktop ) )
			? `var(--wp--preset--spacing--${ gapDesktop })`
			: gapDesktop || '24px';

	if ( 'auto-flex' === layoutMode ) {
		const minItem =
			cssSingleLengthValue(
				resolveResponsiveTier( minItemWidth, tier )?.value
			) || '240px';
		return {
			display: 'grid',
			gridTemplateColumns: `repeat(auto-fill, minmax(${ minItem }, 1fr))`,
			gap: gapCss,
			alignItems:
				resolveResponsiveTier( alignItems, tier )?.value || 'stretch',
			justifyItems:
				resolveResponsiveTier( justifyItems, tier )?.value || 'stretch',
		};
	}

	// Fixed / grid mode: mirror the frontend. An explicit gridTemplateColumns
	// (e.g. a faithful clone transfer, including asymmetric ratios like '1fr 2fr')
	// is delegated verbatim to the shared grid engine on the frontend, so preview
	// it here too; otherwise fall back to the desktop column count.
	// gridTemplateColumns is a TIER OBJECT (Spec 35 pass 3a). String() on the
	// object yields "[object Object]", which is a NON-EMPTY string — so the
	// preview would have set a bogus track list instead of falling back to the
	// column count. Resolve the DESKTOP tier, which is what the canvas shows.
	const gtcDesktop = resolveResponsiveTier(
		gridTemplateColumns,
		'desktop'
	)?.value;
	const columnsDesktop =
		resolveResponsiveTier( columns, 'desktop' )?.value ?? 4;
	const templateCols = String( gtcDesktop ?? '' ).trim()
		? String( gtcDesktop ).trim()
		: `repeat(${ columnsDesktop }, 1fr)`;

	return {
		display: 'grid',
		gridTemplateColumns: templateCols,
		gap: gapCss,
		alignItems:
			resolveResponsiveTier( alignItems, tier )?.value || 'stretch',
		justifyItems:
			resolveResponsiveTier( justifyItems, tier )?.value || 'stretch',
	};
}

export default function Edit( { attributes, setAttributes } ) {
	const {
		layoutMode,
		minItemWidth,
		gap,
		alignItems,
		justifyItems,
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
	} = attributes;

	// Contrast check for border — warn if border fails WCAG contrast against
	// the block's own background. When there's no background set or a gradient
	// is active, skip the check entirely.
	const featureGridContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	// D288/D636 pattern (mirrors sgs/container): render.php applies textColour/
	// textColourGradient to $root_sel — the block's own root `grid` element
	// (block.json's `wrapper`-flagged `grid` element attrMap css:color/
	// css:background-image) — so the preview belongs on blockProps.style,
	// merged alongside the existing grid-layout preview.
	const [ colourPalette ] = useSettings( 'color.palette' );

	// Lines between items: the block root is the grid (render.php forces
	// layout=grid), so the hook's ref and style land on blockProps.
	const previewTier = usePreviewTier();
	const sep = useSeparatorsCanvas( {
		separators: attributes.separators,
		device: previewTier,
		active: true,
		deps: [
			layoutMode,
			attributes.columns,
			attributes.gridTemplateColumns,
			minItemWidth,
			gap,
		],
	} );

	// Border, radius, max-width, row/flex alignment and the content band as the wrapper emits
	// them; the block's own grid wins and moves onto the band with the rest of the layout.
	const {
		style: wrapperStyle,
		bandStyle,
		hasBandProps,
	} = wrapperPreview( attributes, previewTier, colourPalette, {
		...buildGridStyle( attributes, previewTier ),
		...sep.style,
	} );

	const blockProps = useBlockProps( {
		ref: hasBandProps ? undefined : sep.ref,
		className: `sgs-feature-grid sgs-feature-grid--${ layoutMode }`,
		style: {
			...wrapperStyle,
			...backgroundPaintPreview(
				attributes.backgroundColour,
				attributes.backgroundColourGradient,
				colourPalette
			),
			...textPaintPreview(
				textColour,
				textColourGradient,
				colourPalette
			),
		},
	} );

	// With a band the front end nests the grid in `.sgs-container__inner`; the block's own
	// element carries the band so InnerBlocks stay the grid's direct children.
	const innerBlocksProps = useInnerBlocksProps(
		hasBandProps
			? {
					ref: sep.ref,
					className: 'sgs-container__inner',
					style: bandStyle,
			  }
			: blockProps,
		{
			allowedBlocks: [ 'sgs/info-box' ],
			template: TEMPLATE,
			templateLock: false,
			orientation: 'horizontal',
		}
	);

	return (
		<>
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
				{ /* showLayout={false}: this block owns its OWN layout selector
				     (layoutMode, below) — every one of its three render.php branches
				     (auto-flex / fixed-columns / explicit-grid-template) always emits
				     display:grid, so the generic Stack/Flex/Grid dropdown never
				     offered a real choice. render.php:156 force-sets attributes.layout
				     to 'grid' whenever an explicit template is present, silently
				     discarding whatever this dropdown showed — root-caused via
				     /systematic-debugging 2026-08-20; card-grid, the sibling using
				     the same kind="layout" pattern, never exposes this dropdown
				     conflict because it has no competing bespoke selector. */ }
				<ContainerWrapperControls
					initialOpen
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
					showLayout={ false }
				/>
				<PanelBody initialOpen={ false } title={ __( 'Layout', 'sgs-blocks' ) }>
					<SelectControl
						label={ __( 'Layout mode', 'sgs-blocks' ) }
						value={ layoutMode }
						options={ LAYOUT_MODE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { layoutMode: val } )
						}
						help={
							'auto-flex' === layoutMode
								? __(
										'Items wrap automatically when there is not enough space for another at the minimum width.',
										'sgs-blocks'
								  )
								: __(
										'Items fill an exact number of columns per breakpoint.',
										'sgs-blocks'
								  )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>

					{ 'auto-flex' === layoutMode && (
						<ResponsiveOverride
							label={ __( 'Min item width', 'sgs-blocks' ) }
							value={ minItemWidth }
							onChange={ ( obj ) =>
								setAttributes( { minItemWidth: obj } )
							}
						>
							{ ( {
								ownValue,
								effectiveValue,
								inherited,
								setOwnValue,
							} ) => (
								<SgsLengthControl
									presets={ false }
									label={ __(
										'Min item width',
										'sgs-blocks'
									) }
									hideLabelFromVision
									value={ ownValue || '' }
									placeholder={
										inherited ? effectiveValue || '' : ''
									}
									units={ [
										{
											value: 'px',
											label: 'px',
											default: 200,
										},
										{
											value: 'em',
											label: 'em',
											default: 10,
										},
										{
											value: 'rem',
											label: 'rem',
											default: 10,
										},
									] }
									onChange={ ( val ) =>
										setOwnValue( val || '' )
									}
								/>
							) }
						</ResponsiveOverride>
					) }

					{ /*
						  `columns` is a TIER OBJECT — ONE attr holding
						  {desktop,tablet,mobile} (see block.json). Uses
						  ResponsiveOverride, which reads and writes the object,
						  NOT ResponsiveControl, which writes one flat attr per
						  tier. The old `columnsTablet`/`columnsMobile` siblings
						  are no longer declared by this block.json — writing
						  them through ResponsiveControl would save nothing
						  (WordPress silently discards an undeclared attribute),
						  while the desktop branch would write a number into an
						  object-typed attr and destroy the setting. Mirrors
						  LayoutPanel's own Columns control in
						  ContainerWrapperControls.js.
					*/ }
					{ 'fixed-columns' === layoutMode && (
						<ResponsiveOverride
							label={ __( 'Columns', 'sgs-blocks' ) }
							value={ attributes.columns }
							onChange={ ( obj ) =>
								setAttributes( { columns: obj } )
							}
						>
							{ ( {
								tier,
								ownValue,
								effectiveValue,
								setOwnValue,
							} ) => {
								const maxMap = {
									desktop: 6,
									tablet: 4,
									mobile: 2,
								};
								return (
									<RangeControl
										value={
											ownValue !== ''
												? ownValue
												: effectiveValue !== ''
												? effectiveValue
												: tier === 'mobile'
												? 1
												: 2
										}
										onChange={ setOwnValue }
										min={ 1 }
										max={ maxMap[ tier ] }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								);
							} }
						</ResponsiveOverride>
					) }
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Alignment', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TierSelectControl
						label={ __( 'Align items (cross-axis)', 'sgs-blocks' ) }
						value={ alignItems }
						options={ ALIGN_OPTIONS }
						onChange={ ( obj ) =>
							setAttributes( { alignItems: obj } )
						}
						help={ __(
							'Controls vertical alignment of items within each row.',
							'sgs-blocks'
						) }
					/>
					<TierSelectControl
						label={ __(
							'Justify items (inline-axis)',
							'sgs-blocks'
						) }
						value={ justifyItems }
						options={ ALIGN_OPTIONS }
						onChange={ ( obj ) =>
							setAttributes( { justifyItems: obj } )
						}
						help={ __(
							'Controls horizontal alignment of items within their grid cell.',
							'sgs-blocks'
						) }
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
						contrastAgainst={ featureGridContrastAgainst }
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

			{ hasBandProps ? (
				<div { ...blockProps }>
					<div { ...innerBlocksProps } />
				</div>
			) : (
				<div { ...innerBlocksProps } />
			) }
		</>
	);
}
