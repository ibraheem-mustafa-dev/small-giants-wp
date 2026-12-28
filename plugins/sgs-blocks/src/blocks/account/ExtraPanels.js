/**
 * sgs/account — inspector panels for wording, page headers, addresses, account details and the sign-in button.
 *
 * Every control writes one attribute that is absent until set, so an untouched block keeps WooCommerce's look
 * (block.json holds no default for them).
 */
import { __ } from '@wordpress/i18n';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import {
	ResponsiveOverride,
	SgsBorderControl,
	SgsLengthControl,
	ShadowControl,
} from '../../components';
import { IconFields } from './ButtonIconPanels';
import { Choice, TextField, TierBox, Toggle } from './extraControls';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';

const WORDING = [
	[
		'signIn',
		__( 'Sign in button (WooCommerce: Log in)', 'sgs-blocks' ),
		'Log in',
	],
	[
		'signInHeading',
		__( 'Sign in panel heading (WooCommerce: Login)', 'sgs-blocks' ),
		'Login',
	],
	[
		'registerHeading',
		__( 'Register panel heading', 'sgs-blocks' ),
		'Register',
	],
	[
		'usernameLabel',
		__( 'Sign in field label', 'sgs-blocks' ),
		'Username or email address',
	],
	[
		'passwordLabel',
		__( 'Sign in password field label', 'sgs-blocks' ),
		'Password',
	],
	[
		'lostUsernameLabel',
		__( 'Lost password field label', 'sgs-blocks' ),
		'Username or email',
	],
	[ 'rememberMe', __( 'Remember me', 'sgs-blocks' ), 'Remember me' ],
	[
		'lostPassword',
		__( 'Lost password link', 'sgs-blocks' ),
		'Lost your password?',
	],
	[
		'resetPassword',
		__( 'Reset password button', 'sgs-blocks' ),
		'Reset password',
	],
	[ 'register', __( 'Register button', 'sgs-blocks' ), 'Register' ],
	[
		'registerEmailLabel',
		__(
			'Email field label (register form and account details)',
			'sgs-blocks'
		),
		'Email address',
	],
	[
		'registerPasswordLabel',
		__( 'Register password field label', 'sgs-blocks' ),
		'Password',
	],
	[
		'registerPasswordPlaceholder',
		__( 'Register password field placeholder', 'sgs-blocks' ),
		'',
	],
	[
		'newPasswordLabel',
		__( 'New password field label', 'sgs-blocks' ),
		'New password (leave blank to leave unchanged)',
	],
	[
		'newPasswordPlaceholder',
		__(
			'New password field placeholder (account details and reset form)',
			'sgs-blocks'
		),
		'',
	],
	[
		'confirmPasswordLabel',
		__( 'Confirm new password field label', 'sgs-blocks' ),
		'Confirm new password',
	],
	[
		'currentPasswordLabel',
		__( 'Current password field label', 'sgs-blocks' ),
		'Current password (leave blank to leave unchanged)',
	],
	[ 'signOut', __( 'Sign out (menu)', 'sgs-blocks' ), 'Log out' ],
	[ 'orders', __( 'Orders (menu)', 'sgs-blocks' ), 'Orders' ],
	[ 'addresses', __( 'Addresses (menu)', 'sgs-blocks' ), 'Addresses' ],
	[
		'accountDetails',
		__( 'Account details (menu)', 'sgs-blocks' ),
		'Account details',
	],
	[ 'savedItems', __( 'Saved items (menu)', 'sgs-blocks' ), 'Saved items' ],
	[
		'savedItemsHint',
		__( 'Line under the saved items (empty = none)', 'sgs-blocks' ),
		'',
	],
	[
		'passwordMismatch',
		__( 'Error when two passwords differ', 'sgs-blocks' ),
		'Passwords do not match.',
	],
	[
		'passwordChanged',
		__( 'Sign in: password changed message', 'sgs-blocks' ),
		'Your password has been reset successfully.',
	],
	[
		'billingAddress',
		__( 'Billing address title', 'sgs-blocks' ),
		'Billing address',
	],
	[
		'shippingAddress',
		__( 'Shipping address title', 'sgs-blocks' ),
		'Shipping address',
	],
	[
		'addAddressLink',
		__(
			'Add address link (whole text; %s is the address title)',
			'sgs-blocks'
		),
		'Add %s',
	],
	[
		'editAddressLink',
		__(
			'Edit address link (whole text; %s is the address title)',
			'sgs-blocks'
		),
		'Edit %s',
	],
	[
		'passwordChange',
		__( 'Password change heading', 'sgs-blocks' ),
		'Password change',
	],
	[
		'updatePassword',
		__( 'Password change button (account details page)', 'sgs-blocks' ),
		'Update password',
	],
	[
		'resetConfirmLabel',
		__( 'Choose a new password: repeat field label', 'sgs-blocks' ),
		'Re-enter new password',
	],
	[
		'savePassword',
		__( 'Choose a new password: button', 'sgs-blocks' ),
		'Save',
	],
	[
		'errorEmail',
		__( 'Error under an email field', 'sgs-blocks' ),
		'Enter an email address like name@example.com',
	],
	[
		'errorRequired',
		__( 'Error under an empty field ({field} is its name)', 'sgs-blocks' ),
		'Enter your {field}',
	],
	[
		'errorPasswordShort',
		__(
			'Error under a short new password (the number is the least length; empty = any length)',
			'sgs-blocks'
		),
		'',
	],
	[
		'errorDetails',
		__(
			'Account details: one error above the button (empty = one under each field)',
			'sgs-blocks'
		),
		'',
	],
	[
		'errorAddress',
		__(
			'Address form: one error above the button (empty = one under each field)',
			'sgs-blocks'
		),
		'',
	],
	[
		'orderAgainDone',
		__(
			'Order page: order again button, once the items are in the basket',
			'sgs-blocks'
		),
		'In your basket ✓',
	],
];

// [ view, label, eyebrow attribute, title attribute, intro attribute ]
const VIEWS = [
	[
		'headerSignIn',
		__( 'Sign in page', 'sgs-blocks' ),
		'headerSignInEyebrow',
		'headerSignInTitle',
		'headerSignInIntro',
	],
	[
		'headerLost',
		__( 'Lost password page', 'sgs-blocks' ),
		'headerLostEyebrow',
		'headerLostTitle',
		'headerLostIntro',
	],
	[
		'headerLostSent',
		__( 'Lost password: email sent', 'sgs-blocks' ),
		'',
		'headerLostSentTitle',
		'headerLostSentIntro',
	],
	[
		'headerLostReset',
		__( 'Lost password: choose a new one', 'sgs-blocks' ),
		'',
		'headerLostResetTitle',
		'headerLostResetIntro',
	],
	[
		'headerAccount',
		__( 'Signed-in account', 'sgs-blocks' ),
		'headerAccountEyebrow',
		'headerAccountTitle',
		'headerAccountIntro',
	],
];

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Wording panel.
 */
export function WordingPanel( { attributes, setAttributes } ) {
	const strings =
		attributes.strings && 'object' === typeof attributes.strings
			? attributes.strings
			: {};
	return (
		<PanelBody
			title={ __( 'Wording', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<p>
				{ __(
					'Replace WooCommerce’s wording in this block only. Leave a field empty to keep the default. A trailing arrow such as “Sign in →” works.',
					'sgs-blocks'
				) }
			</p>
			{ WORDING.map( ( [ key, label, placeholder ] ) => (
				<TextControl
					key={ key }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ label }
					placeholder={ placeholder }
					value={ strings[ key ] ?? '' }
					onChange={ ( value ) => {
						const next = { ...strings, [ key ]: value };
						if ( ! value ) {
							delete next[ key ];
						}
						setAttributes( { strings: next } );
					} }
				/>
			) ) }
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Page header panel.
 */
export function HeaderPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody
			title={ __( 'Page header', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Choice
				{ ...p }
				name="headerTitleTag"
				label={ __( 'Title heading level', 'sgs-blocks' ) }
				options={ [
					{ label: __( 'H2 (default)', 'sgs-blocks' ), value: '' },
					{ label: 'H1', value: 'h1' },
					{ label: 'H3', value: 'h3' },
				] }
			/>
			{ VIEWS.map( ( [ prefix, label, eyebrow, title, intro ] ) => (
				<PanelBody key={ prefix } title={ label } initialOpen={ false }>
					{ '' !== eyebrow && (
						<TextField
							{ ...p }
							name={ eyebrow }
							label={ __( 'Eyebrow', 'sgs-blocks' ) }
						/>
					) }
					<TextField
						{ ...p }
						name={ title }
						label={ __( 'Title', 'sgs-blocks' ) }
						help={
							'headerAccount' === prefix
								? __(
										'Use {first_name} for the customer’s first name.',
										'sgs-blocks'
								  )
								: undefined
						}
					/>
					{ '' !== intro && (
						<TextField
							{ ...p }
							name={ intro }
							label={ __( 'Intro line', 'sgs-blocks' ) }
						/>
					) }
					{ 'headerLostSent' === prefix && (
						<IconFields
							{ ...p }
							prefix="headerLostSent"
							size={ 36 }
							shapeHelp={ __(
								'Shows once a circle colour is set (Colours panel). Empty = 84.',
								'sgs-blocks'
							) }
						/>
					) }
					{ 'headerLostSent' === prefix && (
						<TextField
							{ ...p }
							name="headerLostSentAgainLabel"
							label={ __( 'Try again link', 'sgs-blocks' ) }
							help={ __(
								'Leads back to the form that asks for the email, in place of the Back to sign in link on this view.',
								'sgs-blocks'
							) }
						/>
					) }
					{ 'headerLost' === prefix && (
						<>
							<TextField
								{ ...p }
								name="headerLostBackLabel"
								label={ __(
									'Back to sign in link',
									'sgs-blocks'
								) }
							/>
							<Choice
								{ ...p }
								name="headerLostBackPlacement"
								label={ __(
									'Back to sign in link position',
									'sgs-blocks'
								) }
								options={ [
									{
										label: __(
											'Under the form (default)',
											'sgs-blocks'
										),
										value: '',
									},
									{
										label: __(
											'Above the title',
											'sgs-blocks'
										),
										value: 'above-title',
									},
								] }
							/>
							<Toggle
								{ ...p }
								name="resetErrorsInline"
								label={ __(
									'Reset form errors under the fields',
									'sgs-blocks'
								) }
								help={ __(
									'The choose-a-new-password form shows its errors as text under the fields, not a boxed notice above. Off = WooCommerce’s own form.',
									'sgs-blocks'
								) }
							/>
						</>
					) }
					{ 'headerAccount' === prefix && (
						<>
							<TextField
								{ ...p }
								name="headerAccountMeta"
								label={ __( 'Right-hand line', 'sgs-blocks' ) }
								help={ __(
									'For example “Signed in as {email}”.',
									'sgs-blocks'
								) }
							/>
							<Toggle
								{ ...p }
								name="headerAccountRule"
								label={ __(
									'Rule under the header',
									'sgs-blocks'
								) }
							/>
						</>
					) }
				</PanelBody>
			) ) }
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Addresses panel.
 */
export function AddressesPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody
			title={ __( 'Address cards', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Toggle
				{ ...p }
				name="addressEditor"
				label={ __( 'Edit addresses inside the cards', 'sgs-blocks' ) }
				help={ __(
					'Replaces WooCommerce’s address list and address page: each card opens its own form and saves through WooCommerce. Off = WooCommerce’s own screens.',
					'sgs-blocks'
				) }
			/>
			{ attributes.addressEditor && (
				<>
					<TextField
						{ ...p }
						name="addressEditLabel"
						label={ __( 'Edit link', 'sgs-blocks' ) }
						help={ __(
							'Empty = “Edit” plus the card title.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressAddLabel"
						label={ __(
							'Add link (card with no address)',
							'sgs-blocks'
						) }
						help={ __(
							'Empty = “Add” plus the card title.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressSaveLabel"
						label={ __( 'Save button', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="addressCancelLabel"
						label={ __( 'Cancel link', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="addressLine1Label"
						label={ __( 'First address line label', 'sgs-blocks' ) }
						help={ __(
							'For example “Address”. Empty = WooCommerce’s own label.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressCityLabel"
						label={ __( 'Town field label', 'sgs-blocks' ) }
						help={ __(
							'For example “Town or city”. Empty = WooCommerce’s own label.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressLine2Label"
						label={ __(
							'Second address line label',
							'sgs-blocks'
						) }
						help={ __(
							'For example “Flat / building”. Empty = WooCommerce’s own label.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressPairs"
						label={ __( 'Fields side by side', 'sgs-blocks' ) }
						help={ __(
							'Comma-separated, for example “city, postcode”. First and last name already sit together.',
							'sgs-blocks'
						) }
					/>
					<TextField
						{ ...p }
						name="addressHideFields"
						label={ __( 'Fields to leave out', 'sgs-blocks' ) }
						help={ __(
							'Comma-separated, for example “company, state”. A left-out field keeps its saved value (the billing email falls back to the account email), so a required one still passes WooCommerce’s check.',
							'sgs-blocks'
						) }
					/>
				</>
			) }
			<TextField
				{ ...p }
				name="addressHelperText"
				label={ __( 'Helper line under the cards', 'sgs-blocks' ) }
			/>
			<TextField
				{ ...p }
				name="addressEmptyText"
				label={ __( 'Line in a card with no address', 'sgs-blocks' ) }
				help={ __(
					'{type} becomes the card title without the word address, for example “No {type} address saved yet.”',
					'sgs-blocks'
				) }
			/>
			<TextField
				{ ...p }
				name="addressSameText"
				label={ __(
					'Line in an empty billing card while a delivery address is saved',
					'sgs-blocks'
				) }
				help={ __(
					'For example “Same as delivery address”.',
					'sgs-blocks'
				) }
			/>
			<SgsBorderControl
				widthValues={ borderWidthBox(
					attributes.addressCardBorderWidth
				) }
				onWidthChange={ ( next ) =>
					setAttributes( { addressCardBorderWidth: next } )
				}
				styleValue={ attributes.addressCardBorderStyle }
				onStyleChange={ ( val ) =>
					setAttributes( {
						addressCardBorderStyle: val || undefined,
					} )
				}
				styleOptions={ ALL_BORDER_STYLES }
				colourLabel={ __( 'Card border colour', 'sgs-blocks' ) }
				colourStates={ borderColourStates( {
					attributes,
					setAttributes,
					names: {
						colour: 'addressCardBorderColour',
						hover: 'addressCardBorderColourHover',
					},
				} ) }
				radiusValues={ borderRadiusTiers(
					attributes.addressCardBorderRadius
				) }
				onRadiusChange={ borderRadiusWriter(
					attributes,
					setAttributes,
					'addressCardBorderRadius'
				) }
			/>
			<ShadowControl
				label={ __( 'Card shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ {
					base: 'addressCardShadow',
					colour: 'addressCardShadowColour',
				} }
			/>
			<TierBox
				{ ...p }
				name="addressCardPadding"
				label={ __( 'Card padding', 'sgs-blocks' ) }
			/>
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Account details panel.
 */
export function AccountDetailsPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody
			title={ __( 'Account details form', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Toggle
				{ ...p }
				name="accountDetailsCards"
				label={ __(
					'Details and password as two cards',
					'sgs-blocks'
				) }
				help={ __(
					'One form laid out as a details card and a password card, each with its own button. Off = WooCommerce’s single form.',
					'sgs-blocks'
				) }
			/>
			<Choice
				{ ...p }
				name="accountFormColumns"
				label={ __( 'Field columns', 'sgs-blocks' ) }
				options={ [
					{
						label: __( 'WooCommerce default', 'sgs-blocks' ),
						value: '',
					},
					{ label: __( 'One column', 'sgs-blocks' ), value: '1' },
					{ label: __( 'Two columns', 'sgs-blocks' ), value: '2' },
				] }
			/>
			<ResponsiveOverride
				label={ __( 'Space between fields', 'sgs-blocks' ) }
				value={ attributes.accountFormGap }
				onChange={ ( obj ) => setAttributes( { accountFormGap: obj } ) }
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						presets
						label={ __( 'Space between fields', 'sgs-blocks' ) }
						hideLabelFromVision
						value={ ownValue ?? '' }
						placeholder={ inherited ? effectiveValue : '' }
						onChange={ ( val ) => setOwnValue( val || undefined ) }
					/>
				) }
			</ResponsiveOverride>
			<Toggle
				{ ...p }
				name="accountDisplayFromNames"
				label={ __(
					'Display name from first and last name',
					'sgs-blocks'
				) }
				help={ __(
					'Hides the Display name field and fills it from the two names on save.',
					'sgs-blocks'
				) }
			/>
			<Toggle
				{ ...p }
				name="accountShowMobile"
				label={ __( 'Show a Mobile field', 'sgs-blocks' ) }
				help={ __(
					'Saved to the customer’s billing phone.',
					'sgs-blocks'
				) }
			/>
			{ attributes.accountShowMobile && (
				<>
					<TextField
						{ ...p }
						name="accountMobileLabel"
						label={ __( 'Mobile field label', 'sgs-blocks' ) }
					/>
					<TextField
						{ ...p }
						name="accountMobileHint"
						label={ __(
							'Line under the Mobile field',
							'sgs-blocks'
						) }
						help={ __(
							'Empty = no line. It takes the password helper’s type and colour.',
							'sgs-blocks'
						) }
					/>
				</>
			) }
			<Toggle
				{ ...p }
				name="accountShowMarketingOptIn"
				label={ __( 'Show an email-me tick', 'sgs-blocks' ) }
				help={ __(
					'Ticked from the customer’s saved choice and saved with the form; nothing is sent.',
					'sgs-blocks'
				) }
			/>
			{ attributes.accountShowMarketingOptIn && (
				<TextField
					{ ...p }
					name="accountMarketingOptInLabel"
					label={ __( 'Email-me tick label', 'sgs-blocks' ) }
					help={ __(
						'Empty uses “Email me news and offers”.',
						'sgs-blocks'
					) }
				/>
			) }
			<TextField
				{ ...p }
				name="accountPasswordHelper"
				label={ __( 'Password section helper text', 'sgs-blocks' ) }
			/>
			{ attributes.accountPasswordHelper && (
				<Choice
					{ ...p }
					name="accountPasswordHelperPlacement"
					label={ __( 'Helper text position', 'sgs-blocks' ) }
					options={ [
						{
							label: __(
								'Under the password heading (default)',
								'sgs-blocks'
							),
							value: '',
						},
						{
							label: __(
								'Below the password boxes',
								'sgs-blocks'
							),
							value: 'below-fields',
						},
					] }
				/>
			) }
			<Choice
				{ ...p }
				name="accountPasswordPairs"
				label={ __( 'Password boxes side by side', 'sgs-blocks' ) }
				options={ [
					{
						label: __( 'One to a row (default)', 'sgs-blocks' ),
						value: '',
					},
					{
						label: __( 'Current beside new', 'sgs-blocks' ),
						value: 'current-new',
					},
					{
						label: __( 'New beside its repeat', 'sgs-blocks' ),
						value: 'new-repeat',
					},
				] }
			/>
			<Toggle
				{ ...p }
				name="accountSaveFullWidth"
				label={ __( 'Save button full width', 'sgs-blocks' ) }
			/>
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Register form panel.
 */
export function RegisterFormPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody
			title={ __( 'Register form', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Toggle
				{ ...p }
				name="registerShowFirstName"
				label={ __( 'Ask for a first name', 'sgs-blocks' ) }
				help={ __(
					'A required First name field, saved to the customer’s name and billing first name.',
					'sgs-blocks'
				) }
			/>
			{ attributes.registerShowFirstName && (
				<TextField
					{ ...p }
					name="registerFirstNameLabel"
					label={ __( 'First name field label', 'sgs-blocks' ) }
				/>
			) }
			<Toggle
				{ ...p }
				name="registerShowLastName"
				label={ __( 'Ask for a last name', 'sgs-blocks' ) }
				help={ __(
					'A required Last name field under First name, saved to the customer’s name and billing last name.',
					'sgs-blocks'
				) }
			/>
			{ attributes.registerShowLastName && (
				<TextField
					{ ...p }
					name="registerLastNameLabel"
					label={ __( 'Last name field label', 'sgs-blocks' ) }
				/>
			) }
			{ attributes.registerShowFirstName &&
				attributes.registerShowLastName && (
					<>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'First and last name side by side',
								'sgs-blocks'
							) }
							help={ __(
								'Two equal columns, with the form’s row gap between them. Off keeps them stacked.',
								'sgs-blocks'
							) }
							checked={ !! attributes.registerNameRow }
							onChange={ ( on ) =>
								setAttributes( {
									registerNameRow: on
										? {
												desktop: true,
												tablet: true,
												mobile: false,
										  }
										: undefined,
								} )
							}
						/>
						{ attributes.registerNameRow &&
							[
								[
									'desktop',
									__(
										'Side by side on desktop',
										'sgs-blocks'
									),
								],
								[
									'tablet',
									__(
										'Side by side on tablet',
										'sgs-blocks'
									),
								],
								[
									'mobile',
									__(
										'Side by side on mobile',
										'sgs-blocks'
									),
								],
							].map( ( [ device, label ] ) => (
								<ToggleControl
									key={ device }
									__nextHasNoMarginBottom
									label={ label }
									checked={
										true ===
										attributes.registerNameRow[ device ]
									}
									onChange={ ( on ) =>
										setAttributes( {
											registerNameRow: {
												...attributes.registerNameRow,
												[ device ]: on,
											},
										} )
									}
								/>
							) ) }
					</>
				) }
			<TextField
				{ ...p }
				name="registerPasswordHint"
				label={ __( 'Hint under the password field', 'sgs-blocks' ) }
			/>
			<Toggle
				{ ...p }
				name="registerHidePasswordStrength"
				label={ __( 'Hide the password strength bar', 'sgs-blocks' ) }
				help={ __(
					'Hides WooCommerce’s coloured strength bar and its hint under the password field, so the form does not grow as someone types.',
					'sgs-blocks'
				) }
			/>
			<Toggle
				{ ...p }
				name="registerShowMarketingOptIn"
				label={ __( 'Offer an “email me” tick', 'sgs-blocks' ) }
				help={ __(
					'An optional, unticked box. A ticked box saves the choice and the time on the new customer; nothing is sent from here.',
					'sgs-blocks'
				) }
			/>
			{ attributes.registerShowMarketingOptIn && (
				<TextField
					{ ...p }
					name="registerMarketingOptInLabel"
					label={ __( 'Email-me tick label', 'sgs-blocks' ) }
					help={ __(
						'Empty uses “Email me news and offers”.',
						'sgs-blocks'
					) }
				/>
			) }
		</PanelBody>
	);
}

/**
 * @param {Object}   props               Panel props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {JSX.Element} The Sign in button panel.
 */
export function SignInButtonPanel( { attributes, setAttributes } ) {
	const p = { attributes, setAttributes };
	return (
		<PanelBody
			title={ __( 'Sign in button scope and link', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<Choice
				{ ...p }
				name="loginButtonScope"
				label={ __( 'Applies to', 'sgs-blocks' ) }
				options={ [
					{
						label: __( 'Sign in button only', 'sgs-blocks' ),
						value: '',
					},
					{
						label: __(
							'Every form button (register, reset, account, address)',
							'sgs-blocks'
						),
						value: 'all-forms',
					},
				] }
			/>
			<Choice
				{ ...p }
				name="loginLinkPlacement"
				label={ __( 'Lost password link', 'sgs-blocks' ) }
				options={ [
					{
						label: __( 'On its own line (default)', 'sgs-blocks' ),
						value: '',
					},
					{
						label: __( 'On the Remember me row', 'sgs-blocks' ),
						value: 'remember-row',
					},
					{
						label: __( 'Beside the sign in button', 'sgs-blocks' ),
						value: 'beside-button',
					},
					{
						label: __(
							'At the far end of the sign in button\u2019s row',
							'sgs-blocks'
						),
						value: 'button-row-end',
					},
				] }
			/>
			<Toggle
				{ ...p }
				name="hideRememberMe"
				label={ __( 'Hide Remember me', 'sgs-blocks' ) }
			/>
		</PanelBody>
	);
}
