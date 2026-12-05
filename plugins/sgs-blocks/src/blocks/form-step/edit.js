import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import AddFieldControl, { FORM_FIELDS } from '../form/AddFieldControl';
// WS-4: shared sgs/container wrapper editor controls (content kind = width/spacing).
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import {
	SgsColourPanel,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	backgroundPaintPreview,
	textPaintPreview,
	usePreviewTier,
	BandWrap,
	wrapperPreview,
} from '../../utils';

import AuthoredText from '../../components/AuthoredText';
import SgsFreeTextField from '../../components/SgsFreeTextField';
export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		label,
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
	} = attributes;

	// Contrast check for border — warn if border fails WCAG contrast against
	// the block's own background. When there's no background set or a gradient
	// is active, skip the check entirely.
	const formStepContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	// D288/D636 pattern (mirrors sgs/container): render.php applies textColour/
	// textColourGradient to $sgs_fs_sel — the block's own root `wrapper` element
	// (block.json attrMap css:color/css:background-image) — so the preview
	// belongs on blockProps.style.
	const [ colourPalette ] = useSettings( 'color.palette' );

	const previewTier = usePreviewTier();
	const wrapper = wrapperPreview( attributes, previewTier, colourPalette );

	const blockProps = useBlockProps( {
		className: 'sgs-form-step',
		style: {
			...wrapper.style,
			...backgroundPaintPreview(
				backgroundColour,
				backgroundColourGradient,
				colourPalette
			),
			...textPaintPreview(
				textColour,
				textColourGradient,
				colourPalette
			),
		},
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'sgs-form-step__inner' },
		{
			orientation: 'vertical',
			prioritizedInserterBlocks: FORM_FIELDS,
		}
	);

	return (
		<>
			<AddFieldControl rootClientId={ clientId } />
			<SgsColourPanel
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
				<PanelBody
					initialOpen
					title={ __( 'Step Settings', 'sgs-blocks' ) }
				>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Step Label', 'sgs-blocks' ) }
						value={ label }
						onChange={ ( value ) =>
							setAttributes( { label: value } )
						}
						help={ __(
							'Label shown in the progress bar.',
							'sgs-blocks'
						) }
					/>
				</PanelBody>
				{ /* Width / spacing (WS-4 container wrapper) */ }
				<ContainerWrapperControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="content"
				/>
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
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
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.borderColour,
								onChange: ( val ) =>
									setAttributes( {
										borderColour: val ?? '',
									} ),
								gradientValue: attributes.borderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										borderColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.borderColourHover,
								onChange: ( val ) =>
									setAttributes( {
										borderColourHover: val ?? '',
									} ),
								gradientValue:
									attributes.borderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										borderColourHoverGradient: val ?? '',
									} ),
								linked: true,
							},
						] }
						styleOptions={ ALL_BORDER_STYLES }
						contrastAgainst={ formStepContrastAgainst }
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

			<InspectorControls group="styles">
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				<BandWrap
					hasBandProps={ wrapper.hasBandProps }
					bandStyle={ wrapper.bandStyle }
				>
					<div className="sgs-form-step__header">
						<strong>
							<AuthoredText value={ label } />
						</strong>
					</div>
					<div { ...innerBlocksProps } />
				</BandWrap>
			</div>
		</>
	);
}
