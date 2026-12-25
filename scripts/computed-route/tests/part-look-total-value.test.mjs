// The order total row's amount is its own part (R116, MM-148): sgs/order-items' totalValue* settings land on `.sgs-order-items__value`
// inside the total row, so the locator for the `totalValue` part reads the draft's amount element (the span holding the currency) and
// the `total` part reads the ROW that holds the label and the amount. Before, `total` read the amount and its settings landed on the
// row, so a 26px amount made the label 26px too. Planted card in the shape of Mama's confirmation draft ("Paid" in bold, the amount a
// 26px span in the display font; Confirmation.dc.html), no site, no draft. The framework database is not reseeded by this branch, so
// the settings' rows for the new part are the `total*` rows given the new part's element and attribute prefix, which is what the
// reseed writes (`block.json` `supports.sgs.elements.totalValue`, `totalValueFontSize` ... `totalValueFontFamily`).
// Tests marked MUST FAIL fail without the `totalValue` locator and the repointed `total` locator.
// Run: SGS_NO_SITE=1 node --test tests/part-look-total-value.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, buildLook, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const DATA = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data' );
const LOC = JSON.parse( fs.readFileSync( path.join( DATA, 'part-locators.json' ), 'utf8' ) );

const LINE = '<div style="display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center"><div style="width:56px;height:56px;border:2px solid rgb(58, 42, 34);background-image:url(a.jpg)"></div><div style="min-width:0"><div style="font-weight:700;font-size:15px"><span>1</span> × <span>Zookies</span></div><div style="font-size:13px"><span>Classic oat</span></div></div><b><span>£21.50</span></b></div>';
const CARD = ( amountStyle, label = '<b>Paid</b>' ) => `<div style="background:rgb(255, 250, 240);border:2px solid rgb(58, 42, 34);border-radius:26px;padding:22px;display:flex;flex-direction:column;gap:12px"><div style="font-size:22px">What's coming</div>${ LINE }<div style="display:flex;justify-content:space-between;align-items:baseline;padding-top:12px;border-top:2px dashed rgba(58, 42, 34, 0.3)">${ label }<span style="${ amountStyle }">£21.50</span></div></div>`;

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

const read = async ( html, names ) => {
	await page.setContent( `<!doctype html><body><main>${ html }</main></body>` );
	return page.evaluate( findPartsInPage, { spec: LOC.groups.orderitems, names, props: READ_PROPS, pages: {} } );
};
const wide = ( list ) => ( { 1440: list || [] } );

// The rows the reseed will hold for the new part: each `total*` text row copied with the element and the attribute renamed.
const withTotalValueRows = ( rows ) => [
	...rows,
	...rows
		.filter( ( r ) => 'total' === r.css_element && /^total(FontSize|FontWeight|FontFamily)$/.test( r.attr_name ) )
		.map( ( r ) => ( { ...r, attr_name: r.attr_name.replace( /^total/, 'totalValue' ), css_element: 'totalValue' } ) ),
];

test( 'MUST FAIL: the order items group has a totalValue part, and the total part is the label word of the row that holds the label and the amount', async () => {
	assert.ok( LOC.groups.orderitems.parts.totalValue, 'the totalValue part has a locator' );
	const got = await read( CARD( "font-family:'Young Serif',serif;font-size:26px" ), [ 'total', 'totals', 'totalValue' ] );
	assert.equal( got.totalValue?.length, 1 );
	assert.equal( got.totalValue[ 0 ].text, '£21.50' );
	assert.equal( got.total.length, 1 );
	assert.equal( got.total[ 0 ].text, 'Paid', 'the total part is the label word, not the amount' );
	assert.equal( got.totals[ 0 ].text, 'Paid£21.50' );
} );

test( 'MUST FAIL: a 26px amount in the display font is written to totalValue*, and the row and its label keep the page size (the total row is never written 26px)', async () => {
	const got = await read( CARD( "font-family:'Young Serif',serif;font-size:26px;font-weight:400" ), [ 'row', 'itemName', 'itemMeta', 'itemPrice', 'list', 'totals', 'total', 'totalValue' ] );
	const { rows, names } = blockRows( 'sgs/order-items' );
	const all = withTotalValueRows( rows );
	const look = buildLook( { block: 'sgs/order-items', rows: all, names: new Set( all.map( ( r ) => r.attr_name ) ), locators: LOC.groups.orderitems, reads: Object.fromEntries( Object.keys( got ).map( ( n ) => [ n, wide( got[ n ] ) ] ) ) } );
	const value = ( attr ) => look.writes.find( ( w ) => w.attr === attr )?.value;
	assert.match( JSON.stringify( value( 'totalValueFontSize' ) ), /26/ );
	assert.match( JSON.stringify( value( 'totalValueFontFamily' ) ), /Young Serif/ );
	assert.ok( ! /26/.test( JSON.stringify( value( 'totalFontSize' ) ?? '' ) ), `the row's size is not 26 (${ JSON.stringify( value( 'totalFontSize' ) ) })` );
	assert.ok( names.size > 0 );
} );

test( 'negative controls: an amount with no size of its own writes no totalValue size, a row without the amount in its own element has no totalValue, and an unpaired card has neither part', async () => {
	// The amount inherits the row's size: the value and the row read the same size, so nothing separates them in the write.
	const same = await read( CARD( '' ), [ 'total', 'totalValue' ] );
	assert.equal( same.totalValue[ 0 ].styles?.[ 'font-size' ] ?? same.totalValue[ 0 ].fontSize ?? null, same.total[ 0 ].styles?.[ 'font-size' ] ?? same.total[ 0 ].fontSize ?? null );
	// A totals row of words alone (no amount) is no total row.
	const none = await read( '<div><div>Thanks</div><div><b>Paid</b><span>soon</span></div></div>', [ 'total', 'totalValue' ] );
	assert.equal( ( none.total || [] ).length, 0 );
	assert.equal( ( none.totalValue || [] ).length, 0 );
} );

test( 'the amount is the innermost element holding the currency: a draft that wraps it in a span reads the span\'s own size', async () => {
	const html = CARD( 'font-size:20px' ).replace( '<span style="font-size:20px">£21.50</span>', '<span style="font-size:20px"><span style="font-size:2em">£21.50</span></span>' );
	const got = await read( html, [ 'totalValue' ] );
	assert.equal( got.totalValue.length, 1 );
	const { rows } = blockRows( 'sgs/order-items' );
	const all = withTotalValueRows( rows );
	const look = buildLook( { block: 'sgs/order-items', rows: all, names: new Set( all.map( ( r ) => r.attr_name ) ), locators: LOC.groups.orderitems, reads: { totalValue: wide( got.totalValue ) } } );
	assert.match( JSON.stringify( look.writes.find( ( w ) => 'totalValueFontSize' === w.attr )?.value ), /40/ );
} );
