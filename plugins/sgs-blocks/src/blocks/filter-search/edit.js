/**
 * SGS Filter Search — editor component.
 *
 * Renders a static preview of the search input and exposes inspector controls
 * for searchMode (attribute-chips vs taxonomy-terms), taxonomy, showCounts,
 * attributeId, threshold, and placeholder. Actual filtering/term listing is
 * frontend-only (render.php + view.js) — the editor never fetches live terms.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import {
	ResponsiveBoxControls,
	SgsBorderControl,
	SgsColourPanel,
	fillRow,
	textRow,
	resolveColourToken,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	sgsBorderPreview,
	textPaintPreview,
	tierBoxLonghands,
	typographyPreviewStyle,
	usePreviewTier,
	isCssGradient,
} from '../../utils';
import {
	borderGradientForTier,
	borderPropertyList,
} from '../../utils/border-sides';
import { resolveTier } from '../../utils/responsive';
import FilterSearchSettings, {
	FilterSearchInputTextPanel,
} from './FilterSearchSettings';

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		searchMode,
		taxonomy,
		showCounts,
		attributeId,
		threshold,
		placeholder,
		margin,
		inputBorderColour,
		inputBorderColourGradient,
		inputBorderColourHover,
		inputBorderColourHoverGradient,
		inputMinHeight,
		textColour,
		textColourHover,
	} = attributes;
	const isTermsMode = 'taxonomy-terms' === searchMode;

	// An earlier change/CHECK A: inputBorderColour/inputBorderColourGradient/textColour paint
	// `.sgs-filter-search__input` directly on the frontend (style.css:9-20 —
	// border-color and color, both with var() fallbacks) — there is no wrapper
	// custom-property indirection to mirror, so the same resolved values are
	// applied straight to the preview <input>'s inline style below.
	const [ colourPalette ] = useSettings( 'color.palette' );
	const previewTier = usePreviewTier();
	// The stylesheet already draws the input's 1px line (`defaultBorder`), so only the colour (or gradient) the Input
	// border panel sets is applied, exactly as render.php paints it.
	const minHeight = resolveTier( inputMinHeight, previewTier ).value;
	const minHeightPreview = Number( minHeight ) ? `${ minHeight }px` : minHeight;
	const inputPreviewStyle = {
		...sgsBorderPreview(
			{
				colourValue: inputBorderColour,
				colourGradientValue: inputBorderColourGradient,
			},
			previewTier,
			colourPalette,
			{ defaultBorder: true }
		),
		...textPaintPreview( textColour, '', colourPalette ),
		backgroundColor: resolveColourToken(
			attributes.inputBackgroundColour,
			colourPalette
		),
		minHeight: minHeightPreview,
		...typographyPreviewStyle( attributes, 'input', previewTier ),
	};

	/*
	 * inputBorderColourHover(Gradient) canvas mirror (CHECK A, Task 1,
	 * colour-conformance). render.php now emits both via
	 * sgs_border_states_css() on `.sgs-filter-search__input` — the editor
	 * canvas never showed it because nothing outside the control read either
	 * Hover attr. A clientId-scoped `<style>` tag with a real `:hover,
	 * :focus-within` rule, same shape as sgs/mega-aside's own hover mirror.
	 * `!important` is required because the resting preview above sets the
	 * SAME border-color/border-image properties as an inline `style` prop on
	 * this same input (inputPreviewStyle) — an inline declaration always
	 * out-ranks an external stylesheet rule for the same property regardless
	 * of `:hover` matching.
	 */
	const filterSearchPreviewScope = `sgs-filter-search-preview-${ clientId }`;
	const inputHoverGradient = borderGradientForTier(
		inputBorderColourHoverGradient,
		previewTier
	);
	const inputHoverColour = borderPropertyList(
		inputBorderColourHover,
		previewTier,
		( one ) => resolveColourToken( one, colourPalette )
	);
	const inputBorderHoverDecl = isCssGradient( inputHoverGradient )
		? `border-image:${ inputHoverGradient } 1 !important;`
		: inputHoverColour
		? `border-color:${ inputHoverColour } !important;`
		: '';
	const filterSearchHoverPreviewCss = inputBorderHoverDecl
		? `.${ filterSearchPreviewScope } .sgs-filter-search__input:hover,.${ filterSearchPreviewScope } .sgs-filter-search__input:has(:focus-visible){${ inputBorderHoverDecl }}`
		: '';

	const marginLonghands = tierBoxLonghands( margin, previewTier, 'margin' );
	const blockProps = useBlockProps( {
		className: `sgs-filter-search sgs-filter-search--editor-preview ${ filterSearchPreviewScope }`,
		style: {
			...marginLonghands,
		},
	} );

	return (
		<>
			<SgsColourPanel
				initialOpen
				rows={ [
					{
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: textColour,
								onChange: ( val ) =>
									setAttributes( { textColour: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: textColourHover,
								onChange: ( val ) =>
									setAttributes( {
										textColourHover: val ?? '',
									} ),
							},
						],
					},
					fillRow( {
						key: 'inputFill',
						label: __( 'Search box fill', 'sgs-blocks' ),
						attrs: {
							base: 'inputBackgroundColour',
							hover: 'inputBackgroundColourHover',
						},
						attributes,
						setAttributes,
					} ),
					...( isTermsMode
						? [
								fillRow( {
									key: 'termCheckFill',
									label: __( 'List tick box fill', 'sgs-blocks' ),
									attrs: {
										base: 'termCheckBackgroundColour',
										hover: 'termCheckBackgroundColourHover',
										current: 'termCheckBackgroundColourCurrent',
									},
									attributes,
									setAttributes,
								} ),
								fillRow( {
									key: 'termCheckLine',
									label: __( 'List tick box border', 'sgs-blocks' ),
									attrs: {
										base: 'termCheckBorderColour',
										hover: 'termCheckBorderColourHover',
										current: 'termCheckBorderColourCurrent',
									},
									attributes,
									setAttributes,
								} ),
								textRow( {
									key: 'termCheckMark',
									label: __( 'List tick mark', 'sgs-blocks' ),
									attrs: {
										base: 'termCheckMarkColour',
										hover: 'termCheckMarkColourHover',
									},
									attributes,
									setAttributes,
								} ),
								textRow( {
									key: 'termCount',
									label: __( 'List count text', 'sgs-blocks' ),
									attrs: {
										base: 'termCountColour',
										hover: 'termCountColourHover',
									},
									attributes,
									setAttributes,
								} ),
						  ]
						: [] ),
				] }
			/>
			<InspectorControls>
				<FilterSearchSettings
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				<PanelBody
					title={ __( 'Input border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* The stylesheet draws the input's 1px line, so width and style are not stored; colour (resting, hover, gradient) is. */ }
					<SgsBorderControl
						widthValues={ {} }
						onWidthChange={ () => {} }
						disabledRows={ {
							width: __( 'The input line is 1px.', 'sgs-blocks' ),
						} }
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Input border colour', 'sgs-blocks' ) }
						colourStates={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: inputBorderColour,
								onChange: ( val ) =>
									setAttributes( { inputBorderColour: val ?? '' } ),
								gradientValue: inputBorderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { inputBorderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: inputBorderColourHover,
								onChange: ( val ) =>
									setAttributes( { inputBorderColourHover: val ?? '' } ),
								gradientValue: inputBorderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( { inputBorderColourHoverGradient: val ?? '' } ),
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

			<InspectorControls group="styles">
				<FilterSearchInputTextPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ filterSearchHoverPreviewCss && (
				<style>{ filterSearchHoverPreviewCss }</style>
			) }
			<div { ...blockProps }>
				{ /* Static editor preview — filtering is frontend-only. */ }
				<input
					type="search"
					className="sgs-filter-search__input"
					style={ inputPreviewStyle }
					placeholder={
						placeholder || __( 'Type to filter…', 'sgs-blocks' )
					}
					disabled
					aria-label={ __(
						'Filter search preview (inactive in editor)',
						'sgs-blocks'
					) }
				/>
				<p className="sgs-filter-search__editor-hint">
					{ isTermsMode
						? '' === taxonomy
							? __(
									'⚠ Set a taxonomy in the block settings to activate this block.',
									'sgs-blocks'
							  )
							: /* translators: %d is the minimum-terms threshold number */
							  __(
									'Lists every term of "%1$s" as a tickable link. The search box only appears once the taxonomy has %2$d+ terms.',
									'sgs-blocks'
							  )
									.replace( '%1$s', taxonomy )
									.replace( '%2$d', String( threshold ) )
						: 0 === attributeId
						? __(
								'⚠ Set an Attribute ID in the block settings to activate this block.',
								'sgs-blocks'
						  )
						: /* translators: %d is the minimum-terms threshold number */
						  __(
								'Shows on the frontend only when this attribute has %d+ options.',
								'sgs-blocks'
						  ).replace( '%d', String( threshold ) ) }
				</p>
			</div>
		</>
	);
}
