// A block spaced by its own bottom margin where the draft's parent uses a gap: the pair's `gapSpace` accepts exactly that space
// (lib/compare-state.mjs::compareState).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { collectPair, resolveFinder } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';
import { compareState } from '../lib/compare-state.mjs';
import { readOpts } from '../lib/state-passes.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const PROPS = [ 'margin-bottom', 'margin-top' ];

async function rows( live, gapSpace, width = 375 ) {
	const pair = { name: 'note', draft: '.note', live: '.note', ...( gapSpace ? { gapSpace } : {} ) };
	const read = async ( style ) => {
		const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
		await page.setContent( `<!doctype html><html><body style="margin:0"><div class="note" style="${ style }">Words</div></body></html>` );
		const snap = await page.evaluate( collectPair, [ '.note', PROPS, resolveFinder.toString(), null, null, null, PAINT_SRC, null, readOpts( [ pair ], pair, 'live', () => PROPS ) ] );
		await page.close();
		return { snap: { note: snap }, log: [], structure: null, mainY: 0 };
	};
	const run = { pairs: {} };
	compareState( run, await read( 'margin:0' ), await read( live ), { state: { name: 'rest' }, width, cfg: {}, accept: [], tol: { px: 0.5, box: 2 }, header: false, autoOn: false, pairsFor: () => [ pair ], origins: [], linksSeen: new Set(), allLiveLinks: [], unmatched: [], mispaired: [] } );
	return ( run.pairs.note?.diffs ?? [] ).filter( ( r ) => PROPS.includes( r.key ) && ! r.accepted ).map( ( r ) => r.key );
}

test( 'MUST FAIL: a margin that holds the draft parent gap is no open row', async () => {
	assert.deepEqual( await rows( 'margin:0 0 22px', { 375: 22 } ), [] );
} );

test( 'control: without the space, at another width, at another size or on another side the row stays open', async () => {
	assert.deepEqual( await rows( 'margin:0 0 22px' ), [ 'margin-bottom' ] );
	assert.deepEqual( await rows( 'margin:0 0 22px', { 1440: 22 } ), [ 'margin-bottom' ] );
	assert.deepEqual( await rows( 'margin:0 0 30px', { 375: 22 } ), [ 'margin-bottom' ] );
	assert.deepEqual( await rows( 'margin:22px 0 0', { 375: 22 } ), [ 'margin-top' ] );
} );
