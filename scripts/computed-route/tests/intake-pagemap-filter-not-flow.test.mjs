// Spec 48 FR-48-30: a filter is not a choice flow, and neither is a builder showing every choice at once. A group of pick
// lists whose chips only narrow another list the page renders is a filter (the standing rule,
// lib/skeleton-narrowing.mjs::narrowsRenderedList, shared with the skeleton stage), so
// lib/intake-pagemap-surfaces.mjs::isChoiceFlow counts only the pick lists that are no filter; and a flow asks in steps
// (lib/intake-pagemap-steps.mjs::steppedLists). Fixture tests/fixtures/choice-flow-filter/Shop.dc.html holds a "Find a
// gift" section (two chip lists narrowing the Results list), a "Build your box" section (two chip lists feeding a summary
// line, all shown at once, both writing `added: false`), a "Find your blend" section (each list behind an sc-if gate on
// `step`) and a "Pick a plan" section (each list's pick moves `step` through a local patch helper). The real Mama's
// Munches and Eye Care drafts are read-only: the Gifts filter and "Build your Zookie" (every choice at once) make no flow
// row, the lens flow (one question per step) still does. Each MUST FAIL test
// turns red under a mutation in tests/intake-pagemap-filter-not-flow.mutations.json
// (node scripts/computed-route/tools/mutate.mjs scripts/computed-route scripts/computed-route/tests/intake-pagemap-filter-not-flow.mutations.json tests/intake-pagemap-filter-not-flow.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { loadDraft } from '../lib/intake-ast.mjs';
import { narrowedListsOfDraft, narrowsRenderedList } from '../lib/skeleton-narrowing.mjs';
import { elementTree, isChoiceFlow } from '../lib/intake-pagemap-surfaces.mjs';
import { gateTest, stateWrites } from '../lib/intake-pagemap-steps.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'choice-flow-filter' );
const real = ( slug ) => path.resolve( HERE, '../../../sites', slug, 'handoff' );
const flows = ( folder ) => proposePageMap( { folder } ).rows.filter( ( r ) => 'sgs_choice_flow' === r.postType ).map( ( r ) => r.slug );
// The pick builders the page map keeps on their pages (every choice at once, no steps).
const builders = ( folder ) => proposePageMap( { folder } ).rows.flatMap( ( r ) => ( r.parts || [] ).filter( ( p ) => 'builder' === p.kind ).map( ( p ) => p.label ) );

test( 'MUST FAIL: chips that only narrow a list the page renders make no choice flow row', () => {
	assert.ok( ! flows( FIX ).includes( 'choice-flow-find-a-gift' ), 'the filter section is no flow' );
	assert.deepEqual( builders( FIX ), [ 'Build your box' ], 'nor a pick builder: its chips are no pick lists' );
} );

test( 'negative control: pick lists shown in steps are a choice flow, by gates or by a pick that moves the step', () => {
	assert.deepEqual( flows( FIX ), [ 'choice-flow-find-your-blend', 'choice-flow-pick-a-plan' ] );
} );

test( 'MUST FAIL: pick lists shown all at once, feeding a summary line, are no choice flow row', () => {
	assert.ok( ! flows( FIX ).includes( 'choice-flow-build-your-box' ), 'a builder showing every choice at once stays part of its page' );
} );

test( 'MUST FAIL: the step reading: a gate\'s tested value, a patch helper\'s writes, and the same written value moves no step', () => {
	const shop = loadDraft( FIX, 'Shop.dc.html' );
	const tree = elementTree( shop );
	const section = ( label ) => tree.nodes.find( ( t ) => 'section' === t.name && t.attrs.some( ( a ) => 'aria-label' === a.name && label === a.value ) );
	const gates = tree.nodes.filter( ( t ) => 'sc-if' === t.name ).map( ( g ) => gateTest( shop, g ) );
	assert.deepEqual( gates, [ 'step=0', 'step=1' ] );
	const prop = ( name ) => shop.idx.all.find( ( n ) => 'ObjectProperty' === n.type && name === n.key.name );
	assert.deepEqual( stateWrites( shop, prop( 'sizes' ) ), [ 'step=1' ], 'only literal values: the id is a binding' );
	assert.deepEqual( stateWrites( shop, prop( 'bases' ) ), [ 'added=false' ] );
	assert.equal( isChoiceFlow( shop, section( 'Build your box' ) ), false, 'both lists write added=false: the same value moves nothing' );
	assert.equal( isChoiceFlow( shop, section( 'Find your blend' ) ), true );
	assert.equal( isChoiceFlow( shop, section( 'Pick a plan' ) ), true );
} );

test( 'MUST FAIL: the filter rule is the shared one: the draft\'s narrowed lists and the rendered lists decide it', () => {
	const shop = loadDraft( FIX, 'Shop.dc.html' );
	assert.deepEqual( narrowedListsOfDraft( shop, 'occasions' ), [ 'results' ] );
	assert.deepEqual( narrowedListsOfDraft( shop, 'budgets' ), [ 'results' ] );
	assert.deepEqual( narrowedListsOfDraft( shop, 'bases' ), [], 'a list feeding only a summary string narrows no list' );
	assert.equal( narrowsRenderedList( [ 'results' ], [ '{{ occasions }}', '{{ results }}' ] ), true );
	assert.equal( narrowsRenderedList( [ 'results' ], [ '{{ occasions }}' ] ), false, 'a narrowed list nothing renders is no filter' );
	assert.equal( narrowsRenderedList( [], [ '{{ results }}' ] ), false );
} );

test( 'MUST FAIL: Mama\'s Munches Gifts hero (two chip lists narrowing the results) and Build your Zookie (every choice at once) are no flow', () => {
	const slugs = flows( real( 'mamas-munches-redesign' ) );
	assert.ok( ! slugs.includes( 'choice-flow-gifts-she-ll-actually-eat' ), 'the Gifts filter is no flow' );
	assert.ok( ! slugs.includes( 'choice-flow-build-your-zookie' ), 'the Zookie builder shows every choice at once: no flow' );
	assert.deepEqual( builders( real( 'mamas-munches-redesign' ) ), [ 'Build your Zookie' ], 'the Zookie builder is its page\'s pick builder, the Gifts filter none' );
} );

test( 'negative control: Eye Care\'s lens flow is still a choice flow', () => {
	assert.ok( flows( real( 'eye-care-ward-end' ) ).includes( 'choice-flow-add-prescription-lenses' ) );
} );
