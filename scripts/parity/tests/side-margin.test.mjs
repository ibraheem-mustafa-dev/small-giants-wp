// compare.mjs::comparePair: a side margin counts as equal when both boxes have the same x and width, however each side
// writes it (auto, or the pixels it computes to); one that moves or narrows the box stays a row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { comparePair } from '../lib/compare.mjs';
import { collectPair, resolveFinder } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
const PROPS = [ 'margin-left', 'margin-right', 'margin-top' ];

const margins = async ( draft, live ) => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
		const read = async ( style ) => {
			await page.setContent( `<body style="margin:0"><div id="n" style="width:400px;height:20px;${ style }">x</div></body>` );
			return page.evaluate( collectPair, [ '#n', PROPS, RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
		};
		return comparePair( { text: false }, await read( draft ), await read( live ), TOL ).filter( ( r ) => r.key.startsWith( 'margin' ) ).map( ( r ) => r.key );
	} finally {
		await browser.close();
	}
};

test( 'a side margin that shows nothing is no row', async () => {
	assert.deepEqual( await margins( 'margin:0 auto', 'margin:0 300px' ), [] );
	assert.deepEqual( await margins( 'margin-left:0', 'margin-left:0;margin-right:40px' ), [] );
} );

test( 'MUST FAIL: a side margin that moves or narrows the box, and any top margin, stay rows', async () => {
	assert.deepEqual( await margins( 'margin-left:40px', 'margin-left:0' ), [ 'margin-left' ] );
	assert.deepEqual( await margins( 'width:auto;margin-right:40px', 'width:auto;margin-right:0' ), [ 'margin-right' ] );
	assert.deepEqual( await margins( 'margin-top:10px', 'margin-top:0' ), [ 'margin-top' ] );
} );
