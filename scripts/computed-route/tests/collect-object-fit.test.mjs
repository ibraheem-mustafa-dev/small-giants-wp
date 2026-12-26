// The walker's object-fit read (scripts/parity/lib/collect.mjs::collectPair). Every element computes `object-fit: fill`, and only a
// picture is drawn by it: a div with a background picture read as `fill` was written to the clone's photo, which it stretched. Headless
// Chromium on local HTML (no site).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROPS, resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

async function fit( html ) {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><body>${ html }</body>` );
	const got = await page.evaluate( collectPair, [ '#t', DEFAULT_PROPS, resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	await page.close();
	return got.styles[ 'object-fit' ];
}

test( 'MUST FAIL: a box with a background picture states no picture fit', async () => {
	assert.equal( await fit( '<div id="t" style="width:200px;height:100px;background:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=) center/cover"></div>' ), undefined );
} );

test( 'a picture keeps the fit it states, and the one it computes', async () => {
	assert.equal( await fit( '<img id="t" alt="" style="width:200px;height:100px;object-fit:cover">' ), 'cover' );
	assert.equal( await fit( '<img id="t" alt="" style="width:200px;height:100px">' ), 'fill' );
} );

test( 'negative control: a video keeps its fit', async () => {
	assert.equal( await fit( '<video id="t" style="width:200px;height:100px;object-fit:contain"></video>' ), 'contain' );
} );
