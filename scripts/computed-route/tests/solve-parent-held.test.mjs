// Solve leaves a property Fill settled `parent-held` on a block's root to the block above that draws it (solve.mjs::writeRound
// `heldBy`, carried by the walker config pair's `held`, lib/fill-config.mjs::liveReads). Real case, Mama's Contact FAQ
// 2026-12-09: Fill left the answer padding to the accordion's contentPadding, and Solve, reading the answer text's own padding as
// 0px against the draft's 20px, wrote it back on two of the four texts, so their answers sat 42px in again.
// Run: node tools/run-tests.mjs tests/solve-parent-held.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeRound } from '../solve.mjs';
import { holdsOf } from '../lib/solve-holds.mjs';
import { liveReads, walkerConfigs } from '../lib/fill-config.mjs';
import { configText } from '../lib/pairs.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const cal = () => ( { elements: { '': {} }, settings: { fontSize: { slot: '', property: 'font-size' } } } );
const tree = () => [ { name: 'sgs/heading', attributes: { className: 'cr-ref-h-1', content: 'Hi' } } ];
const row = ( path = '' ) => ( { kind: 'style', key: 'font-size', draft: '15px', live: '18px', ref: 'cr-ref-h-1', path } );
const runAt = ( width, diffs ) => ( { state: 'opening', width, pairs: { head: { draft: { styles: { 'font-size': '15px' } }, diffs } } } );
const report = ( path ) => ( { runs: [ 375, 768, 1440 ].map( ( w ) => runAt( w, [ row( path ) ] ) ) } );
const opts = { db, snapshot, log: [], stateMap: { opening: null }, calFor: cal, round: 1 };
const held = ( name, props ) => holdsOf( [ { name, held: props } ] );

test( 'MUST FAIL: a property the pair holds for a block above is not written, and its gap names the holder', () => {
	const r = writeRound( report(), tree(), { ...opts, heldBy: held( 'head', { 'font-size': 'sgs/accordion contentPadding' } ) } );
	assert.equal( r.writes.length, 0 );
	const gap = Object.values( r.gaps )[ 0 ];
	assert.equal( gap.gap, 'parent-held' );
	assert.match( gap.detail, /contentPadding/ );
} );

test( 'negative control: another pair, another property or a part of the block is written as before', () => {
	assert.equal( writeRound( report(), tree(), { ...opts, heldBy: held( 'other', { 'font-size': 'x' } ) } ).writes.length, 1 );
	assert.equal( writeRound( report(), tree(), { ...opts, heldBy: held( 'head', { color: 'x' } ) } ).writes.length, 1 );
	assert.equal( writeRound( report(), tree(), { ...opts } ).writes.length, 1, 'no heldBy at all' );
	const part = writeRound( report( '.inner' ), tree(), { ...opts, heldBy: held( 'head', { 'font-size': 'x' } ) } );
	assert.ok( Object.values( part.gaps ).every( ( g ) => 'parent-held' !== g.gap ), 'a row on a part of the block is not the block root' );
} );

const skeleton = () => [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: 'p', attributes: {} } ] } ];
const prepared = () => {
	const t = cleanTree( skeleton() );
	addRefs( t, 'fx' );
	return { nodes: skeletonNodes( skeleton() ), tree: t };
};
const S = ( extra = {} ) => ( { node: 'cr-ref-fx-1', block: 'sgs/text', slot: '', property: 'padding-left', value: '20px', reason: 'parent-held', detail: 'sgs/container cr-ref-fx-0 wrote this', ...extra } );

test( 'MUST FAIL: a block-root pair carries the properties Fill settled parent-held on it, into the generated config', () => {
	const pairs = [ { ref: 'cr-ref-fx-0', draft: 'main' }, { ref: 'cr-ref-fx-1', draft: 'p' } ];
	const out = liveReads( pairs, { ...prepared(), writes: [], calFor: () => null, settled: [ S() ] } );
	assert.equal( out[ 0 ].held, undefined );
	assert.deepEqual( out[ 1 ].held, { 'padding-left': 'sgs/container cr-ref-fx-0 wrote this' } );
	assert.match( configText( 'b.mjs', 's', out ), /held: \{"padding-left":"sgs\/container cr-ref-fx-0 wrote this"\} \},/ );
	const cfg = walkerConfigs( { surface: 'fx', ...prepared(), draftUrl: 'http://d/', liveUrl: 'http://l/', writes: [], settled: [ S() ], calFor: () => null } ).fullText;
	assert.match( cfg, /held: \{"padding-left"/ );
} );

test( 'negative control: another reason, a part slot, a state row, another node or a part pair carry nothing', () => {
	const pairs = [ { ref: 'cr-ref-fx-1', draft: 'p' }, { ref: 'cr-ref-fx-1', slot: '.s', draft: 'b' } ];
	const at = ( rows ) => liveReads( pairs, { ...prepared(), writes: [], calFor: () => null, settled: rows } ).map( ( p ) => p.held ?? null );
	assert.deepEqual( at( [ S( { reason: 'child-held' } ) ] ), [ null, null ] );
	assert.deepEqual( at( [ S( { slot: '.x' } ) ] ), [ null, null ] );
	assert.deepEqual( at( [ S( { state: 'hover' } ) ] ), [ null, null ] );
	assert.deepEqual( at( [ S( { node: 'cr-ref-fx-0' } ) ] ), [ null, null ] );
	assert.deepEqual( at( [ S() ] ), [ { 'padding-left': 'sgs/container cr-ref-fx-0 wrote this' }, null ] );
	assert.doesNotMatch( configText( 'b.mjs', 's', pairs ), /held/ );
} );
