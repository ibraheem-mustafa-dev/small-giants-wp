// R049 (IN-045): a draft button that paints nothing itself, its 40px ring child carrying the border, read against a live
// clickable that paints on its own box: the paint style rows (border, radius) belong to the part holding the ring, so
// comparePair gives no border or radius row on the pair's root (compare.mjs::comparePair, collect.mjs::collectPair paintBox).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROPS, resolveFinder, collectPair } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';
import { comparePair } from '../lib/compare.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const read = async ( html, finder ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0;background:#222">${ html }</body></html>` );
	const out = await page.evaluate( collectPair, [ finder, DEFAULT_PROPS, RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	await page.close();
	return out;
};
const DRAFT = `<button id="b" style="display:flex;align-items:center;gap:8px;border:0;padding:0;background:none;height:40px;color:#fff">Back to top<span id="ring" style="width:40px;height:40px;border:1px solid rgba(255,255,255,.4);border-radius:50%;box-sizing:border-box"></span></button>`;
const LIVE = `<a id="b" href="#" style="display:flex;align-items:center;gap:8px;border:0;padding:0;height:40px;color:#fff">Back to top<span id="ring" style="width:40px;height:40px;box-sizing:border-box"></span></a>`;
const PAINT_ROW = /^(border|border-radius|background)/;

test( '(R049, IN-045): the draft ring child\'s border is no row on the live root that paints nothing', async () => {
	const d = await read( DRAFT, '#b' );
	const l = await read( LIVE, '#b' );
	assert.equal( d.paintBox?.own, true, 'draft: a button with words of its own is not painted by the ring beside them' );
	assert.equal( l.paintBox?.own, true, 'live: the root paints on its own box' );
	const rows = comparePair( { text: false, box: [] }, d, l, TOL ).filter( ( r ) => 'style' === r.kind && PAINT_ROW.test( r.key ) );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.draft, r.live ] ), [], 'a ring border belongs to the ring part, not the root' );
} );

test( 'control: both sides painting on their own box still compare their border', async () => {
	const own = ( b ) => `<a id="b" href="#" style="display:flex;height:40px;width:128px;border:${ b };color:#fff"><span>Back to top</span></a>`;
	const d = await read( own( '1px solid rgb(255,255,255)' ), '#b' );
	const l = await read( own( '0 none' ), '#b' );
	const rows = comparePair( { text: false, box: [] }, d, l, TOL ).filter( ( r ) => 'style' === r.kind && /^border-top-width$/.test( r.key ) );
	assert.equal( rows.length, 1 );
} );
