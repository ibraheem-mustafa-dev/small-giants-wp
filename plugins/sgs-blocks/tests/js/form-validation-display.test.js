/**
 * With validationDisplay 'inline' a failed submit or Continue does NOT open the browser's own popup
 * (reportValidity) and moves focus to the first wrong field instead, because without the popup nothing else does.
 * The default mode keeps today's behaviour (negative control).
 *
 * The mode is handed to view.js through every channel the builder might use at once (context, data attribute and
 * modifier class on the form root and the form), so the test pins the outcome, not the channel.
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

function formMarkup( inline ) {
	const mark = inline
		? ' data-sgs-validation-display="inline" data-validation-display="inline"'
		: '';
	const cls = inline ? ' sgs-form--validation-inline sgs-form--inline' : '';
	document.body.innerHTML = `
		<div class="wp-block-sgs-form${ cls }" data-wp-interactive="sgs/form"${ mark }>
			<form class="sgs-form__inner${ cls }"${ mark }>
				<div class="sgs-form-step">
					<input id="opt" name="phone" type="text">
					<input id="name" name="name" type="text" required><span id="name-error"></span>
					<input id="email" name="email" type="email" required><span id="email-error"></span>
				</div>
			</form>
		</div>`;
	return document.querySelector( '[data-wp-interactive="sgs/form"]' );
}

function load() {
	jest.resetModules();
	require( path.resolve( __dirname, '../../src/blocks/form/view.js' ) );
	return mockStoreDef;
}

describe( 'form validationDisplay', () => {
	it( 'inline: no browser popup on a failed submit, focus lands on the first wrong field', () => {
		const root = formMarkup( true );
		const def = load();
		const form = root.querySelector( 'form' );
		mockRef = form;
		mockCtx = { currentStep: 0, totalSteps: 1, validationDisplay: 'inline' };
		const popup = jest.spyOn( form, 'reportValidity' );
		const fieldPopup = jest.spyOn( HTMLInputElement.prototype, 'reportValidity' );

		def.actions.submitForm( { preventDefault: jest.fn() } ).next();

		expect( popup.mock.calls.length + fieldPopup.mock.calls.length ).toBe( 0 );
		expect( document.activeElement && document.activeElement.id ).toBe( 'name' );
		expect( document.getElementById( 'name' ).getAttribute( 'aria-invalid' ) ).toBe( 'true' );
	} );

	it( 'default: today\'s behaviour, the browser popup is requested on a failed submit', () => {
		const root = formMarkup( false );
		const def = load();
		const form = root.querySelector( 'form' );
		mockRef = form;
		mockCtx = { currentStep: 0, totalSteps: 1 };
		const popup = jest.spyOn( form, 'reportValidity' );

		def.actions.submitForm( { preventDefault: jest.fn() } ).next();

		expect( popup ).toHaveBeenCalled();
	} );
} );

describe( 'form validationDisplay on Continue', () => {
	function twoSteps( inline ) {
		const cls = inline ? ' sgs-form--validation-inline' : '';
		document.body.innerHTML = `
			<div class="wp-block-sgs-form${ cls }" data-wp-interactive="sgs/form">
				<form class="sgs-form__inner">
					<div class="sgs-form-step">
						<input id="a" name="a" type="text" required><span id="a-error"></span>
						<input id="b" name="b" type="text" required><span id="b-error"></span>
					</div>
					<div class="sgs-form-step"><input id="c" name="c" type="text"></div>
				</form>
			</div>`;
		const el = document.querySelector( '[data-wp-interactive="sgs/form"]' );
		el.scrollIntoView = jest.fn();
		return el;
	}

	it( 'inline: Continue with two wrong fields asks for no popup, focuses the first, marks both and stays on the step', () => {
		const root = twoSteps( true );
		const def = load();
		mockRef = root.querySelector( 'form' );
		mockCtx = { currentStep: 0, totalSteps: 2 };
		const popup = jest.spyOn( HTMLInputElement.prototype, 'reportValidity' );
		def.actions.nextStep();
		expect( popup ).not.toHaveBeenCalled();
		expect( document.activeElement.id ).toBe( 'a' );
		expect( document.getElementById( 'a' ).getAttribute( 'aria-invalid' ) ).toBe( 'true' );
		expect( document.getElementById( 'b' ).getAttribute( 'aria-invalid' ) ).toBe( 'true' );
		expect( mockCtx.currentStep ).toBe( 0 );
		popup.mockRestore();
	} );

	it( 'inline: a field that is right is not focused and a form with no wrong field moves on', () => {
		const root = twoSteps( true );
		const def = load();
		mockRef = root.querySelector( 'form' );
		mockCtx = { currentStep: 0, totalSteps: 2 };
		document.getElementById( 'a' ).value = 'x';
		def.actions.nextStep();
		expect( document.activeElement.id ).toBe( 'b' );
		document.getElementById( 'b' ).value = 'y';
		def.actions.nextStep();
		expect( mockCtx.currentStep ).toBe( 1 );
	} );

	it( 'default: Continue asks the browser for its popup on each wrong field and does not move focus itself', () => {
		const root = twoSteps( false );
		const def = load();
		mockRef = root.querySelector( 'form' );
		mockCtx = { currentStep: 0, totalSteps: 2 };
		const popup = jest.spyOn( HTMLInputElement.prototype, 'reportValidity' );
		def.actions.nextStep();
		expect( popup ).toHaveBeenCalledTimes( 2 );
		expect( document.activeElement.id ).not.toBe( 'a' );
		popup.mockRestore();
	} );
} );

describe( 'form validationDisplay browser: the browser\'s popup alone', () => {
	function browserForm() {
		document.body.innerHTML = `
			<div class="wp-block-sgs-form sgs-form--validation-inline sgs-form--validation-browser" data-wp-interactive="sgs/form">
				<form class="sgs-form__inner">
					<div class="sgs-form-step">
						<input id="a" name="a" type="text" required><span id="a-error"></span>
						<input id="b" name="b" type="text" required><span id="b-error"></span>
					</div>
					<div class="sgs-form-step"><input id="c" name="c" type="text"></div>
				</form>
			</div>`;
		const el = document.querySelector( '[data-wp-interactive="sgs/form"]' );
		el.scrollIntoView = jest.fn();
		return el;
	}

	it( 'MUST FAIL: a failed Continue asks for one popup, marks no field and prints no error line', () => {
		const root = browserForm();
		const def = load();
		mockRef = root.querySelector( 'form' );
		mockCtx = { currentStep: 0, totalSteps: 2 };
		const popup = jest.spyOn( HTMLInputElement.prototype, 'reportValidity' );
		def.actions.nextStep();
		expect( popup ).toHaveBeenCalledTimes( 1 );
		expect( document.getElementById( 'a' ).hasAttribute( 'aria-invalid' ) ).toBe( false );
		expect( document.getElementById( 'b' ).hasAttribute( 'aria-invalid' ) ).toBe( false );
		expect( document.getElementById( 'a-error' ).textContent ).toBe( '' );
		expect( document.getElementById( 'b-error' ).textContent ).toBe( '' );
		expect( mockCtx.currentStep ).toBe( 0 );
		popup.mockRestore();
	} );

	it( 'MUST FAIL: a failed submit asks the browser for its popup, marks no field and prints no error line', () => {
		document.body.innerHTML = `
			<div class="wp-block-sgs-form sgs-form--validation-inline sgs-form--validation-browser" data-wp-interactive="sgs/form">
				<form class="sgs-form__inner"><input id="name" name="name" type="text" required><span id="name-error"></span></form>
			</div>`;
		const def = load();
		const form = document.querySelector( 'form' );
		mockRef = form;
		mockCtx = { currentStep: 0, totalSteps: 1 };
		const popup = jest.spyOn( form, 'reportValidity' );
		def.actions.submitForm( { preventDefault: jest.fn() } ).next();
		expect( popup ).toHaveBeenCalled();
		expect( document.getElementById( 'name' ).hasAttribute( 'aria-invalid' ) ).toBe( false );
		expect( document.getElementById( 'name-error' ).textContent ).toBe( '' );
	} );
} );

describe( 'field-sheet/style.css: the default-mode cascade is unchanged', () => {
	const css = require( 'fs' ).readFileSync( path.join( __dirname, '../../src/blocks/form/field-sheet/style.css' ), 'utf8' );

	it( 'every exclusion of an inline-validation form is wrapped in :where(), so it adds no specificity to the rule it ends', () => {
		const exclusions = css.match( /:not\([^)]*validation-inline[^)]*\)+/g ) || [];
		expect( exclusions.length ).toBeGreaterThan( 0 );
		for ( const e of exclusions ) {
			expect( e ).toBe( ':not(:where(.sgs-form--validation-inline *))' );
		}
	} );
} );
