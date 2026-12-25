/**
 * The form's drawn errors: a tick-several group and a radio group show their message on a failed submit, and every
 * error clears as soon as its field is corrected.
 */

import { validateField } from '../../src/blocks/form/custom-messages';

const wrap = ( id, controls, group = false ) =>
	`<div class="sgs-form-field"><fieldset class="sgs-form-field__group"${
		group ? ' data-sgs-group-required' : ''
	}>${ controls }</fieldset><span id="${ id }-error" class="sgs-form-field__error" role="alert"></span></div>`;

const box = ( id, i, type, extra = '' ) =>
	`<input type="${ type }" id="${ id }-${ i }" name="${ id }" value="v${ i }" data-sgs-msg-required="Choose one" ${ extra }>`;

const HTML = `<form>
	${ wrap( 'topic', [ 0, 1, 2 ].map( ( i ) => box( 'topic', i, 'checkbox' ) ).join( '' ), true ) }
	${ wrap( 'pref', [ 0, 1 ].map( ( i ) => box( 'pref', i, 'radio', 'required' ) ).join( '' ) ) }
	<div class="sgs-form-field"><input id="email" type="email" required data-sgs-msg-required="Add your email" data-sgs-msg-invalid="Check your email"><span id="email-error" class="sgs-form-field__error"></span></div>
	<div class="sgs-form-field"><select id="team" required data-sgs-msg-required="Pick a team"><option value="">Choose</option><option value="a">A</option></select><span id="team-error" class="sgs-form-field__error"></span></div>
	<div class="sgs-form-field"><input id="addr-line1" required data-sgs-msg-required="Add the line"><input id="addr-postcode" required data-sgs-msg-required="Add the postcode"><span id="addr-error" class="sgs-form-field__error"></span></div>
</form>`;

const $ = ( sel ) => document.querySelector( sel );
const line = ( id ) => $( `#${ id }-error` ).textContent;
const submit = ( mark = true ) =>
	document
		.querySelectorAll( 'input, select' )
		.forEach( ( field ) => validateField( field, mark ) );
const fire = ( el, type ) =>
	el.dispatchEvent( new Event( type, { bubbles: true } ) );
const invalid = () =>
	Array.from( document.querySelectorAll( '[aria-invalid]' ), ( el ) => el.id );
const type = ( id, value ) => {
	$( `#${ id }` ).value = value;
	fire( $( `#${ id }` ), 'input' );
};

beforeEach( () => {
	document.body.innerHTML = HTML;
} );

test( 'a tick-several group keeps its message after the later boxes validate', () => {
	submit();
	expect( line( 'topic' ) ).toBe( 'Choose one' );
	expect( invalid() ).toContain( 'topic-0' );
	expect( invalid() ).not.toContain( 'topic-1' );
} );

test( 'ticking any box of the group clears its error', () => {
	submit();
	$( '#topic-2' ).click();
	expect( line( 'topic' ) ).toBe( '' );
	expect( invalid().filter( ( id ) => id.startsWith( 'topic' ) ) ).toEqual( [] );
} );

test( 'a radio group shows its message and choosing one clears every radio of the name', () => {
	submit();
	expect( line( 'pref' ) ).toBe( 'Choose one' );
	$( '#pref-1' ).click();
	expect( line( 'pref' ) ).toBe( '' );
	expect( invalid().filter( ( id ) => id.startsWith( 'pref' ) ) ).toEqual( [] );
} );

test( 'typing corrects a text field, and the message follows the reason while it is still wrong', () => {
	submit();
	expect( line( 'email' ) ).toBe( 'Add your email' );
	type( 'email', 'a' );
	expect( line( 'email' ) ).toBe( 'Check your email' );
	const node = $( '#email-error' ).firstChild;
	type( 'email', 'ab' );
	expect( $( '#email-error' ).firstChild ).toBe( node );
	type( 'email', 'ab@example.com' );
	expect( line( 'email' ) ).toBe( '' );
	expect( invalid() ).not.toContain( 'email' );
} );

test( 'a select clears on change', () => {
	submit();
	$( '#team' ).value = 'a';
	fire( $( '#team' ), 'change' );
	expect( line( 'team' ) ).toBe( '' );
	expect( invalid() ).not.toContain( 'team' );
} );

test( 'a line shared by two inputs stays while either is wrong', () => {
	submit();
	type( 'addr-line1', '1 High Street' );
	expect( line( 'addr' ) ).toBe( 'Add the postcode' );
	type( 'addr-postcode', 'AB1 2CD' );
	expect( line( 'addr' ) ).toBe( '' );
} );

test( 'typing marks nothing before a submit, or on a form that shows the browser popup alone', () => {
	type( 'email', 'a' );
	expect( invalid() ).toEqual( [] );
	submit( false );
	type( 'email', 'ab@example.com' );
	expect( invalid() ).toEqual( [] );
	expect( line( 'email' ) ).toBe( '' );
	expect( $( '#email' ).validity.customError ).toBe( false );
} );
