// The recommended price: where the draft strikes only the amount inside a line of words, the whole line is the part (the block
// strikes the amount itself, so the line must not read as struck); a bare struck amount stays the part.
// Run: node tools/run-tests.mjs tests/part-locators-rrp.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const PAGE = ( rrp ) => `<main><div><span id="price">£139</span>${ rrp }</div></main>`;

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

async function rrpIn( rrp ) {
	await page.setContent( PAGE( rrp ) );
	const anchors = { price: { from: 'page', match: { tag: [ 'span' ], text: 'currency' }, pick: 'first' }, priceRow: { from: 'price', self: true, match: {}, rel: 'parent' } };
	const parts = { rrpPrice: LOC.groups.buybox.anchors.rrpPrice };
	const found = await page.evaluate( findPartsInPage, { spec: { anchors, parts }, names: Object.keys( parts ), props: READ_PROPS, pages: {} } );
	return ( found.rrpPrice || [] ).map( ( f ) => f.text );
}

test( 'words with a struck amount inside are read as the whole line', async () => {
	assert.deepEqual( await rrpIn( '<span>RRP <span style="text-decoration:line-through"><span>£171</span></span></span>' ), [ 'RRP £171' ] );
} );

test( 'a bare struck amount is read as itself', async () => {
	assert.deepEqual( await rrpIn( '<span style="text-decoration:line-through">£171</span>' ), [ '£171' ] );
} );
