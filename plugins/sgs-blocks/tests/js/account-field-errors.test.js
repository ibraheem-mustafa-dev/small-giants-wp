/**
 * Errors under the fields of sgs/account's forms (src/blocks/account/field-errors.js): what is wrong is said under its box before the form is sent, in
 * the words the block prints on its root. jsdom lays nothing out, so every field counts as shown unless the test hides it.
 *
 * Negative controls: a right form is sent untouched, and a form outside the block is never stopped.
 */
const WORDS = {
	email: 'An address please',
	required: 'Enter your {field}',
	short: 'Passwords need at least 8 characters',
	mismatch: 'Those differ',
	details: '',
	address: '',
	names: {
		password: 'password',
		password_current: 'current password',
		password_1: 'new password',
		password_2: 'new password again',
	},
};
const page = ( form, words = {} ) => {
	document.body.innerHTML =
		'<div id="root"></div><form id="other"><input required name="q"></form>';
	delete document.body.dataset.sgsErrorsBound;
	const root = document.getElementById( 'root' );
	root.dataset.sgsFieldErrors = JSON.stringify( { ...WORDS, ...words } );
	root.innerHTML = form;
	let api;
	jest.isolateModules( () => {
		api = require( '../../src/blocks/account/field-errors' );
	} );
	return api;
};
const send = ( form, submitter = null ) => {
	const event = new Event( 'submit', { bubbles: true, cancelable: true } );
	event.submitter = submitter;
	form.dispatchEvent( event );
	return event.defaultPrevented;
};
const line = ( id ) => document.getElementById( `${ id }-error` )?.textContent;
const SIGN_IN =
	'<form><p class="form-row"><label for="username">Email <span class="required">*</span></label><input id="username" required></p><p class="form-row"><label for="password">Password <span class="required">*</span></label><span class="password-input"><input type="password" id="password" required><button type="button">Show</button></span></p><button type="submit">Go</button></form>';
const DETAILS =
	'<form><p class="form-row"><label for="account_first_name">First name&nbsp;<span class="required">*</span></label><input id="account_first_name" aria-required="true"></p><p class="form-row"><label for="account_email">Email</label><input type="email" id="account_email" value="a@b.co"></p><input type="password" id="password_current"><input type="password" id="password_1"><input type="password" id="password_2"><p class="sgs-account__card-actions"><button type="submit" name="save_account_details">Save</button></p><div class="sgs-account__edit-card--password"><button type="submit" id="change">Change</button></div></form>';

describe( 'account errors under the fields', () => {
	let observers;
	beforeEach( () => {
		// Every module load adds its own document listeners: take the last test's away.
		observers = [];
		const add = document.addEventListener.bind( document );
		jest.spyOn( document, 'addEventListener' ).mockImplementation(
			( ...args ) => {
				observers.push( args );
				add( ...args );
			}
		);
		HTMLElement.prototype.getClientRects = function () {
			return this.closest( '[hidden]' ) ? [] : [ {} ];
		};
	} );
	afterEach( () => {
		observers.forEach( ( args ) =>
			document.removeEventListener( ...args )
		);
		jest.restoreAllMocks();
	} );

	it( 'says each error under its own box, marks the box and goes to the first one', () => {
		page( SIGN_IN );
		const form = document.querySelector( '#root form' );
		expect( form.noValidate ).toBe( true );
		expect( send( form ) ).toBe( true );
		expect( line( 'username' ) ).toBe( 'An address please' );
		expect( line( 'password' ) ).toBe( 'Enter your password' );
		const password = document.getElementById( 'password' );
		expect( password.getAttribute( 'aria-invalid' ) ).toBe( 'true' );
		expect( password.getAttribute( 'aria-describedby' ) ).toBe(
			'password-error'
		);
		expect(
			password.closest( '.password-input' ).nextElementSibling.id
		).toBe( 'password-error' );
		expect( document.activeElement.id ).toBe( 'username' );
	} );

	it( 'takes the error away as the box is typed in, and sends a right form untouched', () => {
		page( SIGN_IN );
		const form = document.querySelector( '#root form' );
		send( form );
		for ( const [ id, value ] of [
			[ 'username', 'ann' ],
			[ 'password', 'x' ],
		] ) {
			const field = document.getElementById( id );
			field.value = value;
			field.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		}
		expect( line( 'username' ) ).toBeUndefined();
		expect(
			document.getElementById( 'username' ).hasAttribute( 'aria-invalid' )
		).toBe( false );
		expect( send( form ) ).toBe( false );
	} );

	it( 'leaves a form outside the block alone', () => {
		page( SIGN_IN );
		expect( send( document.getElementById( 'other' ) ) ).toBe( false );
	} );

	it( 'names a box by its label without the required mark', () => {
		page( DETAILS );
		send( document.querySelector( '#root form' ) );
		expect( line( 'account_first_name' ) ).toBe( 'Enter your first name' );
		expect( line( 'password_current' ) ).toBeUndefined();
	} );

	it( 'asks for the password boxes only once a change is begun: from their own button, or one of them filled', () => {
		page( DETAILS );
		const form = document.querySelector( '#root form' );
		document.getElementById( 'account_first_name' ).value = 'Ann';
		expect( send( form ) ).toBe( false );
		expect( send( form, document.getElementById( 'change' ) ) ).toBe(
			true
		);
		expect( line( 'password_current' ) ).toBe(
			'Enter your current password'
		);
		expect( line( 'password_1' ) ).toBe( WORDS.short );
		document.getElementById( 'password_current' ).value = 'old';
		document.getElementById( 'password_1' ).value = 'longenough';
		document.getElementById( 'password_2' ).value = 'longenougH';
		expect( send( form ) ).toBe( true );
		expect( line( 'password_2' ) ).toBe( 'Those differ' );
	} );

	it( 'says one line above the button where the form has words of its own, with every wrong box pointing at it', () => {
		page( DETAILS, { details: 'Add a name and an address' } );
		document.getElementById( 'account_email' ).value = 'nope';
		const form = document.querySelector( '#root form' );
		expect( send( form ) ).toBe( true );
		const lines = document.querySelectorAll(
			'.sgs-account__reset-error--field'
		);
		expect( lines ).toHaveLength( 1 );
		expect( lines[ 0 ].textContent ).toBe( 'Add a name and an address' );
		expect( lines[ 0 ].nextElementSibling.className ).toBe(
			'sgs-account__card-actions'
		);
		[ 'account_first_name', 'account_email' ].forEach( ( id ) =>
			expect(
				document.getElementById( id ).getAttribute( 'aria-describedby' )
			).toBe( lines[ 0 ].id )
		);
		expect( send( form ) ).toBe( true );
		expect(
			document.querySelectorAll( '.sgs-account__reset-error--field' )
		).toHaveLength( 1 );
	} );

	it( 'opens a page the server sent back on the first wrong field, and leaves the focus alone where none is wrong', () => {
		const api = page( SIGN_IN );
		document.getElementById( 'root' ).className = 'sgs-account';
		api.focusFirstWrong();
		expect( document.activeElement ).toBe( document.body );
		document
			.getElementById( 'password' )
			.setAttribute( 'aria-invalid', 'true' );
		api.focusFirstWrong();
		expect( document.activeElement.id ).toBe( 'password' );
	} );

	it( "lists the new-password form's errors above the button where the block does, once, and closes the address fields with its one line", () => {
		const reset =
			'<form class="woocommerce-ResetPassword"><p><label for="password_1">New password</label><input type="password" id="password_1" required></p><p><label for="password_2">Again</label><input type="password" id="password_2" required></p><p id="row"><button type="submit">Save</button></p></form>';
		page( reset, { resetList: true } );
		const form = document.querySelector( '#root form' );
		send( form );
		expect( send( form ) ).toBe( true );
		expect(
			document.querySelectorAll( '.sgs-account__reset-errors' )
		).toHaveLength( 1 );
		expect(
			Array.from(
				document.querySelectorAll( '.sgs-account__reset-errors > p' ),
				( p ) => p.textContent
			)
		).toEqual( [
			'Passwords need at least 8 characters',
			'Enter your new password again',
		] );
		expect(
			document.getElementById( 'row' ).previousElementSibling.id
		).toBe( 'sgs-reset-errors' );
		expect(
			document
				.getElementById( 'password_1' )
				.getAttribute( 'aria-describedby' )
		).toBe( 'sgs-reset-errors' );
		page( reset );
		send( document.querySelector( '#root form' ) );
		expect(
			document.querySelector( '.sgs-account__reset-errors' )
		).toBeNull();
		page(
			'<form><div class="woocommerce-address-fields__field-wrapper"><input id="a" required></div><p><button type="submit" name="save_address">Save</button></p></form>',
			{ address: 'Fill in the lot' }
		);
		send( document.querySelector( '#root form' ) );
		expect(
			document.querySelector(
				'.woocommerce-address-fields__field-wrapper'
			).lastElementChild.textContent
		).toBe( 'Fill in the lot' );
	} );
} );
