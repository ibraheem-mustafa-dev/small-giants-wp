// R170 (MM-141): the draft's dashed line above the Subtotal row (a 2px dashed top border and 12px of padding on the first row, none
// above Delivery) is written to the line-above-Subtotal setting (sgsSummaryFirstRowDivider, R211's block half) from the draft's first
// row, and the rows after it (sgsSummaryRowDivider) are read from the rows between the first and the Total, so the dashed first row no
// longer reads as a conflict with the Delivery row below it. Planted Mama's checkout summary in Chromium, the wc locators and the
// framework database's own rows through buildLook; no site.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { blockRows } from '../lib/part-look-run.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const DASH = 'padding-top:12px;border-top:2px dashed rgba(58,42,34,.3)';
const ROW = ( words, amount, style = '' ) => `<div style="display:flex;justify-content:space-between;${ style }"><span>${ words }</span><b>${ amount }</b></div>`;
const PAGE = ( rows ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><aside style="width:400px;background:#F9D5D3;border:2px solid #3A2A22;padding:24px;display:flex;flex-direction:column;gap:14px">
<div style="font-size:24px">Your order</div>${ rows.join( '' ) }<a href="checkout.html" style="display:block">Place order</a></aside></main></body>`;
const MAMAS = [ ROW( 'Subtotal', '£428', DASH ), ROW( 'Delivery', '£4' ), ROW( 'Total', '£432', DASH ) ];
// The basket's summary: the only dashed line is above the Total.
const BASKET = [ ROW( 'Subtotal', '£428' ), ROW( 'Delivery', '£4' ), ROW( 'Total', '£432', DASH ) ];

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

async function writes( block, rows ) {
	await page.setContent( PAGE( rows ) );
	const names = [ 'summary', 'summary-first-row', 'summary-row', 'total-row' ];
	const reads = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names, props: READ_PROPS, pages: { checkout: 'checkout.html' } } );
	const byWidth = Object.fromEntries( Object.entries( reads ).map( ( [ part, list ] ) => [ part, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) ) ] ) );
	const { rows: attrRows, names: attrNames } = blockRows( block );
	const out = buildLook( { block, rows: attrRows, names: attrNames, locators: { anchors: G.anchors, parts: G.parts }, reads: byWidth } );
	return { reads, got: Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) ), out };
}

for ( const block of [ 'woocommerce/checkout', 'woocommerce/cart' ] ) {
	test( `MUST FAIL: ${ block }: the dashed 2px line above Subtotal is written to the first-row divider from the draft's first row`, async () => {
		const { reads, got } = await writes( block, MAMAS );
		assert.deepEqual( reads[ 'summary-first-row' ].map( ( i ) => i.text ), [ 'Subtotal£428' ], `the first row is located (reads: ${ JSON.stringify( Object.keys( reads ) ) })` );
		const first = got.sgsSummaryFirstRowDivider?.desktop;
		assert.ok( first, `sgsSummaryFirstRowDivider is not written (writes: ${ JSON.stringify( Object.keys( got ) ) })` );
		assert.equal( first.width, '2px' );
		assert.equal( first.style, 'dashed' );
	} );
}

test( 'MUST FAIL: the rows between the first and the Total are the summary-row divider rows, so the dashed Subtotal does not decide the Delivery row\'s line', async () => {
	const { reads, got, out } = await writes( 'woocommerce/checkout', MAMAS );
	assert.deepEqual( reads[ 'summary-row' ].map( ( i ) => i.text ), [ 'Delivery£4' ] );
	assert.ok( ! out.conflicts.some( ( c ) => /summary-row|sgsSummaryRowDivider/.test( JSON.stringify( c ) ) ), `the row divider reads as a conflict: ${ JSON.stringify( out.conflicts ).slice( 0, 400 ) }` );
	const rest = got.sgsSummaryRowDivider?.desktop;
	assert.notEqual( rest?.style, 'dashed', `the Delivery row has no line in the draft: ${ JSON.stringify( rest ) }` );
} );

test( 'negative control: a summary with no line above Subtotal writes none for the first row, and the Total keeps its dashed line', async () => {
	const { reads, got } = await writes( 'woocommerce/checkout', BASKET );
	assert.deepEqual( reads[ 'summary-first-row' ].map( ( i ) => i.text ), [ 'Subtotal£428' ] );
	assert.notEqual( got.sgsSummaryFirstRowDivider?.desktop?.style, 'dashed', JSON.stringify( got.sgsSummaryFirstRowDivider ) );
	assert.equal( got.sgsTotalDivider?.desktop?.style, 'dashed', JSON.stringify( got.sgsTotalDivider ) );
} );

test( 'negative control: a summary of the Total row alone has no first row', async () => {
	const { reads } = await writes( 'woocommerce/checkout', [ ROW( 'Total', '£432', DASH ) ] );
	assert.deepEqual( reads[ 'summary-first-row' ], [] );
	assert.deepEqual( reads[ 'summary-row' ], [] );
} );
