/**
 * The form's sent view (successDisplay `replace`): the typed-value holders are filled, the form's parts give way to
 * the view, and the reset button brings back an empty form on its first step.
 */

const path = require( 'path' );

let mockStoreDef = null;
let mockCtx = null;
let mockRef = null;

jest.mock(
	'@wordpress/interactivity',
	() => ( {
		store: ( name, def ) => {
			mockStoreDef = def;
			return def;
		},
		getContext: () => mockCtx,
		getElement: () => ( { ref: mockRef } ),
		withSyncEvent: ( fn ) => fn,
	} ),
	{ virtual: true }
);

jest.mock(
	'@sgs/motion-state',
	() =>
		jest.requireActual(
			require( 'path' ).resolve( __dirname, '../../src/shared/effects/motion-state.js' )
		),
	{ virtual: true }
);

const SRC = ( file ) => path.resolve( __dirname, '../../src/blocks/form', file );

const holder = ( name, fallback, lower = false ) =>
	`<span class="sgs-form__sent-value" data-sgs-field="${ name }"${ lower ? ' data-sgs-case="lower"' : '' } data-sgs-fallback="${ fallback }">${ fallback }</span>`;

function html( { sentView = true } = {} ) {
	const words = `Thanks, <b>${ holder( 'name', 'there' ) }</b>. Your ${ holder( 'topic', 'general', true ) } enquiry, by ${ holder( 'pref', 'email', true ) }.`;
	const message = `<div class="sgs-form__message sgs-form__message--success">${ words }</div>`;
	return `<div class="wp-block-sgs-form" data-wp-interactive="sgs/form" data-form-id="f1">
		<form class="sgs-form__inner">
			<div class="sgs-form-step">
				<div class="sgs-form-field"><input type="text" name="name" class="sgs-form-field__input"></div>
				<fieldset class="sgs-form-field">
					<label class="sgs-form-tile"><input type="checkbox" name="topic[]" value="t1"><span class="sgs-form-tile__label">Trade Account</span></label>
					<label class="sgs-form-tile"><input type="checkbox" name="topic[]" value="t2"><span class="sgs-form-tile__label">Delivery</span></label>
				</fieldset>
				<div class="sgs-form-field"><select name="pref"><option value="">Choose</option><option value="p">Phone</option></select></div>
			</div>
		</form>
		${ sentView ? `<div class="sgs-form__sent" tabindex="-1" hidden>${ message }<button type="button">Again</button></div>` : message }
	</div>`;
}

const root = () => document.querySelector( '.wp-block-sgs-form' );
const formEl = () => document.querySelector( 'form' );
const words = () => document.querySelector( '.sgs-form__message--success' ).textContent;

describe( 'showSentView', () => {
	test( 'writes what was entered into the message, hides the form and moves focus to the view', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html();
		formEl().querySelector( '[name="name"]' ).value = '  Sam <i> ';
		formEl().querySelectorAll( '[name="topic[]"]' ).forEach( ( box ) => ( box.checked = true ) );
		formEl().querySelector( 'select' ).value = 'p';

		showSentView( root(), formEl() );

		expect( words() ).toBe( 'Thanks, Sam <i>. Your trade account and delivery enquiry, by phone.' );
		expect( document.querySelector( '.sgs-form__message--success i' ) ).toBeNull();
		expect( root().classList.contains( 'sgs-form--sent' ) ).toBe( true );
		const view = document.querySelector( '.sgs-form__sent' );
		expect( view.hidden ).toBe( false );
		expect( view.ownerDocument.activeElement ).toBe( view );
	} );

	test( 'three ticked answers read as a sentence in the page’s language, and the review list keeps commas', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		const { fieldValueText } = require( SRC( 'review-cards.js' ) );
		document.body.innerHTML = html().replace(
			'</fieldset>',
			'<label class="sgs-form-tile"><input type="checkbox" name="topic[]" value="t3"><span class="sgs-form-tile__label">Returns</span></label></fieldset>'
		);
		const boxes = formEl().querySelectorAll( '[name="topic[]"]' );
		boxes.forEach( ( box ) => ( box.checked = true ) );
		showSentView( root(), formEl() );
		expect( words() ).toContain( 'Your trade account, delivery and returns enquiry' );
		expect( fieldValueText( boxes[ 0 ].closest( 'fieldset' ) ) ).toBe( 'Trade Account, Delivery, Returns' );

		document.documentElement.lang = 'en-US';
		showSentView( root(), formEl() );
		expect( words() ).toContain( 'Your trade account, delivery and returns enquiry' );

		document.documentElement.lang = 'fr-FR';
		showSentView( root(), formEl() );
		expect( words() ).toContain( 'Your trade account, delivery et returns enquiry' );
		document.documentElement.lang = '';
	} );

	test( 'one ticked answer is quoted alone', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html();
		formEl().querySelector( '[value="t2"]' ).checked = true;
		showSentView( root(), formEl() );
		expect( words() ).toContain( 'Your delivery enquiry' );
	} );

	test( 'a field left empty shows the token’s fallback, as written', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html();
		showSentView( root(), formEl() );
		expect( words() ).toBe( 'Thanks, there. Your general enquiry, by email.' );
	} );

	test( 'a form with no sent view fills its message and keeps the form', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html( { sentView: false } );
		formEl().querySelector( '[name="name"]' ).value = 'Sam';
		showSentView( root(), formEl() );
		expect( words() ).toContain( 'Thanks, Sam.' );
		expect( root().classList.contains( 'sgs-form--sent' ) ).toBe( false );
	} );
} );

describe( 'a sent view that quotes the message’s reference', () => {
	test( 'prints the prefix and the stored message’s id, and nothing when no message was kept', () => {
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html().replace(
			'<div class="sgs-form__message sgs-form__message--success">',
			'<div class="sgs-form__message sgs-form__message--success"><span class="sgs-form__sent-reference" data-sgs-prefix="ABC-"></span> '
		);
		const reference = () => document.querySelector( '.sgs-form__sent-reference' ).textContent;
		showSentView( root(), formEl(), 4812 );
		expect( reference() ).toBe( 'ABC-4812' );
		showSentView( root(), formEl(), 0 );
		expect( reference() ).toBe( '' );
	} );
} );

describe( 'resetForm', () => {
	test( 'brings back an empty form on its first step and puts focus in it', () => {
		require( SRC( 'view.js' ) );
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		document.body.innerHTML = html();
		formEl().querySelector( '[name="name"]' ).value = 'Sam';
		formEl().querySelector( '[name="topic[]"]' ).checked = true;
		showSentView( root(), formEl() );
		mockCtx = { submitted: true, currentStep: 0, totalSteps: 1, errorMessage: 'old' };
		mockRef = document.querySelector( 'button' );

		mockStoreDef.actions.resetForm();

		expect( mockCtx.submitted ).toBe( false );
		expect( mockCtx.errorMessage ).toBe( '' );
		expect( root().classList.contains( 'sgs-form--sent' ) ).toBe( false );
		expect( formEl().querySelector( '[name="name"]' ).value ).toBe( '' );
		expect( formEl().querySelector( '[name="topic[]"]' ).checked ).toBe( false );
		expect( document.activeElement ).toBe( formEl().querySelector( '[name="name"]' ) );
	} );
} );

describe( 'hide what sits beside the form', () => {
	test( 'hides the other column once sent, only when asked, and reset brings it back', () => {
		require( SRC( 'view.js' ) );
		const { showSentView } = require( SRC( 'sent-view.js' ) );
		const grid = ( on ) => {
			document.body.innerHTML = `<main><div style="display:grid">${ html() }<aside>Help</aside></div></main>`;
			on && ( root().dataset.sgsHidesBeside = 'true' );
		};
		const aside = () => document.querySelector( 'aside' );
		grid( false );
		showSentView( root(), formEl() );
		expect( aside().classList.contains( 'sgs-form-beside-hidden' ) ).toBe( false );
		grid( true );
		showSentView( root(), formEl() );
		expect( aside().classList.contains( 'sgs-form-beside-hidden' ) ).toBe( true );
		expect( root().classList.contains( 'sgs-form-alone' ) ).toBe( true );
		mockCtx = { submitted: true, currentStep: 0, totalSteps: 1, errorMessage: '' };
		mockRef = document.querySelector( 'button' );
		mockStoreDef.actions.resetForm();
		expect( aside().classList.contains( 'sgs-form-beside-hidden' ) ).toBe( false );
		expect( root().classList.contains( 'sgs-form-alone' ) ).toBe( false );
	} );
} );
