// A ruled value is a setting of a block: written on every block the ruling names, whatever part its comparison rows are about.
// Run: node --test tests/ruled-settings.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { decideSurface } from '../apply.mjs';
import { ledgerIndex } from '../lib/apply-ledger.mjs';
import { finish, rulingFor } from '../lib/apply-rulings.mjs';
import { ruledSettings } from '../lib/fill-rulings.mjs';

const entry = ( o = {} ) => ( { id: 'R-1', block: 'sgs/choice-flow-question', node: 'sgs/choice-flow-question', surfaces: [ 'flow' ], scope: 'the intro line', part: 'intro', state: '*', property: 'max-width', apply: { set: { introWidth: 'none' } }, ...o } );
const where = { ref: 'cr-ref-flow-1', surface: 'flow', block: 'sgs/choice-flow-question', attrs: { introWidth: '58' } };
const question = ( n, attributes = {} ) => ( { name: 'sgs/choice-flow-question', attributes: { className: `cr-ref-flow-${ n }`, ...attributes }, innerBlocks: [] } );

test( 'a `set` naming a part is written on the block asked for no part, another part, or its own', () => {
	const index = ledgerIndex( [ entry() ] );
	for ( const part of [ null, 'label', 'intro' ] ) {
		assert.deepEqual( rulingFor( index, { ...where, part } ).writes, [ { attr: 'introWidth', value: 'none' } ], String( part ) );
	}
} );

test( 'another surface, block type or `when` value: no write', () => {
	const index = ledgerIndex( [ entry( { apply: { when: { attrs: { introWidth: '58' } }, set: { introWidth: 'none' } } } ) ] );
	assert.deepEqual( rulingFor( index, { ...where, surface: 'home' } ).writes, [] );
	assert.deepEqual( rulingFor( index, { ...where, block: 'sgs/form-step' } ).writes, [] );
	assert.deepEqual( rulingFor( index, { ...where, attrs: { introWidth: '40' } } ).writes, [] );
} );

test( 'a row matched only for its `set` never carries its `remove`; matched at its part it carries both', () => {
	const index = ledgerIndex( [ entry( { apply: { set: { introWidth: 'none' }, remove: { attrs: [ 'introColour' ] } } } ) ] );
	const attrs = { introWidth: '58', introColour: 'primary' };
	const away = rulingFor( index, { ...where, attrs } );
	assert.deepEqual( away.writes, [ { attr: 'introWidth', value: 'none' } ] );
	assert.deepEqual( finish( [ { attr: 'introColour', value: 'accent' } ], away ), [ { attr: 'introColour', value: 'accent' } ] );
	const at = rulingFor( index, { ...where, attrs, part: 'intro' } );
	assert.deepEqual( at.writes, [ { attr: 'introColour', unset: true }, { attr: 'introWidth', value: 'none' } ] );
} );

test( 'a `set` on named elements stays on those elements, at every part', () => {
	const index = ledgerIndex( [ entry( { node: 'cr-ref-flow-1' } ) ] );
	assert.deepEqual( rulingFor( index, { ...where } ).writes, [ { attr: 'introWidth', value: 'none' } ] );
	assert.deepEqual( rulingFor( index, { ...where, ref: 'cr-ref-flow-2' } ).writes, [] );
} );

test( 'Fill sets the ruled value on every named block of the finished tree, once, with a report row', () => {
	const tree = [ { name: 'sgs/choice-flow', attributes: {}, innerBlocks: [ question( 1 ), question( 2, { introWidth: '58' } ), question( 3, { introWidth: 'none' } ) ] } ];
	const held = ruledSettings( { tree, surface: 'flow', entries: [ entry() ] } );
	assert.deepEqual( tree[ 0 ].innerBlocks.map( ( n ) => n.attributes.introWidth ), [ 'none', 'none', 'none' ] );
	assert.equal( tree[ 0 ].attributes.introWidth, undefined );
	assert.deepEqual( held.map( ( h ) => [ h.id, h.node, h.prop, h.applied ] ), [ [ 'R-1', 'cr-ref-flow-1', 'introWidth', true ], [ 'R-1', 'cr-ref-flow-2', 'introWidth', true ] ] );
	const other = [ question( 1 ) ];
	assert.deepEqual( ruledSettings( { tree: other, surface: 'home', entries: [ entry() ] } ), [] );
	assert.equal( other[ 0 ].attributes.introWidth, undefined );
} );

test( 'the applier plans a block\'s ruled write once however many of its parts are paired', () => {
	const pairs = [ null, 'intro', 'label' ].map( ( slot ) => ( { ref: where.ref, key: `${ where.ref }:${ slot }`, tpl: 'n', slot } ) );
	const facts = { 1440: { facts: {} } };
	const { ops } = decideSurface( { surface: { name: 'flow', postId: 7, pairs, coverage: false }, drafts: facts, lives: facts, blocks: { 7: { blocks: { [ where.ref ]: { block: where.block, attrs: {} } } } }, families: [], ledger: ledgerIndex( [ entry() ] ) } );
	assert.deepEqual( ops.map( ( o ) => [ o.family, o.writes ] ), [ [ 'ruling', [ { attr: 'introWidth', value: 'none' } ] ] ] );
} );
