// lib/fill-rest-rotate.mjs::restRotateWrites with lib/fill-motion-settle.mjs::motionSettled: a card the draft tilts by a template
// value at rest (`rotate({{ rot }})`), whose hover layer the motion pass wrote with no rest pose, takes the render's resting turn as
// the hover state's restRotate, and the raised transform row is then settled. Each case has a negative control.
// Run: node tools/run-tests.mjs tests/fill-rest-rotate.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { restRotateWrites } from '../lib/fill-rest-rotate.mjs';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { revealMarkWrites } from '../lib/fill-reveal-marks.mjs';

const schema = loadMotionSchema();

const db = openDb();
const mdb = motionDb( db );
const turn = ( deg, e = 0, f = 0 ) => {
	const r = ( deg * Math.PI ) / 180;
	return `matrix(${ [ Math.cos( r ), Math.sin( r ), -Math.sin( r ), Math.cos( r ), e, f ].map( ( n ) => Number( n.toFixed( 6 ) ) ).join( ', ' ) })`;
};
const BLOCK = 'sgs/product-card';
const run = ( { value = turn( -1 ), slot = '', state = null, held = {}, node: draft = {}, reveal = false } = {} ) => {
	const doc = { v: 1, elements: { root: { hover: { state: { values: { rotate: 0, translateX: -4, translateY: -6, duration: 350, ...held } } } } } };
	const node = { name: BLOCK, attributes: { sgsMotion: doc } };
	const nodes = [ { index: 0, name: BLOCK, node: { draftRef: { tpl: 'Root/4#0' }, ...draft }, targets: [ { id: 't', slot: '' }, { id: 't2', slot: '.sgs-product-card__body' } ] } ];
	const writes = [ { node: 'n1', attr: 'sgsMotion', how: 'motion', after: doc } ];
	const row = { property: 'transform', value, node: 'n1', block: BLOCK, slot, state, reason: 'no-setting' };
	const reads = { widths: {} };
	const opts = { unmapped: [ row ], writes, nodes, flat: [ node ], refOf: () => 'n1', mdb, reads, schema };
	// A reveal mark on the same element is written after the motion pass, as fill.mjs runs them: it replaces the node's document.
	reveal && revealMarkWrites( { nodes, flat: [ node ], refOf: () => 'n1', inventory: { elements: [ { key: 'Root/4#0', data: { reveal: '' } } ] }, mdb, schema } );
	const out = restRotateWrites( opts );
	const settled = motionSettled( { ...opts, db, calFor: () => null, rawSnapshot: {} } );
	return { out, values: node.attributes.sgsMotion.elements.root.hover.state.values, doc: node.attributes.sgsMotion, settled };
};

test( 'MUST FAIL: the render\'s resting turn of a hover-layered card is the hover state\'s restRotate, and the transform row is settled', () => {
	const { out, values, settled } = run();
	assert.equal( values.restRotate, -1 );
	assert.deepEqual( out.turned, [ { node: 'n1', target: 'root', restRotate: -1 } ] );
	assert.equal( settled.unmapped.length, 0, 'the rest pose gives the read transform' );
	assert.equal( settled.answered.length, 1 );
	assert.equal( run( { value: turn( 1.2 ) } ).values.restRotate, 1.2, 'each card takes its own turn' );
} );

test( 'negative controls: no turn, more than a turn, a turn that differs by width, a part, a hover row, a held rest pose and a loop template stay as they are', () => {
	for ( const o of [ { value: 'none' }, { value: turn( 2, -45, 0 ) }, { value: JSON.stringify( { 375: turn( 1 ), 1440: turn( -1 ) } ) }, { slot: '.sgs-product-card__body' }, { state: 'hover' } ] ) {
		const r = run( o );
		assert.equal( r.values.restRotate, undefined, JSON.stringify( o ) );
		assert.equal( r.out.turned.length, 0 );
		assert.deepEqual( r.out.notes, [], 'nothing was tried, so nothing is refused' );
	}
	assert.equal( run( { held: { restRotate: 3 } } ).values.restRotate, 3, 'a rest pose the motion pass wrote is kept' );
	for ( const draft of [ { itemTemplate: true }, { eachRecord: true } ] ) {
		const r = run( { node: draft } );
		assert.equal( r.values.restRotate, undefined, 'one copy\'s turn is never given to every item of a loop' );
		assert.match( r.out.notes[ 0 ], /first copy only/ );
		assert.equal( r.settled.unmapped.length, 1, 'the row stays raised' );
	}
} );

test( 'MUST FAIL: a card with a hover lift and a reveal mark keeps both, and the rest turn is in the document the node holds', () => {
	const { values, doc, out, settled } = run( { reveal: true } );
	assert.ok( doc.elements.root.entrance?.base, 'the reveal entrance is there' );
	assert.equal( values.restRotate, -1, 'the turn is written to the document the node holds now' );
	assert.equal( out.writes.length, 1 );
	assert.equal( out.writes[ 0 ].how, 'rest-rotate' );
	assert.equal( settled.unmapped.length, 0, 'the row is settled against the document the node holds' );
} );

test( 'a hover state with a 3D rest turn or a perspective is left as it is, and a note says why the row stays raised', () => {
	for ( const held of [ { restRotateX: 10 }, { restRotateY: -5 }, { perspectiveOn: true } ] ) {
		const r = run( { held } );
		assert.equal( r.values.restRotate, undefined, JSON.stringify( held ) );
		assert.match( r.out.notes.join( ' ' ), /3D rest turn or a perspective/ );
	}
} );

test( 'a document the motion schema refuses is not written, and a note says so', () => {
	const r = run( { held: { duration: 'not a time' } } );
	assert.equal( r.values.restRotate, undefined );
	assert.match( r.out.notes.join( ' ' ), /sgsMotion refused/ );
} );
