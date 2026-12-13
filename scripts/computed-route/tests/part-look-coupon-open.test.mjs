// R140: a coupon field the draft draws open starts open: the mode table (data/part-look-modes.json) holds a rule for
// sgsCouponOpen on woocommerce/checkout and woocommerce/cart, written while the draft draws the coupon's Apply button
// (the wc locator coupon-apply), through lib/part-look-modes.mjs::evaluateModes. Clone side (the coupon box open on the page) unverified.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const box = { x: 0, y: 0, w: 80, h: 40 };
const drawn = ( text ) => ( { key: text, tag: 'button', text, box, styles: {} } );
const at = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );
const run = ( block, reads ) => evaluateModes( { block, rules: MODES.blocks[ block ].rules.filter( ( r ) => 'sgsCouponOpen' === r.setting ), rows: [ { attr_name: 'sgsCouponOpen' } ], reads } );

for ( const block of [ 'woocommerce/checkout', 'woocommerce/cart' ] ) {
	test( `${ block }: a coupon field the draft draws open turns sgsCouponOpen on; one it draws collapsed writes nothing`, () => {
		const open = run( block, { 'coupon-apply': at( [ drawn( 'Apply' ) ] ) } );
		assert.deepEqual( open.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsCouponOpen', true ] ], `expected a write of sgsCouponOpen true, got ${ JSON.stringify( open.writes ) } (settings ${ JSON.stringify( open.settings ) }, gaps ${ JSON.stringify( open.gaps.map( ( g ) => g.what ) ) })` );
		assert.equal( run( block, {} ).writes.length, 0, 'negative control: no coupon-apply drawn, nothing written' );
	} );
}

// The same chain on a planted summary: the coupon's Apply button is found (so the box starts open) only where the draft draws the
// coupon's field and button; a draft that hides the field until a click draws no coupon row.
const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
const LINE = ( name, variant, price ) => `<div class="l"><div style="width:56px;height:56px;background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)"></div><div><span>${ name }</span><span>${ variant }</span></div><div><span>${ price }</span></div></div>`;
const summary = ( coupon ) => `<!doctype html><body><main style="display:flex"><form style="width:600px"><button type="submit">Pay</button></form><aside style="width:400px">${ LINE( 'Item A', 'Large', '£10.00' ) }${ LINE( 'Item B', 'Small', '£5.00' ) }<div><span>Subtotal</span><b>£15.00</b></div><div><span>Total</span><b>£15.00</b></div>${ coupon }</aside></main></body>`;
async function applyFound( html ) {
	await page.setContent( html );
	const g = LOCATORS.groups.wc;
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: [ 'coupon-apply' ], props: READ_PROPS, pages: {} } );
	return ( r[ 'coupon-apply' ] || [] ).length;
}
test( 'the Apply button of a coupon the draft draws open is found; a coupon field hidden behind a toggle is not', async () => {
	assert.equal( await applyFound( summary( '<div><input placeholder="Code"><button type="button">Apply</button></div>' ) ), 1 );
	assert.equal( await applyFound( summary( '<button type="button" aria-expanded="false">Add a coupon</button><div style="display:none"><input placeholder="Code"><button type="button">Apply</button></div>' ) ), 0 );
} );
