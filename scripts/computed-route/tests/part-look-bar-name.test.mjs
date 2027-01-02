// The bar's own line about the choice is read on one product and saved for every product, so the product's name in it is
// saved as {product} beside the pack size's {pack}. lib/part-look-modes.mjs, data/part-look-modes.json and
// data/part-locators.json on planted reads and pages; no site. Tests marked MUST FAIL fail on the code before them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { findPartsInPage } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const data = ( name ) => JSON.parse( fs.readFileSync( new URL( `../data/${ name }`, import.meta.url ), 'utf8' ) );
const deep = ( node, want ) => ( want( node ) ? node : Object.values( node || {} ).filter( ( v ) => v && 'object' === typeof v ).map( ( v ) => deep( v, want ) ).find( Boolean ) );
const RULES = deep( data( 'part-look-modes.json' ), ( n ) => n?.[ 'sgs/buybox' ]?.rules )[ 'sgs/buybox' ].rules.filter( ( r ) => 'stickyBarSummaryText' === r.setting );
const at = ( text ) => ( { 1440: [ { text } ], 768: [ { text } ], 375: [ { text } ] } );
const saved = ( line, name, pack ) => evaluateModes( {
	block: 'sgs/buybox', rules: RULES, rows: [ { attr_name: 'stickyBarSummaryText' } ],
	reads: { 'sticky-bar-variant': at( line ), 'product-name': at( name ), 'pick-pack-chosen': at( pack ) },
} ).writes.map( ( w ) => w.value )[ 0 ];

test( 'MUST FAIL: a bar line that names the product it was read on saves a place for the name beside the pack size', () => {
	assert.equal( saved( '20 Zookies', 'Zookies', '20' ), '{pack} {product}' );
	assert.equal( saved( 'Biscotti Jar · box of 12', 'Biscotti Jar', '12' ), '{product} · box of {pack}' );
	assert.equal( saved( 'Box of 6', 'Box of 6', '6' ), '{product}', 'the name is taken first, so a number inside it is not read as the pack size' );
} );

test( 'a bar line that does not name the product keeps its words', () => {
	assert.equal( saved( '20 cookies', 'Zookies', '20' ), '{pack} cookies' );
	assert.equal( saved( '6 Jars', 'Jar', '6' ), '{pack} Jars', 'part of a longer word is not the name' );
	assert.equal( saved( '6 Giftbox', 'Box', '6' ), '{pack} Giftbox', 'the end of a longer word is not the name' );
} );

test( 'MUST FAIL: the product name is the page\'s own heading', async () => {
	const spec = deep( data( 'part-locators.json' ), ( n ) => n?.parts?.[ 'product-name' ] );
	assert.ok( spec, 'data/part-locators.json names the part' );
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 768, height: 800 } } );
		await page.setContent( '<header><p>Shop</p></header><main><section><div><h1>Biscotti Jar</h1></div><h2>You may also like</h2></section></main>' );
		const got = await page.evaluate( findPartsInPage, { spec: { anchors: spec.anchors, parts: spec.parts }, names: [ 'product-name' ], props: [], pages: {} } );
		assert.deepEqual( got[ 'product-name' ].map( ( i ) => i.text ), [ 'Biscotti Jar' ] );
	} finally {
		await browser.close();
	}
} );
