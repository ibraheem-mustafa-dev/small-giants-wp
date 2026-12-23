// A hover that brings a faint element up (Spec 38A FR-38A-7): the draft's resting opacity is the hover state's restOpacity
// (lib/motion-layers.mjs::hoverLayer), and the motion pass settles the resting opacity row, so it is not also pinned as
// Custom CSS over the layer (lib/fill-motion-settle.mjs::motionSettled). An element that rests at full keeps what it
// rendered before. Run: node --test tests/rest-opacity.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { hoverLayer } from '../lib/motion-layers.mjs';
import { motionSettled } from '../lib/fill-motion-settle.mjs';

const db = openDb();
const mdb = motionDb( db );
const fade = ( from, to, property = 'opacity' ) => ( { id: 'TR-034', mechanism: 'css-transition', trigger: { type: 'hover', detail: '' }, properties: [ { property, from, to, duration_ms: 250 } ] } );
const values = ( from, to, property ) => hoverLayer( [ fade( from, to, property ) ], mdb ).layer?.values ?? {};

test( 'MUST FAIL: a faint resting opacity is saved, written plain or as a var() fallback', () => {
	assert.deepEqual( [ values( 'var(--la,.4)', '1' ).restOpacity, values( 'var(--la,.4)', '1' ).opacity ], [ 0.4, 1 ] );
	assert.equal( values( '0.55', '1' ).restOpacity, 0.55 );
	assert.equal( values( 0, 1 ).restOpacity, 0 );
} );

test( 'negative control: an element resting at full, or with no readable rest, takes no restOpacity', () => {
	assert.equal( values( '1', '0.7' ).restOpacity, undefined );
	assert.equal( values( null, '0.7' ).restOpacity, undefined );
	assert.equal( values( 'var(--x)', '1' ).restOpacity, undefined );
	assert.equal( values( 'none', 'translateY(-4px)', 'transform' ).restOpacity, undefined );
} );

const nodes = [ { index: 0, name: 'sgs/icon', targets: [ { id: '0:', slot: '' } ] } ];
const settle = ( raw, held ) => motionSettled( {
	unmapped: [ { node: 'r0', block: 'sgs/icon', slot: '', property: 'opacity', value: raw, state: null, reason: 'no-setting: test' } ],
	writes: [ { node: 'r0', attr: 'sgsMotion', how: 'motion', after: { v: 1, elements: { root: { hover: { state: { values: held } } } } } } ],
	nodes, flat: [ { ref: 'r0' } ], refOf: ( x ) => x.ref, mdb, db, calFor: () => null, reads: null, rawSnapshot: {},
} );

test( 'MUST FAIL: the resting opacity row the hover state carries is settled; any other stays raised', () => {
	assert.equal( settle( '0.4', { opacity: 1, restOpacity: 0.4 } ).answered.length, 1 );
	assert.equal( settle( '0.4', { opacity: 1 } ).answered.length, 0 );
	assert.equal( settle( '0.6', { opacity: 1, restOpacity: 0.4 } ).answered.length, 0 );
} );
