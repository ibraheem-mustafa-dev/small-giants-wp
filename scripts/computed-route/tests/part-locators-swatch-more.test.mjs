// The count of colours after a card's dots ("+2"): a boxed link or span of a plus sign and a number; a price or a lone
// plus button is not it.
// Run: node tools/run-tests.mjs tests/part-locators-swatch-more.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const RING = 'border:1px solid rgb(216,210,200);border-radius:999px;padding:2px 6px';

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

async function foundIn( inner ) {
	await page.setContent( `<main><article>${ inner }</article></main>` );
	const anchors = { cards: { from: 'page', match: { tag: [ 'article' ] } } };
	const parts = { swatchMore: LOC.groups.productcard.parts.swatchMore };
	const found = await page.evaluate( findPartsInPage, { spec: { anchors, parts }, names: Object.keys( parts ), props: READ_PROPS, pages: {} } );
	return ( found.swatchMore || [] ).map( ( f ) => f.text );
}

test( 'the ringed count after the dots is found', async () => {
	assert.deepEqual( await foundIn( `<button style="width:16px;height:16px"></button><a href="#" style="${ RING }"><span>+2</span></a>` ), [ '+2' ] );
} );

test( 'a price with a plus, an unboxed count and a button are not the part', async () => {
	assert.deepEqual( await foundIn( `<span style="${ RING }">+£40</span><a href="#">+2</a><button style="${ RING }">+</button>` ), [] );
} );
