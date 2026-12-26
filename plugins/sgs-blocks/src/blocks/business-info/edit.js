/**
 * Business Info Block — Editor Component
 *
 * Uses ServerSideRender to display a live preview of what the render.php
 * will produce. Inspector controls choose which type of information to
 * display and configure link / icon behaviour.
 *
 * @package
 */

import { __ } from '@wordpress/i18n';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	ToggleControl,
	TextControl,
	Notice,
} from '@wordpress/components';
import ServerSideRender from '../../components/ServerSideRender';
import {
	SgsColourPanel,
	SsrPreviewGuard,
	textRow,
	DesignTokenPicker,
	TypographyControls,
	ResponsiveOverride,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	SgsBorderControl,
	SgsLengthControl,
	SeparatorsPanel,
	LinkUnderlineControl,
	FlexWrapControl,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';

import {
	openStatusColourRows,
	OpenStatusPanel,
	MapSourcePanel,
	MapBarStylePanels,
	mapBarColourRows,
	TodayRowPanel,
	todayRowColourRows,
} from './OpenStatusPanels';

import SgsFreeTextField from '../../components/SgsFreeTextField';
/** Labels for the type selector drop-down. */
const TYPE_OPTIONS = [
	{ label: __( 'Phone Number', 'sgs-blocks' ), value: 'phone' },
	{ label: __( 'Email Address', 'sgs-blocks' ), value: 'email' },
	{ label: __( 'Postal Address', 'sgs-blocks' ), value: 'address' },
	{ label: __( 'Opening Hours', 'sgs-blocks' ), value: 'hours' },
	{ label: __( 'Social Media Links', 'sgs-blocks' ), value: 'socials' },
	{ label: __( 'Copyright Notice', 'sgs-blocks' ), value: 'copyright' },
	{
		label: __( 'Tagline / Description', 'sgs-blocks' ),
		value: 'description',
	},
	{ label: __( 'Google Maps Embed', 'sgs-blocks' ), value: 'map' },
	{
		label: __( 'Website Credit / Attribution', 'sgs-blocks' ),
		value: 'attribution',
	},
	{ label: __( 'Open Now Status', 'sgs-blocks' ), value: 'open-status' },
];

/** Types that support the showIcon toggle. */
const ICON_TYPES = new Set( [ 'phone', 'email', 'address' ] );

export default function Edit( { attributes, setAttributes } ) {
	const {
		displayType,
		showIcon,
		labelCollapse,
		hoursLayout,
		hoursShowClosed,
		hoursClosedLabel,
		hoursCondensedInline,
		hoursDayNames,
		hoursRowJustify,
		addressLink,
		linkUnderline,
		linkUnderlineThickness,
		linkUnderlineColour,
		linkUnderlineColourHover,
		linkUnderlineOffset,
		copyrightPrefix,
		textBefore,
		textAfter,
		iconColour,
		iconColourGradient,
		iconColourHover,
		iconColourHoverGradient,
		textColour,
		textColourGradient,
		textColourHover,
		textColourHoverGradient,
		attributionHoverColour,
		attributionHoverColourFallback,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		borderStyle,
		borderWidth,
	} = attributes;

	const blockProps = useBlockProps( {
		className: `sgs-business-info-wrap sgs-business-info-wrap--${ displayType }`,
	} );

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel (own PanelBody,
			   default InspectorControls group), rendered FIRST so it sits at
			   the top of the inspector. `supports.color` sub-flags are
			   false so WordPress generates no native colour UI to overlap
			   with this panel. Text colour + Icon colour each carry a real
			   normal/hover pair (the framework's 2-state standard,
			   sgs_text_states_css()/mirroring sgs/button's icon
			   states.hover shape). */ }
			<SgsColourPanel
				rows={ [
					{
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: textColour,
								onChange: ( val ) =>
									setAttributes( { textColour: val ?? '' } ),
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
								gradientValue: textColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourHoverGradient: val ?? '',
									} ),
							},
						],
						/* The phone, email, linked address and website credit are links; how
						   they are underlined sits under the colour they are painted in. */
						after: ( 'attribution' === displayType ||
							'phone' === displayType ||
							'email' === displayType ||
							( 'address' === displayType && addressLink ) ) && (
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
									setAttributes( {
										linkUnderlineThickness: val,
									} )
								}
								onColourChange={ ( val ) =>
									setAttributes( {
										linkUnderlineColour: val,
									} )
								}
								onColourHoverChange={ ( val ) =>
									setAttributes( {
										linkUnderlineColourHover: val,
									} )
								}
								onOffsetChange={ ( val ) =>
									setAttributes( {
										linkUnderlineOffset: val,
									} )
								}
							/>
						),
					},
					{
						key: 'icon',
						label: __( 'Icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val ?? '' } ),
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
									setAttributes( {
										iconColourHover: val ?? '',
									} ),
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					/* Label colour — lives in the shared grouped colour panel,
					   like text/icon (this block has no per-element TIER 1
					   panels). Gated on ICON_TYPES (omit, don't disable). */
					ICON_TYPES.has( displayType ) &&
						textRow( {
							key: 'label',
							label: __( 'Label colour', 'sgs-blocks' ),
							attrs: {
								base: 'labelColour',
								hover: 'labelColourHover',
								gradient: 'labelColourGradient',
								hoverGradient: 'labelColourHoverGradient',
							},
							attributes,
							setAttributes,
						} ),
					...( 'open-status' === displayType
						? openStatusColourRows( attributes, setAttributes )
						: [] ),
					...( 'hours' === displayType
						? todayRowColourRows( attributes, setAttributes )
						: [] ),
					...( 'map' === displayType && attributes.mapAddressBar
						? mapBarColourRows( attributes, setAttributes )
						: [] ),
				] }
			/>
			<InspectorControls>
				<PanelBody initialOpen title={ __( 'Display Type', 'sgs-blocks' ) }>
					<SelectControl
						label={ __( 'What to display', 'sgs-blocks' ) }
						value={ displayType }
						options={ TYPE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { displayType: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ 'socials' === displayType && (
						<FlexWrapControl
							label={ __( 'Wrap social links', 'sgs-blocks' ) }
							value={ attributes.flexWrap }
							onChange={ ( val ) =>
								setAttributes( { flexWrap: val } )
							}
						/>
					) }
					<Notice
						isDismissible={ false }
						status="info"
						style={ { marginTop: '12px' } }
					>
						{ __(
							'Edit this site’s business data at Appearance → SGS Site Info.',
							'sgs-blocks'
						) }
					</Notice>
				</PanelBody>

				{ 'open-status' === displayType && (
					<OpenStatusPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }
				{ 'hours' === displayType && (
					<TodayRowPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }
				{ 'map' === displayType && (
					<MapSourcePanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }

				{ ICON_TYPES.has( displayType ) && (
					<PanelBody
						title={ __( 'Display Options', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						{ 'address' === displayType && (
							<ToggleControl
								label={ __(
									'Link the address to Google',
									'sgs-blocks'
								) }
								help={ __(
									'Opens the business on Google: its Google Maps listing (the Maps CID in Site Info), else the Google Business Profile link in Site Info, else a map search for the address.',
									'sgs-blocks'
								) }
								checked={ !! addressLink }
								onChange={ ( val ) =>
									setAttributes( { addressLink: val } )
								}
								__nextHasNoMarginBottom
							/>
						) }
						<ToggleControl
							label={ __( 'Show icon', 'sgs-blocks' ) }
							checked={ showIcon }
							onChange={ ( val ) =>
								setAttributes( { showIcon: val } )
							}
							__nextHasNoMarginBottom
						/>
						{ showIcon && (
							<ResponsiveOverride
								label={ __( 'Icon size', 'sgs-blocks' ) }
								value={ attributes.iconSize }
								onChange={ ( obj ) =>
									setAttributes( { iconSize: obj } )
								}
							>
								{ ( {
									ownValue,
									effectiveValue,
									inherited,
									setOwnValue,
								} ) => (
									<SgsLengthControl
										scale="font-size"
										presets={ false }
										label={ __(
											'Icon size',
											'sgs-blocks'
										) }
										hideLabelFromVision
										help={
											__(
												'Empty keeps the icon at the text size.',
												'sgs-blocks'
											) || undefined
										}
										value={ ownValue || '' }
										placeholder={
											inherited ? effectiveValue : '1em'
										}
										onChange={ ( val ) =>
											setOwnValue( val || '' )
										}
									/>
								) }
							</ResponsiveOverride>
						) }
						{ showIcon && (
							<ResponsiveOverride
								label={ __(
									'Space between icon and text',
									'sgs-blocks'
								) }
								value={ attributes.iconGap }
								onChange={ ( obj ) =>
									setAttributes( { iconGap: obj } )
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
											'Space between icon and text',
											'sgs-blocks'
										) }
										hideLabelFromVision
										help={ null || undefined }
										value={ ownValue || '' }
										placeholder={
											inherited ? effectiveValue : '0.5em'
										}
										onChange={ ( val ) =>
											setOwnValue( val || '' )
										}
									/>
								) }
							</ResponsiveOverride>
						) }

						<ResponsiveOverride
							label={ __( 'Link minimum height', 'sgs-blocks' ) }
							value={ attributes.linkMinHeight }
							onChange={ ( obj ) =>
								setAttributes( { linkMinHeight: obj } )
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
										'Link minimum height',
										'sgs-blocks'
									) }
									hideLabelFromVision
									help={
										__(
											'Empty keeps the 44px touch-target height.',
											'sgs-blocks'
										) || undefined
									}
									value={ ownValue || '' }
									placeholder={
										inherited ? effectiveValue : '44px'
									}
									onChange={ ( val ) =>
										setOwnValue( val || '' )
									}
								/>
							) }
						</ResponsiveOverride>

						<SelectControl
							label={ __(
								'Collapse label to icon',
								'sgs-blocks'
							) }
							help={ __(
								'Hide the text and show just the icon from the chosen breakpoint down (keeps a working call/email link and an accessible name). Requires the icon to be on.',
								'sgs-blocks'
							) }
							value={ labelCollapse || 'none' }
							options={ [
								{
									label: __(
										'Never — always show label',
										'sgs-blocks'
									),
									value: 'none',
								},
								{
									label: __(
										'On mobile (below 768px)',
										'sgs-blocks'
									),
									value: 'mobile',
								},
								{
									label: __(
										'On tablet & mobile (below 1024px)',
										'sgs-blocks'
									),
									value: 'tablet',
								},
								{
									label: __(
										'Always — icon only',
										'sgs-blocks'
									),
									value: 'all',
								},
							] }
							onChange={ ( val ) =>
								setAttributes( { labelCollapse: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</PanelBody>
				) }

				{ /* Opening-hours layout — only read by render.php when
				   displayType === 'hours'. 'condensed' groups consecutive
				   days sharing the same stored hours string into one row. */ }
				{ 'hours' === displayType && (
					<PanelBody
						title={ __( 'Hours Layout', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SelectControl
							label={ __( 'Layout', 'sgs-blocks' ) }
							value={ hoursLayout || 'rows' }
							options={ [
								{
									label: __(
										'One row per day',
										'sgs-blocks'
									),
									value: 'rows',
								},
								{
									label: __(
										'Condensed (group matching days)',
										'sgs-blocks'
									),
									value: 'condensed',
								},
							] }
							onChange={ ( val ) =>
								setAttributes( { hoursLayout: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
						{ 'condensed' === hoursLayout && (
							<>
								<SelectControl
									label={ __( 'Day names', 'sgs-blocks' ) }
									value={ hoursDayNames || 'short' }
									options={ [
										{
											label: __(
												'Short (Mon – Thu)',
												'sgs-blocks'
											),
											value: 'short',
										},
										{
											label: __(
												'Long (Monday – Thursday)',
												'sgs-blocks'
											),
											value: 'long',
										},
									] }
									onChange={ ( val ) =>
										setAttributes( { hoursDayNames: val } )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
								<ToggleControl
									label={ __( 'One line', 'sgs-blocks' ) }
									help={ __(
										'Run the condensed rows in a single line, separated by " · ", instead of stacking them.',
										'sgs-blocks'
									) }
									checked={ !! hoursCondensedInline }
									onChange={ ( val ) =>
										setAttributes( {
											hoursCondensedInline: val,
										} )
									}
									__nextHasNoMarginBottom
								/>
								<ToggleControl
									label={ __(
										'Show closed days',
										'sgs-blocks'
									) }
									help={ __(
										'A day with no stored hours is closed. Off skips it; on shows it with the label below (e.g. "Sun Closed").',
										'sgs-blocks'
									) }
									checked={ !! hoursShowClosed }
									onChange={ ( val ) =>
										setAttributes( {
											hoursShowClosed: val,
										} )
									}
									__nextHasNoMarginBottom
								/>
								{ hoursShowClosed && (
									<TextControl
										label={ __(
											'Closed label',
											'sgs-blocks'
										) }
										value={ hoursClosedLabel ?? '' }
										placeholder={ __(
											'Closed',
											'sgs-blocks'
										) }
										onChange={ ( val ) =>
											setAttributes( {
												hoursClosedLabel: val,
											} )
										}
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								) }
							</>
						) }
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Surrounding Text', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsFreeTextField
						type="rich"
						label={ __( 'Text before', 'sgs-blocks' ) }
						help={ __(
							'Shown before the value in the same line, e.g. "Call the clinic on ". Include the trailing space. Single-line values only.',
							'sgs-blocks'
						) }
						value={ textBefore ?? '' }
						onChange={ ( val ) =>
							setAttributes( { textBefore: val } )
						}
					/>
					<SgsFreeTextField
						type="rich"
						label={ __( 'Text after', 'sgs-blocks' ) }
						help={ __(
							'Shown straight after the value, e.g. ", or send us a message."',
							'sgs-blocks'
						) }
						value={ textAfter ?? '' }
						onChange={ ( val ) =>
							setAttributes( { textAfter: val } )
						}
					/>
				</PanelBody>

				{ /* Copyright prefix — only read by render.php when
				   displayType === 'copyright'. Empty omits the word,
				   leaving just "© {year} {name}" with no leading space. */ }
				{ 'copyright' === displayType && (
					<PanelBody
						title={ __( 'Copyright Line', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<TextControl
							label={ __( 'Copyright prefix', 'sgs-blocks' ) }
							help={ __(
								'Leave empty to show only © and the year.',
								'sgs-blocks'
							) }
							value={ copyrightPrefix ?? '' }
							placeholder={ __( 'Copyright', 'sgs-blocks' ) }
							onChange={ ( val ) =>
								setAttributes( { copyrightPrefix: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</PanelBody>
				) }

				{ /* Hover colour for the ATTRIBUTION credit-sweep
				   (`.sgs-business-attribution .sgs-business-info__link`,
				   style.css), shown only for the attribution display type.
				   Phone/email always render as links (see block.json's `link`
				   element note + render.php). */ }
				{ 'attribution' === displayType && (
					<PanelBody
						title={ __( 'Hover Colour', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<DesignTokenPicker
							label={ __( 'Hover colour', 'sgs-blocks' ) }
							help={ __(
								'The colour the website-credit link sweeps to on hover. Defaults to the SGS brand colour when unset.',
								'sgs-blocks'
							) }
							states={ [
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: attributionHoverColour,
									onChange: ( val ) =>
										setAttributes( {
											attributionHoverColour: val ?? '',
										} ),
								},
							] }
						/>
						<DesignTokenPicker
							label={ __(
								'Hover colour (older browsers)',
								'sgs-blocks'
							) }
							help={ __(
								'Fallback for browsers with no text-clip support — a plain colour swap instead of the sweep.',
								'sgs-blocks'
							) }
							states={ [
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: attributionHoverColourFallback,
									onChange: ( val ) =>
										setAttributes( {
											attributionHoverColourFallback:
												val ?? '',
										} ),
								},
							] }
						/>
					</PanelBody>
				) }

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
								gradientValue: borderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										borderColourHoverGradient: val ?? '',
									} ),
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

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* Typography — the shared TypographyControls component +
				   sgs_typography_css_rule() render.php helper. Root prefix "" —
				   typography applies to the whole wrapper div ($root_sel in
				   render.php), not a specific child element. showFontFamily
				   exposes the font-family control. */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						fontSizePresets
						showDecoration
						showTransform
						showLetterSpacing
						showTextAlign
						showTextWrap
						showTextStroke
						showTextColumns
						showWritingMode
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix=""
						showFontFamily
					/>
				</PanelBody>
			</InspectorControls>

			{ /* The hours rows' position, spacing and lines are styles of one element
			   (hours-row), so they sit together in the Styles tab; a one-line
			   condensed list has no rows to place, space or divide. */ }
			{ 'hours' === displayType &&
				! ( 'condensed' === hoursLayout && hoursCondensedInline ) && (
					<InspectorControls group="styles">
						<PanelBody
							title={ __( 'Hours rows', 'sgs-blocks' ) }
							initialOpen={ false }
						>
							<SelectControl
								label={ __( 'Hours position', 'sgs-blocks' ) }
								value={ hoursRowJustify || 'space-between' }
								options={ [
									{
										label: __(
											'At the end of the row',
											'sgs-blocks'
										),
										value: 'space-between',
									},
									{
										label: __(
											'Next to the day name',
											'sgs-blocks'
										),
										value: 'flex-start',
									},
								] }
								onChange={ ( val ) =>
									setAttributes( { hoursRowJustify: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<ResponsiveOverride
								label={ __( 'Hours row padding', 'sgs-blocks' ) }
								value={ attributes.hoursRowPadding }
								onChange={ ( obj ) =>
									setAttributes( { hoursRowPadding: obj } )
								}
							>
								{ ( { ownValue, setOwnValue } ) => (
									<SgsBoxControl
										label={ __(
											'Hours row padding',
											'sgs-blocks'
										) }
										values={
											ownValue &&
											typeof ownValue === 'object'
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
							<SeparatorsPanel
								bare
								label={ __(
									'Lines between rows',
									'sgs-blocks'
								) }
								attributes={ attributes }
								setAttributes={ setAttributes }
							/>
						</PanelBody>
					</InspectorControls>
				) }

			{ 'hours' === displayType && (
				<InspectorControls group="styles">
					<PanelBody
						title={ __( 'Label typography', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							prefix="label"
							showSize={ false }
							showStyle={ false }
							showLineHeight={ false }
						/>
					</PanelBody>
				</InspectorControls>
			) }

			{ 'map' === displayType && attributes.mapAddressBar && (
				<InspectorControls group="styles">
					<MapBarStylePanels
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</InspectorControls>
			) }

			{ 'open-status' === displayType && (
				<InspectorControls group="styles">
					<PanelBody
						title={ __( 'Status pill typography', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							prefix="openStatusPill"
							fontSizePresets
							showFontFamily
							showLetterSpacing
							showTransform
						/>
					</PanelBody>
					<PanelBody
						title={ __( 'Status pill spacing', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ResponsiveOverride
							label={ __( 'Pill padding', 'sgs-blocks' ) }
							value={ attributes.openStatusPillPadding }
							onChange={ ( obj ) =>
								setAttributes( { openStatusPillPadding: obj } )
							}
						>
							{ ( { ownValue, setOwnValue } ) => (
								<SgsBoxControl
									label={ __( 'Pill padding', 'sgs-blocks' ) }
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
						<ResponsiveOverride
							label={ __( 'Space between dot and words', 'sgs-blocks' ) }
							value={ attributes.openStatusPillGap }
							onChange={ ( obj ) =>
								setAttributes( { openStatusPillGap: obj } )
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
										'Space between dot and words',
										'sgs-blocks'
									) }
									hideLabelFromVision
									value={ ownValue || '' }
									placeholder={
										inherited ? effectiveValue : '0.5em'
									}
									onChange={ ( val ) =>
										setOwnValue( val || '' )
									}
								/>
							) }
						</ResponsiveOverride>
					</PanelBody>
					<PanelBody
						title={ __( 'Closing and opening line typography', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							prefix="openStatusNext"
							fontSizePresets
							showFontFamily
							showLetterSpacing
							showTransform
						/>
					</PanelBody>
				</InspectorControls>
			) }

			<div { ...blockProps }>
				<SsrPreviewGuard>
					<ServerSideRender
						block="sgs/business-info"
						attributes={ attributes }
					/>
				</SsrPreviewGuard>
			</div>
		</>
	);
}
