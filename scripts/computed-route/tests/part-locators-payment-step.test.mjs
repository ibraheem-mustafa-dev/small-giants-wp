// R158 (EC-214), on R142's pass: the checkout steps Eye Care's draft draws as <section>s are found like the fieldsets Mama's draws, by the
// wc locators payment-method (a card step: cc-number autocomplete, or numeric-mode card fields and a pay button), shipping-fields and
// step-spaced. Fixtures: the Payment step's markup (tests/fixtures/fix-R158/ec-payment-step.html) and the Delivery step's
// (tests/fixtures/fix-R142/ec-delivery-step.html). Clone side (the gap above Place order written) unverified.
// Run: node tools/run-tests.mjs tests/part-locators-payment-step.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const PAY = fs.readFileSync( new URL( './fixtures/fix-R158/ec-payment-step.html', import.meta.url ), 'utf8' );
const DELIVERY = fs.readFileSync( new URL( './fixtures/fix-R142/ec-delivery-step.html', import.meta.url ), 'utf8' );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const read = ( html, names ) => page.setContent( html ).then( () => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names, props: READ_PROPS, pages: {} } ) );
const tags = ( r, name ) => ( r[ name ] || [] ).map( ( i ) => [ i.tag, i.styles[ 'margin-bottom' ] ] );

test( 'payment-method finds the section holding numeric-mode card fields and a pay button, with the step\'s own 40px margin', async () => {
	assert.deepEqual( tags( await read( PAY, [ 'payment-method' ] ), 'payment-method' ), [ [ 'section', '40px' ] ] );
} );

test( 'payment-method still finds a fieldset or a section holding a cc-number field, with or without a button', async () => {
	const field = '<input autocomplete="cc-number" placeholder="Card number">';
	const fieldset = `<main><fieldset style="margin-bottom:24px"><legend>Payment</legend>${ field }</fieldset></main>`;
	assert.deepEqual( tags( await read( fieldset, [ 'payment-method' ] ), 'payment-method' ), [ [ 'fieldset', '24px' ] ] );
	assert.deepEqual( tags( await read( fieldset.replace( /fieldset/g, 'section' ), [ 'payment-method' ] ), 'payment-method' ), [ [ 'section', '24px' ] ] );
} );

test( 'control: the delivery step, a section with numeric fields and no button, and a section with a button and text fields are no payment step', async () => {
	assert.deepEqual( tags( await read( DELIVERY, [ 'payment-method' ] ), 'payment-method' ), [] );
	assert.deepEqual( tags( await read( '<main><section><h2>Pay</h2><input inputmode="numeric" placeholder="CVC"></section></main>', [ 'payment-method' ] ), 'payment-method' ), [] );
	assert.deepEqual( tags( await read( '<main><section><h2>Contact</h2><input placeholder="Email"><button>Next</button></section></main>', [ 'payment-method' ] ), 'payment-method' ), [] );
} );

test( 'shipping-fields finds a fieldset or a section holding an address-line1 field', async () => {
	const body = '<h2>Address</h2><input autocomplete="address-line1" placeholder="Address">';
	assert.deepEqual( tags( await read( `<main><section style="margin-bottom:32px">${ body }</section></main>`, [ 'shipping-fields' ] ), 'shipping-fields' ), [ [ 'section', '32px' ] ] );
	assert.deepEqual( tags( await read( `<main><fieldset style="margin-bottom:32px"><legend>Address</legend>${ body }</fieldset></main>`, [ 'shipping-fields' ] ), 'shipping-fields' ), [ [ 'fieldset', '32px' ] ] );
	assert.deepEqual( tags( await read( '<main><section><h2>Contact</h2><input autocomplete="email"></section></main>', [ 'shipping-fields' ] ), 'shipping-fields' ), [] );
} );

test( 'step-spaced finds each checkout step drawn as a section (a heading first, a field inside) but not the delivery step that holds the radio cards', async () => {
	const steps = '<main><section style="margin-bottom:40px"><h2>Contact</h2><input placeholder="Email"></section>' + PAY.replace( /^[\s\S]*?<main[^>]*>|<\/main>[\s\S]*$/g, '' ) + '</main>';
	assert.deepEqual( tags( await read( steps, [ 'step-spaced' ] ), 'step-spaced' ), [ [ 'section', '40px' ], [ 'section', '40px' ] ] );
	assert.deepEqual( tags( await read( DELIVERY, [ 'step-spaced' ] ), 'step-spaced' ), [], 'the delivery step is the delivery-step part\'s' );
	assert.deepEqual( tags( await read( '<main><fieldset style="margin-bottom:24px"><legend>Contact</legend><input></fieldset></main>', [ 'step-spaced' ] ), 'step-spaced' ), [ [ 'fieldset', '24px' ] ], 'a fieldset step is found as before' );
	assert.deepEqual( tags( await read( '<main><section><h2>About us</h2><p>No fields here.</p></section></main>', [ 'step-spaced' ] ), 'step-spaced' ), [], 'a section with no field is no step' );
} );
