// lib/fill-rest-rotate.mjs::restRotateWrites with lib/fill-motion-settle.mjs::motionSettled: a card the draft tilts by a template
// value at rest (`rotate({{ rot }})`), whose hover layer the motion pass wrote with no rest pose, takes the render's resting turn as
// the hover state's restRotate, and the raised transform row is then settled. Each case has a negative control.
// Run: node tools/run-tests.mjs tests/fill-rest-rotate.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { restRotateWrites, entranceOverRest, overRest } from '../lib/fill-rest-rotate.mjs';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { revealMarkWrites } from '../lib/fill-reveal-marks.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, walk, refOf } from '../lib/tree.mjs';

const schema = loadMotionSchema();

const db = openDb();
const mdb = motionDb( db );
const turn = ( deg, e = 0, f = 0 ) => {
	const r = ( deg * Math.PI ) / 180;
	return `matrix(${ [ Math.cos( r ), Math.sin( r ), -Math.sin( r ), Math.cos( r ), e, f ].map( ( n ) => Number( n.toFixed( 6 ) ) ).join( ', ' ) })`;
};
const BLOCK = 'sgs/product-card';
const run = ( { value = turn( -1 ), slot = '', state = null, held = {}, node: draft = {}, reveal = false, inventory = null, ref = 'Root/4#0', raised = true, motionSchema = schema } = {} ) => {
	const doc = { v: 1, elements: { root: { hover: { state: { values: { rotate: 0, translateX: -4, translateY: -6, duration: 350, ...held } } } } } };
	const node = { name: BLOCK, attributes: { sgsMotion: doc } };
	const nodes = [ { index: 0, name: BLOCK, node: { draftRef: { tpl: ref }, ...draft }, targets: [ { id: 't', slot: '' }, { id: 't2', slot: '.sgs-product-card__body' } ] } ];
	const writes = [ { node: 'n1', attr: 'sgsMotion', how: 'motion', after: doc } ];
	const row = { property: 'transform', value, node: 'n1', block: BLOCK, slot, state, reason: 'no-setting' };
	const reads = { widths: {} };
	const opts = { unmapped: raised ? [ row ] : [], writes, nodes, flat: [ node ], refOf: () => 'n1', mdb, reads, schema: motionSchema, inventory };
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

test( 'negative controls: no turn, more than a turn, a hover row, a turn that differs by width, a held rest pose and a loop template stay as they are', () => {
	for ( const o of [ { value: 'none' }, { value: turn( 2, -45, 0 ) }, { state: 'hover' } ] ) {
		const r = run( o );
		assert.equal( r.values.restRotate, undefined, JSON.stringify( o ) );
		assert.equal( r.out.turned.length, 0 );
		assert.deepEqual( r.out.notes, [], 'nothing was tried, so nothing is refused' );
	}
	const split = run( { value: JSON.stringify( { 375: turn( 1 ), 1440: turn( -1 ) } ) } );
	assert.equal( split.values.restRotate, undefined, 'a turn that differs by width is not written' );
	assert.match( split.out.notes.join( ' ' ), /differs between widths/ );
	assert.equal( split.out.noted.length, 1, 'and the row is named as left raised' );
	assert.equal( run( { held: { restRotate: 3 } } ).values.restRotate, 3, 'a rest pose the motion pass wrote is kept' );
	for ( const draft of [ { itemTemplate: true }, { eachRecord: true } ] ) {
		const r = run( { node: draft } );
		assert.equal( r.values.restRotate, undefined, 'one copy\'s turn is never given to every item of a loop' );
		assert.match( r.out.notes[ 0 ], /holds no resting transform of its copies/ );
		assert.equal( r.settled.unmapped.length, 1, 'the row stays raised' );
	}
} );

test( 'MUST FAIL: a part the block declares a motion target for takes its own turn at that target, the root untouched', () => {
	const r = run( { slot: '.sgs-product-card__body' } );
	assert.equal( r.values.restRotate, undefined, 'the root is not turned' );
	assert.equal( r.doc.elements.body.hover.state.values.restRotate, -1 );
	assert.equal( r.settled.unmapped.length, 0, 'the row of the part is settled by its rest pose' );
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

// A card standing for every item of a loop (the shop's product template): each shown copy's resting turn at every width, read by
// the inventory in document order (lib/skeleton-inventory.mjs records `transform` per width), as the shortest list that repeats to
// give them (the hover state's restRotate angle list, which the framework cycles by the item's place in its own list:
// class-sgs-motion-rotation.php::nth_rules).
const CARD = 'Root>Card@31#0/0#0';
const W3 = ( v ) => ( { 375: v, 768: v, 1440: v } );
const copy = ( key, t, x = {} ) => ( { key, visible: W3( true ), ...( null === t || 0 === t ? {} : { transform: 'object' === typeof t ? t : W3( 'string' === typeof t ? t : turn( t ) ) } ), ...x } );
const copies = ( turns ) => ( { elements: [ { key: 'Root/2#0', visible: W3( true ) }, ...turns.map( ( t, i ) => copy( `Root>Card@31#${ i }/0#0`, t ) ), copy( 'Root>Card@31#0/1#0', 9 ) ] } );
const loop = ( turns, o = {} ) => run( { node: { itemTemplate: true, eachRecord: true }, ref: CARD, value: turn( 'number' === typeof turns[ 0 ] ? turns[ 0 ] : 0 ), inventory: copies( turns ), ...o } );

test( 'MUST FAIL: a loop card takes the resting turns of its copies, in order, as the shortest repeating angle list, and its row is settled', () => {
	const shop = loop( [ -1, 1, -0.6, 1.2, -1.2 ] );
	assert.deepEqual( shop.values.restRotate, [ -1, 1, -0.6, 1.2, -1.2 ] );
	assert.equal( shop.out.writes.length, 1 );
	assert.match( shop.out.writes[ 0 ].note, /read by the skeleton inventory/ );
	assert.equal( shop.settled.unmapped.length, 0, 'the first copy, which the row was read at, is the first angle of the list' );
	assert.deepEqual( loop( [ -1, 1, -1, 1, -1, 1, -1 ] ).values.restRotate, [ -1, 1 ], 'the shortest list that repeats to the copies' );
	assert.deepEqual( loop( [ 2, 0, -2, 2, 0, -2 ] ).values.restRotate, [ 2, 0, -2 ], 'an unturned copy is an angle of 0 in the list' );
	assert.equal( loop( [ -1, -1, -1 ] ).values.restRotate, -1, 'copies all turned alike are one angle' );
	assert.equal( loop( [ 1.5 ] ).values.restRotate, 1.5, 'one copy is one angle' );
	const r = ( deg, e, f ) => turn( deg, e, f );
	assert.deepEqual( loop( [ -1, r( 1, 0, 26 ), -0.6 ] ).values.restRotate, [ -1, 1, -0.6 ], 'a copy caught mid-entrance (a translate) still shows its turn' );
} );

test( 'MUST FAIL: a loop whose first copy is unturned, with no transform row raised, still takes its list; all copies unturned take nothing', () => {
	const first = loop( [ 0, 2, -2 ], { raised: false } );
	assert.deepEqual( first.values.restRotate, [ 0, 2, -2 ] );
	assert.equal( loop( [ 0, 0, 0 ], { raised: false } ).values.restRotate, undefined );
	assert.deepEqual( loop( [ 0, 0, 0 ], { raised: false } ).out.notes, [], 'nothing turned, nothing to say' );
	const lifted = turn( 0, 0, 26 );
	assert.equal( loop( [ lifted, lifted, lifted ], { raised: false } ).values.restRotate, undefined, 'copies moved but not turned take no turn' );
	assert.equal( run( { raised: false } ).values.restRotate, undefined, 'negative control: a lone card with no row is not read' );
} );

test( 'MUST FAIL: only the shown copies in the own list of the card are read: the cards of an outer copy and a hidden copy are not places in the cycle', () => {
	const nested = { elements: [ copy( 'Root>Row@5#0>Card@31#0/0#0', -1 ), copy( 'Root>Row@5#0>Card@31#1/0#0', 1 ), copy( 'Root>Row@5#1>Card@31#0/0#0', 3 ), copy( 'Root>Row@5#1>Card@31#1/0#0', -3 ), copy( 'Root>Row@5#1>Card@31#2/0#0', 5 ) ] };
	assert.deepEqual( run( { node: { itemTemplate: true }, ref: 'Root>Row@5#0>Card@31#0/0#0', inventory: nested } ).values.restRotate, [ -1, 1 ] );
	const hidden = copies( [ -1, 1, -1, 1 ] );
	hidden.elements.splice( 2, 0, copy( 'Root>Card@31#9/0#0', 7, { visible: { 375: false, 768: false, 1440: false } } ) );
	assert.deepEqual( loop( [ -1, 1, -1, 1 ], { inventory: hidden } ).values.restRotate, [ -1, 1 ] );
} );

test( 'negative controls: copies following no list the schema allows, a copy with more than a turn, a turn that differs by width, no copy read and a first angle not that of the row write nothing, and a note says why', () => {
	const thirteen = loop( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 ] );
	assert.equal( thirteen.values.restRotate, undefined );
	assert.match( thirteen.out.notes.join( ' ' ), /no list of up to 12 angles/ );
	assert.equal( loop( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 ] ).values.restRotate.length, 12, 'twelve angles is the most the schema allows' );
	const small = structuredClone( schema );
	small.$defs.angleList.anyOf[ 1 ].maxItems = 3;
	const capped = loop( [ -1, 1, -0.6, 1.2, -1.2 ], { motionSchema: small } );
	assert.equal( capped.values.restRotate, undefined );
	assert.match( capped.out.notes.join( ' ' ), /no list of up to 3 angles/, 'the cap is the one the schema sets' );
	const scaled = loop( [ -1, 'matrix(2, 0, 0, 2, 0, 0)', -1 ] );
	assert.equal( scaled.values.restRotate, undefined );
	assert.match( scaled.out.notes.join( ' ' ), /more than a turn/ );
	const phone = copies( [ -1, 1 ] );
	phone.elements[ 2 ].transform = { 768: turn( 1 ), 1440: turn( 1 ) };
	const flat = loop( [ -1, 1 ], { inventory: phone } );
	assert.equal( flat.values.restRotate, undefined );
	assert.match( flat.out.notes.join( ' ' ), /differs between widths/ );
	const old = run( { node: { itemTemplate: true }, ref: CARD, inventory: { elements: [ { key: CARD, visible: W3( true ) } ] } } );
	assert.equal( old.values.restRotate, undefined, 'an inventory read before copies recorded their turn says nothing of them' );
	assert.match( old.out.notes.join( ' ' ), /holds no resting transform of its copies/ );
	const first = loop( [ 2, -1 ], { value: turn( 3 ) } );
	assert.equal( first.values.restRotate, undefined, 'a list whose first angle is not the turn the row read is not the same copies' );
} );

const entranceRun = ( { rest = -8, values, written = true } ) => {
	const doc = { v: 1, elements: { root: { entrance: { base: { trigger: 'load', values: structuredClone( values ) } }, ...( null === rest ? {} : { hover: { state: { values: { restRotate: rest } } } } ) } } };
	// The records and the tree are made by Fill's own functions and looked up with the real lookup, as fill.mjs does.
	const skeleton = [ { name: 'sgs/icon', draftRef: { tpl: 'Root/4#0' }, attributes: { sgsMotion: doc } } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sample' );
	const nodes = skeletonNodes( skeleton );
	const flat = [];
	walk( tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	const [ node ] = flat;
	const out = entranceOverRest( { nodes, flat, refOf, writes: written ? [ { node: refOf( node ), attr: 'sgsMotion', after: doc } ] : [], schema } );
	return { out, values: node.attributes.sgsMotion.elements.root.entrance.base.values };
};
const frames = ( ...turns ) => ( { keyframes: turns.map( ( rotate, i ) => ( { offset: i * ( 100 / ( turns.length - 1 ) ), rotate } ) ), duration: 800 } );
const angles = ( r ) => r.values.keyframes.map( ( k ) => k.rotate );

test( 'MUST FAIL: an entrance that lands on the resting turn counts its angles from it', () => {
	const r = entranceRun( { values: frames( -40, 4, -8 ) } );
	assert.deepEqual( angles( r ), [ -32, 12, 0 ] );
	assert.equal( r.out.writes.length, 1 );
	assert.deepEqual( angles( entranceRun( { rest: 5, values: frames( 0, 9, 5 ) } ) ), [ -5, 4, 0 ], 'a turn the other way' );
	const pose = entranceRun( { values: { from: { rotate: -40 }, to: { rotate: -8 }, duration: 800 } } );
	assert.deepEqual( [ pose.values.from.rotate, pose.values.to.rotate ], [ -32, 0 ] );
} );

test( 'negative controls: an entrance ending level, no rest turn and a document not written this run keep their angles', () => {
	for ( const o of [ { values: frames( -40, 4, 0 ) }, { rest: null, values: frames( -40, 4, -8 ) }, { written: false, values: frames( -40, 4, -8 ) } ] ) {
		const r = entranceRun( o );
		assert.deepEqual( angles( r ), o.values.keyframes.map( ( k ) => k.rotate ), JSON.stringify( o ) );
		assert.equal( r.out.writes.length, 0 );
	}
} );

test( 'overRest: an entrance that lands on the resting turn counts its angles from it; MUST FAIL for one that ends elsewhere or with no rest', () => {
	const swing = { trigger: 'load', values: { keyframes: [ { rotate: -40 }, { rotate: 4 }, { rotate: -8 } ] } };
	const rest = ( deg ) => ( { hover: { state: { values: { restRotate: deg } } } } );
	assert.deepEqual( overRest( swing, rest( -8 ) ).values.keyframes.map( ( k ) => k.rotate ), [ -32, 12, 0 ] );
	assert.deepEqual( swing.values.keyframes.map( ( k ) => k.rotate ), [ -40, 4, -8 ] );
	assert.deepEqual( overRest( { values: { from: { rotate: 30 }, to: { rotate: 5 } } }, rest( 5 ) ).values, { from: { rotate: 25 }, to: { rotate: 0 } } );
	const flat = { values: { from: { rotate: -40 }, to: { rotate: 0 } } };
	assert.equal( overRest( flat, rest( -8 ) ), flat );
	assert.equal( overRest( swing, undefined ), swing );
	assert.equal( overRest( swing, rest( 0 ) ), swing );
} );
