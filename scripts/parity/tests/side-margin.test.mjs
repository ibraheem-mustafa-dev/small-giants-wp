// compare.mjs::comparePair: a side margin is held equal only where it shows nothing: both boxes have the same x and width,
// and on neither side does the margin move anything else (collect.mjs::collectPair `marginShows`).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { comparePair } from '../lib/compare.mjs';
import { collectPair, resolveFinder } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
const PROPS = [ 'margin-left', 'margin-right' ];

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( () => browser?.close() );

const read = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><body style="margin:0;font:16px monospace">${ html }</body>` );
	const before = await page.content();
	const snap = await page.evaluate( collectPair, [ '#n', PROPS, RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	assert.equal( await page.content(), before, 'the page is left as it was' );
	await page.close();
	return snap;
};
// The margin rows, with `n` given `draft` and `live` as its style inside the same markup.
const rows = async ( markup, draft, live ) => comparePair( { text: false }, await read( markup( draft ) ), await read( markup( live ) ), TOL ).filter( ( r ) => r.key.startsWith( 'margin' ) ).map( ( r ) => r.key );

const block = ( s ) => `<div id="n" style="width:400px;height:20px;${ s }">x</div>`;
const icon = ( s ) => `<p><i id="n" style="display:inline-block;width:16px;height:16px;${ s }"></i><span style="display:inline-block">Label</span></p>`;
const nav = ( s ) => `<div style="display:flex;width:600px"><a id="n" style="width:80px;${ s }">Home</a><a style="width:80px">About</a></div>`;
const beforeText = ( s ) => `<div><span id="n" style="display:inline-block;width:40px;${ s }">ab</span>words after it</div>`;
const flexRow = ( s ) => `<div style="display:flex;justify-content:flex-start"><div style="width:100px">a</div><div id="n" style="width:100px;${ s }">b</div><div style="width:100px">c</div></div>`;
const shrink = ( s ) => `<div style="display:inline-block;background:#eee"><div id="n" style="width:100px;${ s }">x</div></div>`;

// Centred by its parent, so an auto margin and no margin at all put the box in the same place.
const centred = ( s ) => `<div style="display:flex;flex-direction:column;align-items:center"><div id="n" style="width:400px;height:20px;${ s }">x</div></div>`;

test( 'MUST FAIL: a side margin that shows nothing is no row (auto in used pixels against a parent that centres)', async () => {
	assert.deepEqual( await rows( centred, 'margin:0 auto', 'margin:0' ), [] );
	assert.deepEqual( await rows( centred, 'margin:0', 'margin:0 auto' ), [] );
} );

test( 'MUST FAIL: an icon\'s margin that pushes the label beside it is a row', async () => {
	assert.deepEqual( await rows( icon, 'margin-right:8px', 'margin-right:0' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: an auto margin that pushes the next nav item is a row', async () => {
	assert.deepEqual( await rows( nav, 'margin-right:auto', 'margin-right:0' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: an inline-block\'s margin before a text node is a row', async () => {
	assert.deepEqual( await rows( beforeText, 'margin-right:12px', 'margin-right:0' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: a margin in a flex row is a row, whichever side has it', async () => {
	assert.deepEqual( await rows( flexRow, 'margin-right:40px', 'margin-right:0' ), [ 'margin-right' ] );
	assert.deepEqual( await rows( flexRow, 'margin-right:0', 'margin-right:40px' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: a margin that widens a shrink-to-fit parent is a row', async () => {
	assert.deepEqual( await rows( shrink, 'margin-right:40px', 'margin-right:0' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: a left margin of one pixel, which moves the box, is a row', async () => {
	assert.deepEqual( await rows( block, 'margin-left:1px', 'margin-left:0' ), [ 'margin-left' ] );
} );

test( 'MUST FAIL: a box of another width keeps its margin row', async () => {
	const fill = ( s ) => `<div style="width:500px"><div id="n" style="height:20px;${ s }">x</div></div>`;
	assert.deepEqual( await rows( fill, 'margin-right:40px', 'margin-right:0' ), [ 'margin-right' ] );
} );

test( 'MUST FAIL: a side with no proof keeps the row', async () => {
	const d = await read( centred( 'margin:0 auto' ) );
	const l = await read( centred( 'margin:0' ) );
	delete l.marginShows;
	assert.deepEqual( comparePair( { text: false }, d, l, TOL ).filter( ( r ) => r.key.startsWith( 'margin' ) ).map( ( r ) => r.key ), [ 'margin-left', 'margin-right' ] );
} );
