// A checkout with no row round its Pay button reads the button as the row: only the space round it, never the button's own paint.
// Run: node tools/run-tests.mjs tests/part-locators-actions-standin.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const ANCHORS = { placeOrder: { from: 'page', match: { tag: [ 'button' ], type: [ 'submit' ] } } };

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

const BUTTON = '<button type="submit" style="margin:18px 0 0;color:rgb(255, 255, 255);background-color:rgb(0, 0, 0);padding:14px">Pay</button>';
const read = async ( html ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: ANCHORS, parts: G.parts }, names: [ 'actions' ], props: READ_PROPS, pages: {} } );
	return found.actions ?? [];
};

test( 'MUST FAIL: a button standing in for its row gives its margins and no colour, fill or padding', async () => {
	const [ found ] = await read( `<form><input type="text">${ BUTTON }</form>` );
	assert.equal( found.tag, 'button' );
	assert.equal( found.styles[ 'margin-top' ], '18px' );
	assert.deepEqual( [ 'color', 'background-color', 'padding-top' ].filter( ( p ) => p in found.styles ), [] );
} );

test( 'a real button row is still read whole', async () => {
	const [ found ] = await read( `<form><input type="text"><div style="color:rgb(1, 2, 3)">${ BUTTON }</div></form>` );
	assert.equal( found.tag, 'div' );
	assert.equal( found.styles.color, 'rgb(1, 2, 3)' );
} );
