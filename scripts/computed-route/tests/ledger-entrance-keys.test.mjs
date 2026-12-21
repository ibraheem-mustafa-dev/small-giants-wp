// The entrance sampler's keys for drawings with no name of their own (parity/lib/entrances.mjs): each is named by the control that holds it and its place
// there, so the draft's icon pairs with the clone's icon of the same control and never with the first drawing of the other page.
// MUST FAIL: every nameless svg keyed `media:svg`, so one block stood for all of them. Negative control: a named picture keeps its name.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { sampleEntrances } from '../../parity/lib/entrances.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const HTML = '<!doctype html><body style="margin:0"><div>'
	+ '<button aria-label="Close menu"><svg width="20" height="20"><path d="M0 0h10"/></svg></button>'
	+ '<a href="#x"><svg width="20" height="20"></svg><svg width="20" height="20"></svg>Basket</a>'
	+ '<svg width="20" height="20" id="loose"></svg>'
	+ '<img alt="Logo" width="20" height="20" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div></body>';

test( 'in Chromium: nameless drawings are keyed by their holder and place; a named picture keeps its own key', async () => {
	const server = http.createServer( ( req, res ) => res.end( HTML ) );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.goto( `http://127.0.0.1:${ server.address().port }/` );
		const out = await sampleEntrances( page, 'draft', { entranceWindow: 200 } );
		const keys = Object.keys( out.blocks );
		assert.ok( keys.includes( 'media:svg in close menu' ) );
		assert.ok( keys.includes( 'media:svg in basket' ) && keys.includes( 'media:svg in basket #2' ), 'two drawings of one control are told apart by their place' );
		assert.ok( keys.includes( 'media:svg' ), 'a drawing no control holds keeps the plain key' );
		assert.ok( keys.includes( 'media:logo' ), 'negative control: a picture with an alt keeps its name' );
		assert.equal( keys.filter( ( k ) => k.startsWith( 'media:svg' ) ).length, 4, 'every drawing is its own block, none collapsed into the first' );
	} finally {
		await browser.close();
		server.close();
	}
} );
