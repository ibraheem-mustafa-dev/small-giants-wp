// The walker reads a property on the part of the block its setting paints (`liveAt`, FR-48-103), against the draft element the pair names.
// A part the page does not draw (a drawer's panel while it is shut: display none, no box) has no draft counterpart at rest, so reading
// it set the clone's declared value beside the value of the draft's other element (the bag button's max-width: none beside the shut
// panel's 460px), and Solve wrote `none` over the right value (EC-306). An undrawn part keeps the pair element's own read, as a part
// the block does not print does; a drawn part is still read where its setting paints.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { readOpts } from '../../parity/lib/state-passes.mjs';
import { comparePair } from '../../parity/lib/compare.mjs';
import { traceRef, elementPath, stampRefs } from '../../parity/lib/ref-trace.mjs';
import { neutralisePass } from '../../parity/lib/neutralise.mjs';
import { openRows } from '../lib/solve-rows.mjs';

const { chromium } = await import( 'playwright' );
const RESOLVE = resolveFinder.toString();
const PANEL = '.sgs-cart__panel';
const PROPS = [ 'max-width' ];
const DRAFT = '<button class="bag" style="max-width:none">Bag</button>';
const PAIR = { name: 'gen-x-0', draft: '.bag', live: '.cr-ref-x-0', liveAt: { 'max-width': PANEL } };
const live = ( panel, attrs = '' ) => `<div class="sgs-cart cr-ref-x-0"><button class="sgs-cart__trigger">Bag</button><dialog class="sgs-cart__panel" ${ attrs } style="max-width:460px;${ panel }"></dialog></div>`;
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );
const open = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	return page;
};
const read = async ( html, side, pair = PAIR ) => {
	const page = await open( html );
	const snap = await page.evaluate( collectPair, [ pair[ side ], PROPS, RESOLVE, 'live' === side ? 'cr-ref-' : null, traceRef.toString(), elementPath.toString(), PAINT_SRC, null, readOpts( [ pair ], pair, side ) ] );
	await page.close();
	return snap;
};
const rowsOf = async ( html ) => {
	const d = await read( DRAFT, 'draft' );
	const l = await read( html, 'live' );
	return { l, rows: stampRefs( comparePair( { text: false, box: [] }, d, l, { px: 0.5, box: 2 } ).filter( ( r ) => PROPS.includes( r.key ) ), l.trace ) };
};

test( 'MUST FAIL: a shut panel is not read: no max-width row sets the draft\'s button against the panel, and Solve is given none', async () => {
	const { l, rows } = await rowsOf( live( '' ) );
	assert.equal( l.styles[ 'max-width' ], 'none', 'the pair element\'s own read' );
	assert.equal( Object.hasOwn( l.trace.partPaths, 'max-width' ), false );
	assert.deepEqual( rows.filter( ( r ) => 'max-width' === r.key ), [] );
	const report = { runs: [ { state: 'rest', width: 1440, pairs: { [ PAIR.name ]: { diffs: rows } } } ] };
	assert.deepEqual( openRows( report ).filter( ( r ) => 'max-width' === r.key ), [] );
} );

test( 'MUST FAIL: a panel inside a hidden ancestor, and a display:contents panel inside one, are undrawn too', async () => {
	const hidden = ( inner ) => `<div class="sgs-cart cr-ref-x-0"><button class="sgs-cart__trigger">Bag</button><div style="display:none">${ inner }</div></div>`;
	const panel = '<div class="sgs-cart__panel" style="max-width:460px">x</div>';
	assert.equal( ( await read( hidden( panel ), 'live' ) ).styles[ 'max-width' ], 'none' );
	assert.equal( ( await read( hidden( panel.replace( 'max-width:460px', 'max-width:460px;display:contents' ) ), 'live' ) ).styles[ 'max-width' ], 'none' );
} );

test( 'MUST FAIL: the inert check sets the value on the element the walker reads, not on a shut panel it cannot move', async () => {
	// The block's own text is aligned by its root; the shut panel holds none, so a value set there would pass a lost alignment as inert.
	const page = await open( '<div class="sgs-cart cr-ref-x-0" style="text-align:left;width:300px"><span>Bag</span><dialog class="sgs-cart__panel"></dialog></div>' );
	const verdict = async ( liveAt ) => ( await neutralisePass( page, [ { name: 'p', live: '.cr-ref-x-0', liveAt } ], { p: { styles: { 'text-align': 'center' } } }, { p: { styles: { 'text-align': 'left' } } }, RESOLVE, PAINT_SRC, 'cr-ref-' ) ).p[ 'text-align' ];
	assert.equal( await verdict( undefined ), 'moves' );
	assert.equal( await verdict( { 'text-align': PANEL } ), 'moves' );
	await page.close();
} );

test( 'negative control: a panel the page draws (open) is still read where its setting paints, and a wrong value there is still a row Solve is given', async () => {
	const { l, rows } = await rowsOf( live( '', 'open' ) );
	assert.equal( l.styles[ 'max-width' ], '460px' );
	assert.deepEqual( l.trace.partPaths[ 'max-width' ], { path: PANEL, tag: 'dialog' } );
	const wrong = rows.find( ( r ) => 'max-width' === r.key );
	assert.deepEqual( [ wrong.draft, wrong.live, wrong.ref, wrong.path ], [ 'none', '460px', 'cr-ref-x-0', PANEL ] );
	const report = { runs: [ { state: 'rest', width: 1440, pairs: { [ PAIR.name ]: { diffs: rows } } } ] };
	assert.deepEqual( openRows( report ).filter( ( r ) => 'max-width' === r.key ).map( ( r ) => r.path ), [ PANEL ] );
} );

test( 'negative control: a part laid out as display:contents inside a drawn block counts as drawn, and a drawn part with no box of its own to read is not skipped', async () => {
	const html = '<div class="sgs-cart cr-ref-x-0"><button class="sgs-cart__trigger">Bag</button><div class="sgs-cart__panel" style="max-width:460px;display:contents"><span>x</span></div></div>';
	const l = await read( html, 'live' );
	assert.equal( l.styles[ 'max-width' ], '460px' );
} );
