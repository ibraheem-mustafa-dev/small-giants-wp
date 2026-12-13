// R168: the summary-fill part (the wrapper WooCommerce draws round the card on a stacked checkout) has no draft element of
// its own, so its locator must not resolve to the draft's one aside (data/part-locators.json `wc` summary-fill).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const HTML = `<!doctype html><body style="margin:0;font:16px sans-serif"><main><aside style="width:400px;border:2px solid #4A2C20;padding:24px">
	<div style="display:flex"><span>Subtotal</span><span>£428</span></div>
	<div style="display:flex"><span>Total</span><span>£428</span></div>
	<a href="checkout.html" style="display:block">Checkout</a>
</aside></main></body>`;
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 768, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

test( 'MUST FAIL: the summary card and the summary fill holder do not both resolve to the draft\'s one aside', async () => {
	await page.setContent( HTML );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'summary', 'summary-fill' ], props: READ_PROPS, pages: { checkout: 'checkout.html' } } );
	assert.equal( r.summary.length, 1, 'the card is located (positive control)' );
	assert.equal( r.summary[ 0 ].styles[ 'border-top-width' ], '2px' );
	assert.deepEqual( ( r[ 'summary-fill' ] || [] ).map( ( i ) => [ i.tag, i.styles[ 'border-top-width' ] ] ), [], 'summary-fill has no draft element of its own: it must locate nothing, not the aside (so its 2px border is not written twice)' );
} );
