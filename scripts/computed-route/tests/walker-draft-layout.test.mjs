// A split hero draws the grid its draft held in a wrapper, so the hero's gap and tracks are compared with that wrapper, where Fill
// read them, not with the draft section around it (a block, which shows no gap: Indus inner-page banners read 0px). The pair names the wrapper
// (`draftLayoutAt`, lib/fill-config.mjs::liveReads) and the draft read alone takes it (parity/lib/collect.mjs::collectPair `layoutAt`).
// Mutation list: tests/walker-draft-layout.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { readOpts } from '../../parity/lib/state-passes.mjs';
import { traceRef, elementPath } from '../../parity/lib/ref-trace.mjs';
import { liveReads } from '../lib/fill-config.mjs';
import { configText } from '../lib/pairs.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const { chromium } = await import( 'playwright' );
const PROPS = [ 'column-gap', 'row-gap', 'padding-top', 'background-color' ];
const DRAFT = ( grid = '' ) => `<section style="padding:44px;background:rgb(1,2,3)"><div><nav>Home</nav><div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:72px;padding:5px;${ grid }"><div>Text</div><div>Picture</div></div></div></section>`;
const LIVE = '<section class="cr-ref-x-0" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:44px"><div>Text</div><div class="grid" style="display:grid;gap:99px"><i>a</i><i>b</i></div></section>';
const PAIR = { name: 'gen-x-0', draft: 'section', live: '.cr-ref-x-0', draftLayoutAt: '.grid' };
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );
const read = async ( html, side, pair = PAIR ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	const snap = await page.evaluate( collectPair, [ pair[ side ], PROPS, resolveFinder.toString(), 'live' === side ? 'cr-ref-' : null, traceRef.toString(), elementPath.toString(), PAINT_SRC, null, readOpts( [ pair ], pair, side ) ] );
	await page.close();
	return snap.styles;
};

test( 'MUST FAIL: the draft\'s gap is read on the named wrapper; its padding and ground stay the section\'s', async () => {
	const s = await read( DRAFT(), 'draft' );
	assert.deepEqual( [ s[ 'column-gap' ], s[ 'row-gap' ] ], [ '72px', '72px' ] );
	assert.deepEqual( [ s[ 'padding-top' ], s[ 'background-color' ] ], [ '44px', 'rgb(1, 2, 3)' ] );
} );

test( 'control: the live side never takes it, even where a part answers to the same finder', async () => {
	assert.equal( ( await read( LIVE, 'live' ) )[ 'column-gap' ], '10px' );
	assert.equal( readOpts( [ PAIR ], PAIR, 'live' ).layoutAt, undefined );
} );

test( 'control: a wrapper that is not drawn at this width, or not on the page, leaves the section\'s own layout', async () => {
	const own = ( await read( DRAFT(), 'draft', { ...PAIR, draftLayoutAt: undefined } ) )[ 'column-gap' ];
	// A wrapper found by its place in the draft is found hidden too, unlike one found by a selector.
	const byPlace = { ...PAIR, draftLayoutAt: { js: '( root ) => root.querySelector( ".grid" )' } };
	const lays = ( grid ) => DRAFT( grid ).replace( 'padding:44px', 'display:flex;gap:10px;padding:44px' ).replace( '<div><nav>', '<p>One</p><div><nav>' );
	assert.equal( ( await read( lays( 'display:none;' ), 'draft', byPlace ) )[ 'column-gap' ], '10px' );
	assert.equal( ( await read( lays( '' ), 'draft', byPlace ) )[ 'column-gap' ], '72px' );
	assert.equal( ( await read( DRAFT(), 'draft', { ...PAIR, draftLayoutAt: '.missing' } ) )[ 'column-gap' ], own );
	assert.notEqual( own, '72px' );
} );

test( 'MUST FAIL: Fill names the wrapper on the pair of the block it was recorded for, and the generated config carries it', () => {
	const skeleton = [ { name: 'sgs/hero', draftRef: 'section', draftHostWrappers: { grid: '.grid' }, attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: 'p', attributes: {} } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const pairs = liveReads( [ { ref: 'cr-ref-fx-0', draft: 'section' }, { ref: 'cr-ref-fx-1', draft: 'p' } ], { nodes: skeletonNodes( skeleton ), tree, writes: [], calFor: () => null } );
	assert.deepEqual( pairs.map( ( p ) => p.draftLayoutAt ?? null ), [ '.grid', null ] );
	const lines = configText( 'b.mjs', 's', pairs ).split( '\n' ).filter( ( l ) => l.includes( 'name: "gen-' ) );
	assert.match( lines[ 0 ], /draftLayoutAt: "\.grid"/ );
	assert.doesNotMatch( lines[ 1 ], /draftLayoutAt/ );
} );
