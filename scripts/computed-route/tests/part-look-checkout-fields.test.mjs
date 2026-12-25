// The checkout's fields and payment box: the space under a part read alone (payment), the address form's column gap
// (data/part-locators.json `address-form`) and a delivery word the live block sets in capitals (`shipping-value-strong`).
// Tests marked MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-checkout-fields.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const WC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;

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

async function read( html, parts ) {
	await page.setContent( `<!doctype html><body style="margin:0;font:16px/1.5 sans-serif">${ html }</body>` );
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: Object.keys( parts ), props: READ_PROPS, pages: {} } );
}

const FIELDSET = ( n, inner = '<input autocomplete="cc-number">' ) => `<fieldset style="border:2px solid;margin:0;padding:12px"><legend style="font-size:20px">${ n }</legend>${ inner }</fieldset>`;
const STACK = ( rows ) => `<form style="display:flex;flex-direction:column;gap:22px;width:600px">${ rows }</form>`;

test( 'MUST FAIL: a payment box followed by a note reads the column\'s 22px, not the gap plus its own legend\'s rise', async () => {
	const r = await read( STACK( `${ FIELDSET( 'Delivery', '<input>' ) }${ FIELDSET( 'Payment' ) }<div style="border:2px dashed">Allergens</div>` ), { 'payment-method': WC.parts[ 'payment-method' ] } );
	assert.equal( r[ 'payment-method' ][ 0 ].styles[ 'stack:gap' ], '22px' );
} );

test( 'negative control: a payment box followed by a fieldset adds that fieldset\'s legend rise to the gap', async () => {
	const r = await read( STACK( `${ FIELDSET( 'Payment' ) }${ FIELDSET( 'Notes', '<input>' ) }` ), { 'payment-method': WC.parts[ 'payment-method' ] } );
	assert.ok( parseFloat( r[ 'payment-method' ][ 0 ].styles[ 'stack:gap' ] ) > 30, r[ 'payment-method' ][ 0 ].styles[ 'stack:gap' ] );
} );

const GRID = ( cols, gap, fields ) => `<div style="display:grid;grid-template-columns:${ cols };gap:${ gap }">${ fields }</div>`;
const AC = ( a ) => `<label>${ a }<input autocomplete="${ a }"></label>`;
const gapOf = async ( html ) => ( await read( html, { 'address-form': WC.parts[ 'address-form' ] } ) )[ 'address-form' ].map( ( i ) => i.styles[ 'column-gap' ] );

test( 'MUST FAIL: the address form is the box holding the town beside its line, not the postcode finder\'s', async () => {
	const html = `<fieldset>${ GRID( '1fr auto', '10px', `${ AC( 'postal-code' ) }<button type="button">Find</button>` ) }${ AC( 'address-line1' ) }${ GRID( '1fr 1fr', '14px', `${ AC( 'address-line2' ) }${ AC( 'address-level2' ) }` ) }</fieldset>`;
	assert.deepEqual( await gapOf( html ), [ '14px' ] );
} );

test( 'MUST FAIL: a draft with no autocomplete gives its grid of name, street and town inputs; a two-input contact box is not one', async () => {
	const contact = GRID( '1fr', '5px', '<input type="email"><input>' );
	const address = GRID( 'repeat(2,minmax(0,1fr))', '8px', '<input><input><input style="grid-column:1/-1"><input><input>' );
	assert.deepEqual( await gapOf( `<form>${ contact }${ address }</form>` ), [ '8px' ] );
	assert.deepEqual( await gapOf( `<form>${ contact }</form>` ), [] );
} );

test( 'MUST FAIL: a delivery word the draft sets in ordinary case writes text-transform none over the block\'s capitals', async () => {
	const summary = '<div id="s"><div style="display:flex"><span>Delivery</span><span>Free</span></div></div>';
	await page.setContent( `<!doctype html><body>${ summary }</body>` );
	const parts = { 'shipping-value-strong': { ...WC.parts[ 'shipping-value-strong' ], from: 'page' } };
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: Object.keys( parts ), props: READ_PROPS, pages: {} } );
	const row = { attr_name: 'sgsShippingValueStrongTextTransform', attr_type: 'string', css_property: 'text-transform', css_element: 'shipping-value-strong', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null };
	const reads = { 'shipping-value-strong': Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, r[ 'shipping-value-strong' ] ] ) ) };
	const out = buildLook( { block: 'woocommerce/checkout', rows: [ row ], names: [ row.attr_name ], locators: { anchors: {}, parts }, reads, instances: reads } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsShippingValueStrongTextTransform', 'none' ] ] );
} );
