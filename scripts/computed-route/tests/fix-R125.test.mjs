// R125 (EC-193, EC-195, EC-200), the summary's Subtotal against Total position rule (Bean D-07, 12 December: resolve instance conflicts by
// state or position). The order summary draws its rows (Subtotal, Delivery) in one look and its last row (Total) in another: the Total
// row is the checkout block's total-row, total-label and total-value parts (picked `last`), so the row look the block holds for every
// other row (totals-item: sgsTotalsItemFontWeight and the rest) is the rows BEFORE the last one (picked `allButLast`). Before, totals-item
// matched every row, the Total included, so a draft whose Total is bolder or larger than its Subtotal read as an instance conflict and
// wrote no row look at all. Real shape: Eye Care's summary (Subtotal 14px/400, Total 20px/700).
// Run: node tools/run-tests.mjs tests/fix-R125.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const { rows: ALL, names } = blockRows( 'woocommerce/checkout' );
const ROWS = ALL.filter( ( r ) => 'totals-item' === r.css_element );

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

const row = ( label, value, style ) => `<div style="display:flex;justify-content:space-between;${ style }"><span>${ label }</span><span>${ value }</span></div>`;
const SUMMARY = ( total ) => `<aside id="s"><h2>Your order</h2><div>${ row( 'Subtotal', '£24.00', 'font-size:14px;font-weight:400' ) }${ row( 'Delivery', '£3.50', 'font-size:14px;font-weight:400' ) }${ total }</div></aside>`;
const TOTAL = row( 'Total', '£27.50', 'font-size:20px;font-weight:700' );

async function read( html ) {
	await page.setContent( html );
	const parts = [ 'totals-item', 'total-row' ];
	const found = await page.evaluate( findPartsInPage, { spec: G && { anchors: { ...G.anchors, summary: { from: 'page', match: { tag: [ 'aside' ] } } }, parts: G.parts }, names: parts, props: READ_PROPS, pages: {} } );
	const reads = Object.fromEntries( parts.map( ( p ) => [ p, { 1440: found[ p ] || [], 768: found[ p ] || [], 375: found[ p ] || [] } ] ) );
	return { reads, spec: { anchors: {}, parts: Object.fromEntries( parts.map( ( p ) => [ p, G.parts[ p ] ] ) ) } };
}

test( 'MUST FAIL: the rows before the Total take the row look; the Total row is not one of them', async () => {
	const { reads, spec } = await read( SUMMARY( TOTAL ) );
	assert.deepEqual( reads[ 'totals-item' ][ 1440 ].map( ( i ) => i.text.replace( /£.*/, '' ).trim() ), [ 'Subtotal', 'Delivery' ] );
	assert.deepEqual( reads[ 'total-row' ][ 1440 ].map( ( i ) => i.text.replace( /\s+|£.*/g, '' ) ), [ 'Total' ] );
	const out = buildLook( { block: 'woocommerce/checkout', rows: ROWS, names, locators: spec, reads } );
	const wrote = Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( wrote.sgsTotalsItemFontWeight, '400', JSON.stringify( out.writes.map( ( w ) => w.attr ) ) );
	assert.equal( wrote.sgsTotalsItemFontSize, 14 );
} );

test( 'control: a summary with only a Total row has no other rows, so no row look is written', async () => {
	const { reads, spec } = await read( `<aside id="s"><div>${ TOTAL }</div></aside>` );
	assert.equal( reads[ 'totals-item' ][ 1440 ].length, 0 );
	assert.equal( buildLook( { block: 'woocommerce/checkout', rows: ROWS, names, locators: spec, reads } ).writes.length, 0 );
} );
