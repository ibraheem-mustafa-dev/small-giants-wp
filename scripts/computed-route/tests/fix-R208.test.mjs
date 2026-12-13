// R208: a resting tilt the draft sets once on a box is written on that box only. The Mama's ribbon is one draft element
// (Root/41#0, `transform:rotate(-6deg)` holding the words "baked with love") that the skeleton splits into an
// sgs/decorative-image holding an sgs/text, both carrying the same draftRef. restRotateWrites wrote restRotate -6 on both,
// so the words sat 12deg off level. Run: node tools/run-tests.mjs tests/fix-R208.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { restRotateWrites } from '../lib/fill-rest-rotate.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb() );
const turn = ( deg ) => {
	const r = ( deg * Math.PI ) / 180;
	return `matrix(${ [ Math.cos( r ), Math.sin( r ), -Math.sin( r ), Math.cos( r ), 0, 0 ].map( ( n ) => Number( n.toFixed( 6 ) ) ).join( ', ' ) })`;
};
// parent: the box (sgs/decorative-image); child: the words inside it (sgs/text).
const run = ( { childTpl = 'Root/41#0', childTurn = -6, boxRow = true, boxTpl = 'Root/41#0' } = {} ) => {
	const flat = [ { name: 'sgs/decorative-image', attributes: {} }, { name: 'sgs/text', attributes: { text: 'baked with love' } } ];
	const nodes = [
		{ index: 0, parent: null, name: 'sgs/decorative-image', node: { draftRef: { tpl: boxTpl } }, targets: [ { id: 'p', slot: '', finder: { tpl: boxTpl } } ] },
		{ index: 1, parent: 0, name: 'sgs/text', node: { draftRef: { tpl: childTpl } }, targets: [ { id: 'c', slot: '', finder: { tpl: childTpl } } ] },
	];
	const refs = [ 'cr-ref-home-28', 'cr-ref-home-29' ];
	const unmapped = [
		...( boxRow ? [ { property: 'transform', value: turn( -6 ), node: refs[ 0 ], block: 'sgs/decorative-image', slot: '', state: null, reason: 'no-setting' } ] : [] ),
		{ property: 'transform', value: turn( childTurn ), node: refs[ 1 ], block: 'sgs/text', slot: '', state: null, reason: 'no-setting' },
	];
	const out = restRotateWrites( { unmapped, nodes, flat, refOf: ( n ) => refs[ flat.indexOf( n ) ], mdb, reads: { widths: {} }, schema, inventory: null } );
	const rest = ( i ) => flat[ i ].attributes.sgsMotion?.elements?.root?.hover?.state?.values?.restRotate;
	return { out, box: rest( 0 ), words: rest( 1 ) };
};

test( 'MUST FAIL: the ribbon box takes the -6deg tilt once, the words inside the same draft element take none', () => {
	const { box, words, out } = run();
	assert.equal( box, -6, 'the box carries the draft\'s tilt' );
	assert.equal( words, undefined, `the words inside the tilted box are tilted again: expected no restRotate on sgs/text, got ${ words } (turned: ${ JSON.stringify( out.turned ) })` );
} );

test( 'control: a child that is its own draft element with its own different turn keeps it', () => {
	const { box, words } = run( { childTpl: 'Root/42#0', childTurn: 3 } );
	assert.equal( box, -6 );
	assert.equal( words, 3 );
} );

test( 'control: a box that holds no turn of its own leaves the words their turn', () => {
	assert.equal( run( { boxRow: false } ).words, -6 );
} );

test( 'control: a box that stands for another draft element is not the words\' tilt', () => {
	assert.equal( run( { boxTpl: 'Root/40#0' } ).words, -6 );
} );

test( 'control: nodes that name no draft element are not taken for the same one', () => {
	assert.equal( run( { boxTpl: null, childTpl: null } ).words, -6 );
} );
