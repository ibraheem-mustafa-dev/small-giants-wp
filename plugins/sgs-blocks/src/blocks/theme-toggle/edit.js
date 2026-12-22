import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSetting,
	useSettings,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, Notice } from '@wordpress/components';
import {
	SgsColourPanel,
	fillRow,
	textRow,
	TypographyControls,
	ResponsiveOverride,
	SgsBorderControl,
	IconPicker,
	SgsLengthControl,
	BooleanResponsiveControl,
	ResponsiveBoxControls,
} from '../../components';
import { usePreviewTier } from '../../utils';
import { patchTier } from '../../utils/patch-tier';
import { themeTogglePreview } from './preview-style';

import SgsFreeTextField from '../../components/SgsFreeTextField';
const TOGGLE_STYLE_OPTIONS = [
	{ label: __( 'Switch', 'sgs-blocks' ), value: 'switch' },
	{
		label: __( 'Segmented (light / dark / auto)', 'sgs-blocks' ),
		value: 'segmented',
	},
];

const LABEL_ROLL_OPTIONS = [
	{ label: __( 'Off', 'sgs-blocks' ), value: '' },
	{ label: __( 'Roll up', 'sgs-blocks' ), value: 'up' },
	{ label: __( 'Roll up + scale', 'sgs-blocks' ), value: 'up-scale' },
];

export default function Edit( { attributes, setAttributes } ) {
	const {
		toggleStyle,
		label,
		labelRoll,
		iconOnly,
		iconOnlyTablet,
		iconOnlyMobile,
		lightIcon,
		darkIcon,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		borderWidth,
		borderStyle,
		borderRadius,
	} = attributes;

	// Site-level dark palette check (D.5): render.php emits nothing on the frontend
	// (bar an editor comment) when the site has no derived dark palette — this mirrors
	// that check here so the notice always matches what the canvas/frontend actually do.
	const darkPalette = useSetting( 'custom.dark' );
	const hasDarkPalette = !! (
		darkPalette && Object.keys( darkPalette ).length
	);

	const blockProps = useBlockProps( {
		className: 'sgs-theme-toggle-preview',
	} );
	const [ palette ] = useSettings( 'color.palette' );
	const preview = themeTogglePreview( attributes, usePreviewTier(), palette );

	// Contrast check for border colour — warn if border fails WCAG 3:1 contrast
	// against the block's own background. When the background is a gradient,
	// the flat backgroundColour is not rendered, so skip the check in that case.
	const themeToggleContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	return (
		<>
			<SgsColourPanel
				initialOpen
				rows={ [
					textRow( {
						key: 'label',
						label: __( 'Label colour', 'sgs-blocks' ),
						attrs: {
							base: 'textColour',
							hover: 'textColourHover',
							current: 'textColourPressed',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'icon',
						label: __( 'Icon colour', 'sgs-blocks' ),
						attrs: {
							base: 'iconColour',
							hover: 'iconColourHover',
						},
						attributes,
						setAttributes,
					} ),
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
				] }
			/>
			<InspectorControls>
				<PanelBody
					initialOpen
					title={ __( 'Theme Toggle Settings', 'sgs-blocks' ) }
				>
					<SelectControl
						label={ __( 'Style', 'sgs-blocks' ) }
						value={ toggleStyle }
						options={ TOGGLE_STYLE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { toggleStyle: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Label', 'sgs-blocks' ) }
						value={ label }
						onChange={ ( val ) => setAttributes( { label: val } ) }
					/>
					{ 'switch' === toggleStyle && (
						<>
							<SelectControl
								label={ __( 'Label roll', 'sgs-blocks' ) }
								value={ labelRoll }
								options={ LABEL_ROLL_OPTIONS }
								onChange={ ( val ) =>
									setAttributes( { labelRoll: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<IconPicker
								label={ __( 'Light-mode icon', 'sgs-blocks' ) }
								value={ lightIcon }
								onChange={ ( val ) =>
									setAttributes( { lightIcon: val } )
								}
							/>
							<IconPicker
								label={ __( 'Dark-mode icon', 'sgs-blocks' ) }
								value={ darkIcon }
								onChange={ ( val ) =>
									setAttributes( { darkIcon: val } )
								}
							/>
						</>
					) }
					<BooleanResponsiveControl
						label={ __(
							'Icon only (hide the label visually)',
							'sgs-blocks'
						) }
						help={ __(
							'Off shows the label text (label stays the accessible name either way).',
							'sgs-blocks'
						) }
						attrBase="iconOnly"
						attrTablet="iconOnlyTablet"
						attrMobile="iconOnlyMobile"
						attributes={ {
							iconOnly,
							iconOnlyTablet,
							iconOnlyMobile,
						} }
						setAttributes={ setAttributes }
					/>
					{ ! hasDarkPalette && (
						<Notice
							status="warning"
							isDismissible={ false }
							className="sgs-theme-toggle-notice"
						>
							{ __(
								'Dark colours are off for this site — this block will not render on the frontend until an automatic dark palette is enabled for this client (_sgsDark.enabled in the theme snapshot).',
								'sgs-blocks'
							) }
						</Notice>
					) }
				</PanelBody>
			</InspectorControls>

			{ /* Styles tab (Spec 35 PART O, THE PLACEMENT RULE) */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						fontSizePresets
						showFontFamily
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="label" showLetterSpacing showTransform
					/>
				</PanelBody>

				<PanelBody
					title={ __( 'Icon', 'sgs-blocks' ) }
					initialOpen={ false }
				>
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
								label={ __( 'Icon size', 'sgs-blocks' ) }
								hideLabelFromVision
								help={ __(
									'Empty keeps the icons at 20px.',
									'sgs-blocks'
								) }
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue : '20px'
								}
								onChange={ ( val ) => setOwnValue( val || '' ) }
							/>
						) }
					</ResponsiveOverride>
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
						colourStates={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: borderColour,
								onChange: ( val ) =>
									setAttributes( { borderColour: val ?? '' } ),
								gradientValue: borderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { borderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: borderColourHover,
								onChange: ( val ) =>
									setAttributes( { borderColourHover: val ?? '' } ),
								gradientValue: borderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( { borderColourHoverGradient: val ?? '' } ),
								linked: true,
							},
						] }
						styleOptions={ ALL_BORDER_STYLES }
						widthValues={ borderWidth }
						onWidthChange={ ( val ) =>
							setAttributes( { borderWidth: val } )
						}
						styleValue={ borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						contrastAgainst={ themeToggleContrastAgainst }
						radiusLabel={ __( 'Border radius', 'sgs-blocks' ) }
						radiusValues={ {
							base: borderRadius?.desktop ?? {},
							tablet: borderRadius?.tablet ?? {},
							mobile: borderRadius?.mobile ?? {},
						} }
						onRadiusChange={ ( tier, next ) => {
							const key = 'base' === tier ? 'desktop' : tier;
							patchTier(
								attributes,
								setAttributes,
								'borderRadius',
								key,
								next
							);
						} }
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ 'switch' === toggleStyle ? (
					<button
						type="button"
						className={ [
							'sgs-theme-toggle',
							'sgs-dark-mode-toggle',
							...preview.iconOnlyClasses,
						].join( ' ' ) }
						style={ preview.buttonStyle }
						aria-pressed="false"
						disabled
					>
						<span
							className="sgs-theme-toggle__icon sgs-icon-sun"
							aria-hidden="true"
							style={ preview.iconStyle }
						/>
						<span
							className="sgs-theme-toggle__icon sgs-icon-moon"
							aria-hidden="true"
							style={ preview.iconStyle }
						/>
						<span
							className="sgs-theme-toggle__label"
							style={ preview.labelStyle }
						>
							{ label }
						</span>
					</button>
				) : (
					<div
						className="sgs-theme-toggle sgs-theme-toggle--segmented"
						style={ preview.buttonStyle }
						role="radiogroup"
						aria-label={ __( 'Colour scheme', 'sgs-blocks' ) }
					>
						<button
							type="button"
							role="radio"
							aria-checked="false"
							disabled
						>
							{ __( 'Light', 'sgs-blocks' ) }
						</button>
						<button
							type="button"
							role="radio"
							aria-checked="false"
							disabled
						>
							{ __( 'Dark', 'sgs-blocks' ) }
						</button>
						<button
							type="button"
							role="radio"
							aria-checked="true"
							disabled
						>
							{ __( 'Auto', 'sgs-blocks' ) }
						</button>
					</div>
				) }
			</div>
		</>
	);
}
