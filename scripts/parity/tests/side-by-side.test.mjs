// report.mjs::sideBySide joins a run's draft and live screenshots into one picture. A walk at 375px takes its screenshots at
// three device pixels, so a long page's shot runs to about 30 megapixels; Chromium's img.decode() refuses such an image
// (EncodingError) while the page still draws it, and a refused decode stopped five Eye Care walks on 17 December. The pair is
// drawn here from two planted tall shots and read back: both halves carry their own colour, not the page's red ground.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { sideBySide } from '../lib/report.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
let dir;
before( async () => {
	browser = await chromium.launch( { headless: true } );
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'side-by-side-' ) );
} );
after( async () => {
	await browser?.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

// A full-page shot of a plain page `height` CSS pixels tall at `scale` device pixels, painted one colour.
async function shot( name, colour, height, scale ) {
	const page = await browser.newPage( { viewport: { width: 375, height: 800 }, deviceScaleFactor: scale } );
	await page.setContent( `<body style="margin:0;background:${ colour }"><div style="height:${ height }px"></div></body>` );
	const file = path.join( dir, name );
	await page.screenshot( { path: file, fullPage: true } );
	await page.close();
	return file;
}

// The colour at CSS point (x, y) of a PNG, read in the browser.
async function colourAt( file, x, y ) {
	const page = await browser.newPage();
	const out = await page.evaluate( async ( { uri, x, y } ) => {
		const img = new Image();
		img.src = uri;
		await new Promise( ( done ) => ( img.onload = done ) );
		const c = document.createElement( 'canvas' );
		c.width = 1;
		c.height = 1;
		c.getContext( '2d' ).drawImage( img, x, y, 1, 1, 0, 0, 1, 1 );
		return [ ...c.getContext( '2d' ).getImageData( 0, 0, 1, 1 ).data ].slice( 0, 3 );
	}, { uri: 'data:image/png;base64,' + fs.readFileSync( file ).toString( 'base64' ), x, y } );
	await page.close();
	return out;
}

test( 'MUST FAIL: a 375px pair of 30-megapixel shots is joined, each half drawn in its own colour', async () => {
	const draft = await shot( 'draft.png', 'rgb(0, 128, 0)', 9000, 3 );
	const live = await shot( 'live.png', 'rgb(0, 0, 255)', 9000, 3 );
	const out = path.join( dir, 'pair.png' );
	await sideBySide( browser, draft, live, out, 375 );
	assert.ok( fs.existsSync( out ), 'the pair is written' );
	assert.deepEqual( await colourAt( out, 10, 8000 ), [ 0, 128, 0 ], 'the draft half is drawn low down the page' );
	assert.deepEqual( await colourAt( out, 375 + 24 + 10, 8000 ), [ 0, 0, 255 ], 'the live half is drawn low down the page' );
} );

test( 'control: a short pair is joined as before', async () => {
	const draft = await shot( 'draft-short.png', 'rgb(0, 128, 0)', 900, 1 );
	const live = await shot( 'live-short.png', 'rgb(0, 0, 255)', 900, 1 );
	const out = path.join( dir, 'pair-short.png' );
	await sideBySide( browser, draft, live, out, 375 );
	assert.deepEqual( await colourAt( out, 10, 100 ), [ 0, 128, 0 ] );
	assert.deepEqual( await colourAt( out, 375 + 24 + 10, 100 ), [ 0, 0, 255 ] );
} );

test( 'MUST FAIL: a screenshot that is not an image stops the pair instead of leaving a blank half', async () => {
	const draft = await shot( 'draft-ok.png', 'rgb(0, 128, 0)', 900, 1 );
	const live = path.join( dir, 'live-corrupt.png' );
	fs.writeFileSync( live, 'not a png' );
	const out = path.join( dir, 'pair-corrupt.png' );
	await assert.rejects( sideBySide( browser, draft, live, out, 375 ), /live-corrupt\.png did not load as an image/ );
	assert.equal( fs.existsSync( out ), false, 'no pair is written' );
} );
