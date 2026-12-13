// R146 (MM-024), the part the existing rule shapes carry: the basket drawer's empty state sits centred in the panel (sgs/cart
// panelEmptyPlacement 'center') where the draft's empty region centres its content on the main axis (justify-content: center), read
// from the located region (the drawer locators' panel-empty) by the whenStyle rule shape. Mama's real drawer markup for the empty
// state, planted (the drawer anchor, which needs a filled basket's lines and a checkout link to find the panel, is the planted aside). The picture (emptyImageSource, emptyImageWidth), the add button's product (emptyProductId) and its label
// (emptyButtonLabel) need a media upload, a site product lookup and the button's handler: not written by a rule shape, so not here.
// Run: node tools/run-tests.mjs tests/part-look-modes-empty-placement.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.drawer;
const RULES = MODES.blocks[ 'sgs/cart' ].rules.filter( ( r ) => 'panelEmptyPlacement' === r.setting );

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

const drawer = ( justify ) => `<aside style="width:420px;height:700px;display:flex;flex-direction:column"><div style="flex:1;display:flex;flex-direction:column;align-items:center;${ justify ? `justify-content:${ justify};` : '' }text-align:center;padding:32px 28px;gap:14px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" style="width:120px;height:80px"><div>Your basket is empty</div><p>New to Zookies? The Taster Trio is 3 cookies for £5.</p><button>Add a Taster Trio · £5</button><a href="/shop/">Browse the shop</a></div></aside>`;

async function write( html ) {
	await page.setContent( html );
	const reads = await page.evaluate( findPartsInPage, { spec: { anchors: { ...G.anchors, drawer: { from: 'page', match: { tag: [ 'aside' ] } } }, parts: G.parts }, names: [ 'panel-empty' ], props: READ_PROPS, pages: {} } );
	const byWidth = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, reads[ 'panel-empty' ] || [] ] ) );
	return evaluateModes( { block: 'sgs/cart', rules: RULES, rows: [ { attr_name: 'panelEmptyPlacement' } ], reads: { 'panel-empty': byWidth } } );
}

test( 'an empty region the draft centres on the main axis writes panelEmptyPlacement center', async () => {
	const out = await write( drawer( 'center' ) );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'panelEmptyPlacement', 'center' ] ], JSON.stringify( out.settings ) );
} );

test( 'control: a region that starts its content at the top, or one the draft does not draw, writes nothing', async () => {
	assert.equal( ( await write( drawer( 'flex-start' ) ) ).writes.length, 0 );
	assert.equal( ( await write( drawer( '' ) ) ).writes.length, 0 );
	assert.equal( ( await write( '<aside><p>Hello</p></aside>' ) ).writes.length, 0 );
} );
