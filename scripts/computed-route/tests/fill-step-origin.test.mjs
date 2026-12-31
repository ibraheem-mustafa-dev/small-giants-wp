// The pairings the step reading finds go to the surface's origin map with the state that shows them (lib/fill-form-steps-read.mjs
// ::addStepTargets and ::withSteps), so Apply pairs those blocks. Run: node --test tests/fill-step-origin.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { addStepTargets, withSteps } from '../lib/fill-form-steps-read.mjs';
import { OPTION_BOX_SLOT, OPTION_ROW_SLOT } from '../lib/fill-form-inset.mjs';

const REVEAL = { component: 'Apply', keys: { step: 2 } };
const field = ( index, name, decided ) => ( { index, name, node: { ...( decided ? { decided } : {} ) }, targets: [] } );

function run() {
	const nodes = [ field( 0, 'sgs/form-field-text', { required: true } ), field( 1, 'sgs/form-field-checkbox' ), field( 2, 'sgs/form-field-text' ), field( 3, 'sgs/form-field-text' ) ];
	const hits = new Map( [
		[ nodes[ 0 ], { hit: { key: 'Apply#0/39#0', tag: 'input', inside: {} }, reveal: REVEAL } ],
		[ nodes[ 1 ], { hit: { key: 'Apply#0/50#0', tag: 'button', tick: true, box: 'Apply#0/51#0', inside: {} }, reveal: REVEAL } ],
		[ nodes[ 3 ], { hit: { key: 'Apply#0/41#0', tag: 'input', inside: {} }, reveal: REVEAL } ],
	] );
	addStepTargets( nodes, hits );
	const origin = { d: { tpl: 'Apply#0/6#0', fingerprint: { tag: 'input' } } };
	withSteps( origin, nodes, [ 'a', 'b', 'c', 'd' ] );
	return { nodes, origin };
}

test( 'MUST FAIL: a later-step text field is paired at its control, with its input part and its step', () => {
	assert.deepEqual( run().origin.a, { fingerprint: null, decided: { required: true }, tpl: 'Apply#0/39#0', slots: { '.sgs-form-field__input': 'Apply#0/39#0' }, reveal: REVEAL } );
} );

test( 'MUST FAIL: a later-step tick field is paired at its option row, with its box', () => {
	assert.deepEqual( run().origin.b, { fingerprint: null, tpl: 'Apply#0/50#0', slots: { [ OPTION_ROW_SLOT ]: 'Apply#0/50#0', [ OPTION_BOX_SLOT ]: 'Apply#0/51#0' }, reveal: REVEAL } );
} );

test( 'negative control: a look borrowed from another field is no pairing, and a block already paired keeps its row', () => {
	const { nodes, origin } = run();
	assert.ok( nodes[ 2 ].targets.length > 0 );
	assert.equal( origin.c, undefined );
	assert.deepEqual( origin.d, { tpl: 'Apply#0/6#0', fingerprint: { tag: 'input' } } );
} );
