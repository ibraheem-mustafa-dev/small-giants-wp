// The walker's shrink read (scripts/parity/lib/collect.mjs::collectPair, `idleShrink`). Every element starts with flex-shrink 1, which
// squeezes it only where a flex box runs out of room: copied onto a block that stops it shrinking, a column then squeezed it.
// Headless Chromium on local HTML (no site).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

async function shrink( html, opts = { idleShrink: true } ) {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><body>${ html }</body>` );
	const got = await page.evaluate( collectPair, [ '#t', [ 'flex-shrink' ], resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true, ...opts } ] );
	const left = await page.evaluate( () => document.querySelector( '#t' ).getAttribute( 'style' ) );
	await page.close();
	return { value: got.styles[ 'flex-shrink' ], style: left };
}

test( 'MUST FAIL: a menu header in a column with room states no shrink', async () => {
	assert.equal( ( await shrink( '<div style="display:flex;flex-direction:column;height:600px"><header id="t" style="height:69px">Menu</header><nav style="height:200px">a</nav></div>' ) ).value, undefined );
} );

test( 'MUST FAIL: a box outside a flex container states no shrink', async () => {
	assert.equal( ( await shrink( '<div><p id="t">Words</p></div>' ) ).value, undefined );
} );

test( 'a row that squeezes it keeps the value, and the page is put back as it was', async () => {
	const got = await shrink( '<div style="display:flex;width:300px"><div id="t" style="width:250px">a</div><div style="width:250px;flex-shrink:0">b</div></div>' );
	assert.equal( got.value, '1' );
	assert.equal( got.style, 'width:250px' );
} );

test( 'negative control: a stated 0 is kept', async () => {
	assert.equal( ( await shrink( '<div style="display:flex"><div id="t" style="flex-shrink:0">a</div></div>' ) ).value, '0' );
} );

test( 'without the option the computed value is read', async () => {
	assert.equal( ( await shrink( '<p id="t">Words</p>', {} ) ).value, '1' );
} );
