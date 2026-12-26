// The buy box's instalments line: the space the column draws above it joins its own margin, and its bold words are a part of their own.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const DATA = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const GROUP = DATA.groups.buybox;
const SPEC = { anchors: GROUP.anchors, parts: GROUP.parts, rootName: 'Product', shopParts: { 'buybox-instalments': [ { dc: 'Product', tpl: '9' } ] } };
const HTML = `<!doctype html><body><div data-sc-name="Product" style="display:flex;flex-direction:column;gap:10px"><button>Add to bag</button>
<div data-dc-tpl="9" style="display:flex;gap:10px;margin-top:4px;flex-wrap:wrap"><span>Or 3 payments with <strong style="color:#141414;font-weight:500">Klarna</strong></span><span>Apple Pay</span></div></div></body>`;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await browser.newPage();
} );
after( () => browser?.close() );

test( "MUST FAIL: the line's bold words and the column's gap above it are read", async () => {
	await page.setContent( HTML );
	const found = await page.evaluate( findPartsInPage, { spec: SPEC, names: [ 'instalmentsLine', 'instalmentsStrong' ], props: READ_PROPS, pages: {} } );
	assert.equal( found.instalmentsLine?.[ 0 ]?.styles[ 'stack:gap-before' ], '10px' );
	assert.equal( found.instalmentsLine[ 0 ].styles[ 'column-gap' ], '10px' );
	assert.equal( found.instalmentsStrong?.[ 0 ]?.styles[ 'font-weight' ], '500' );
	assert.equal( found.instalmentsStrong[ 0 ].styles.color, 'rgb(20, 20, 20)' );
} );
