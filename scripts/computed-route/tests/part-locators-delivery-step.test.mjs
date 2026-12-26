// the delivery step is found on the element holding the radio cards, not on the card list. Eye Care's Delivery step is a <section>
// (sgs-checkout-delivery) that holds the address fields too, so both `delivery-step` and `shipping-option` (two names for
// WooCommerce's one delivery step) find the section. `delivery-step` reads as its space below the 12px drawn between the cards and
// the address (WooCommerce puts the address in a step of its own); `shipping-option` reads the section's own 40px.
// Fixture: that step's markup (tests/fixtures/fix-R142/ec-delivery-step.html). Clone side (the margin written) unverified.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const HTML = fs.readFileSync( new URL( './fixtures/fix-R142/ec-delivery-step.html', import.meta.url ), 'utf8' );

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

test( 'the delivery-step locator finds the section holding the radio cards, whose space below is the one drawn under the cards', async () => {
	await page.setContent( HTML );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'delivery-step', 'shipping-option' ], props: READ_PROPS, pages: {} } );
	assert.deepEqual( ( r[ 'shipping-option' ] || [] ).map( ( i ) => i.styles[ 'margin-bottom' ] ), [ '40px' ], 'shipping-option, the same WooCommerce step, finds the section too and reads its own margin' );
	const step = ( r[ 'delivery-step' ] || [] ).map( ( i ) => [ i.tag, i.styles[ 'margin-bottom' ] ] );
	assert.deepEqual( step, [ [ 'section', '12px' ] ], `delivery-step found ${ JSON.stringify( step ) }` );
} );

test( 'a delivery step drawn as a fieldset is still found, and a section that holds no radio cards is not', async () => {
	await page.setContent( HTML.replace( /<section class="sgs-checkout-delivery"/, '<fieldset class="x" style="border:0;padding:0;margin:0 0 24px"' ).replace( '</section>', '</fieldset>' ) );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'delivery-step' ], props: READ_PROPS, pages: {} } );
	assert.deepEqual( ( r[ 'delivery-step' ] || [] ).map( ( i ) => [ i.tag, i.styles[ 'margin-bottom' ] ] ), [ [ 'fieldset', '12px' ] ] );
	await page.setContent( '<main><section style="margin-bottom:40px"><h2>Contact</h2><input></section></main>' );
	const none = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'delivery-step' ], props: READ_PROPS, pages: {} } );
	assert.deepEqual( none[ 'delivery-step' ] || [], [] );
} );
