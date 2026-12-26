/**
 * Controls of the commerce look's Checkout marks that no table row draws: whether the option cards draw WooCommerce's
 * selector dot, whether the order summary sits before or after the Place order button once WooCommerce stacks the checkout
 * into one column, the line WooCommerce draws down the left of numbered steps (shown or hidden, and its colour), where each
 * step number sits and whether it ends in a dot, the chosen fill of the option radio circle, and the form switches (the guest checkout line hidden, the
 * Country drop-down hidden for a single-country shop, two address columns on phones). All are unset by default
 * (WooCommerce's own look). The circle's size and border, the step title's fill and padding and the step number's colour
 * are table settings, drawn by table-panels.js.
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

const NUMBER_PLACEMENTS = [
	{ value: '', label: __( 'Beside the step on wide screens (WooCommerce default)', 'sgs-blocks' ) },
	{ value: 'inline', label: __( 'Before the step title at every width', 'sgs-blocks' ) },
];

const ADDRESS_COLUMNS = [
	{ value: '', label: __( 'WooCommerce default', 'sgs-blocks' ) },
	{ value: '2', label: __( 'Two columns', 'sgs-blocks' ) },
];

const CONNECTOR_STATES = [
	{ value: '', label: __( 'Shown (WooCommerce default)', 'sgs-blocks' ) },
	{ value: 'hidden', label: __( 'Hidden', 'sgs-blocks' ) },
];

/**
 * The line WooCommerce draws down the left of numbered checkout steps (shown or hidden, and its colour), and where each step
 * number sits and whether it ends in a dot.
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
			<SelectControl
				label={ __( 'Step number position', 'sgs-blocks' ) }
				help={ __( 'WooCommerce hangs each step number to the left of its step on wide screens and puts it before the title on small ones. Before the title keeps it there at every width, spaced from the words by the step title gap.', 'sgs-blocks' ) }
				value={ 'inline' === attributes.sgsStepNumberPlacement ? 'inline' : '' }
				options={ NUMBER_PLACEMENTS }
				onChange={ ( val ) => setAttributes( { sgsStepNumberPlacement: val || undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ToggleControl
				label={ __( 'Hide the dot after each step number', 'sgs-blocks' ) }
				help={ __( 'Shows the number alone, without the dot WooCommerce adds after it.', 'sgs-blocks' ) }
				checked={ true === attributes.sgsStepNumberHideDot }
				onChange={ ( val ) => setAttributes( { sgsStepNumberHideDot: val || undefined } ) }
				__nextHasNoMarginBottom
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
		<>
			<SelectControl
				label={ __( 'Order summary on narrow screens', 'sgs-blocks' ) }
				help={ __( 'Applies while WooCommerce stacks the checkout into one column. Only the look changes: keyboard order follows it in browsers that support CSS reading-flow, and otherwise keeps WooCommerce\'s own order.', 'sgs-blocks' ) }
				value={ 'after' === attributes.sgsSummaryPlacement ? 'after' : '' }
				options={ SUMMARY_PLACEMENTS }
				onChange={ ( val ) => setAttributes( { sgsSummaryPlacement: val || undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<SelectControl
				label={ __( 'Order summary on a phone', 'sgs-blocks' ) }
				value={ 'top' === attributes.sgsSummaryOnPhone ? 'top' : '' }
				options={ [
					{ label: __( 'A card with the order summary', 'sgs-blocks' ), value: '' },
					{ label: __( 'A folded bar at the top, no card', 'sgs-blocks' ), value: 'top' },
				] }
				onChange={ ( val ) => setAttributes( { sgsSummaryOnPhone: val || undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ToggleControl
				label={ __( 'Delivery options inside the address box', 'sgs-blocks' ) }
				help={ __( 'Draws the delivery options as the end of the address step, without their own heading or border.', 'sgs-blocks' ) }
				checked={ true === attributes.sgsDeliveryOptionsInAddressStep }
				onChange={ ( val ) => setAttributes( { sgsDeliveryOptionsInAddressStep: val || undefined } ) }
				__nextHasNoMarginBottom
			/>
			<ToggleControl
				label={ __( 'Description under every delivery option', 'sgs-blocks' ) }
				help={ __( 'Shows each option its description, such as when it arrives. Otherwise only the chosen option shows it. Seen on the live checkout.', 'sgs-blocks' ) }
				checked={ true === attributes.sgsShippingDescriptionEveryOption }
				onChange={ ( val ) => setAttributes( { sgsShippingDescriptionEveryOption: val || undefined } ) }
				__nextHasNoMarginBottom
			/>
		</>
	);
}

/**
 * The checkout form's switches: the guest checkout line, the Country drop-down of a one-country shop and the address
 * columns on phones.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The controls.
 */
export function FormSwitches( { attributes, setAttributes } ) {
	return (
		<>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Hide the guest checkout line', 'sgs-blocks' ) }
				help={ __( 'The line under the email box saying you are checking out as a guest. Screen readers still hear it with the email box.', 'sgs-blocks' ) }
				checked={ true === attributes.sgsGuestNoticeHidden }
				onChange={ ( on ) => setAttributes( { sgsGuestNoticeHidden: on ? true : undefined } ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Hide the Country drop-down', 'sgs-blocks' ) }
				help={ __( 'For a shop that sells to one country. The drop-down stays while the shop sells to more than one.', 'sgs-blocks' ) }
				checked={ true === attributes.sgsCountryHidden }
				onChange={ ( on ) => setAttributes( { sgsCountryHidden: on ? true : undefined } ) }
			/>
			<SelectControl
				label={ __( 'Address fields on phones', 'sgs-blocks' ) }
				value={ 2 === attributes.sgsAddressColumnsMobile ? '2' : '' }
				options={ ADDRESS_COLUMNS }
				onChange={ ( val ) => setAttributes( { sgsAddressColumnsMobile: val ? Number( val ) : undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
		</>
	);
}
