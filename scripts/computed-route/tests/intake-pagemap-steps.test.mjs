// Spec 48 FR-48-30: the forms a choice flow's steps take in a draft's code (lib/intake-pagemap-steps.mjs::steppedLists),
// each read as steps, and two lists that share a member name read apart. Fixture tests/fixtures/choice-flow-steps/Home.dc.html:
// "Named steps" (sc-if gates comparing `step` with named constants), "Counted steps" (gates reading `S.step < 1` and
// `S.step >= 1`, a Next button calling a class method whose updater writes `step: s.step + 1`), "Indexed steps" (two
// lists of `STAGES[ L.stage ]`, a Next button writing `stage: L.stage + 1` through a local patch helper), "Two questions"
// (lists bound to `q1.options` and `q2.options`, whose picks write `step: 1` and `step: 2`), "Mirror chips" (the same
// `looks.options` list twice), "Shared options quiz" (two gates over the same `cur2.options` list), "Quantity builder" (two
// lists at once, a + button writing `qty: s.qty + 1`, a gate inside a list and one hiding no list comparing `qty`, and a
// draft-wide `PRICES[ S.qty ]`), "Short names" and "Short handlers" (gates and lists returned as plain names, `return { g0,
// teas }`), "Same names" (a local `choose` helper beside an unrelated class method `choose` that writes a step), "Tracked
// picks" (picks handing `{ round3: 1 }` and `{ round3: 2 }` to a helper that only logs them) and "Gift wrap" (lists bound
// to `wraps.options` and `looks.options`, every choice at once; the looks list's own picks write `view: 'grid'` and
// `view: 'list'`). Each MUST FAIL test turns red under a mutation in tests/intake-pagemap-steps.mutations.json
// (node tools/mutate.mjs . tests/intake-pagemap-steps.mutations.json tests/intake-pagemap-steps.test.mjs, from scripts/computed-route).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { loadDraft } from '../lib/intake-ast.mjs';
import { elementTree } from '../lib/intake-pagemap-surfaces.mjs';
import { gateTest, stateWrites } from '../lib/intake-pagemap-steps.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'choice-flow-steps' );
const map = proposePageMap( { folder: FIX } );
const draft = loadDraft( FIX, 'Home.dc.html' );
const prop = ( name ) => draft.idx.all.find( ( n ) => 'ObjectProperty' === n.type && name === n.key.name );

test( 'MUST FAIL: gates against named constants, gates reading a step index, and a step moved by a number are steps', () => {
	assert.deepEqual( map.rows.filter( ( r ) => 'sgs_choice_flow' === r.postType ).map( ( r ) => r.title ), [ 'Named steps', 'Counted steps', 'Indexed steps', 'Two questions', 'Shared options quiz', 'Short names', 'Short handlers' ] );
} );

test( 'MUST FAIL: lists sharing a member name (options) are read apart, and one list shown twice counts once: neither is a step', () => {
	assert.deepEqual( map.rows.flatMap( ( r ) => ( r.parts || [] ).filter( ( p ) => 'builder' === p.kind ).map( ( p ) => p.label ) ), [ 'Mirror chips', 'Quantity builder', 'Same names', 'Tracked picks', 'Gift wrap' ] );
} );

test( 'MUST FAIL: the readings: a named-constant gate, a counted write through a method updater and through a patch helper', () => {
	const gates = elementTree( draft ).nodes.filter( ( t ) => 'sc-if' === t.name ).map( ( g ) => gateTest( draft, g ) );
	assert.deepEqual( gates, [ 'step=@FIRST', 'step=@SECOND', null, null, 'q=0', 'q=1', null, null, 'round=0', 'round=1' ], 'a gate ordering the step (<, >=) compares no value' );
	assert.deepEqual( stateWrites( draft, prop( 'next' ) ), [ 'step=±' ], 'next() calls this.advance(), whose updater adds 1 to step' );
	assert.deepEqual( stateWrites( draft, prop( 'forward' ) ), [ 'stage=±' ], 'setL is a patch helper' );
	assert.deepEqual( stateWrites( draft, prop( 'looks' ) ), [ 'view=grid', 'view=list' ] );
} );
