/**
 * Two Checkout switches of the commerce look that each choose between two arrangements and carry no length or colour:
 * whether the option cards draw WooCommerce's selector dot, and whether the order summary sits before or after the Place
 * order button once WooCommerce stacks the checkout into one column. Both are unset by default (WooCommerce's own look).
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { SelectControl, ToggleControl } from '@wordpress/components';

const SUMMARY_PLACEMENTS = [
	{ value: '', label: __( 'Before the Place order button (WooCommerce default)', 'sgs-blocks' ) },
	{ value: 'after', label: __( 'After the Place order button', 'sgs-blocks' ) },
];

/**
 * The option cards' selector dot: the whole card is the control and the card's own look shows the choice.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The control.
 */
export function OptionDotSwitch( { attributes, setAttributes } ) {
	return (
		<ToggleControl
			__nextHasNoMarginBottom
			label={ __( 'Hide the selector dot on the option cards', 'sgs-blocks' ) }
			help={ __( 'The whole card is the control: the radio input stays in the page for keyboard and screen reader users, and keyboard focus rings the whole card. Set "Chosen option fill" and "Chosen option border colour" so the chosen card shows the choice, and the card padding to suit.', 'sgs-blocks' ) }
			checked={ true === attributes.sgsOptionHideDot }
			onChange={ ( on ) => setAttributes( { sgsOptionHideDot: on ? true : undefined } ) }
		/>
	);
}

/**
 * Where the order summary sits on a stacked (one-column) checkout.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The control.
 */
export function SummaryPlacementControl( { attributes, setAttributes } ) {
	return (
		<SelectControl
			label={ __( 'Order summary on narrow screens', 'sgs-blocks' ) }
			help={ __( 'Applies while WooCommerce stacks the checkout into one column. Only the look changes: keyboard order follows it in browsers that support CSS reading-flow, and otherwise keeps WooCommerce\'s own order.', 'sgs-blocks' ) }
			value={ 'after' === attributes.sgsSummaryPlacement ? 'after' : '' }
			options={ SUMMARY_PLACEMENTS }
			onChange={ ( val ) => setAttributes( { sgsSummaryPlacement: val || undefined } ) }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		/>
	);
}
