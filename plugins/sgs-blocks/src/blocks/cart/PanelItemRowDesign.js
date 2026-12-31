import { __ } from '@wordpress/i18n';
import QtyStepperPanel from '../../components/QtyStepperPanel';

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
		<QtyStepperPanel
			attributes={ attributes }
			setAttributes={ setAttributes }
			title={ __( 'Mini-cart quantity stepper', 'sgs-blocks' ) }
			targets={ QTY_TARGETS }
			prefix="itemQty"
			labels={ {
				height: __( 'Stepper height', 'sgs-blocks' ),
				radius: __( 'Stepper corners', 'sgs-blocks' ),
				colour: __( 'Border colour', 'sgs-blocks' ),
			} }
			heightDefault="44px"
		/>
	);
}
