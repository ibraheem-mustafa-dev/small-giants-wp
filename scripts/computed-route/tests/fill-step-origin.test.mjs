// The pairings the step reading finds go to the surface's origin map with the state that shows them (lib/fill-form-steps-read.mjs
// ::addStepTargets and ::withSteps), so Apply pairs those blocks, and a pairing that matches nothing is named
// (lib/apply-reveal-read.mjs::readRevealGroups). Run: node --test tests/fill-step-origin.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { addStepTargets, withSteps } from '../lib/fill-form-steps-read.mjs';
import { OPTION_BOX_SLOT, OPTION_ROW_SLOT } from '../lib/fill-form-inset.mjs';
import { readRevealGroups } from '../lib/apply-reveal-read.mjs';

const REVEAL = { component: 'Apply', keys: { step: 2 } };
const field = ( index, name, decided ) => ( { index, name, node: { ...( decided ? { decided } : {} ) }, targets: [] } );

function run() {
	const nodes = [ field( 0, 'sgs/form-field-text', { required: true } ), field( 1, 'sgs/form-field-checkbox' ), field( 2, 'sgs/form-field-text' ), field( 3, 'sgs/form-field-text' ) ];
	const hits = new Map( [
		[ nodes[ 0 ], { hit: { key: 'Root>Apply@9#0/39#0', tag: 'input', inside: {} }, reveal: REVEAL } ],
		[ nodes[ 1 ], { hit: { key: 'Root>Apply@9#0/50#0', tag: 'button', tick: true, box: 'Root>Apply@9#0/51#0', inside: {} }, reveal: REVEAL } ],
		[ nodes[ 3 ], { hit: { key: 'Root>Apply@9#0/41#0', tag: 'input', inside: {} }, reveal: REVEAL } ],
	] );
	addStepTargets( nodes, hits );
	const origin = { d: { tpl: 'Root>Apply@9#0/6#0', fingerprint: { tag: 'input' } } };
	withSteps( origin, nodes, [ 'a', 'b', 'c', 'd' ] );
	return { nodes, origin };
}

test( 'MUST FAIL: a later-step text field is paired at its control, with its input part and its step', () => {
	assert.deepEqual( run().origin.a, { fingerprint: null, decided: { required: true }, tpl: 'Root>Apply@9#0/39#0', slots: { '.sgs-form-field__input': 'Root>Apply@9#0/39#0' }, reveal: REVEAL } );
} );

test( 'MUST FAIL: a later-step tick field is paired at its option row, with its box', () => {
	assert.deepEqual( run().origin.b, { fingerprint: null, tpl: 'Root>Apply@9#0/50#0', slots: { [ OPTION_ROW_SLOT ]: 'Root>Apply@9#0/50#0', [ OPTION_BOX_SLOT ]: 'Root>Apply@9#0/51#0' }, reveal: REVEAL } );
} );

test( 'negative control: a look borrowed from another field is no pairing, and a block already paired keeps its row', () => {
	const { nodes, origin } = run();
	assert.ok( nodes[ 2 ].targets.length > 0 );
	assert.equal( origin.c, undefined );
	assert.deepEqual( origin.d, { tpl: 'Root>Apply@9#0/6#0', fingerprint: { tag: 'input' } } );
} );

test( 'MUST FAIL: a draft read at its own file name stores the top component as `Root`, the spelling the opened draft uses', () => {
	const nodes = [ field( 0, 'sgs/form-field-checkbox' ) ];
	addStepTargets( nodes, new Map( [ [ nodes[ 0 ], { hit: { key: 'Home page v2>Apply@466#0/50#0', tag: 'button', tick: true, box: 'Home page v2>Apply@466#0/51#0', inside: {} }, reveal: REVEAL } ] ] ) );
	const origin = {};
	withSteps( origin, nodes, [ 'a' ] );
	assert.equal( origin.a.tpl, 'Root>Apply@466#0/50#0' );
	assert.deepEqual( origin.a.slots, { [ OPTION_ROW_SLOT ]: 'Root>Apply@466#0/50#0', [ OPTION_BOX_SLOT ]: 'Root>Apply@466#0/51#0' } );
} );

test( 'MUST FAIL: a reveal pair the draft does not draw in its state is named, once', async () => {
	const pairs = [ { ref: 'a', tpl: 'Root/1#0', reveal: REVEAL }, { ref: 'b', tpl: 'Other/2#0', reveal: REVEAL } ];
	const said = [];
	const args = { open: async () => ( { close: async () => {} } ), ready: async () => true, readPage: async () => ( { facts: { a: {} } } ), pairs, say: ( line ) => said.push( line ) };
	await readRevealGroups( { ...args, width: 375 } );
	await readRevealGroups( { ...args, width: 1440 } );
	assert.deepEqual( said, [ 'reveal pair not found in the draft: b Other/2#0 in {"step":2}' ] );
} );
