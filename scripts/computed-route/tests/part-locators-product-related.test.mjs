// R160: the product page's related cards are a part-look surface for sgs/product-card ("product-related"), read from the product
// page's own draft file (entryOf product) with the shop's `productcard` locator group, so the cards' title, price and rating-row
// looks are found there and written to the block. Clone side (the related row's look on the site) unverified.
// Run: node tools/run-tests.mjs tests/part-locators-product-related.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const RUN = fs.readFileSync( new URL( '../part-look.mjs', import.meta.url ), 'utf8' );
const G = LOC.groups.productcard;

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
const card = ( name, price ) => `<div class="c"><a href="/p" style="display:block;width:200px;height:200px;background:#ccc"></a><a href="/p"><span style="font-size:18px;font-weight:700">${ name }</span></a><div><span>${ price }</span> <span>postage included</span></div><button>Add to basket</button></div>`;
// A product page: the buy box (no square link photo wrapped with a price and a button), then the related row.
const PRODUCT = ( related ) => `<main><section class="buybox"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="400" height="400" alt=""><h1>Taster Trio</h1><p>\u00a35</p><button>Add to basket</button></section><section><h2>You may also like</h2><div style="display:flex;gap:16px">${ related }</div></section></main>`;

test( 'one surface reads sgs/product-card with the productcard locators from the product page\'s draft, and part-look runs it', () => {
	const shop = Object.entries( LOC.surfaces ).filter( ( [ , s ] ) => 'productcard' === s.group && 'shop' === s.pageRole );
	assert.equal( shop.length, 1, 'control: the shop page\'s cards stay one surface' );
	const related = Object.entries( LOC.surfaces ).filter( ( [ , s ] ) => 'productcard' === s.group && 'product' === s.pageRole );
	assert.equal( related.length, 1 );
	const [ name, s ] = related[ 0 ];
	assert.equal( s.block, 'sgs/product-card' );
	assert.equal( s.entryOf, 'product', 'the cards are read from the product page\'s draft file' );
	assert.equal( s.basket, false );
	assert.match( RUN, new RegExp( `SURFACES = \\[[^\\]]*'${ name }'` ), 'part-look.mjs lists the surface' );
	assert.equal( LOC.surfaces.product.group, 'buybox', 'control: the product surface still reads the buy box' );
} );

test( 'the related row\'s cards are found on a product page, with their titles and price rows, and the buy box is no card', async () => {
	const r = await read( PRODUCT( card( 'New Baby Gift Box', '\u00a315' ) + card( '40-Day Care Bundle', '\u00a342' ) ), [ 'wrapper', 'title', 'priceRow' ] );
	assert.equal( ( r.wrapper || [] ).length, 2, 'the two related cards, not the buy box' );
	assert.deepEqual( ( r.title || [] ).map( ( i ) => i.text ), [ 'New Baby Gift Box', '40-Day Care Bundle' ] );
	assert.equal( ( r.priceRow || [] ).length, 2 );
	assert.equal( r.wrapper[ 0 ].styles[ 'font-size' ] !== undefined, true, 'the card\'s computed look is read' );
	assert.ok( ( r.title || [] ).every( ( i ) => '18px' === i.styles[ 'font-size' ] && '700' === i.styles[ 'font-weight' ] ), 'the title look is the draft\'s' );
} );

test( 'control: a product page with no related row finds no card', async () => {
	const r = await read( PRODUCT( '' ), [ 'wrapper', 'title' ] );
	assert.deepEqual( [ ( r.wrapper || [] ).length, ( r.title || [] ).length ], [ 0, 0 ] );
} );
