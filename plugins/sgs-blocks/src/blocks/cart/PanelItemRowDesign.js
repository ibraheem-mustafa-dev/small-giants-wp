import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import {
	ResponsiveOverride,
	SgsBorderControl,
	SgsLengthControl,
	TypographyControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';

// The stepper's number and its plus and minus signs share one text style; the signs can take a size and weight of their own.
const QTY_TARGETS = [
	{
		key: 'itemQty',
		prefix: 'itemQty',
		label: __( 'Quantity stepper text', 'sgs-blocks' ),
		showStyle: false,
		showLineHeight: true, showFontFamily: true, showLetterSpacing: true, showTransform: true,
	},
	{
		key: 'itemQtyStep',
		prefix: 'itemQtyStep',
		label: __( 'Plus and minus signs', 'sgs-blocks' ),
		showStyle: false,
		showLineHeight: true, showFontFamily: true, showLetterSpacing: true, showTransform: true,
	},
];

/**
 * SGS Cart — the quantity stepper's look (height, border, corners, text). Its fill
 * and text colours are rows in the colour panel (panelColourRows.js). Printed by
 * includes/helpers-cart-panel-items-css.php::sgs_cart_qty_stepper_css().
 *
 * @param {Object}   root0               Props.
 * @param {Object}   root0.attributes    The block's current attributes.
 * @param {Function} root0.setAttributes The block's attribute setter.
 * @param {boolean}  root0.hasPanel      Whether displayMode is flyout|drawer.
 */
export default function PanelItemRowDesign( {
	attributes,
	setAttributes,
	hasPanel,
} ) {
	if (
		! hasPanel ||
		false === attributes.itemShowQty ||
		'stepper' !== attributes.itemQtyStyle
	) {
		return null;
	}
	return (
		<PanelBody
			title={ __( 'Mini-cart quantity stepper', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<TypographyControls
				attributes={ attributes }
				setAttributes={ setAttributes }
				targets={ QTY_TARGETS }
			/>
			<ResponsiveOverride
				label={ __( 'Stepper height', 'sgs-blocks' ) }
				value={ attributes.itemQtyHeight }
				onChange={ ( obj ) => setAttributes( { itemQtyHeight: obj } ) }
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						presets={ false }
						label={ __( 'Stepper height', 'sgs-blocks' ) }
						hideLabelFromVision
						value={ ownValue || '' }
						placeholder={ inherited ? effectiveValue : '44px' }
						onChange={ ( val ) => setOwnValue( val || '' ) }
					/>
				) }
			</ResponsiveOverride>
			<SgsBorderControl
				widthValues={ borderWidthBox( attributes.itemQtyBorderWidth ) }
				onWidthChange={ ( next ) =>
					setAttributes( { itemQtyBorderWidth: next } )
				}
				styleValue={ attributes.itemQtyBorderStyle }
				onStyleChange={ ( val ) =>
					setAttributes( { itemQtyBorderStyle: val } )
				}
				styleOptions={ ALL_BORDER_STYLES }
				colourStates={ borderColourStates( {
					attributes,
					setAttributes,
					names: {
						colour: 'itemQtyBorderColour',
						hover: 'itemQtyBorderColourHover',
					},
				} ) }
				colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
				colourLinked
				radiusLabel={ __( 'Stepper corners', 'sgs-blocks' ) }
				radiusValues={ borderRadiusTiers( attributes.itemQtyRadius ) }
				onRadiusChange={ borderRadiusWriter(
					attributes,
					setAttributes,
					'itemQtyRadius'
				) }
			/>
		</PanelBody>
	);
}
