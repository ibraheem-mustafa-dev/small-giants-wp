// `text-wrap` is a text property: it is read from the element that holds the words (collect.mjs::collectPair), as colour and
// line height are, so a wrap set on a row's words span is not lost to the row around it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const read = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 600, height: 400 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	const out = await page.evaluate( collectPair, [ '#t', [ 'text-wrap', 'color' ], RESOLVE, null, null, null, PAINT_SRC, null ] );
	await page.close();
	return out.styles[ 'text-wrap' ];
};
const words = 'Free UK delivery over seventy five pounds, returns within thirty days';

test( 'MUST FAIL: a wrap set on the words span of a row is read from that span', async () => {
	assert.equal( await read( `<div id="t" style="display:flex;gap:8px"><i style="width:8px;height:8px"></i><span style="text-wrap:pretty">${ words }</span></div>` ), 'pretty' );
} );

test( 'a row whose words carry no wrap of their own still reads the row wrap, and a plain row reads wrap', async () => {
	assert.equal( await read( `<div id="t" style="display:flex;text-wrap:balance"><span>${ words }</span></div>` ), 'balance' );
	assert.equal( await read( `<div id="t" style="display:flex"><span>${ words }</span></div>` ), 'wrap' );
} );

test( 'a row of cards whose first label alone never breaks reads the row wrap, not the label', async () => {
	const card = `<div><span style="white-space:nowrap">Brand</span><p>${ words }</p></div>`;
	assert.equal( await read( `<div id="t" style="display:flex">${ card }${ card }</div>` ), 'wrap' );
} );

test( 'a tick after the line does not stop the words wrap being read', async () => {
	assert.equal( await read( `<div id="t" style="display:flex;gap:8px"><span style="text-wrap:pretty">${ words }</span><i>\u2713</i></div>` ), 'pretty' );
} );
