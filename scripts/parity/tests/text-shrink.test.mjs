// The one deliberate text size difference (Spec 48 FR-48-134, lib/text-shrink.mjs): a button label the draft cuts with "…"
// and the clone shrinks to fit is accepted by the walker's pair rows, its word pass and the sweep's word compare; the same
// size difference anywhere else stays a row.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { comparePair } from '../lib/compare.mjs';
import { compareAuto } from '../lib/auto-compare.mjs';
import { collectPair, resolveFinder } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';
import { SHRINK_REASON } from '../lib/text-shrink.mjs';
import { facetDiffs } from '../../computed-route/lib/sweep-visible.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
const PROPS = [ 'font-size', 'line-height', 'font-weight' ];

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( () => browser?.close() );

const ONE = 'display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
const button = ( { size, width = 180, fit = null, weight = 600 } ) => `<a id="n" href="#" style="display:flex;width:${ width }px;height:54px;align-items:center;font-size:${ size }px;line-height:1.5;font-weight:${ weight }"${ fit ? ` data-sgs-text-fit="${ fit }"` : '' }><span style="${ ONE }"${ fit ? ' data-sgs-fitted' : '' }>Become A Trade Customer</span></a>`;
const read = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 400, height: 600 } } );
	await page.setContent( `<!doctype html><body style="margin:0;font-family:monospace">${ html }</body>` );
	const snap = await page.evaluate( collectPair, [ '#n', PROPS, RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	await page.close();
	return snap;
};
const rows = async ( draft, live ) => {
	const diffs = comparePair( { text: false, box: [] }, await read( button( draft ) ), await read( button( live ) ), TOL );
	return Object.fromEntries( diffs.filter( ( r ) => 'style' === r.kind && PROPS.includes( r.key ) ).map( ( r ) => [ r.key, r.accepted ?? null ] ) );
};

test( 'MUST FAIL: a shrunk label under a cut draft label accepts the size and the line height that follows it, and nothing else', async () => {
	assert.deepEqual( await rows( { size: 16 }, { size: 14, fit: '14px', weight: 700 } ), { 'font-size': SHRINK_REASON, 'line-height': SHRINK_REASON, 'font-weight': null } );
} );

test( 'negative controls: not shrunk, a draft label that fits, or a size under the smallest stays a difference', async () => {
	assert.equal( ( await rows( { size: 16 }, { size: 14 } ) )[ 'font-size' ], null, 'the label was not shrunk' );
	assert.equal( ( await rows( { size: 16, width: 400 }, { size: 14, fit: '14px' } ) )[ 'font-size' ], null, 'the draft shows its words whole' );
	assert.equal( ( await rows( { size: 16 }, { size: 12, fit: '14px' } ) )[ 'font-size' ], null, 'under the smallest size' );
} );

const word = ( fs, extra ) => ( { t: 'Trade', x: 10, y: 10, fs, fw: '600', ff: 'a', fst: 'normal', tt: 'none', ls: 'normal', lh: '24px', c: 'rgb(0, 0, 0)', td: 'none', tsh: 'none', ...extra } );
const auto = ( d, l ) => compareAuto( { words: [ d ], controls: [], interactives: [] }, { words: [ l ], controls: [], interactives: [] } ).filter( ( r ) => r.key.startsWith( 'style:font-size' ) ).length;

test( 'MUST FAIL: the word pass accepts the shrunk label\'s size', () => {
	assert.equal( auto( word( '16px', { cut: true } ), word( '14px', { fit: '14px' } ) ), 0 );
	assert.equal( auto( word( '16px' ), word( '14px', { fit: '14px' } ) ), 1, 'control: the draft words are not cut' );
	assert.equal( auto( word( '16px', { cut: true } ), word( '14px' ) ), 1, 'control: not shrunk' );
} );

const facet = ( size, w, extra ) => ( { type: 'words', text: 'Become A Trade Customer', box: { x: 10, y: 10, w, h: 20 }, fade: 1, effects: '', style: { 'font-size': size, 'font-weight': '600', 'font-style': 'normal', 'font-family': 'a', 'letter-spacing': 0, color: [ 0, 0, 0, 1 ], 'text-decoration': 'none', 'text-shadow': 'none' }, ...extra } );
const seen = ( d, l ) => facetDiffs( d, l ).map( ( r ) => r.prop ).filter( ( p ) => [ 'font-size', 'size' ].includes( p ) ).sort();

test( 'MUST FAIL: the sweep accepts the shrunk label\'s size and the width that follows it', () => {
	assert.deepEqual( seen( facet( 16, 220, { cut: true } ), facet( 14, 194, { fit: '14px' } ) ), [] );
	assert.deepEqual( seen( facet( 16, 220 ), facet( 14, 194, { fit: '14px' } ) ), [ 'font-size', 'size' ], 'control: the draft words are not cut' );
} );
