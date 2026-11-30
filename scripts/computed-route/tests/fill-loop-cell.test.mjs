// A product tile's card reads its look at the card the tile mounts, and the skeleton names the tile's own cell beside it
// (`loopCell`, lib/skeleton-propose.mjs). A scroll reveal mark (lib/fill-reveal-marks.mjs::revealMarkWrites) or a hover rule
// (lib/fill-motion.mjs::motionWrites) the draft puts on the loop cell still reaches the product card, as it did when the card was
// read at the cell. Each case has a negative control: a node with no loop cell takes nothing from that element.
// Run: node tools/run-tests.mjs tests/fill-loop-cell.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { revealMarkWrites } from '../lib/fill-reveal-marks.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { cleanTree } from '../lib/fill-skeleton.mjs';

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();
const BLOCK = 'sgs/product-card';
const CELL = 'Site/39#0';
const CARD = 'Site>ProductCard@40#0/0#0';
const nodeOf = ( cell ) => ( { draftRef: { tpl: CARD }, loopItem: true, ...( cell ? { loopCell: { tpl: CELL } } : {} ) } );
const recs = ( cell = true ) => [ { index: 0, name: BLOCK, node: nodeOf( cell ), targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: CARD } } ] } ];

test( 'MUST FAIL: a reveal mark on the loop cell is the product card\'s scroll entrance', () => {
	const flat = [ { name: BLOCK, attributes: {} } ];
	const out = revealMarkWrites( { nodes: recs(), flat, refOf: () => 'r0', inventory: { elements: [ { key: CELL, data: { reveal: '' } } ] }, mdb, schema } );
	assert.equal( out.writes.length, 1 );
	assert.ok( flat[ 0 ].attributes.sgsMotion?.elements?.root?.entrance?.base );
	const none = [ { name: BLOCK, attributes: {} } ];
	assert.equal( revealMarkWrites( { nodes: recs( false ), flat: none, refOf: () => 'r0', inventory: { elements: [ { key: CELL, data: { reveal: '' } } ] }, mdb, schema } ).writes.length, 0, 'negative control: no loop cell, no mark' );
} );

const HOVER = { id: 'TR-1', mechanism: 'css-transition', status: 'active', element: { dc: 'Site', template_tpl_id: '39' }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, duration_ms: 350, easing: 'ease', properties: [ { property: 'transform', from: 'none', to: 'translateY(-6px)', duration_ms: 350, easing: 'ease' } ] };

test( 'MUST FAIL: a hover rule on the loop cell is the product card\'s hover layer', () => {
	const run = ( cell ) => {
		const flat = [ { name: BLOCK, attributes: {}, ref: 'r0' } ];
		const out = motionWrites( { nodes: recs( cell ), flat, refOf: ( x ) => x.ref, records: [ HOVER ], mdb, schema, rawSnapshot: {}, rootComponent: 'Site' } );
		run.rows = out.unmapped.filter( ( r ) => JSON.stringify( r ).includes( 'TR-1' ) );
		return flat[ 0 ].attributes.sgsMotion?.elements?.root?.hover?.state?.values ?? null;
	};
	assert.equal( run( true )?.translateY, -6 );
	assert.deepEqual( run.rows, [], 'the record is accounted at the card, its home' );
	assert.equal( run( false ), null, 'negative control: no loop cell, no hover' );
} );

// Content the draft's code puts into the cell and animates (a part record, lib/fill-motion-parts.mjs) is written on the card too.
const PART = { id: 'PT-1', mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: '39', selector: '#spark' }, trigger: { type: 'mount' }, duration_ms: 600, delay_ms: 0, easing: 'ease', iterations: 1, direction: 'normal', properties: [ { property: 'opacity', from: 0, to: 1 } ] };
const TEMPLATE = { elements: { 'Site/39': { attrs: {}, parent: 'Site/3' }, 'Site/3': { attrs: {}, parent: null } } };

test( 'MUST FAIL: a part animation on the loop cell is written on the product card', () => {
	const run = ( cell ) => {
		const flat = [ { name: BLOCK, attributes: {}, ref: 'r0' } ];
		motionWrites( { nodes: recs( cell ), flat, refOf: ( x ) => x.ref, records: [ PART ], mdb, schema, rawSnapshot: {}, rootComponent: 'Site', template: TEMPLATE } );
		return Object.values( flat[ 0 ].attributes.sgsMotion?.elements || {} ).find( ( e ) => '#spark' === e.selector ) ?? null;
	};
	assert.ok( run( true )?.entrance?.base, 'the part entrance is on the card' );
	assert.equal( run( false ), null, 'negative control: no loop cell, no part' );
} );

test( 'the loop cell is a draft key: the built tree never carries it', () => {
	assert.equal( 'loopCell' in cleanTree( [ { name: BLOCK, attributes: {}, loopCell: { tpl: CELL }, innerBlocks: [] } ] )[ 0 ], false );
} );
