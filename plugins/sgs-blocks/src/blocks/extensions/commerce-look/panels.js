/**
 * Inspector panels of the Cart and Checkout look extension, grouped by what they paint.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { PanelBody, SelectControl, TextControl, ToggleControl } from '@wordpress/components';
import { ResponsiveBoxControl, ResponsiveLengthControl, SgsLengthControl, ShadowControl, TierBorderControl } from '../../../components';
import { LENGTH_UNITS as SHARE_UNITS } from '../../container/components/_shared';
import { boxTiers, CardControls, ColourRow, TextControls, writeTier } from './controls';
import { HOVER_LIFT_MAX_PX } from '../../../utils/hover-lift';
import { FormSwitches, OptionDotSwitch, RadioCheckedFillControl, StepConnectorControls, SummaryPlacementControl } from './panels-checkout-switches';

const HOVER_LIFT_UNITS = [ { value: 'px', label: 'px' } ];

const LENGTH_UNITS = [
	{ value: 'px', label: 'px' },
	{ value: 'rem', label: 'rem' },
	{ value: 'em', label: 'em' },
];

const LABEL_POSITIONS = [
	{ value: '', label: __( 'WooCommerce default (floating)', 'sgs-blocks' ) },
	{ value: 'above', label: __( 'Above the field', 'sgs-blocks' ) },
	{ value: 'floating', label: __( 'Floating', 'sgs-blocks' ) },
	{ value: 'placeholder', label: __( 'As a placeholder (hidden once filled)', 'sgs-blocks' ) },
];

/**
 * Form fields: fill, border, shadow, padding, height, text, label position.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function FieldsPanel( { attributes, setAttributes, isCart } ) {
	return (
		<PanelBody title={ __( 'Form fields', 'sgs-blocks' ) } initialOpen={ false }>
			<CardControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsField" />
			<SgsLengthControl
				scale="spacing"
				label={ __( 'Minimum height', 'sgs-blocks' ) }
				value={ attributes.sgsFieldMinHeight || '' }
				units={ LENGTH_UNITS }
				onChange={ ( val ) => setAttributes( { sgsFieldMinHeight: val || undefined } ) }
				help={ __( 'Leave empty to keep the default.', 'sgs-blocks' ) }
			/>
			<SelectControl
				label={ __( 'Label position', 'sgs-blocks' ) }
				value={ attributes.sgsFieldLabelPosition || '' }
				options={ LABEL_POSITIONS }
				onChange={ ( val ) => setAttributes( { sgsFieldLabelPosition: val || undefined } ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<TextControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsField" />
			{ ! isCart && <FormSwitches attributes={ attributes } setAttributes={ setAttributes } /> }
			<PanelBody title={ __( 'Field labels', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsFieldLabel" />
			</PanelBody>
		</PanelBody>
	);
}

/**
 * Line items: card, picture size, header row, stepper, name and price.
 *
 * @param {Object}  props        Block attributes, setter and whether this is the cart.
 * @return {JSX.Element} The panel.
 */
export function LineItemsPanel( { attributes, setAttributes, isCart } ) {
	const shared = { attributes, setAttributes };
	return (
		<PanelBody title={ __( 'Line items', 'sgs-blocks' ) } initialOpen={ false }>
			<CardControls { ...shared } prefix="sgsItem" />
			{ isCart && <SgsLengthControl
				scale="spacing"
				label={ __( 'Space between items', 'sgs-blocks' ) }
				value={ attributes.sgsItemGap || '' }
				units={ LENGTH_UNITS }
				onChange={ ( val ) => setAttributes( { sgsItemGap: val || undefined } ) }
				help={ __( 'Drawn between the items, not under the last one.', 'sgs-blocks' ) }
			/> }
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Picture width', 'sgs-blocks' ) }
				value={ attributes.sgsItemThumbSize }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsItemThumbSize: next } ) }
			/>
			{ isCart && (
				<ResponsiveBoxControl
					presets
					label={ __( 'Cell padding (sets the row height)', 'sgs-blocks' ) }
					values={ boxTiers( attributes.sgsItemCellPadding ) }
					onChange={ ( tier, next ) => setAttributes( { sgsItemCellPadding: writeTier( attributes.sgsItemCellPadding, tier, next ) } ) }
				/>
			) }
			<PanelBody title={ __( 'Picture look', 'sgs-blocks' ) } initialOpen={ false }>
				<CardControls { ...shared } prefix="sgsItemImage" noShadow noPadding />
			</PanelBody>
			{ isCart && (
				<PanelBody title={ __( 'Quantity stepper', 'sgs-blocks' ) } initialOpen={ false }>
					<CardControls { ...shared } prefix="sgsItemStepper" radiusAttr="sgsItemStepperRadius" noShadow noPadding />
					<ResponsiveLengthControl
						scale="spacing"
						label={ __( 'Width', 'sgs-blocks' ) }
						value={ attributes.sgsItemStepperWidth }
						units={ LENGTH_UNITS }
						onChange={ ( next ) => setAttributes( { sgsItemStepperWidth: next } ) }
					/>
				</PanelBody>
			) }
			{ isCart && (
				<ToggleControl
					label={ __( 'Hide the header row', 'sgs-blocks' ) }
					checked={ !! attributes.sgsItemHideHeader }
					onChange={ ( val ) => setAttributes( { sgsItemHideHeader: val || undefined } ) }
					__nextHasNoMarginBottom
				/>
			) }
			{ ! isCart && (
				<ToggleControl
					label={ __( 'Hide the count badge on the picture', 'sgs-blocks' ) }
					help={ __( 'Screen readers still hear how many there are.', 'sgs-blocks' ) }
					checked={ !! attributes.sgsItemHideQuantityBadge }
					onChange={ ( val ) => setAttributes( { sgsItemHideQuantityBadge: val || undefined } ) }
					__nextHasNoMarginBottom
				/>
			) }
			<ToggleControl
				label={ __( 'Hide the unit price under the name', 'sgs-blocks' ) }
				checked={ !! attributes.sgsItemHideUnitPrice }
				onChange={ ( val ) => setAttributes( { sgsItemHideUnitPrice: val || undefined } ) }
				__nextHasNoMarginBottom
			/>
			{ isCart && (
				<ToggleControl
					label={ __( 'Hide the lines WooCommerce draws inside each item', 'sgs-blocks' ) }
					help={ __( 'The thin rules above the picture, the name and the price, and the one under the list.', 'sgs-blocks' ) }
					checked={ !! attributes.sgsItemHideSeparators }
					onChange={ ( val ) => setAttributes( { sgsItemHideSeparators: val || undefined } ) }
					__nextHasNoMarginBottom
				/>
			) }
			<PanelBody title={ __( 'Item name', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsItemName" />
			</PanelBody>
			<PanelBody title={ __( 'Item price', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsItemPrice" />
			</PanelBody>
			{ ! isCart && (
				<>
					<ResponsiveLengthControl
						scale="spacing"
						label={ __( 'Space above the text and price', 'sgs-blocks' ) }
						help={ __( 'WooCommerce pads the text and price columns of a summary line 4px at the top. Leave empty to keep that.', 'sgs-blocks' ) }
						value={ attributes.sgsItemTextTop }
						units={ LENGTH_UNITS }
						onChange={ ( next ) => setAttributes( { sgsItemTextTop: next } ) }
					/>
					<ResponsiveLengthControl
						scale="spacing"
						label={ __( 'Gap between the brand, name and variant lines', 'sgs-blocks' ) }
						value={ attributes.sgsItemTextGap }
						units={ LENGTH_UNITS }
						onChange={ ( next ) => setAttributes( { sgsItemTextGap: next } ) }
					/>
					<PanelBody title={ __( 'Brand line', 'sgs-blocks' ) } initialOpen={ false }>
						<TextControls { ...shared } prefix="sgsItemBrand" />
					</PanelBody>
				</>
			) }
			<PanelBody title={ __( 'Variant text', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsItemVariant" />
			</PanelBody>
			{ isCart && (
				<PanelBody title={ __( 'Remove link', 'sgs-blocks' ) } initialOpen={ false }>
					<TextControl
						label={ __( 'Remove word', 'sgs-blocks' ) }
						help={ __( 'Shows this word in place of the bin icon. The link keeps its full accessible name. Leave empty to keep the icon.', 'sgs-blocks' ) }
						value={ attributes.sgsItemRemoveWord || '' }
						maxLength={ 40 }
						onChange={ ( val ) => setAttributes( { sgsItemRemoveWord: val || undefined } ) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControls { ...shared } prefix="sgsItemRemove" />
				</PanelBody>
			) }
		</PanelBody>
	);
}

/**
 * Summary and totals card, its heading and the total row.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function SummaryPanel( { attributes, setAttributes, isCart } ) {
	const shared = { attributes, setAttributes };
	return (
		<PanelBody title={ __( 'Summary and totals', 'sgs-blocks' ) } initialOpen={ false }>
			<CardControls { ...shared } prefix="sgsSummary" />
			{ ! isCart && <SummaryPlacementControl { ...shared } /> }
			<ToggleControl
				label={ isCart ? __( 'Card wraps the checkout button', 'sgs-blocks' ) : __( 'Card wraps the whole side column', 'sgs-blocks' ) }
				help={ isCart
					? __( 'Paints the card on the whole side column, so Proceed to checkout sits inside it.', 'sgs-blocks' )
					: __( 'Paints the card on the whole side column, so a note or message placed under the order total sits inside it.', 'sgs-blocks' ) }
				checked={ !! attributes.sgsSummaryWrapsButton }
				onChange={ ( val ) => setAttributes( { sgsSummaryWrapsButton: val || undefined } ) }
				__nextHasNoMarginBottom
			/>
			<PanelBody title={ __( 'Summary heading', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsSummaryHeading" />
			</PanelBody>
			<PanelBody title={ __( 'Summary row labels', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsSummaryRowLabel" />
			</PanelBody>
			<PanelBody title={ __( 'Summary row values', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsSummaryRowValue" />
			</PanelBody>
			<TierBorderControl
				label={ __( 'Line between summary rows', 'sgs-blocks' ) }
				value={ attributes.sgsSummaryRowDivider }
				onChange={ ( next ) => setAttributes( { sgsSummaryRowDivider: next } ) }
			/>
			<TierBorderControl
				label={ __( 'Line above the subtotal row', 'sgs-blocks' ) }
				value={ attributes.sgsSummaryFirstRowDivider }
				onChange={ ( next ) => setAttributes( { sgsSummaryFirstRowDivider: next } ) }
			/>
			{ ! isCart && (
				<ResponsiveBoxControl
					presets
					label={ __( 'Padding of the subtotal, shipping and tax rows', 'sgs-blocks' ) }
					values={ boxTiers( attributes.sgsSummaryRowsPadding ) }
					onChange={ ( tier, next ) => setAttributes( { sgsSummaryRowsPadding: writeTier( attributes.sgsSummaryRowsPadding, tier, next ) } ) }
				/>
			) }
			<PanelBody title={ __( 'Total row label', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsTotalLabel" />
			</PanelBody>
			<PanelBody title={ __( 'Total row value', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsTotalValue" />
			</PanelBody>
			<TierBorderControl
				label={ __( 'Line above the total row', 'sgs-blocks' ) }
				value={ attributes.sgsTotalDivider }
				onChange={ ( next ) => setAttributes( { sgsTotalDivider: next } ) }
			/>
			<ResponsiveBoxControl
				presets
				label={ __( 'Padding of the total row', 'sgs-blocks' ) }
				values={ boxTiers( attributes.sgsTotalPadding ) }
				onChange={ ( tier, next ) => setAttributes( { sgsTotalPadding: writeTier( attributes.sgsTotalPadding, tier, next ) } ) }
			/>
			<ToggleControl
				label={ __( 'No blank gap under a totals row without a note', 'sgs-blocks' ) }
				help={ __( 'WooCommerce leaves an empty line under each row that has no note, such as the subtotal.', 'sgs-blocks' ) }
				checked={ !! attributes.sgsTotalsHideEmptyLine }
				onChange={ ( val ) => setAttributes( { sgsTotalsHideEmptyLine: val || undefined } ) }
				__nextHasNoMarginBottom
			/>
		</PanelBody>
	);
}

/**
 * The two columns: sidebar width (wide layout only) and the gap between form and sidebar.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function ColumnsPanel( { attributes, setAttributes } ) {
	return (
		<PanelBody title={ __( 'Columns', 'sgs-blocks' ) } initialOpen={ false }>
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Summary column width', 'sgs-blocks' ) }
				help={ __( 'Applies while WooCommerce shows the summary beside the form; the form takes the rest. Leave empty for 360px.', 'sgs-blocks' ) }
				value={ attributes.sgsSidebarWidth }
				units={ SHARE_UNITS }
				onChange={ ( next ) => setAttributes( { sgsSidebarWidth: next } ) }
			/>
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Gap between the columns', 'sgs-blocks' ) }
				value={ attributes.sgsColumnGap }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsColumnGap: next } ) }
			/>
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Gap when the columns stack', 'sgs-blocks' ) }
				help={ __( 'The space between the form and the summary once they sit one above the other. Leave empty for none.', 'sgs-blocks' ) }
				value={ attributes.sgsRowGap }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsRowGap: next } ) }
			/>
			<SgsLengthControl
				label={ __( 'Stack the columns below this screen width', 'sgs-blocks' ) }
				help={ __( 'One column under this width, as WooCommerce does on narrow screens. Empty keeps the WooCommerce switch.', 'sgs-blocks' ) }
				value={ attributes.sgsStackBelow || '' }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsStackBelow: next || undefined } ) }
			/>
		</PanelBody>
	);
}

/**
 * Notice panels and the commerce note.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function NoticePanel( { attributes, setAttributes } ) {
	return (
		<PanelBody title={ __( 'Notice panels', 'sgs-blocks' ) } initialOpen={ false }>
			<CardControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsNotice" />
		</PanelBody>
	);
}

/**
 * Checkout only: steps, option cards, the phone summary bar, terms.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panels.
 */
export function CheckoutPanels( { attributes, setAttributes } ) {
	const shared = { attributes, setAttributes };
	return (
		<>
			<PanelBody title={ __( 'Checkout steps', 'sgs-blocks' ) } initialOpen={ false }>
				<CardControls { ...shared } prefix="sgsStep" />
				<StepConnectorControls { ...shared } />
				<PanelBody title={ __( 'Step titles', 'sgs-blocks' ) } initialOpen={ false }>
					<TextControls { ...shared } prefix="sgsStepTitle" />
				</PanelBody>
			</PanelBody>
			<PanelBody title={ __( 'Shipping and payment options', 'sgs-blocks' ) } initialOpen={ false }>
				<CardControls { ...shared } prefix="sgsOption" />
				<ColourRow { ...shared } label={ __( 'Chosen option fill', 'sgs-blocks' ) } name="sgsOptionChosenBackground" />
				<ColourRow { ...shared } label={ __( 'Chosen option border colour', 'sgs-blocks' ) } name="sgsOptionChosenBorderColour" />
				<ShadowControl
					label={ __( 'Chosen option shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ { base: 'sgsOptionChosenShadow', colour: 'sgsOptionChosenShadowColour' } }
				/>
				<TierBorderControl
					label={ __( 'Outline round a whole group of options', 'sgs-blocks' ) }
					value={ attributes.sgsOptionGroupOutline }
					onChange={ ( next ) => setAttributes( { sgsOptionGroupOutline: next } ) }
				/>
				<OptionDotSwitch { ...shared } />
				<RadioCheckedFillControl { ...shared } />
				<ResponsiveLengthControl
					scale="spacing"
					label={ __( 'Gap below each payment option', 'sgs-blocks' ) }
					value={ attributes.sgsOptionGap }
					units={ LENGTH_UNITS }
					onChange={ ( next ) => setAttributes( { sgsOptionGap: next } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Style the card fields to match the form fields', 'sgs-blocks' ) }
					help={ __( 'Stripe draws the card number, expiry and security code in its own frame; this hands it the form field settings above (border, radius, padding, text, label and focus line).', 'sgs-blocks' ) }
					checked={ true === attributes.sgsStripeMatchFields }
					onChange={ ( on ) => setAttributes( { sgsStripeMatchFields: on ? true : undefined } ) }
				/>
			</PanelBody>
			<PanelBody title={ __( 'Delivery cards', 'sgs-blocks' ) } initialOpen={ false }>
				<ResponsiveLengthControl
					scale="spacing"
					label={ __( 'Space below the cards', 'sgs-blocks' ) }
					value={ attributes.sgsDeliveryGap }
					units={ LENGTH_UNITS }
					onChange={ ( next ) => setAttributes( { sgsDeliveryGap: next } ) }
				/>
				<PanelBody title={ __( 'Title and price', 'sgs-blocks' ) } initialOpen={ false }>
					<TextControls { ...shared } prefix="sgsDeliveryTitle" />
				</PanelBody>
				<PanelBody title={ __( 'Description', 'sgs-blocks' ) } initialOpen={ false }>
					<TextControls { ...shared } prefix="sgsDeliveryDescription" />
				</PanelBody>
			</PanelBody>
			<PanelBody title={ __( 'Wallet divider', 'sgs-blocks' ) } initialOpen={ false }>
				<TierBorderControl
					label={ __( 'Line either side of the text', 'sgs-blocks' ) }
					value={ attributes.sgsExpressRuleLine }
					onChange={ ( next ) => setAttributes( { sgsExpressRuleLine: next } ) }
				/>
				<ResponsiveLengthControl
					scale="spacing"
					label={ __( 'Gap between the lines and the text', 'sgs-blocks' ) }
					value={ attributes.sgsExpressRuleGap }
					units={ LENGTH_UNITS }
					onChange={ ( next ) => setAttributes( { sgsExpressRuleGap: next } ) }
				/>
			</PanelBody>
			<PanelBody title={ __( 'Show order summary bar (phones)', 'sgs-blocks' ) } initialOpen={ false }>
				<CardControls { ...shared } prefix="sgsBar" />
				<ColourRow { ...shared } label={ __( 'Text colour', 'sgs-blocks' ) } name="sgsBarColour" />
			</PanelBody>
			<PanelBody title={ __( 'Terms', 'sgs-blocks' ) } initialOpen={ false }>
				<TextControls { ...shared } prefix="sgsTerms" showTextAlign />
			</PanelBody>
		</>
	);
}

/**
 * The primary button (Proceed to checkout on the cart, Place order on the checkout): type, height, padding.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function ButtonPanel( { attributes, setAttributes } ) {
	return (
		<PanelBody title={ __( 'Primary button', 'sgs-blocks' ) } initialOpen={ false }>
			<TextControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsButton" noColour />
			<CardControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsButton" noShadow noPadding noRadius noFill />
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Minimum height', 'sgs-blocks' ) }
				help={ __( 'Leave empty to keep the button preset.', 'sgs-blocks' ) }
				value={ attributes.sgsButtonMinHeight }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsButtonMinHeight: next } ) }
			/>
			<ResponsiveBoxControl
				presets
				label={ __( 'Padding', 'sgs-blocks' ) }
				values={ boxTiers( attributes.sgsButtonPadding ) }
				onChange={ ( tier, next ) => setAttributes( { sgsButtonPadding: writeTier( attributes.sgsButtonPadding, tier, next ) } ) }
			/>
			<SgsLengthControl
				label={ __( 'Hover lift', 'sgs-blocks' ) }
				help={ __( 'How far the button moves up on hover. 0 keeps it still. Empty keeps the button preset.', 'sgs-blocks' ) }
				presets={ false }
				units={ HOVER_LIFT_UNITS }
				max={ HOVER_LIFT_MAX_PX }
				value={ attributes.sgsButtonHoverLiftDistance ?? '' }
				onChange={ ( next ) => setAttributes( { sgsButtonHoverLiftDistance: next } ) }
			/>
		</PanelBody>
	);
}

/**
 * The collapsed coupon panel in the order summary: its padding, the height of its code box and Apply button, its label
 * text, and (checkout) whether it starts open.
 *
 * @param {Object} props Block attributes and setter.
 * @return {JSX.Element} The panel.
 */
export function CouponPanel( { attributes, setAttributes, isCart } ) {
	return (
		<PanelBody title={ __( 'Coupon panel', 'sgs-blocks' ) } initialOpen={ false }>
			<ResponsiveBoxControl
				presets
				label={ __( 'Padding', 'sgs-blocks' ) }
				values={ boxTiers( attributes.sgsCouponPadding ) }
				onChange={ ( tier, next ) => setAttributes( { sgsCouponPadding: writeTier( attributes.sgsCouponPadding, tier, next ) } ) }
			/>
			<ResponsiveLengthControl
				scale="spacing"
				label={ __( 'Code box and Apply button height', 'sgs-blocks' ) }
				value={ attributes.sgsCouponControlHeight }
				units={ LENGTH_UNITS }
				onChange={ ( next ) => setAttributes( { sgsCouponControlHeight: next } ) }
			/>
			<TextControls attributes={ attributes } setAttributes={ setAttributes } prefix="sgsCouponLabel" />
			{ ! isCart && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Open the coupon panel when the page loads', 'sgs-blocks' ) }
					checked={ !! attributes.sgsCouponOpen }
					onChange={ ( next ) => setAttributes( { sgsCouponOpen: next || undefined } ) }
				/>
			) }
			{ ! isCart && !! attributes.sgsCouponOpen && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Hide the discount code heading while the box is open', 'sgs-blocks' ) }
					checked={ !! attributes.sgsCouponHideToggle }
					onChange={ ( next ) => setAttributes( { sgsCouponHideToggle: next || undefined } ) }
				/>
			) }
		</PanelBody>
	);
}
