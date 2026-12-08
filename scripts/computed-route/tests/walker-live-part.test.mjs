// The walker reads a property on the part of the block its setting paints (FR-48-103): a container paints its padding on its
// inner band, so a read of the wrapper says 0px for a written 12px. Fill names the part per property on the pair (`liveAt`,
// lib/fill-config.mjs::liveReads), the walker reads it there (parity/lib/collect.mjs::collectPair) and the row names that part.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { readOpts } from '../../parity/lib/state-passes.mjs';
import { comparePair } from '../../parity/lib/compare.mjs';
import { traceRef, elementPath, stampRefs } from '../../parity/lib/ref-trace.mjs';
import { neutralisePass } from '../../parity/lib/neutralise.mjs';
import { liveReads, walkerConfigs } from '../lib/fill-config.mjs';
import { configText } from '../lib/pairs.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const { chromium } = await import( 'playwright' );
const RESOLVE = resolveFinder.toString();
const PROPS = [ 'padding-top', 'padding-left', 'column-gap', 'background-color', 'text-align' ];
const INNER = '.sgs-container__inner';
const DRAFT = '<div class="card" style="padding:12px;display:flex;gap:12px"><a href="#">One</a><a href="#">Two</a></div>';
const live = ( inner, wrapper = '' ) => `<div class="sgs-container cr-ref-x-0" style="${ wrapper }"><div class="sgs-container__inner" style="${ inner }"><a href="#">One</a><a href="#">Two</a></div></div>`;
const PAIR = { name: 'gen-x-0', draft: '.card', live: '.cr-ref-x-0', liveAt: { 'padding-top': INNER, 'padding-left': INNER } };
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
const padRows = ( d, l ) => comparePair( { text: false, box: [] }, d, l, { px: 0.5, box: 2 } ).filter( ( r ) => /padding/.test( r.key ) );

test( 'MUST FAIL: a padding painted on the inner band matches the draft, where the wrapper\'s read is a false row', async () => {
	const d = await read( DRAFT, 'draft' );
	const l = await read( live( 'padding:12px;display:flex;gap:12px' ), 'live' );
	assert.equal( l.styles[ 'padding-top' ], '12px' );
	assert.deepEqual( padRows( d, l ), [] );
	const plain = { ...PAIR, liveAt: undefined };
	assert.deepEqual( padRows( d, await read( live( 'padding:12px' ), 'live', plain ) ).map( ( r ) => r.key ), [ 'padding-top', 'padding-left' ] );
} );

test( 'MUST FAIL: a lost padding still raises its row, on the part that should paint it', async () => {
	const d = await read( DRAFT, 'draft' );
	const l = await read( live( 'padding:0' ), 'live' );
	const rows = stampRefs( padRows( d, l ), l.trace );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.draft, r.live, r.ref, r.path ] ), [ [ 'padding-top', '12px', '0px', 'cr-ref-x-0', INNER ], [ 'padding-left', '12px', '0px', 'cr-ref-x-0', INNER ] ] );
	// The enclosing block's view of the same row names the part too.
	const nested = await read( `<div class="sgs-hero cr-ref-x-9">${ live( 'padding:0' ) }</div>`, 'live' );
	const [ row ] = stampRefs( padRows( d, nested ), nested.trace );
	assert.deepEqual( row.owners.map( ( o ) => [ o.ref, o.path, o.tag ] ), [ [ 'cr-ref-x-9', `.sgs-container > ${ INNER }`, 'div' ] ] );
} );

test( 'negative control: a property with no part named, and a part the block does not print, keep the wrapper\'s read', async () => {
	const one = await read( live( 'padding:12px' ), 'live', { ...PAIR, liveAt: { 'padding-left': INNER } } );
	assert.deepEqual( [ one.styles[ 'padding-top' ], one.styles[ 'padding-left' ] ], [ '0px', '12px' ] );
	const none = await read( live( 'padding:12px', 'padding:3px' ), 'live', { ...PAIR, liveAt: { 'padding-top': '.sgs-container__missing' } } );
	assert.equal( none.styles[ 'padding-top' ], '3px' );
	const unread = await read( live( 'padding:12px' ), 'live', { ...PAIR, liveAt: { 'padding-right': INNER } } );
	assert.equal( unread.styles[ 'padding-right' ], undefined );
	assert.equal( Object.hasOwn( unread.trace.partPaths, 'padding-right' ), false );
} );

test( 'negative control: a container that prints no band of its own never reads the band of a container inside it', async () => {
	const l = await read( `<div class="sgs-container cr-ref-x-0">${ live( 'padding:40px' ).replace( 'cr-ref-x-0', 'cr-ref-x-1' ) }</div>`, 'live' );
	assert.equal( l.styles[ 'padding-top' ], '0px' );
} );

test( 'negative control: a ground keeps the element that paints it, whatever part is named', async () => {
	const l = await read( live( 'background-color:rgb(1,2,3)', 'background-color:rgb(9,9,9)' ), 'live', { ...PAIR, liveAt: { 'background-color': INNER } } );
	assert.equal( l.styles[ 'background-color' ], 'rgb(9, 9, 9)' );
	assert.deepEqual( l.trace.partPaths, {} );
} );

test( 'MUST FAIL: the live read alone takes liveAt', () => {
	assert.deepEqual( readOpts( [ PAIR ], PAIR, 'live' ).liveAt, PAIR.liveAt );
	assert.equal( readOpts( [ PAIR ], PAIR, 'draft' ).liveAt, undefined );
} );

test( 'MUST FAIL: the inert check sets the draft value on the part the property was read on', async () => {
	// The part aligns its own text, so a value set on the wrapper would move nothing and pass the lost alignment as inert.
	const page = await open( '<div class="sgs-container cr-ref-x-0"><div class="sgs-container__inner" style="text-align:left">One</div></div>' );
	const verdict = async ( liveAt ) => ( await neutralisePass( page, [ { name: 'p', live: '.cr-ref-x-0', liveAt } ], { p: { styles: { 'text-align': 'center' } } }, { p: { styles: { 'text-align': 'left' } } }, RESOLVE, PAINT_SRC, 'cr-ref-' ) ).p[ 'text-align' ];
	assert.equal( await verdict( undefined ), 'inert' );
	assert.equal( await verdict( { 'text-align': INNER } ), 'moves' );
	await page.close();
} );

// The setting record of a container, as calFor gives it: padding on the inner band, the outer margin on the wrapper.
const CAL = { settings: {
	padding: { slot: INNER, slots: [ INNER ], property: 'padding', state: null },
	margin: { slot: '', slots: [ '' ], property: 'margin', state: null },
}, elements: {} };
const skeleton = () => [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: 'p', attributes: {} } ] } ];
const prepared = () => {
	const tree = cleanTree( skeleton() );
	addRefs( tree, 'fx' );
	return { nodes: skeletonNodes( skeleton() ), tree };
};
const calFor = ( block ) => ( 'sgs/container' === block ? CAL : null );
const W = ( prop, attr, extra = {} ) => ( { node: 'cr-ref-fx-0', block: 'sgs/container', slot: '', prop, attr, how: 'single', ...extra } );

test( 'MUST FAIL: Fill\'s generated config names the part on the pair whose setting it wrote, and on no other pair', () => {
	const cfg = walkerConfigs( { surface: 'fx', ...prepared(), draftUrl: 'http://d/', liveUrl: 'http://l/', writes: [ W( 'padding-top', 'padding' ), W( 'margin-top', 'margin' ) ], calFor } ).fullText;
	const lines = cfg.split( '\n' ).filter( ( l ) => l.includes( 'name: "gen-' ) );
	assert.match( lines[ 0 ], /liveAt: \{"padding-top":"\.sgs-container__inner"\} \},$/ );
	assert.doesNotMatch( lines[ 1 ], /liveAt/ );
} );

test( 'negative control: a hover write, another block\'s write and a pair on a part of the block name no part', () => {
	const pairs = [ { ref: 'cr-ref-fx-0', draft: 'main' }, { ref: 'cr-ref-fx-0', slot: '.s', draft: 'b' } ];
	const at = ( writes ) => liveReads( pairs, { ...prepared(), writes, calFor } ).map( ( p ) => p.liveAt ?? null );
	assert.deepEqual( at( [ W( 'padding-top', 'padding' ) ] ), [ { 'padding-top': INNER }, null ] );
	assert.deepEqual( at( [ W( 'padding-top', 'padding', { state: 'hover' } ) ] ), [ null, null ] );
	assert.deepEqual( at( [ W( 'padding-top', 'padding', { node: 'cr-ref-fx-1' } ) ] ), [ null, null ] );
	assert.doesNotMatch( configText( 'b.mjs', 's', pairs ), /liveAt/ );
} );
