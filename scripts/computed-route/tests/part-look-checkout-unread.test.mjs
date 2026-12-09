// Checkout parts the draft was never read for (EC-198, EC-199, EC-209). A field the draft draws with placeholder words and no label:
// WooCommerce's floating label shows those words inside the empty field, so the field-label part reads the placeholder's look
// (data/part-locators.json `wc` field-label `placeholder`, lib/fill-part-look-page.mjs). The summary's delivery value drawn as words
// (Free) is WooCommerce's bold shipping value (`shipping-value-strong`). Tests marked MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-checkout-unread.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const STYLE = '<style>input::placeholder{color:rgb(150, 140, 130);font-size:15px}</style>';
const PAGE = ( fields ) => `<!doctype html><head>${ STYLE }</head><body style="margin:0;font:16px sans-serif;color:rgb(20, 20, 20)"><main><form>${ fields }</form></main></body>`;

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

async function labels( html ) {
	await page.setContent( html );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'field-label' ], props: READ_PROPS, pages: {} } );
	return ( r[ 'field-label' ] || [] ).map( ( i ) => [ i.tag, i.text, i.styles.color, i.styles[ 'font-size' ] ] );
}

test( 'MUST FAIL: a field with placeholder words and no label stands for its label, read as its placeholder', async () => {
	assert.deepEqual( await labels( PAGE( '<input type="email" autocomplete="email" placeholder="Email"><input type="text" autocomplete="given-name" placeholder="First name">' ) ), [
		[ 'input', 'Email', 'rgb(150, 140, 130)', '15px' ],
		[ 'input', 'First name', 'rgb(150, 140, 130)', '15px' ],
	] );
} );

test( 'negative control: a shown label wins over the placeholder, and a field with neither has no label', async () => {
	const shown = await labels( PAGE( '<label for="e" style="font-size:13px">Email address</label><input id="e" type="email" autocomplete="email" placeholder="you@example.com">' ) );
	assert.deepEqual( shown, [ [ 'label', 'Email address', 'rgb(20, 20, 20)', '13px' ] ] );
	assert.deepEqual( await labels( PAGE( '<input type="email" autocomplete="email">' ) ), [] );
	assert.deepEqual( await labels( PAGE( '<input type="email" autocomplete="email" placeholder="  ">' ) ), [], 'blank placeholder words are no label' );
} );

const LINE = ( brand, name, price ) => `<div style="display:grid;grid-template-columns:72px 1fr auto;gap:14px"><div style="width:72px;height:72px;background:#F3F0EB"><span>${ brand }</span></div><div><div style="font-size:11px;text-transform:uppercase">${ brand }</div><div>${ name }</div><div style="font-size:12.5px">Frame only</div></div><div>${ price }</div></div>`;
const SUMMARY = ( delivery ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><aside style="width:400px;border:1px solid #E6E1DA;padding:24px">
	<div style="display:flex"><span>Your bag</span><a href="#">Edit</a></div>
	${ LINE( 'Ray-Ban', 'Aviator', '£139' ) }${ LINE( 'Gucci', 'Cat-Eye', '£289' ) }
	<div style="display:flex"><span>Subtotal</span><span>£428</span></div>
	<div style="display:flex"><span>Delivery</span><span style="font-size:14px">${ delivery }</span></div>
	<div style="display:flex"><span>Total</span><span>£428</span></div>
</aside></main></body>`;

async function read( html, names ) {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names, props: READ_PROPS, pages: {} } );
}

test( 'MUST FAIL: the delivery value of the summary drawn as words is the bold shipping value', async () => {
	const r = await read( SUMMARY( 'Free' ), [ 'shipping-value-strong', 'summary-row-value' ] );
	assert.deepEqual( r[ 'shipping-value-strong' ].map( ( i ) => [ i.text, i.styles[ 'font-size' ], i.styles[ 'text-transform' ] ] ), [ [ 'Free', '14px', 'none' ] ] );
} );

test( 'negative control: a delivery amount, the bag heading with its Edit link and the total are no bold shipping value', async () => {
	assert.deepEqual( ( await read( SUMMARY( '£3.95' ), [ 'shipping-value-strong' ] ) )[ 'shipping-value-strong' ], [] );
} );
