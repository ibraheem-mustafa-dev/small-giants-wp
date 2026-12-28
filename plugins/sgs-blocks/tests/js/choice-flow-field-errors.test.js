/**
 * The choice flow's email and upload boxes say what is wrong under the box (src/shared/field-errors.js), not only in the
 * browser's popup, and drop the message once the box is put right.
 */
import { validateTerminalFields } from '../../src/blocks/choice-flow/flow-fields';

const step = ( fields ) => {
	document.body.innerHTML = `<div class="sgs-form-step">${ fields }<div class="sgs-choice-flow-result"></div></div>`;
	document.querySelectorAll( 'input' ).forEach( ( input ) => {
		input.reportValidity = jest.fn();
	} );
	return document.querySelector( '.sgs-choice-flow-result' );
};
const field = ( id, control ) =>
	`<div class="sgs-form-field">${ control }<span id="${ id }-error" class="sgs-form-field__error"></span></div>`;
const line = ( id ) => document.getElementById( `${ id }-error` ).textContent;

test( 'an upload box with no photo says so under the box, and the message goes once a photo is chosen', () => {
	const result = step( field( 'rx', '<input type="file" id="rx" required /><input type="hidden" data-file-id="" />' ) );
	const input = document.getElementById( 'rx' );
	expect( validateTerminalFields( result ) ).toBe( false );
	expect( line( 'rx' ) ).toBe( 'Please add a photo.' );
	expect( input.getAttribute( 'aria-invalid' ) ).toBe( 'true' );
	expect( input.reportValidity ).toHaveBeenCalled();
	Object.defineProperty( input, 'files', { value: [ { name: 'a.jpg' } ] } );
	Object.defineProperty( input, 'validity', { value: { valid: true } } );
	input.checkValidity = () => true;
	input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	expect( line( 'rx' ) ).toBe( '' );
	expect( input.hasAttribute( 'aria-invalid' ) ).toBe( false );
} );

test( 'an empty required box writes its own message under it; a filled one and an optional one write nothing', () => {
	const result = step( field( 'mail', '<input type="email" id="mail" required data-sgs-msg-required="Where do we send it?" />' ) );
	expect( validateTerminalFields( result ) ).toBe( false );
	expect( line( 'mail' ) ).toBe( 'Where do we send it?' );
	const fine = step( field( 'ok', '<input type="email" id="ok" required value="a@example.com" />' ) + field( 'note', '<input type="text" id="note" />' ) );
	expect( validateTerminalFields( fine ) ).toBe( true );
	expect( line( 'ok' ) + line( 'note' ) ).toBe( '' );
} );

test( 'a box in a data-sgs-field wrapper is checked again as it is corrected', () => {
	step( '<div data-sgs-field><input type="email" id="lead" required aria-invalid="true" /><span id="lead-error">old</span></div>' );
	const input = document.getElementById( 'lead' );
	input.value = 'a@example.com';
	input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	expect( line( 'lead' ) ).toBe( '' );
	expect( input.hasAttribute( 'aria-invalid' ) ).toBe( false );
} );
