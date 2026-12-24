// The two columns of a basket page (`items-column`, `summary-column`: sgsItemsColumnGap and sgsSummaryColumnGap, Spec 27 FR-30-18),
// read with lib/fill-part-look.mjs::findPartsInPage and the `wc` group of data/part-locators.json. The items column is the box that
// holds the order's lines and stands beside the summary, never the lines' own list nor the row that holds both columns.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const { wc } = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );
const read = async ( body ) => {
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.setContent( `<!doctype html><body style="margin:0;font:16px sans-serif">${ body }</body>` );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: wc.anchors, parts: wc.parts }, names: [ 'items-column', 'summary-column' ], props: READ_PROPS, pages: { checkout: 'Checkout.dc.html' } } );
	await page.close();
	return r;
};

const row = ( name ) => `<div style="display:grid;grid-template-columns:120px 1fr auto;gap:15px;padding:14px"><div style="width:120px;height:120px"></div><div><div>${ name }</div><div>Box of 4</div><button aria-label="One fewer">−</button><span>1</span><button aria-label="One more">+</button><button>Remove</button></div><div>£18.00</div></div>`;
const summary = '<aside style="display:flex;flex-direction:column;gap:12px;padding:24px;width:480px"><h2>Summary</h2><div><span>Subtotal</span><span>£36.00</span></div><div><span>Total</span><span>£36.00</span></div><a href="Checkout.dc.html">Checkout securely</a></aside>';
const page = ( lines ) => `<main style="width:1240px"><h1>Your basket</h1><div style="display:flex;gap:40px"><div class="items" style="flex:1;display:flex;flex-direction:column;gap:16px"><div>£9 away from free postage</div>${ lines }<label><input type="checkbox"> This is a gift</label></div>${ summary }</div></main>`;

test( 'MUST FAIL WITHOUT THE LOCATORS: the lines\' column reads its 16px and the summary its 12px', async () => {
	const r = await read( page( row( 'Taster Trio' ) + row( 'Zookies' ) ) );
	assert.deepEqual( r[ 'items-column' ]?.map( ( i ) => i.styles[ 'row-gap' ] ), [ '16px' ] );
	assert.deepEqual( r[ 'summary-column' ]?.map( ( i ) => i.styles[ 'row-gap' ] ), [ '12px' ] );
} );

test( 'the column is the box beside the summary where the lines stand in a list of their own inside it', async () => {
	const r = await read( page( `<div style="display:flex;flex-direction:column;gap:5px">${ row( 'Taster Trio' ) }${ row( 'Zookies' ) }</div>` ) );
	assert.deepEqual( r[ 'items-column' ]?.map( ( i ) => i.styles[ 'row-gap' ] ), [ '16px' ] );
} );

test( 'negative control: a page with no order summary has no such column', async () => {
	const r = await read( `<main><div style="display:flex;flex-direction:column;gap:16px">${ row( 'Taster Trio' ) }${ row( 'Zookies' ) }</div></main>` );
	assert.equal( r[ 'items-column' ]?.length ?? 0, 0 );
	assert.equal( r[ 'summary-column' ]?.length ?? 0, 0 );
} );
