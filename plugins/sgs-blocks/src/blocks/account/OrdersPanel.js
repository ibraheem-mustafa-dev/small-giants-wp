/**
 * sgs/account — Orders list panel, the colour rows of every Round 9 setting, and the extra typography targets.
 */
import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import {
	fillRow,
	textRow,
	SgsBorderControl,
	ShadowControl,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import { TextField, TierBox, Toggle, TYPE_TARGET } from './extraControls';
import { TierLength } from './CellPanels';
import { accountRadiusAttrs } from './border-compat';

// [ row key, label, background attribute, text attribute ]
const STATUSES = [
	[
		'Pending',
		__( 'Pending', 'sgs-blocks' ),
		'ordersPillPendingBackground',
		'ordersPillPendingText',
	],
	[
		'Processing',
		__( 'Processing', 'sgs-blocks' ),
		'ordersPillProcessingBackground',
		'ordersPillProcessingText',
	],
	[
		'OnHold',
		__( 'On hold', 'sgs-blocks' ),
		'ordersPillOnHoldBackground',
		'ordersPillOnHoldText',
	],
	[
		'Completed',
		__( 'Completed', 'sgs-blocks' ),
		'ordersPillCompletedBackground',
		'ordersPillCompletedText',
	],
	[
		'Cancelled',
		__( 'Cancelled', 'sgs-blocks' ),
		'ordersPillCancelledBackground',
		'ordersPillCancelledText',
	],
	[
		'Refunded',
		__( 'Refunded', 'sgs-blocks' ),
		'ordersPillRefundedBackground',
		'ordersPillRefundedText',
	],
	[
		'Failed',
		__( 'Failed', 'sgs-blocks' ),
		'ordersPillFailedBackground',
		'ordersPillFailedText',
	],
];

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Orders panel.
 */
export default function OrdersPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	// The order row corner saved as one length per device reads as the corner object the border control edits.
	const saved = accountRadiusAttrs( attributes, [ 'ordersRowRadius' ] );
	return (
		<PanelBody
			title={ __( 'Orders list', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Toggle
				{ ...p }
				name="ordersLook"
				label={ __( 'Draw orders as bordered rows', 'sgs-blocks' ) }
				help={ __(
					'Order, date, status pill, total and a chevron on each row. Colours and type are under Colour and Typography.',
					'sgs-blocks'
				) }
			/>
			{ attributes.ordersLook && (
				<TierBox
					{ ...p }
					name="ordersRowPadding"
					label={ __( 'Row padding', 'sgs-blocks' ) }
				/>
			) }
			{ attributes.ordersLook && (
				<TierBox
					{ ...p }
					name="ordersPillPadding"
					label={ __( 'Status pill padding', 'sgs-blocks' ) }
				/>
			) }
			{ ( attributes.ordersLook || attributes.ordersRowList ) && (
				<>
					<TierLength
						{ ...p }
						name="ordersRowGap"
						label={ __(
							'Space between rows (set: separate cards)',
							'sgs-blocks'
						) }
					/>
					<SgsBorderControl
						label={ __( 'Row frame', 'sgs-blocks' ) }
						widthValues={ borderWidthBox(
							attributes.ordersRowBorderWidth
						) }
						onWidthChange={ ( next ) =>
							setAttributes( { ordersRowBorderWidth: next } )
						}
						styleValue={ attributes.ordersRowBorderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( {
								ordersRowBorderStyle: val || undefined,
							} )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'ordersRowBorderColour',
								hover: 'ordersRowBorderColourHover',
							},
						} ) }
						radiusLabel={ __(
							'Order row corner radius',
							'sgs-blocks'
						) }
						radiusValues={ borderRadiusTiers(
							saved.ordersRowRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							saved,
							setAttributes,
							'ordersRowRadius'
						) }
					/>
					<ShadowControl
						label={ __( 'Row shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ {
							base: 'ordersRowShadow',
							colour: 'ordersRowShadowColour',
						} }
					/>
				</>
			) }
			<Toggle
				{ ...p }
				name="ordersEmptyState"
				label={ __( 'Empty state card', 'sgs-blocks' ) }
				help={ __(
					'Replaces WooCommerce’s “no order has been made” notice.',
					'sgs-blocks'
				) }
			/>
			{ attributes.ordersEmptyState && (
				<>
					<TextField
						{ ...p }
						name="ordersEmptyHeading"
						label={ __( 'Heading', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="ordersEmptyText"
						label={ __( 'Text', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="ordersEmptyButtonLabel"
						label={ __( 'Button label', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="ordersEmptyButtonUrl"
						label={ __( 'Button link', 'sgs-blocks' ) }
						help={ __( 'Empty = the shop page.', 'sgs-blocks' ) }
					/>
					<TierBox
						{ ...p }
						name="ordersEmptyPadding"
						label={ __( 'Card padding', 'sgs-blocks' ) }
					/>
					<SgsBorderControl
						label={ __( 'Card border colour', 'sgs-blocks' ) }
						showWidth={ false }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'ordersEmptyBorderColour',
								hover: 'ordersEmptyBorderColourHover',
							},
						} ) }
					/>
				</>
			) }
		</PanelBody>
	);
}

/**
 * Colour rows for the block's colour panel: every Round 9 colour setting.
 *
 * @param {Object}   attributes    Block attributes.
 * @param {Function} setAttributes Attribute setter.
 * @return {Array} Rows for SgsColourPanel.
 */
export function extraColourRows( attributes, setAttributes ) {
	const t = ( key, label, attrs ) =>
		textRow( { key, label, attrs, attributes, setAttributes } );
	const f = ( key, label, attrs ) =>
		fillRow( { key, label, attrs, attributes, setAttributes } );
	const rows = [
		t( 'headerEyebrow', __( 'Page header eyebrow', 'sgs-blocks' ), {
			base: 'headerEyebrowColour',
		} ),
		t( 'headerTitle', __( 'Page header title', 'sgs-blocks' ), {
			base: 'headerTitleColour',
		} ),
		t( 'headerIntro', __( 'Page header intro', 'sgs-blocks' ), {
			base: 'headerIntroColour',
		} ),
		t( 'headerMeta', __( 'Page header signed-in line', 'sgs-blocks' ), {
			base: 'headerMetaColour',
		} ),
		t( 'headerBack', __( 'Back to sign in link', 'sgs-blocks' ), {
			base: 'headerBackColour',
			hover: 'headerBackColourHover',
		} ),
		f( 'resetForm', __( 'Lost password form background', 'sgs-blocks' ), {
			base: 'resetFormBackground',
		} ),
		t( 'headerLostSentIcon', __( 'Email sent picture', 'sgs-blocks' ), {
			base: 'headerLostSentIconColour',
		} ),
		f(
			'headerLostSentIconBackground',
			__( 'Email sent picture circle', 'sgs-blocks' ),
			{ base: 'headerLostSentIconBackground' }
		),
		f( 'headerRule', __( 'Page header rule', 'sgs-blocks' ), {
			base: 'headerRuleColour',
		} ),
		t( 'menuCount', __( 'Menu Orders count', 'sgs-blocks' ), {
			base: 'menuCountColour',
		} ),
		f( 'ordersRowBackground', __( 'Order row background', 'sgs-blocks' ), {
			base: 'ordersRowBackground',
			hover: 'ordersRowBackgroundHover',
		} ),
		t( 'ordersNumber', __( 'Order number', 'sgs-blocks' ), {
			base: 'ordersNumberColour',
		} ),
		t( 'ordersDate', __( 'Order date', 'sgs-blocks' ), {
			base: 'ordersDateColour',
		} ),
		t( 'ordersTotal', __( 'Order total', 'sgs-blocks' ), {
			base: 'ordersTotalColour',
		} ),
		f(
			'ordersPillBackground',
			__( 'Status pill background', 'sgs-blocks' ),
			{ base: 'ordersPillBackground' }
		),
		t( 'ordersPillText', __( 'Status pill text', 'sgs-blocks' ), {
			base: 'ordersPillText',
		} ),
	];
	STATUSES.forEach( ( [ key, label, background, text ] ) => {
		rows.push(
			f(
				'ordersPill' + key + 'Bg',
				label + ': ' + __( 'pill background', 'sgs-blocks' ),
				{ base: background }
			),
			t(
				'ordersPill' + key + 'Tx',
				label + ': ' + __( 'pill text', 'sgs-blocks' ),
				{ base: text }
			)
		);
	} );
	rows.push(
		f(
			'ordersEmptyBackground',
			__( 'Orders empty card background', 'sgs-blocks' ),
			{ base: 'ordersEmptyBackground' }
		),
		t(
			'ordersEmptyTitle',
			__( 'Orders empty card heading', 'sgs-blocks' ),
			{ base: 'ordersEmptyTitleColour' }
		),
		t( 'ordersEmptyText', __( 'Orders empty card text', 'sgs-blocks' ), {
			base: 'ordersEmptyTextColour',
		} ),
		f(
			'addressCardBackground',
			__( 'Address card background', 'sgs-blocks' ),
			{ base: 'addressCardBackgroundColour' }
		),
		t( 'addressTitle', __( 'Address card title', 'sgs-blocks' ), {
			base: 'addressTitleColour',
		} ),
		t( 'addressHelper', __( 'Addresses helper line', 'sgs-blocks' ), {
			base: 'addressHelperColour',
		} ),
		t( 'accountSection', __( 'Change password heading', 'sgs-blocks' ), {
			base: 'accountSectionColour',
		} ),
		f( 'accountSectionRule', __( 'Change password rule', 'sgs-blocks' ), {
			base: 'accountSectionRuleColour',
		} ),
		t(
			'accountPasswordHelper',
			__( 'Change password helper text', 'sgs-blocks' ),
			{ base: 'accountPasswordHelperColour' }
		),
		t( 'loginButtonIcon', __( 'Sign in button icon', 'sgs-blocks' ), {
			base: 'loginButtonIconColour',
		} ),
		f(
			'loginButtonIconBackground',
			__( 'Sign in button icon circle', 'sgs-blocks' ),
			{ base: 'loginButtonIconBackground' }
		),
		t(
			'registerButtonIcon',
			__( 'Create account button icon', 'sgs-blocks' ),
			{ base: 'registerButtonIconColour' }
		),
		f(
			'registerButtonIconBackground',
			__( 'Create account button icon circle', 'sgs-blocks' ),
			{ base: 'registerButtonIconBackground' }
		),
		t( 'loginLink', __( 'Lost password link', 'sgs-blocks' ), {
			base: 'loginLinkColour',
			hover: 'loginLinkColourHover',
		} )
	);
	return rows;
}

const target = ( prefix, label, extra = {} ) => ( {
	key: prefix,
	label,
	prefix,
	...TYPE_TARGET,
	...extra,
} );

export const EXTRA_TYPE_TARGETS = [
	target( 'headerEyebrow', __( 'Page header eyebrow', 'sgs-blocks' ) ),
	target( 'headerTitle', __( 'Page header title', 'sgs-blocks' ) ),
	target( 'headerIntro', __( 'Page header intro', 'sgs-blocks' ) ),
	target( 'headerMeta', __( 'Page header signed-in line', 'sgs-blocks' ) ),
	target( 'headerBack', __( 'Back to sign in link', 'sgs-blocks' ) ),
	target( 'menuCount', __( 'Menu Orders count', 'sgs-blocks' ) ),
	target( 'ordersNumber', __( 'Order number', 'sgs-blocks' ) ),
	target( 'ordersDate', __( 'Order date', 'sgs-blocks' ) ),
	target( 'ordersSummary', __( 'Order items summary', 'sgs-blocks' ) ),
	target( 'ordersTotal', __( 'Order total', 'sgs-blocks' ) ),
	target(
		'orderDetailText',
		__( 'Order page address and payment text', 'sgs-blocks' )
	),
	target( 'ordersPill', __( 'Order status pill', 'sgs-blocks' ) ),
	target(
		'ordersEmptyTitle',
		__( 'Orders empty card heading', 'sgs-blocks' )
	),
	target(
		'ordersEmptyTextType',
		__( 'Orders empty card text', 'sgs-blocks' )
	),
	target( 'addressTitle', __( 'Address card title', 'sgs-blocks' ) ),
	target( 'addressHelper', __( 'Addresses helper line', 'sgs-blocks' ) ),
	target( 'accountSection', __( 'Change password heading', 'sgs-blocks' ) ),
	target(
		'accountPasswordHelperType',
		__( 'Change password helper text', 'sgs-blocks' )
	),
	target( 'loginLink', __( 'Lost password link', 'sgs-blocks' ) ),
	target(
		'authHeading',
		__( 'Sign-in and register panel heading', 'sgs-blocks' )
	),
	target( 'loginRememberText', __( 'Remember me row', 'sgs-blocks' ) ),
	target( 'lostPasswordRow', __( 'Lost password line', 'sgs-blocks' ) ),
	target( 'privacyText', __( 'Privacy policy text', 'sgs-blocks' ) ),
	target( 'resetErrorLine', __( 'Error line under a field', 'sgs-blocks' ) ),
	target( 'resetNoticeText', __( 'Reset view error notice', 'sgs-blocks' ) ),
	target( 'addressSaveButton', __( 'Save address button', 'sgs-blocks' ) ),
	target( 'addressEditLink', __( 'Address Edit link', 'sgs-blocks' ) ),
	target( 'addressText', __( 'Address card text', 'sgs-blocks' ) ),
	target( 'orderDetailBackLink', __( 'Order page back link', 'sgs-blocks' ) ),
	target(
		'orderDetailPlacedLine',
		__( 'Order page placed line', 'sgs-blocks' )
	),
	target(
		'orderDetailChatText',
		__( 'Order page WhatsApp card text', 'sgs-blocks' )
	),
	target(
		'orderDetailTotalValue',
		__( 'Order page total value', 'sgs-blocks' )
	),
	target(
		'orderDetailItemBrand',
		__( 'Order page item brand', 'sgs-blocks' )
	),
];
