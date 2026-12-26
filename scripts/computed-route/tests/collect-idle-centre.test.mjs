// The walker's centring read (scripts/parity/lib/collect.mjs::collectPair, `idleCentre`). A button centres its words by the browser, which
// shows only where the words are narrower than the box: words that fill their box are not moved by it, and the value written to a wider
// bar on the clone moved them. Headless Chromium on local HTML (no site).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC, idleCentring } from '../../parity/lib/paint.mjs';
import { findPartsInPage } from '../lib/fill-part-look-page.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

async function align( html, opts = { idleCentre: true } ) {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><body>${ html }</body>` );
	const got = await page.evaluate( collectPair, [ '#t', [ 'text-align' ], resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true, ...opts } ] );
	const left = await page.evaluate( () => document.querySelector( '#t' ).getAttribute( 'style' ) );
	await page.close();
	return { value: got.styles[ 'text-align' ], style: left };
}

test( 'MUST FAIL: a button that hugs its words states no centring', async () => {
	assert.equal( ( await align( '<button id="t">Order summary</button>' ) ).value, 'start' );
} );

test( 'MUST FAIL: a centred span that hugs its words in a flex row states no centring', async () => {
	assert.equal( ( await align( '<div style="display:flex;text-align:center;width:400px"><span id="t">Total</span></div>' ) ).value, 'start' );
} );

test( 'a button wider than its words keeps its centring, and the page is put back as it was', async () => {
	const got = await align( '<button id="t" style="width:400px">Order summary</button>' );
	assert.equal( got.value, 'center' );
	assert.equal( got.style, 'width:400px' );
} );

test( 'negative control: words in an inline span inside a wider centred box are centred', async () => {
	assert.equal( ( await align( '<p style="text-align:center;width:400px"><span id="t">Total</span></p>' ) ).value, 'center' );
} );

test( 'negative control: words that wrap onto a second, shorter line are centred', async () => {
	assert.equal( ( await align( '<div id="t" style="text-align:center;width:130px">A longer line of words here ok</div>' ) ).value, 'center' );
} );

test( 'without the option the computed value is read', async () => {
	assert.equal( ( await align( '<button id="t">Order summary</button>', {} ) ).value, 'center' );
} );

test( 'MUST FAIL: Fill\'s own read states no alignment where the centring paints nothing, so none is written', async () => {
	assert.equal( ( await align( '<button id="t">Order summary</button>', { idleCentre: 'unread' } ) ).value, undefined );
	assert.equal( ( await align( '<button id="t" style="width:400px">Order summary</button>', { idleCentre: 'unread' } ) ).value, 'center' );
} );

test( 'negative control: a box with no words to measure (a field\'s prompt) keeps its centring', async () => {
	assert.equal( ( await align( '<input id="t" placeholder="Code" style="text-align:center">', { idleCentre: 'unread' } ) ).value, 'center' );
} );

test( 'a part read drops the idle centring of the words in a bar that hugs them, and keeps a real one', async () => {
	const page = await browser.newPage();
	await page.setContent( '<!doctype html><body><button style="display:flex;width:400px"><span class="words">Order summary</span></button><p class="note" style="text-align:center;width:400px">Total</p></body>' );
	const found = await page.evaluate( findPartsInPage, { spec: { parts: { words: { match: { tag: [ 'span' ] } }, note: { match: { tag: [ 'p' ] } } } }, names: [ 'words', 'note' ], props: [ 'text-align' ], pages: {}, pxTol: 0.5, idle: idleCentring.toString() } );
	await page.close();
	assert.equal( found.words[ 0 ].styles[ 'text-align' ], undefined );
	assert.equal( found.note[ 0 ].styles[ 'text-align' ], 'center' );
} );
