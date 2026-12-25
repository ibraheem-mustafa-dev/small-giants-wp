/**
 * SGS Basket Offer: editor.
 *
 * The card is the shop's own product, so the canvas previews it through `ServerSideRender`. The inspector holds the product,
 * the words, the colours, the type, the sizes and the borders of the card, the picture and the button.
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import ServerSideRender from '../../components/ServerSideRender';
import ProductPickerControl from '../../components/ProductPickerControl';
import {
	BOX_UNITS,
	ResponsiveBoxControls,
	ResponsiveOverride,
	SgsBorderControl,
	SgsBoxControl,
	SgsColourPanel,
	SgsLengthControl,
	ShadowControl,
	SsrPreviewGuard,
	TypographyControls,
	fillRow,
	normaliseResponsiveBox,
	shadowAttrKeys,
	textRow,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';

const TYPE = {
	showWeight: true,
	showFontFamily: true,
	showLineHeight: true,
	showLetterSpacing: true,
	showTransform: true,
	showStyle: false,
};
const TEXT_TARGETS = [
	[ 'upsellTitle', __( 'Heading', 'sgs-blocks' ) ],
	[ 'upsellText', __( 'Line under the heading', 'sgs-blocks' ) ],
	[ 'upsellButton', __( 'Button', 'sgs-blocks' ) ],
].map( ( [ prefix, label ] ) => ( { key: prefix, prefix, label, ...TYPE } ) );

/**
 * @param {Object}   props               Block props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} Editor markup.
 */
export default function Edit( { attributes, setAttributes, name } ) {
	const blockProps = useBlockProps( {
		className: 'sgs-basket-offer-editor',
	} );
	const words = ( attr, label, help ) => (
		<TextControl
			label={ label }
			help={ help }
			value={ attributes[ attr ] ?? '' }
			onChange={ ( val ) => setAttributes( { [ attr ]: val ?? '' } ) }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		/>
	);
	const row = ( make, key, label, attrs ) =>
		make( { key, label, attrs, attributes, setAttributes } );

	// A border the card's own flat fill hides is warned about; a gradient fill paints over the flat one, so it is not compared.
	const basketOfferContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	const colourRows = [
		row( fillRow, 'background', __( 'Card background', 'sgs-blocks' ), {
			base: 'backgroundColour',
			gradient: 'backgroundColourGradient',
		} ),
		row( textRow, 'title', __( 'Heading', 'sgs-blocks' ), {
			base: 'upsellTitleColour',
		} ),
		row( textRow, 'text', __( 'Line under the heading', 'sgs-blocks' ), {
			base: 'upsellTextColour',
		} ),
		row( fillRow, 'button', __( 'Button background', 'sgs-blocks' ), {
			base: 'upsellButtonBg',
			hover: 'upsellButtonBgHover',
		} ),
		row( textRow, 'buttonText', __( 'Button text', 'sgs-blocks' ), {
			base: 'upsellButtonColour',
			hover: 'upsellButtonColourHover',
		} ),
	];

	return (
		<>
			<InspectorControls group="color">
				<SgsColourPanel rows={ colourRows } />
			</InspectorControls>
			<InspectorControls>
				<PanelBody initialOpen title={ __( 'Offer', 'sgs-blocks' ) }>
					<ProductPickerControl
						label={ __( 'Product to offer', 'sgs-blocks' ) }
						help={ __(
							'Shown while the basket has lines and this product is not one of them. A simple product, or a variable product whose default options are all set, is added in one tap; any other product makes the button a link to its page.',
							'sgs-blocks'
						) }
						value={ Number( attributes.upsellProductId ) || 0 }
						onChange={ ( id ) =>
							setAttributes( { upsellProductId: id } )
						}
					/>
					{ words(
						'upsellTitle',
						__( 'Heading', 'sgs-blocks' ),
						__( 'Empty uses the product name.', 'sgs-blocks' )
					) }
					{ words(
						'upsellText',
						__( 'Line under the heading', 'sgs-blocks' ),
						__(
							'Type {price} where the price should go. Empty prints none.',
							'sgs-blocks'
						)
					) }
					{ words(
						'upsellButtonLabel',
						__( 'Button label', 'sgs-blocks' ),
						__(
							'Type {price} where the price should go.',
							'sgs-blocks'
						)
					) }
					<ToggleControl
						label={ __( 'Show the product picture', 'sgs-blocks' ) }
						checked={ false !== attributes.upsellShowImage }
						onChange={ ( val ) =>
							setAttributes( { upsellShowImage: val } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>

				<PanelBody
					title={ __( 'Text', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ TEXT_TARGETS }
					/>
				</PanelBody>

				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				>
					<ResponsiveOverride
						label={ __( 'Space between the parts', 'sgs-blocks' ) }
						value={ attributes.gap }
						onChange={ ( obj ) => setAttributes( { gap: obj } ) }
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
									'Space between the parts',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue : '12px'
								}
								onChange={ ( val ) => setOwnValue( val || '' ) }
							/>
						) }
					</ResponsiveOverride>
				</ResponsiveBoxControls>

				<PanelBody
					title={ __( 'Card border and shadow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox( attributes.borderWidth ) }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourLinked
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
						contrastAgainst={ basketOfferContrastAgainst }
						radiusLabel={ __( 'Card corners', 'sgs-blocks' ) }
						radiusValues={ borderRadiusTiers(
							attributes.borderRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'borderRadius'
						) }
					/>
					<ShadowControl
						label={ __( 'Card shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'boxShadow' ) }
					/>
				</PanelBody>

				{ false !== attributes.upsellShowImage && (
					<PanelBody
						title={ __( 'Picture', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ResponsiveOverride
							label={ __( 'Picture size', 'sgs-blocks' ) }
							value={ attributes.upsellImageSize }
							onChange={ ( obj ) =>
								setAttributes( { upsellImageSize: obj } )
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
									label={ __( 'Picture size', 'sgs-blocks' ) }
									hideLabelFromVision
									value={ ownValue || '' }
									placeholder={
										inherited ? effectiveValue : '56px'
									}
									onChange={ ( val ) =>
										setOwnValue( val || '' )
									}
								/>
							) }
						</ResponsiveOverride>
						<SgsBorderControl
							widthValues={ borderWidthBox(
								attributes.upsellImageBorderWidth
							) }
							onWidthChange={ ( next ) =>
								setAttributes( {
									upsellImageBorderWidth: next,
								} )
							}
							styleValue={ attributes.upsellImageBorderStyle }
							onStyleChange={ ( val ) =>
								setAttributes( { upsellImageBorderStyle: val } )
							}
							styleOptions={ ALL_BORDER_STYLES }
							colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
							colourLinked
							colourStates={ borderColourStates( {
								attributes,
								setAttributes,
								names: {
									colour: 'upsellImageBorderColour',
									hover: 'upsellImageBorderColourHover',
								},
							} ) }
							contrastAgainst={ basketOfferContrastAgainst }
							radiusLabel={ __(
								'Picture corners',
								'sgs-blocks'
							) }
							radiusValues={ borderRadiusTiers(
								attributes.upsellImageRadius
							) }
							onRadiusChange={ borderRadiusWriter(
								attributes,
								setAttributes,
								'upsellImageRadius'
							) }
						/>
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Button', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox(
							attributes.upsellButtonBorderWidth
						) }
						onWidthChange={ ( next ) =>
							setAttributes( { upsellButtonBorderWidth: next } )
						}
						styleValue={ attributes.upsellButtonBorderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { upsellButtonBorderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourLinked
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'upsellButtonBorderColour',
								hover: 'upsellButtonBorderColourHover',
							},
						} ) }
						contrastAgainst={ attributes.upsellButtonBg || '' }
						radiusLabel={ __( 'Button corners', 'sgs-blocks' ) }
						radiusValues={ borderRadiusTiers(
							attributes.upsellButtonRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'upsellButtonRadius'
						) }
					/>
					<ResponsiveOverride
						label={ __( 'Button padding', 'sgs-blocks' ) }
						value={ attributes.upsellButtonPadding }
						onChange={ ( obj ) =>
							setAttributes( { upsellButtonPadding: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsBoxControl
								label={ __( 'Button padding', 'sgs-blocks' ) }
								hideLabelFromVision
								defaults={ spacingDefaultsFor(
									name,
									'upsellButtonPadding'
								) }
								values={
									ownValue && 'object' === typeof ownValue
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
						label={ __( 'Button height', 'sgs-blocks' ) }
						value={ attributes.upsellButtonMinHeight }
						onChange={ ( obj ) =>
							setAttributes( { upsellButtonMinHeight: obj } )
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
								label={ __( 'Button height', 'sgs-blocks' ) }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue : '44px'
								}
								onChange={ ( val ) => setOwnValue( val || '' ) }
							/>
						) }
					</ResponsiveOverride>
					<ShadowControl
						label={ __( 'Button shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'upsellButtonShadow' ) }
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<SsrPreviewGuard>
					<ServerSideRender
						block="sgs/basket-offer"
						attributes={ attributes }
					/>
				</SsrPreviewGuard>
			</div>
		</>
	);
}
