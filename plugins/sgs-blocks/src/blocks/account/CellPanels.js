/**
 * sgs/account — spacing, size, border and underline settings that replace hand-written Custom CSS. Each row is
 * [ attribute, kind, label ]; the kind picks the control and matches the kind the PHP side prints
 * (includes/account/helpers-account-cells-css.php): len and edge and rule take a length per device, num a unitless number per
 * device, box four sides per device, sel an underline choice and tog an on/off switch. The `border` kind is a shared border
 * control (SgsBorderControl): the width per side and device, plus the corner radius when the row names one in its fourth item
 * (`{ radius: 'attr' }`); `{ side: 'left' }` is the one side a line sits on, and `{ desktopOnly: true }` is a line that exists only
 * from 1024px (the sidebar line), so the editor cannot store tablet or mobile widths that do nothing. The `desktop` kind is a
 * length stored for the desktop device only.
 * Every attribute is absent until set, so an untouched block keeps the stylesheet's look.
 */
import { __ } from '@wordpress/i18n';
import { PanelBody, TextControl } from '@wordpress/components';
import {
	ResponsiveOverride,
	SgsBorderControl,
	SgsLengthControl,
} from '../../components';
import {
	borderRadiusTiers,
	borderRadiusWriter,
} from '../../utils/border-control-props';
import { Choice, TierBox, Toggle } from './extraControls';
import {
	accountRadiusAttrs,
	accountWidthBox,
	desktopWidthOnly,
} from './border-compat';

const ROWS_MENU = [
	[
		'menuSidebarBorderWidth',
		'border',
		__( 'Sidebar line width (desktop sidebar)', 'sgs-blocks' ),
		{ side: 'left', desktopOnly: true },
	],
	[
		'menuTabRowBorderWidth',
		'border',
		__( 'Tab row line width', 'sgs-blocks' ),
		{ side: 'bottom' },
	],
	[
		'menuTabRowMarginBottom',
		'len',
		__( 'Space under the tab row', 'sgs-blocks' ),
	],
	[
		'menuItemMinHeight',
		'len',
		__( 'Menu item minimum height', 'sgs-blocks' ),
	],
	[ 'menuItemPadding', 'box', __( 'Menu item padding', 'sgs-blocks' ) ],
	[
		'menuItemGap',
		'len',
		__( "Gap between a menu item's icon, text and count", 'sgs-blocks' ),
	],
	[ 'menuListGap', 'len', __( 'Gap between menu items', 'sgs-blocks' ) ],
	[ 'menuListPadding', 'box', __( 'Menu list padding', 'sgs-blocks' ) ],
];

const ROWS_HEAD = [
	[
		'headerEyebrowMarginBottom',
		'len',
		__( 'Space under the eyebrow', 'sgs-blocks' ),
	],
	[
		'headerAccountEyebrowMarginBottom',
		'len',
		__( 'Space under the eyebrow (account view)', 'sgs-blocks' ),
	],
	[
		'headerSignInMarginBottom',
		'len',
		__( 'Space under the header (sign-in view)', 'sgs-blocks' ),
	],
	[
		'headerResetMarginBottom',
		'len',
		__( 'Space under the header (new-password view)', 'sgs-blocks' ),
	],
	[
		'headerAccountTitleLineHeight',
		'num',
		__( 'Title line height (account view)', 'sgs-blocks' ),
	],
	[
		'headerBackLineMargin',
		'box',
		__( 'Back link line margin', 'sgs-blocks' ),
	],
	[
		'headerBackRuleWidth',
		'rule',
		__(
			'Back link bottom rule width (replaces its underline)',
			'sgs-blocks'
		),
	],
	[
		'registerHintMarginTop',
		'len',
		__( 'Register hint: space above', 'sgs-blocks' ),
	],
	[
		'registerHintMarginBottom',
		'len',
		__( 'Register hint: space below', 'sgs-blocks' ),
	],
	[ 'mobileHintMargin', 'box', __( 'Mobile hint margin', 'sgs-blocks' ) ],
];

const ROWS_AUTH = [
	[
		'authPairGap',
		'len',
		__( 'Gap between the sign-in and register panels', 'sgs-blocks' ),
	],
	[
		'authPairBorderWidth',
		'border',
		__( 'Frame width around the two panels', 'sgs-blocks' ),
		{},
	],
	[
		'authPairCellMaxWidth',
		'len',
		__( 'Panel maximum width', 'sgs-blocks' ),
	],
	[ 'authPairCellPadding', 'box', __( 'Panel padding', 'sgs-blocks' ) ],
	[
		'authPairCellBorderWidth',
		'border',
		__( 'Panel border width', 'sgs-blocks' ),
		{ radius: 'authPairCellRadius' },
	],
	[
		'authPanelHeadingMargin',
		'box',
		__( 'Panel heading margin', 'sgs-blocks' ),
	],
	[
		'authFormRowGap',
		'len',
		__(
			'Space between rows of the sign-in and register forms',
			'sgs-blocks'
		),
	],
	[
		'loginFormRowGap',
		'len',
		__( 'Space between rows of the sign-in form', 'sgs-blocks' ),
	],
	[
		'loginRowMarginBottom',
		'len',
		__(
			'Space under each sign-in field, Remember me and Lost password',
			'sgs-blocks'
		),
	],
	[
		'loginLinkPadding',
		'box',
		__( 'Lost password line padding', 'sgs-blocks' ),
	],
	[
		'loginLinkRuleWidth',
		'rule',
		__(
			'Lost password link bottom rule width (replaces its underline)',
			'sgs-blocks'
		),
	],
	[
		'loginRememberMinHeight',
		'len',
		__( 'Remember me row minimum height', 'sgs-blocks' ),
	],
	[ 'loginRememberGap', 'len', __( 'Remember me row gap', 'sgs-blocks' ) ],
	[
		'rememberCheckboxSize',
		'len',
		__( 'Remember me checkbox size', 'sgs-blocks' ),
	],
	[
		'hideRequiredMarks',
		'tog',
		__(
			'Hide the required-field asterisks (fields stay required)',
			'sgs-blocks'
		),
	],
	[
		'registerHidePrivacy',
		'tog',
		__(
			"Hide WooCommerce's privacy paragraph on the create-account form",
			'sgs-blocks'
		),
	],
	[
		'privacyLinkTextDecoration',
		'sel',
		__( 'Privacy text link underline', 'sgs-blocks' ),
	],
];

const ROWS_RESET = [
	[ 'resetFormMaxWidth', 'len', __( 'Form maximum width', 'sgs-blocks' ) ],
	[
		'resetFormBorderWidth',
		'border',
		__( 'Form border width', 'sgs-blocks' ),
		{ radius: 'resetFormRadius' },
	],
	[ 'resetFormPadding', 'box', __( 'Form padding', 'sgs-blocks' ) ],
	[
		'resetFormGap',
		'len',
		__( 'Space between the form rows', 'sgs-blocks' ),
	],
	[
		'resetHideIntro',
		'tog',
		__( "Hide WooCommerce's intro paragraph", 'sgs-blocks' ),
	],
	[ 'resetRowMargin', 'box', __( 'Form row margin', 'sgs-blocks' ) ],
	[ 'resetRowPadding', 'box', __( 'Form row padding', 'sgs-blocks' ) ],
	[ 'resetErrorMargin', 'box', __( 'Error line margin', 'sgs-blocks' ) ],
	[
		'resetNoticeBorderWidth',
		'border',
		__( 'Error notice border width', 'sgs-blocks' ),
		{},
	],
	[ 'resetNoticePadding', 'box', __( 'Error notice padding', 'sgs-blocks' ) ],
	[ 'resetNoticeMargin', 'box', __( 'Error notice margin', 'sgs-blocks' ) ],
	[
		'resetNoticeItemPadding',
		'box',
		__( 'Error notice item padding', 'sgs-blocks' ),
	],
];

const ROWS_DETAILS = [
	[ 'accountFormMaxWidth', 'len', __( 'Form maximum width', 'sgs-blocks' ) ],
	[
		'accountFieldsetBorderWidth',
		'border',
		__( 'Section border width', 'sgs-blocks' ),
		{},
	],
	[ 'accountFieldsetMargin', 'box', __( 'Section margin', 'sgs-blocks' ) ],
	[ 'accountFieldsetPadding', 'box', __( 'Section padding', 'sgs-blocks' ) ],
	[
		'accountFieldsetGap',
		'len',
		__( 'Space between section fields', 'sgs-blocks' ),
	],
	[
		'accountLegendPadding',
		'box',
		__( 'Section heading padding', 'sgs-blocks' ),
	],
	[
		'accountLegendMargin',
		'box',
		__( 'Section heading margin', 'sgs-blocks' ),
	],
	[
		'accountLegendRuleWidth',
		'edge',
		__( 'Section heading top rule width', 'sgs-blocks' ),
	],
	[ 'accountFormRowMargin', 'box', __( 'Field row margin', 'sgs-blocks' ) ],
	[ 'accountFormRowPadding', 'box', __( 'Field row padding', 'sgs-blocks' ) ],
	[
		'accountPasswordHelperMargin',
		'box',
		__( 'Password helper margin', 'sgs-blocks' ),
	],
];

const ROWS_ADDR = [
	[
		'saveAddressMinHeight',
		'len',
		__( 'Save address button minimum height', 'sgs-blocks' ),
	],
	[
		'saveAddressPadding',
		'box',
		__( 'Save address button padding', 'sgs-blocks' ),
	],
	[ 'addressTitleRowGap', 'len', __( 'Title row gap', 'sgs-blocks' ) ],
	[
		'addressTitleRowMarginBottom',
		'len',
		__( 'Space under the title row', 'sgs-blocks' ),
	],
	[
		'addressTitleRowPadding',
		'box',
		__( 'Title row padding', 'sgs-blocks' ),
	],
	[ 'addressTitleMargin', 'box', __( 'Title margin', 'sgs-blocks' ) ],
	[ 'addressTitlePadding', 'box', __( 'Title padding', 'sgs-blocks' ) ],
	[
		'addressEditRuleWidth',
		'rule',
		__(
			'Edit link bottom rule width (replaces its underline)',
			'sgs-blocks'
		),
	],
	[ 'addressEditMargin', 'box', __( 'Edit link margin', 'sgs-blocks' ) ],
	[
		'addressHelperMarginTop',
		'len',
		__( 'Helper line: space above', 'sgs-blocks' ),
	],
	[
		'addressActionsMarginTop',
		'len',
		__( 'Address buttons: space above', 'sgs-blocks' ),
	],
];

const ROWS_ORDER = [
	[
		'orderDetailBackMinHeight',
		'len',
		__( 'Back link minimum height', 'sgs-blocks' ),
	],
	[ 'orderDetailBackGap', 'len', __( 'Back link arrow gap', 'sgs-blocks' ) ],
	[
		'orderDetailChatUnderline',
		'sel',
		__( 'WhatsApp card underline', 'sgs-blocks' ),
	],
	[
		'orderDetailBoxTitleMarginBottom',
		'len',
		__( 'Box title: space under', 'sgs-blocks' ),
	],
	[
		'orderDetailLastBoxTitleMarginBottom',
		'len',
		__( 'Last box title: space under', 'sgs-blocks' ),
	],
	[
		'orderDetailTotalRowPaddingTop',
		'len',
		__( 'Total row: padding above', 'sgs-blocks' ),
	],
	[
		'orderDetailTotalRowMarginTop',
		'len',
		__( 'Total row: space above', 'sgs-blocks' ),
	],
	[
		'orderDetailTotalRowRuleWidth',
		'edge',
		__( 'Total row top rule width', 'sgs-blocks' ),
	],
	[
		'orderDetailTitleMarginBottom',
		'len',
		__( 'Heading: space under', 'sgs-blocks' ),
	],
	[
		'orderDetailItemMetaMarginTop',
		'len',
		__( 'Item detail line: space above', 'sgs-blocks' ),
	],
	[
		'ordersRowTextDecoration',
		'sel',
		__( 'Order row underline', 'sgs-blocks' ),
	],
];

const ROWS_TABS = [
	[
		'tabHeadingMarginBottom',
		'len',
		__( 'Tab heading: space under', 'sgs-blocks' ),
	],
	[
		'signedOutMaxWidth',
		'len',
		__( 'Signed-out maximum width', 'sgs-blocks' ),
	],
];

const UNDERLINE = [
	{ label: __( 'Default', 'sgs-blocks' ), value: '' },
	{ label: __( 'None', 'sgs-blocks' ), value: 'none' },
	{ label: __( 'Underline', 'sgs-blocks' ), value: 'underline' },
];

/**
 * @param {Object}   p
 * @param {string}   p.name          Tier-object attribute name.
 * @param {string}   p.label         Control label.
 * @param {Object}   p.attributes    Block attributes.
 * @param {Function} p.setAttributes Attribute setter.
 * @return {JSX.Element} A length per device.
 */
export function TierLength( { name, label, attributes, setAttributes } ) {
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes[ name ] }
			onChange={ ( obj ) => setAttributes( { [ name ]: obj } ) }
		>
			{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
				<SgsLengthControl
					presets
					label={ label }
					hideLabelFromVision
					value={ ownValue ?? '' }
					placeholder={ inherited ? effectiveValue : '' }
					onChange={ ( val ) => setOwnValue( val || undefined ) }
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * @param {Object}   p
 * @param {string}   p.name          Tier-object attribute name.
 * @param {string}   p.label         Control label.
 * @param {Object}   p.attributes    Block attributes.
 * @param {Function} p.setAttributes Attribute setter.
 * @return {JSX.Element} One length, stored as the desktop value.
 */
function DesktopLength( { name, label, attributes, setAttributes } ) {
	return (
		<SgsLengthControl
			presets
			label={ label }
			value={ attributes[ name ]?.desktop ?? '' }
			onChange={ ( val ) =>
				setAttributes( {
					[ name ]: val ? { desktop: val } : undefined,
				} )
			}
		/>
	);
}

/**
 * @param {Object}   p
 * @param {string}   p.name          Tier-object attribute name.
 * @param {string}   p.label         Control label.
 * @param {Object}   p.attributes    Block attributes.
 * @param {Function} p.setAttributes Attribute setter.
 * @return {JSX.Element} A unitless number per device.
 */
function TierNumber( { name, label, attributes, setAttributes } ) {
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes[ name ] }
			onChange={ ( obj ) => setAttributes( { [ name ]: obj } ) }
		>
			{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					type="number"
					step="0.05"
					label={ label }
					hideLabelFromVision
					value={ ownValue ?? '' }
					placeholder={
						inherited ? String( effectiveValue ?? '' ) : ''
					}
					onChange={ ( val ) =>
						setOwnValue( '' === val ? undefined : Number( val ) )
					}
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * A width (and, when the row names one, a corner radius) edited by the shared border control.
 *
 * @param {Object}   p
 * @param {string}   p.name          Width attribute name.
 * @param {string}   p.label         Control label.
 * @param {Object}   p.options       `side` (the one side a line sits on), `desktopOnly`, `radius` (a corner attribute).
 * @param {Object}   p.attributes    Block attributes.
 * @param {Function} p.setAttributes Attribute setter.
 * @return {JSX.Element} The border control.
 */
function BorderRow( { name, label, options, attributes, setAttributes } ) {
	const { side, desktopOnly, radius } = options;
	const saved = accountRadiusAttrs( attributes, radius ? [ radius ] : [] );
	return (
		<SgsBorderControl
			label={ label }
			widthValues={ accountWidthBox( attributes[ name ], side ) }
			onWidthChange={ ( next ) =>
				setAttributes( {
					[ name ]: desktopOnly ? desktopWidthOnly( next ) : next,
				} )
			}
			showColour={ false }
			radiusLabel={ __( 'Corner radius', 'sgs-blocks' ) }
			radiusValues={
				radius ? borderRadiusTiers( saved[ radius ] ) : undefined
			}
			onRadiusChange={
				radius
					? borderRadiusWriter( saved, setAttributes, radius )
					: undefined
			}
		/>
	);
}

/**
 * One panel of setting rows.
 *
 * @param {Object}   p
 * @param {string}   p.title         Panel title.
 * @param {Array}    p.rows          [ attribute, kind, label ] rows.
 * @param {Object}   p.attributes    Block attributes.
 * @param {Function} p.setAttributes Attribute setter.
 * @return {JSX.Element} The panel.
 */
function CellRows( { title, rows, attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody title={ title } initialOpen={ false }>
			{ rows.map( ( [ name, kind, label, options ] ) => {
				if ( 'border' === kind ) {
					return (
						<BorderRow
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
							options={ options }
						/>
					);
				}
				if ( 'box' === kind ) {
					return (
						<TierBox
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
						/>
					);
				}
				if ( 'desktop' === kind ) {
					return (
						<DesktopLength
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
						/>
					);
				}
				if ( 'num' === kind ) {
					return (
						<TierNumber
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
						/>
					);
				}
				if ( 'sel' === kind ) {
					return (
						<Choice
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
							options={ UNDERLINE }
						/>
					);
				}
				if ( 'tog' === kind ) {
					return (
						<Toggle
							key={ name }
							{ ...p }
							name={ name }
							label={ label }
						/>
					);
				}
				return (
					<TierLength
						key={ name }
						{ ...p }
						name={ name }
						label={ label }
					/>
				);
			} ) }
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The spacing and size panels.
 */
export default function CellPanels( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<>
			<CellRows
				{ ...p }
				title={ __( 'Menu: frame and items', 'sgs-blocks' ) }
				rows={ ROWS_MENU }
			/>
			<CellRows
				{ ...p }
				title={ __( 'Page header: spacing', 'sgs-blocks' ) }
				rows={ ROWS_HEAD }
			/>
			<CellRows
				{ ...p }
				title={ __(
					'Sign-in and register: spacing and size',
					'sgs-blocks'
				) }
				rows={ ROWS_AUTH }
			/>
			<CellRows
				{ ...p }
				title={ __( 'Reset view: spacing and size', 'sgs-blocks' ) }
				rows={ ROWS_RESET }
			/>
			<CellRows
				{ ...p }
				title={ __( 'Account details: spacing', 'sgs-blocks' ) }
				rows={ ROWS_DETAILS }
			/>
			<CellRows
				{ ...p }
				title={ __( 'Addresses: spacing and size', 'sgs-blocks' ) }
				rows={ ROWS_ADDR }
			/>
			<CellRows
				{ ...p }
				title={ __(
					'Order page: spacing and underline',
					'sgs-blocks'
				) }
				rows={ ROWS_ORDER }
			/>
			<CellRows
				{ ...p }
				title={ __(
					'Orders, tabs and signed-out width',
					'sgs-blocks'
				) }
				rows={ ROWS_TABS }
			/>
		</>
	);
}
