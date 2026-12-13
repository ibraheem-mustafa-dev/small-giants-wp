// Fix card R048 (IN-073): the Indus timeline's date circles. The walker's hover end-state read of a pair whose element is a grid that holds the date circles
// (lib/state-passes.mjs::hoverPass) aims the pointer with collect.mjs::hoverPointOf, which accepts the first of nine points that hits the root or anything
// inside it, so on the draft every point lands on a column DIV (the columns fill the grid), never on a circle. hoverStyles then reads the colour where the
// text is painted (the date, inside the circle), so the hover row is the circle's REST colour (brand blue), which Solve wrote into dateColourHover instead of
// Fill's correct white. Reversible call (the card names three changes): the walker must not hand Solve a hover read taken where the part under read was never
// hovered, so the hover pass either leaves the row unread (hoverUnreached) or reads the part's own hover colour (white). Run on local HTML in headless Chromium.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { HOVER_PROPS, resolveFinder } from '../lib/collect.mjs';
import { hoverPass } from '../lib/state-passes.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

// A 600px grid of two columns that fill it; each column centres a 60px circle holding the year in brand blue; the circle turns blue-on-white on hover (white text on a blue disc).
const CSS = `body{margin:0}#grid{display:grid;grid-template-columns:1fr 1fr;width:600px}.col{display:flex;align-items:center;justify-content:center;height:200px}
.circle{display:flex;align-items:center;justify-content:center;width:60px;height:60px;border-radius:50%;color:rgb(10,126,168);background:#fff;transition:color .1s,background .1s}
.circle:hover{color:rgb(255,255,255);background:rgb(10,126,168)}`;
const HTML = `<!doctype html><html><head><style>${ CSS }</style></head><body><div id="grid"><div class="col"><span class="circle">1962</span></div><div class="col"><span class="circle">1972</span></div></div></body></html>`;

async function hoverRead( html ) {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( html );
	const pairs = [ { name: 'grid', hover: true, hoverWait: 300, draft: '#grid', live: '#grid' } ];
	const snap = { grid: {} };
	await hoverPass( page, pairs, 'draft', snap, { state: {}, h: {}, RESOLVE, full: false, phone: false, cdp: null, propsFor: null } );
	await page.close();
	return snap.grid;
}

test( '(R048, IN-073): the grid\'s hover read is not the date circle\'s resting colour read under a pointer that never touched the circle', async () => {
	const r = await hoverRead( HTML );
	if ( r.hoverUnreached ) {
		return;
	}
	assert.ok( r.hover, 'the grid has a hover read or is marked unreached' );
	assert.equal( r.hover.color, 'rgb(255, 255, 255)', `the hover row's colour is ${ r.hover.color } (the circle's rest colour; the pointer sat on a column, the circle's own hover colour is white)` );
} );

test( 'control: a pair whose element is the circle itself is hovered and reads the circle\'s hover colour', async () => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( HTML );
	const snap = { c: {} };
	await hoverPass( page, [ { name: 'c', hover: true, hoverWait: 300, draft: '#grid .circle', live: '#grid .circle' } ], 'draft', snap, { state: {}, h: {}, RESOLVE, full: false, phone: false, cdp: null, propsFor: null } );
	await page.close();
	assert.equal( snap.c.hover.color, 'rgb(255, 255, 255)' );
} );
