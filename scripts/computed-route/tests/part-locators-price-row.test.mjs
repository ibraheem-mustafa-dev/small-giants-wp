// A product card's price row is the whole line a shopper sees: the outermost horizontal row inside the card round the price box, so a
// row gap and the space above are read from it; the box holding the amounts stays the price group and where the amounts are found.
// Run: node tools/run-tests.mjs tests/part-locators-price-row.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.productcard;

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

const card = ( price ) => `<main><article style="display:flex;flex-direction:column"><a href="#p" style="display:block;width:200px;height:200px">Photo</a><h3>Frame</h3>${ price }<button>Add</button></article></main>`;
const NESTED = card( '<div style="display:flex;column-gap:12px;padding-top:6px"><div style="display:flex;column-gap:4px"><span style="display:block">£89</span><span style="display:block">inc. lenses</span></div><span>★ 4.8</span></div>' );
const PLAIN = card( '<div style="display:flex;column-gap:8px"><span style="display:block">£12</span><span style="display:block">per bag</span></div>' );

const read = async ( html ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'priceRow', 'price-group', 'price', 'price-note' ], props: READ_PROPS, pages: {} } );
	return Object.fromEntries( Object.entries( found ).map( ( [ k, v ] ) => [ k, v.map( ( i ) => i.text ) ] ).concat( [ [ 'gap', found.priceRow?.[ 0 ]?.styles[ 'column-gap' ] ] ] ) );
};

test( 'MUST FAIL: a price box nested in a row is read at the row, the price group stays the box', async () => {
	const found = await read( NESTED );
	assert.equal( found.gap, '12px' );
	assert.deepEqual( found.priceRow, [ '£89inc. lenses★ 4.8' ] );
	assert.deepEqual( found[ 'price-group' ], [ '£89inc. lenses' ] );
	assert.deepEqual( [ found.price, found[ 'price-note' ] ], [ [ '£89' ], [ 'inc. lenses' ] ] );
} );

test( 'a price box that stands straight in the card is its own row: the climb stops at the card', async () => {
	const found = await read( PLAIN );
	assert.equal( found.gap, '8px' );
	assert.deepEqual( found.priceRow, found[ 'price-group' ] );
} );
