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
 * A length per device.
 *
 * @param {Object}   props
 * @param {string}   props.attr        Attribute name (a tier object of CSS lengths).
 * @param {string}   props.label       Control label.
 * @param {string}   props.placeholder The stylesheet's own value.
 * @param {Object}   props.attributes  Block attributes.
 * @param {Function} props.set         Attribute setter.
 * @return {JSX.Element} Control.
 */
function TierLength( { attr, label, placeholder, attributes, set } ) {
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes[ attr ] }
			onChange={ ( obj ) => set( { [ attr ]: obj } ) }
		>
			{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
				<SgsLengthControl
					presets={ false }
					label={ label }
					hideLabelFromVision
					value={ ownValue || '' }
					placeholder={ inherited ? effectiveValue : placeholder }
					onChange={ ( val ) => setOwnValue( val || '' ) }
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * The border of one part.
 *
 * @param {Object}   props
 * @param {string}   props.prefix      Attribute prefix: `''` for the card.
 * @param {Object}   props.attributes  Block attributes.
 * @param {Function} props.set         Attribute setter.
 * @param {string}   props.radiusLabel Label of the corner control.
 * @return {JSX.Element} Control.
 */
function PartBorder( { prefix, attributes, set, radiusLabel } ) {
	const name = ( tail ) =>
		prefix ? prefix + tail : tail[ 0 ].toLowerCase() + tail.slice( 1 );
	const names = {
		colour: name( 'BorderColour' ),
		hover: name( 'BorderColourHover' ),
		...( prefix
			? {}
			: {
					gradient: 'borderColourGradient',
					hoverGradient: 'borderColourHoverGradient',
			  } ),
	};
	const width = name( 'BorderWidth' );
	const style = name( 'BorderStyle' );
	const radius = prefix ? prefix + 'Radius' : 'borderRadius';
	return (
		<SgsBorderControl
			widthValues={ borderWidthBox( attributes[ width ] ) }
			onWidthChange={ ( next ) => set( { [ width ]: next } ) }
			styleValue={ attributes[ style ] }
			onStyleChange={ ( val ) => set( { [ style ]: val } ) }
			styleOptions={ ALL_BORDER_STYLES }
			colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
			colourLinked
			colourStates={ borderColourStates( {
				attributes,
				setAttributes: set,
				names,
			} ) }
			radiusLabel={ radiusLabel }
			radiusValues={ borderRadiusTiers( attributes[ radius ] ) }
			onRadiusChange={ borderRadiusWriter( attributes, set, radius ) }
		/>
	);
}

/**
 * @param {Object}   props               Block props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} Editor markup.
 */
export default function Edit( { attributes, setAttributes } ) {
	const blockProps = useBlockProps( {
		className: 'sgs-basket-offer-editor',
	} );
	const shared = { attributes, set: setAttributes };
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
					<TierLength
						{ ...shared }
						attr="gap"
						label={ __( 'Space between the parts', 'sgs-blocks' ) }
						placeholder="12px"
					/>
				</ResponsiveBoxControls>

				<PanelBody
					title={ __( 'Card border and shadow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<PartBorder
						{ ...shared }
						prefix=""
						radiusLabel={ __( 'Card corners', 'sgs-blocks' ) }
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
						<TierLength
							{ ...shared }
							attr="upsellImageSize"
							label={ __( 'Picture size', 'sgs-blocks' ) }
							placeholder="56px"
						/>
						<PartBorder
							{ ...shared }
							prefix="upsellImage"
							radiusLabel={ __(
								'Picture corners',
								'sgs-blocks'
							) }
						/>
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Button', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<PartBorder
						{ ...shared }
						prefix="upsellButton"
						radiusLabel={ __( 'Button corners', 'sgs-blocks' ) }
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
