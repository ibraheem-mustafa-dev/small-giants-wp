// The `summary-sidebar` part (the column that draws the order summary card, paired with `sgsSummaryWrapsButton`) is found on the
// Checkout as well as the Cart. The Cart's column is the smallest element holding its checkout link and the totals; a Checkout has
// no such link (its button submits the form, in another column), so its sidebar is the summary column itself. Real case: Mama's
// Checkout draft draws the summary as an `<aside>` card (2px border, 28px corners, offset shadow) holding the lines, the code box
// and the totals, with "Pay" in the form column; before, no part was found there and Fill never wrote `sgsSummaryWrapsButton`.
// Run: SGS_NO_SITE=1 node --test tests/part-locators-summary-sidebar.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { serveDraft } from '../lib/draft.mjs';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const DRAFTS = fileURLToPath( new URL( '../../../sites/mamas-munches-redesign/handoff/', import.meta.url ) );
const NAMES = [ 'summary', 'summary-sidebar', 'primary-button' ];
const PAGES = { checkout: 'Checkout.dc.html', cart: 'Basket.dc.html' };

let browser;
let served;
let context;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
	served = await serveDraft( DRAFTS );
} );
after( async () => {
	await browser?.close();
	served?.close();
} );

const read = async ( page ) => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: NAMES, props: READ_PROPS, pages: PAGES } );
const planted = async ( html ) => {
	const page = await context.newPage();
	await page.setContent( html );
	const r = await read( page );
	await page.close();
	return r;
};
const CART = ( link ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:1000px"><div class="outer"><section class="lines"><div><span>Oat bar</span><span>£4.00</span></div><div><span>Fruit bar</span><span>£5.50</span></div></section><aside class="side" style="border:2px solid #000;padding:16px"><div><span>Subtotal</span><span>£9.50</span></div><div><span>Total</span><span>£9.50</span></div>${ link }</aside></div></main></body>`;

test( 'MUST FAIL: Mama\'s Checkout draft has its summary aside found as the summary sidebar', async () => {
	const page = await context.newPage();
	// Generous ceilings: a busy machine can take a minute to load the page; the call returns the moment it has.
	await page.goto( `${ served.url }Checkout.dc.html`, { timeout: 180000 } );
	await page.waitForFunction( () => document.querySelector( 'aside' ), null, { timeout: 120000 } );
	const r = await read( page );
	await page.close();
	assert.equal( r.summary.length, 1 );
	assert.equal( r[ 'summary-sidebar' ].length, 1, 'one sidebar column is found' );
	assert.equal( r[ 'summary-sidebar' ][ 0 ].tag, 'aside' );
	assert.equal( r[ 'summary-sidebar' ][ 0 ].key, r.summary[ 0 ].key, 'it is the summary column the card is drawn on' );
	assert.equal( r[ 'summary-sidebar' ][ 0 ].styles[ 'border-top-width' ], '2px' );
	assert.equal( r[ 'primary-button' ].length, 1, 'the Pay button, a neighbour the switch needs, is found beside it' );
	assert.ok( r[ 'primary-button' ][ 0 ].box.y > r[ 'summary-sidebar' ][ 0 ].box.y, 'the button sits in the form column, outside the aside' );
} );

test( 'control: a Cart with a checkout link keeps its own sidebar, the smallest element holding the link and the totals', async () => {
	const r = await planted( CART( '<a href="Checkout.dc.html" style="display:block;height:48px;border:2px solid #000">Checkout</a>' ) );
	assert.equal( r[ 'summary-sidebar' ].length, 1 );
	assert.equal( r[ 'summary-sidebar' ][ 0 ].tag, 'aside' );
	assert.equal( r[ 'primary-button' ].length, 1, 'the link is the cart\'s primary button' );
} );

test( 'control: a page with no order summary has no sidebar', async () => {
	const r = await planted( '<!doctype html><body><main><h1>Hello</h1><p>Nothing to order here.</p></main></body>' );
	assert.deepEqual( r[ 'summary-sidebar' ], [] );
} );
