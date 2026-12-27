/**
 * SGS Product Search — block editor UI.
 *
 * Renders a static preview (disabled input) in the editor.
 * Inspector controls: placeholder, buttonLabel, maxResults.
 */

import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, TextControl } from '@wordpress/components';
import {
	ResponsiveBoxControl,
	ResponsiveOverride,
	SgsColourPanel,
	SgsBorderControl,
	ScrimControls,
	scrimColourRow,
	ResponsiveBoxControls,
	textRow,
} from '../../components';
import { ToolsPanel } from '../../components/primitives';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import {
	backgroundPaintPreview,
	usePreviewTier,
	tierBoxLonghands,
	sgsBorderPreview,
	resolveTextColourPreviewStyle,
} from '../../utils';

import { authoredTextPlain } from '../../utils/authored-text';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import BuiltinButtonPanel, {
	builtinButtonColourRows,
} from '../../components/BuiltinButtonPanel';
import buttonKitStyle from '../../components/button-kit/button-kit-style';
import { presetNames } from '../button/preset-names';
// NumberControl is experimental — fall back gracefully to TextControl if absent.
let NumberControl;
try {
	( {
		__experimentalNumberControl: NumberControl,
	} = require( '@wordpress/components' ) );
} catch {
	NumberControl = null;
}

/**
 * Edit component.
 *
 * @param {Object}   props               Block props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute updater.
 * @return {JSX.Element} Editor UI.
 */
export default function Edit( { attributes, setAttributes } ) {
	const {
		displayMode,
		placeholder,
		buttonLabel,
		maxResults,
		inputBorderColour,
		inputBorderColourGradient,
		listboxBackgroundColour,
		listboxBackgroundColourGradient,
		listboxBackgroundColourHover,
		listboxBackgroundColourHoverGradient,
		resultHoverBackgroundColour,
		resultHoverBackgroundColourGradient,
		resultHoverBackgroundColourHover,
		resultHoverBackgroundColourHoverGradient,
		matchHighlightColour,
		matchHighlightColourGradient,
		matchHighlightColourHover,
		matchHighlightColourHoverGradient,
		borderColour,
		borderColourGradient,
		borderStyle,
		borderWidth,
	} = attributes;

	// Editor-canvas mirror of the wrapper border block (width/style/colour+
	// gradient/radius) — render.php emits these on the block's own top-level
	// selector even though it isn't wrapper-qualified (see this file's own
	// border-colour rows below); the canvas preview approximates the same
	// visual on the root element regardless of the exact frontend selector.

	const previewTier = usePreviewTier();
	const [ colourPalette ] = useSettings( 'color.palette' );
	const blockProps = useBlockProps( {
		className: 'sgs-product-search',
		style: {
			...tierBoxLonghands( attributes.padding, previewTier, 'padding' ),
			...tierBoxLonghands( attributes.margin, previewTier, 'margin' ),
			...sgsBorderPreview(
				{
					widthValues: borderWidth,
					styleValue: borderStyle,
					colourValue: borderColour,
					colourGradientValue: borderColourGradient,
					radiusValues: attributes.borderRadius,
				},
				previewTier,
				colourPalette
			),
		},
	} );

	// CHECK A: inputBorderColour/Gradient paints `.sgs-product-search__input`
	// directly (style.css:37 + render.php's sgs_border_states_css() scoped
	// rule).
	const inputPreviewStyle = sgsBorderPreview(
		{
			colourValue: inputBorderColour,
			colourGradientValue: inputBorderColourGradient,
		},
		previewTier,
		colourPalette,
		{ defaultBorder: true }
	);

	// The search button's own look (the built-in button kit, prefix `submit`), previewed at the device being edited on the inline
	// bar's button, the one the front end's form prints; the compact trigger of the other display modes is a different element. A
	// named preset gives the canvas button the shared button look's classes, as the page prints the preset on the button.
	const submitPreview = buttonKitStyle( attributes, 'submit', {
		tier: previewTier,
		palette: colourPalette,
	} );
	const submitClass = presetNames().includes( attributes.submitStyle )
		? `sgs-product-search__submit sgs-button sgs-button--${ attributes.submitStyle }`
		: 'sgs-product-search__submit';

	// CHECK A: listboxBackgroundColour/Gradient paints
	// `.sgs-product-search__results` (style.css — var(--sgs-ps-listbox-bg*));
	// matchHighlightColour/Gradient paints `.sgs-product-search__result-title
	// mark` (style.css — var(--sgs-ps-mark-bg*)). Neither element ever exists
	// in render.php's static markup — view.js builds the listbox + result
	// rows only after a live REST search fires — so the static editor mock
	// below is the only way either colour can be seen on canvas without
	// wiring real search logic into the editor.
	const listboxBgPreview = backgroundPaintPreview(
		listboxBackgroundColour,
		listboxBackgroundColourGradient,
		colourPalette
	);
	// CHECK A: resultHoverBackgroundColour/Gradient paints a result row's
	// HOVERED background. Like the listbox above it, a result row never exists
	// in render.php's static markup, so the second mock row below is painted
	// with it -- that is the only way this colour is visible on canvas without
	// wiring real search logic (and a real pointer hover) into the editor.
	const resultHoverPreview = backgroundPaintPreview(
		resultHoverBackgroundColour,
		resultHoverBackgroundColourGradient,
		colourPalette
	);

	const markBgPreview = backgroundPaintPreview(
		matchHighlightColour,
		matchHighlightColourGradient,
		colourPalette
	);

	const resolvedPlaceholder =
		placeholder || __( 'Search products…', 'sgs-blocks' );
	const isIcon = displayMode === 'icon-expand' || displayMode === 'icon';
	const isOverlay = displayMode === 'full-screen-overlay';
	const isPalette = displayMode === 'command-palette';

	return (
		<>
			{ /* 5 client-controllable colour rows, each a
			    normal+hover state pair with gradient capability, matching
			    the SgsBorderControl colourStates pattern below. Falls back
			    to the existing theme-token defaults in style.css when unset
			    (var(--sgs-ps-*, token) — see render.php). */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					{
						key: 'listbox-background',
						label: __( 'Listbox background colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: listboxBackgroundColour,
								onChange: ( val ) =>
									setAttributes( {
										listboxBackgroundColour: val ?? '',
									} ),
								gradientValue: listboxBackgroundColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										listboxBackgroundColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: listboxBackgroundColourHover,
								onChange: ( val ) =>
									setAttributes( {
										listboxBackgroundColourHover: val ?? '',
									} ),
								gradientValue:
									listboxBackgroundColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										listboxBackgroundColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'result-hover-background',
						label: __(
							'Result hover background colour',
							'sgs-blocks'
						),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: resultHoverBackgroundColour,
								onChange: ( val ) =>
									setAttributes( {
										resultHoverBackgroundColour: val ?? '',
									} ),
								gradientValue:
									resultHoverBackgroundColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										resultHoverBackgroundColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Selected', 'sgs-blocks' ),
								value: resultHoverBackgroundColourHover,
								onChange: ( val ) =>
									setAttributes( {
										resultHoverBackgroundColourHover:
											val ?? '',
									} ),
								gradientValue:
									resultHoverBackgroundColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										resultHoverBackgroundColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'match-highlight',
						label: __( 'Match highlight colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: matchHighlightColour,
								onChange: ( val ) =>
									setAttributes( {
										matchHighlightColour: val ?? '',
									} ),
								gradientValue: matchHighlightColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										matchHighlightColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: matchHighlightColourHover,
								onChange: ( val ) =>
									setAttributes( {
										matchHighlightColourHover: val ?? '',
									} ),
								gradientValue:
									matchHighlightColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										matchHighlightColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					( isOverlay || isPalette ) &&
						scrimColourRow( { attributes, setAttributes } ),
					textRow( {
						key: 'resultPrice',
						label: __( 'Result price colour', 'sgs-blocks' ),
						attrs: {
							base: 'resultPriceColour',
							hover: 'resultPriceColourHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'resultStock',
						label: __( 'Result out-of-stock text colour', 'sgs-blocks' ),
						attrs: {
							base: 'resultStockColour',
							hover: 'resultStockColourHover',
						},
						attributes,
						setAttributes,
					} ),
					( isIcon || isOverlay || isPalette ) && {
						key: 'iconButtonBackground',
						label: __( 'Search icon button background', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.iconButtonColourBackground,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourBackground: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.iconButtonColourBackgroundHover,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourBackgroundHover: val ?? '' } ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.iconButtonColourBackgroundOpen,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourBackgroundOpen: val ?? '' } ),
							},
						],
					},
					( isIcon || isOverlay || isPalette ) && {
						key: 'iconButtonText',
						label: __( 'Search icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.iconButtonColourText,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourText: val ?? '' } ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.iconButtonColourTextHover,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourTextHover: val ?? '' } ),
							},
							{
								key: 'open',
								label: __( 'Open', 'sgs-blocks' ),
								value: attributes.iconButtonColourTextOpen,
								onChange: ( val ) =>
									setAttributes( { iconButtonColourTextOpen: val ?? '' } ),
							},
						],
					},
					...builtinButtonColourRows( {
						attributes,
						setAttributes,
						blockName: 'sgs/product-search',
						prefix: 'submit',
					} ),
				] }
			/>

			{ /* The search input's border colour (the listbox shares it), with its Hover colour and gradients, as the one border control. */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Input border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						showWidth={ false }
						colourLabel={ __( 'Input border colour', 'sgs-blocks' ) }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'inputBorderColour',
								hover: 'inputBorderColourHover',
								gradient: 'inputBorderColourGradient',
								hoverGradient: 'inputBorderColourHoverGradient',
							},
						} ) }
					/>
				</PanelBody>
			</InspectorControls>
			<InspectorControls>
				<PanelBody initialOpen title={ __( 'Search settings', 'sgs-blocks' ) }>
					<SelectControl
						label={ __( 'Display', 'sgs-blocks' ) }
						value={ displayMode || 'inline-bar' }
						options={ [
							{
								label: __( 'Inline bar', 'sgs-blocks' ),
								value: 'inline-bar',
							},
							{
								label: __(
									'Icon (expand on click)',
									'sgs-blocks'
								),
								value: 'icon-expand',
							},
							{
								label: __(
									'Icon (full-screen overlay)',
									'sgs-blocks'
								),
								value: 'full-screen-overlay',
							},
							{
								label: __(
									'Command palette (⌘K / Ctrl+K)',
									'sgs-blocks'
								),
								value: 'command-palette',
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { displayMode: value } )
						}
						help={ __(
							'Inline bar: always-visible search field. Icon (expand): a small dropdown panel. Icon (full-screen overlay): opens a dimmed full-screen search dialog. Command palette: a centred modal opened by clicking the icon or pressing ⌘K / Ctrl+K.',
							'sgs-blocks'
						) }
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Input placeholder', 'sgs-blocks' ) }
						value={ placeholder }
						onChange={ ( value ) =>
							setAttributes( { placeholder: value } )
						}
						help={ __(
							'Placeholder text shown inside the search input.',
							'sgs-blocks'
						) }
						__next40pxDefaultSize
					/>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Button label', 'sgs-blocks' ) }
						value={ buttonLabel }
						onChange={ ( value ) =>
							setAttributes( { buttonLabel: value } )
						}
						help={ __(
							'Accessible label for the search button (screen readers).',
							'sgs-blocks'
						) }
					/>
					{ /*
					  `maxResults` is a TIER OBJECT — ONE attr
					  holding {desktop,tablet,mobile}, so it uses
					  <ResponsiveOverride label={ __( 'Max suggestions', 'sgs-blocks' ) }>. FR-36-20's caps are per-tier (Baymard: max 10
					  desktop, 4–8 mobile) with NO distinct tablet design
					  finding — render.php inherits the desktop value/cap for
					  tablet, so the tablet tier here shows
					  explanatory text rather than a second control that
					  render.php would never read (would be a dead control).
					*/ }
					<ResponsiveOverride
						label={ __( 'Max suggestions', 'sgs-blocks' ) }
						value={ maxResults }
						onChange={ ( obj ) =>
							setAttributes( { maxResults: obj } )
						}
					>
						{ ( {
							tier,
							ownValue,
							effectiveValue,
							setOwnValue,
						} ) => {
							if ( 'tablet' === tier ) {
								return (
									<p
										style={ {
											margin: 0,
											fontStyle: 'italic',
										} }
									>
										{ __(
											'Tablet uses the desktop value above — there is no separate tablet cap (Baymard research covers mobile only).',
											'sgs-blocks'
										) }
									</p>
								);
							}

							const isMobile = 'mobile' === tier;
							const min = isMobile ? 4 : 1;
							const max = isMobile ? 8 : 10;
							const fallback = isMobile ? 6 : 10;
							const current =
								'' !== ownValue && undefined !== ownValue
									? ownValue
									: effectiveValue;
							const commit = ( value ) =>
								setOwnValue(
									Math.max(
										min,
										Math.min(
											max,
											Number.parseInt( value, 10 ) ||
												fallback
										)
									)
								);
							const helpText = isMobile
								? __(
										'Maximum product suggestions shown on mobile (4–8, Baymard).',
										'sgs-blocks'
								  )
								: __(
										'Maximum product suggestions shown on desktop and tablet (1–10).',
										'sgs-blocks'
								  );

							return NumberControl ? (
								<NumberControl
									value={ current }
									min={ min }
									max={ max }
									onChange={ commit }
									help={ helpText }
									__next40pxDefaultSize
								/>
							) : (
								<TextControl
									value={ String( current ?? '' ) }
									type="number"
									onChange={ commit }
									help={ helpText }
									__next40pxDefaultSize
								/>
							);
						} }
					</ResponsiveOverride>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox( borderWidth ) }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'borderColour',
								hover: 'borderColourHover',
								gradient: 'borderColourGradient',
								hoverGradient: 'borderColourHoverGradient',
							},
						} ) }
						radiusValues={ borderRadiusTiers(
							attributes.borderRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'borderRadius'
						) }
					/>
				</PanelBody>

				{ /* Wave 3C U-2 (family M-14) — the dialog's scrim (the see-through
				   layer dimming the page behind it). Dialog modes only
				   (full-screen-overlay / command-palette): inline-bar and
				   icon-expand never open a <dialog>. */ }
				{ ( isOverlay || isPalette ) && (
					<ToolsPanel
						label={ __( 'Backdrop', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								scrimColour: '',
								scrimColourGradient: '',
								scrimOpacity: {},
								scrimBlur: {},
							} )
						}
					>
						<ScrimControls
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					</ToolsPanel>
				) }
			</InspectorControls>

			{ /* The search button (Spec 32: the built-in button kit's one panel, which mounts its own Styles group). */ }
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/product-search"
				prefix="submit"
				colourInMainPanel
			/>

			<div { ...blockProps }>
				{ isIcon || isOverlay || isPalette ? (
					/* Icon / overlay / command-palette editor preview — compact trigger button, matches the collapsed state. */
					<>
						<button
							type="button"
							className="sgs-product-search__submit"
							disabled
							aria-label={
								authoredTextPlain( buttonLabel ) ||
								__( 'Search products', 'sgs-blocks' )
							}
							style={ {
								minWidth: '44px',
								minHeight: '44px',
								...resolveTextColourPreviewStyle(
									attributes.iconButtonColourText
								),
								...backgroundPaintPreview(
									attributes.iconButtonColourBackground,
									'',
									colourPalette
								),
							} }
						>
							<svg
								aria-hidden="true"
								focusable="false"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
								strokeLinecap="round"
								strokeLinejoin="round"
							>
								<circle cx="11" cy="11" r="8" />
								<line x1="21" y1="21" x2="16.65" y2="16.65" />
							</svg>
						</button>
						<p className="sgs-product-search__editor-hint">
							{ isPalette
								? __(
										'Command palette — opens a centred search modal on click or ⌘K / Ctrl+K.',
										'sgs-blocks'
								  )
								: isOverlay
								? __(
										'Full-screen overlay — opens a dimmed modal search dialog on click.',
										'sgs-blocks'
								  )
								: __(
										'Icon mode — click the icon to expand the search field.',
										'sgs-blocks'
								  ) }
						</p>
					</>
				) : (
					/* Inline-mode editor preview — full disabled search bar. */
					<>
						<div className="sgs-product-search__field-wrap">
							<input
								type="search"
								className="sgs-product-search__input"
								disabled
								style={ inputPreviewStyle }
								placeholder={ resolvedPlaceholder }
							/>
							<button
								type="button"
								className={ submitClass }
								style={ submitPreview }
								disabled
								aria-label={
									authoredTextPlain( buttonLabel ) ||
									__( 'Search', 'sgs-blocks' )
								}
							>
								<svg
									aria-hidden="true"
									focusable="false"
									width="20"
									height="20"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
								>
									<circle cx="11" cy="11" r="8" />
									<line
										x1="21"
										y1="21"
										x2="16.65"
										y2="16.65"
									/>
								</svg>
							</button>
						</div>
						{ /* CHECK A mock — a static stand-in for the live results
						   listbox view.js builds at runtime on a real keystroke.
						   Permanently shown (the editor cannot simulate typing);
						   markup mirrors render.php's `<ul role="listbox">` +
						   view.js's per-row `result-info`/`result-title`/`<mark>`
						   structure exactly, using placeholder copy, so
						   listboxBackgroundColour and matchHighlightColour are
						   both visible on canvas. */ }
						<ul
							className="sgs-product-search__results"
							role="listbox"
							aria-label={ __(
								'Product suggestions',
								'sgs-blocks'
							) }
							style={ {
								position: 'static',
								marginTop: '0.25rem',
								...listboxBgPreview,
							} }
						>
							<li role="option">
								<div className="sgs-product-search__result-info">
									<span className="sgs-product-search__result-title">
										<mark style={ markBgPreview }>Ex</mark>
										ample Product
									</span>
									<span
										className="sgs-product-search__result-price"
										style={ resolveTextColourPreviewStyle(
											attributes.resultPriceColour
										) }
									>
										{ __( '£24.00', 'sgs-blocks' ) }
									</span>
									<span
										className="sgs-product-search__result-stock sgs-product-search__result-stock--out"
										style={ resolveTextColourPreviewStyle(
											attributes.resultStockColour
										) }
									>
										{ __( 'Out of stock', 'sgs-blocks' ) }
									</span>
								</div>
							</li>
							<li role="option" style={ resultHoverPreview }>
								<div className="sgs-product-search__result-info">
									<span className="sgs-product-search__result-title">
										{ __(
											'Another Result (hovered)',
											'sgs-blocks'
										) }
									</span>
								</div>
							</li>
						</ul>
						<p className="sgs-product-search__editor-hint">
							{ __(
								'Live product search — works on the published site.',
								'sgs-blocks'
							) }
						</p>
					</>
				) }
			</div>
		</>
	);
}
