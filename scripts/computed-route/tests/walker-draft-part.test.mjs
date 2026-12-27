// A property the block paints on one of its parts is compared with the draft's own element for that part (`draftAt`,
// lib/fill-config.mjs::liveReads, lib/origin-pairs.mjs::ownPartFinder), and with the draft's root where the draft draws no such
// element or the live block did not print the part (parity/lib/state-passes.mjs::samePlace).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { readOpts, samePlace } from '../../parity/lib/state-passes.mjs';
import { comparePair } from '../../parity/lib/compare.mjs';
import { traceRef, elementPath } from '../../parity/lib/ref-trace.mjs';
import { liveReads } from '../lib/fill-config.mjs';
import { ownPartFinder } from '../lib/origin-pairs.mjs';
import { configText } from '../lib/pairs.mjs';

const { chromium } = await import( 'playwright' );
const PROPS = [ 'max-width' ];
const INTRO = '.sgs-q__intro';
const DRAFT = '<section class="q"><h2>Which?</h2><p class="intro" style="max-width:300px">Some words that say why</p></section>';
const live = ( max, intro = true ) => `<div class="sgs-q cr-ref-x-0"><h2>Which?</h2>${ intro ? `<p class="sgs-q__intro" style="max-width:${ max }">Some words that say why</p>` : '' }</div>`;
const PAIR = { name: 'gen-x-0', draft: '.q', live: '.cr-ref-x-0', liveAt: { 'max-width': INTRO }, draftAt: { 'max-width': '.q .intro' } };
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );
const read = async ( html, side, pair ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	const snap = await page.evaluate( collectPair, [ pair[ side ], PROPS, resolveFinder.toString(), 'live' === side ? 'cr-ref-' : null, traceRef.toString(), elementPath.toString(), PAINT_SRC, null, readOpts( [ pair ], pair, side ) ] );
	await page.close();
	return snap;
};
const rows = async ( liveHtml, pair = PAIR, draftHtml = DRAFT ) => {
	const [ d, l ] = [ await read( draftHtml, 'draft', pair ), await read( liveHtml, 'live', pair ) ];
	samePlace( d, l );
	return comparePair( { text: false, box: [] }, d, l, { px: 0.5, box: 2 } ).filter( ( r ) => 'max-width' === r.key ).map( ( r ) => [ r.draft, r.live ] );
};

test( 'MUST FAIL: a part is compared with the draft\'s own element for it, never with the whole draft block', async () => {
	assert.deepEqual( await rows( live( '300px' ) ), [], 'the same width is no difference' );
	assert.deepEqual( await rows( live( 'none' ) ), [ [ '300px', 'none' ] ], 'a lost limit is one' );
	assert.deepEqual( await rows( live( '300px' ), { ...PAIR, draftAt: undefined } ), [ [ 'none', '300px' ] ], 'without the draft part the limit reads as a fault' );
} );

test( 'MUST FAIL: where the live block prints no such part, both sides keep their root', async () => {
	assert.deepEqual( await rows( live( '300px', false ) ), [] );
} );

test( 'a draft part that is not drawn keeps the draft root\'s own value', async () => {
	assert.deepEqual( await rows( live( 'none' ), PAIR, '<section class="q"><h2>Which?</h2></section>' ), [] );
} );

const node = ( targets ) => ( { index: 0, name: 'sgs/q', node: { draftRef: targets[ 0 ].finder }, targets } );
const at = ( finder, slot = '' ) => ( { slot, finder } );
const inventory = { elements: [ [ 'R/1', null ], [ 'R/2#0', 'R/1' ], [ 'R/3#0', 'R/2#0' ], [ 'R/2#1', 'R/1' ], [ 'R/3#1', 'R/2#1' ], [ 'R/2#2', 'R/1' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) ) };

test( 'MUST FAIL: the draft part is the node\'s own copy\'s, and none where it shares the root\'s element or the copy lacks it', () => {
	const part = at( { tpl: 'R/3#0' }, INTRO );
	assert.deepEqual( ownPartFinder( node( [ at( { tpl: 'R/2#0' } ), part ] ), INTRO, inventory ), { tpl: 'R/3#0' } );
	assert.deepEqual( ownPartFinder( node( [ at( { tpl: 'R/2#1' } ), part ] ), INTRO, inventory ), { tpl: 'R/3#1' } );
	assert.equal( ownPartFinder( node( [ at( { tpl: 'R/2#2' } ), part ] ), INTRO, inventory ), null );
	assert.equal( ownPartFinder( node( [ at( { tpl: 'R/2#0' } ), at( { tpl: 'R/2#0' }, INTRO ) ] ), INTRO, inventory ), null );
	assert.equal( ownPartFinder( node( [ at( { tpl: 'R/2#0' } ) ] ), INTRO, inventory ), null );
} );

test( 'MUST FAIL: Fill names the draft part on the pair and the walker config carries it; a band the draft has no element for names none', () => {
	const cal = { settings: { introWidth: { slot: INTRO, slots: [ INTRO ], property: 'max-width', state: null } }, elements: { '': { 375: { 'max-width': 'none' } }, [ INTRO ]: { 375: { 'max-width': '56ch' } } } };
	const tree = [ { name: 'sgs/q', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const pairs = ( targets ) => liveReads( [ { ref: 'cr-ref-x-0', draft: '.q' } ], { nodes: [ node( targets ) ], tree, writes: [], calFor: () => cal } );
	const withPart = pairs( [ at( '.q' ), at( '.q .intro', INTRO ) ] );
	assert.deepEqual( [ withPart[ 0 ].liveAt, withPart[ 0 ].draftAt ], [ { 'max-width': INTRO }, { 'max-width': '.q .intro' } ] );
	assert.match( configText( 'x.base.mjs', 'x', withPart ), /draftAt: \{"max-width":"\.q \.intro"\}/ );
	assert.equal( pairs( [ at( '.q' ) ] )[ 0 ].draftAt, undefined );
} );
