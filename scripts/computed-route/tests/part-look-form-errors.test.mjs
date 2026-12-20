// What a draft's own forms say when they are sent empty, and the account settings it becomes (lib/part-look-form-errors.mjs): a planted page of forms in one
// browser, then planted finds. No site.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { formErrorModes, readFormErrors, requiredTemplate } from '../lib/part-look-form-errors.mjs';

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await browser.newPage();
} );
after( () => browser?.close() );

const FORM = ( { attrs = 'novalidate', then = '' } = {} ) => `<form ${ attrs }><h2>Join</h2><label>First name<input autocomplete="given-name" value="Ann"></label><div class="e"></div><label>Email<input type="email" autocomplete="email"></label><div class="e" data-dc-tpl="7"></div><label><input type="checkbox">News</label><button>Go</button></form>
<script>document.currentScript.previousElementSibling.addEventListener( 'submit', ( e ) => { e.preventDefault(); const f = e.target; const said = [ 'Enter your first name', 'An address please' ]; f.querySelectorAll( 'input:not([type=checkbox])' ).forEach( ( i, n ) => { f.querySelectorAll( '.e' )[ n ].textContent = i.value ? '' : said[ n ]; } ); ${ then } } );</script>`;
const readOf = async ( html ) => {
	await page.setContent( `<body><header><form><input type="search"></form></header><main>${ html }</main></body>` );
	const drawn = [];
	const forms = await readFormErrors( { page, drawn: ( l ) => drawn.push( l.words ), settle: async () => {} } );
	return { forms, drawn };
};

test( 'MUST FAIL: a form sent empty says each error under its own field, and the header\'s search is no form of the page', async () => {
	const { forms, drawn } = await readOf( FORM() );
	assert.equal( forms.length, 1 );
	assert.deepEqual( forms[ 0 ].fields.map( ( f ) => [ f.token, f.label ] ), [ [ 'given-name', 'First name' ], [ 'email', 'Email' ] ] );
	assert.deepEqual( forms[ 0 ].lines.map( ( l ) => [ l.words, l.field, l.below ] ), [ [ 'Enter your first name', 0, 1 ], [ 'An address please', 1, 0 ] ] );
	assert.deepEqual( forms[ 0 ].lines[ 1 ].stamp, { tpl: '7', host: null } );
	assert.deepEqual( drawn, [ 'Enter your first name' ] );
} );

test( 'negative controls: a form that goes to another screen and one the browser itself stops say nothing', async () => {
	assert.deepEqual( ( await readOf( FORM( { then: 'f.remove();' } ) ) ).forms, [] );
	const next = `document.querySelector( 'main' ).innerHTML = '<form><p>Check your inbox</p><input></form>';`;
	assert.deepEqual( ( await readOf( FORM( { then: next } ) + FORM() ) ).forms, [], 'the next screen\'s own form is not the one sent' );
	const native = FORM( { attrs: '' } ).replace( 'autocomplete="given-name"', 'autocomplete="given-name" required' );
	assert.deepEqual( ( await readOf( native ) ).forms, [] );
} );

const field = ( token, label, type = 'text' ) => ( { token, type, label } );
const line = ( words, at, below = 0 ) => ( { words, field: at, below } );
const run = ( forms ) => {
	const set = {};
	const gaps = [];
	formErrorModes( { forms, write: ( k, v ) => { set[ k ] = v; }, gap: ( setting, what, evidence ) => gaps.push( [ setting, evidence ] ) } );
	return { set, gaps };
};
const JOIN = { fields: [ field( 'given-name', 'First name' ), field( 'email', 'Email', 'email' ), field( 'new-password', 'Choose a password', 'password' ) ], lines: [ line( 'Enter your first name', 0, 2 ), line( 'An address please', 1, 1 ), line( 'Passwords need 8 characters', 2 ) ] };

test( 'MUST FAIL: the words under each box go to their own setting', () => {
	assert.deepEqual( run( [ JOIN ] ), { set: { fieldErrorsInline: true, 'strings.errorRequired': 'Enter your {field}', 'strings.errorEmail': 'An address please', 'strings.errorPasswordShort': 'Passwords need 8 characters' }, gaps: [] } );
} );

test( 'a line under two boxes side by side is about the one it names', () => {
	const form = { fields: [ field( 'given-name', 'First name' ), field( 'family-name', 'Last name' ), field( 'email', 'Email', 'email' ) ], lines: [ line( 'Enter your first name', 1, 1 ), line( 'An address please', 2 ) ] };
	assert.deepEqual( run( [ form ] ), { set: { fieldErrorsInline: true, 'strings.errorRequired': 'Enter your {field}', 'strings.errorEmail': 'An address please' }, gaps: [] } );
} );

test( 'one line under a whole form is that form\'s own words; under a password form it is about the box it names', () => {
	const details = { fields: [ field( 'given-name', 'First name' ), field( 'email', 'Email', 'email' ) ], lines: [ line( 'Add a name and an address', 1 ) ] };
	const address = { fields: [ field( 'address-line1', 'Line 1' ), field( 'postal-code', 'Postcode' ) ], lines: [ line( 'Fill in the lot', 1 ) ] };
	const change = { fields: [ field( 'current-password', 'Current password', 'password' ), field( 'new-password', 'New password', 'password' ) ], lines: [ line( 'Enter your current password', 1 ) ] };
	assert.deepEqual( run( [ details, address, change ] ), { set: { fieldErrorsInline: true, 'strings.errorDetails': 'Add a name and an address', 'strings.errorAddress': 'Fill in the lot', 'strings.errorRequired': 'Enter your {field}' }, gaps: [] } );
} );

test( 'negative controls: no finds write nothing; a second wording and words that name no box are gaps', () => {
	assert.deepEqual( run( [] ), { set: {}, gaps: [] } );
	const two = run( [ JOIN, { fields: [ field( 'email', 'Email', 'email' ) ], lines: [ line( 'Where to?', 0 ) ] } ] );
	assert.equal( two.set[ 'strings.errorEmail' ], 'An address please' );
	assert.deepEqual( two.gaps, [ [ 'strings.errorEmail', 'Where to?' ] ] );
	assert.deepEqual( run( [ { fields: [ field( null, 'Town' ) ], lines: [ line( 'Oops', 0 ) ] } ] ).gaps, [ [ 'strings.errorRequired', 'Oops' ] ] );
	assert.equal( requiredTemplate( 'Enter your first name', 'First name' ), 'Enter your {field}' );
	assert.equal( requiredTemplate( 'Oops', '' ), null );
} );
