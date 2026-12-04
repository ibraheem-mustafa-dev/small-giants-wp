/**
 * Controls of the commerce look's Checkout marks that no table row draws: whether the option cards draw WooCommerce's
 * selector dot, whether the order summary sits before or after the Place order button once WooCommerce stacks the checkout
 * into one column, the line WooCommerce draws down the left of numbered steps (shown or hidden, and its colour), and the
 * chosen fill of the option radio circle. All are unset by default (WooCommerce's own look). The circle's size and border
 * and the step title's fill and padding are table settings, drawn by table-panels.js.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { SelectControl, ToggleControl } from '@wordpress/components';
import { ColourRow } from './controls';

const SUMMARY_PLACEMENTS = [
	{ value: '', label: __( 'Before the Place order button (WooCommerce default)', 'sgs-blocks' ) },
	{ value: 'after', label: __( 'After the Place order button', 'sgs-blocks' ) },
];

const CONNECTOR_STATES = [
	{ value: '', label: __( 'Shown (WooCommerce default)', 'sgs-blocks' ) },
	{ value: 'hidden', label: __( 'Hidden', 'sgs-blocks' ) },
];

/**
 * The line WooCommerce draws down the left of numbered checkout steps: shown or hidden, and its colour.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The controls.
 */
export function StepConnectorControls( { attributes, setAttributes } ) {
	return (
		<>
			<SelectControl
				label={ __( 'Line joining the step numbers', 'sgs-blocks' ) }
				help={ __( 'The thin line WooCommerce draws down the left of each step when the step numbers are on. WooCommerce already hides it on small screens.', 'sgs-blocks' ) }
				value={ 'hidden' === attributes.sgsStepConnector ? 'hidden' : '' }
				options={ CONNECTOR_STATES }
				onChange={ ( val ) => setAttributes( { sgsStepConnector: val || undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ColourRow
				label={ __( 'Line colour', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				name="sgsStepConnectorColour"
			/>
		</>
	);
}

/**
 * The chosen option radio circle's fill.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The control.
 */
export function RadioCheckedFillControl( { attributes, setAttributes } ) {
	return (
		<ColourRow
			label={ __( 'Chosen radio circle fill', 'sgs-blocks' ) }
			attributes={ attributes }
			setAttributes={ setAttributes }
			name="sgsRadioIndicatorCheckedFill"
		/>
	);
}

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
			help={ __( 'The whole card is the control: the radio input stays in the page for keyboard and screen reader users, and keyboard focus rings the whole card. Set "Chosen option fill" and "Chosen option border colour" so the chosen card shows the choice, and the card padding to suit. While the dot is hidden, the circle settings (size, border, chosen fill) do not apply.', 'sgs-blocks' ) }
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
