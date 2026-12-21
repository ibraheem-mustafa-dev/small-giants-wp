// The text part the node's own draft element is (N43, Indus about counters): a stat's client decision made the counter of the number's
// element and absorbed the label beside it. Fill read that element at the root only, so the number part's settings (numberColour) were
// never read and the number's type (62px, weight 800) was written to the label's settings, the only text part with any.
// lib/part-derive.mjs::ownTextParts finds the number part by what the element says (the words of the `number` setting) once the
// node's other text part (the label) is read at an element of its own, and deriveSlotTargets reads it there for text properties.
// Tests marked MUST FAIL fail on the code before the change (part-derive-own-part.mutations.json kills each rule). Planted records;
// the framework DB is the committed one (sgs/counter's `number` and `label` settings name their parts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveSlotTargets, ownTextParts, TEXT_ONLY } from '../lib/part-derive.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const at = ( tag ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block' } } );
const NUMBER = '.sgs-counter__number';
const LABEL = '.sgs-counter__label';
const CAL = {
	block: 'sgs/counter',
	elements: { '': at( 'div' ), [ NUMBER ]: at( 'span' ), [ LABEL ]: at( 'span' ) },
	settings: { numberColour: { slot: NUMBER, property: 'color' }, labelColour: { slot: LABEL, property: 'color' }, labelFontSize: { slot: LABEL, property: 'font-size' } },
};
const row = ( key, parentKey, words ) => ( { key, parentKey, tag: 'div', words, visible: { 1440: true }, box: { 1440: { w: 100, h: 20 } } } );
const model = ( words = [ '1962', 'Family-run since' ] ) => inventoryModel( { elements: [ row( 'Root/1#0', null, '' ), row( 'Root/2#0', 'Root/1#0', words[ 0 ] ), row( 'Root/3#0', 'Root/1#0', words[ 1 ] ) ] } );
const node = ( { attributes = { number: 1962, label: 'Family-run since' }, label = { tpl: 'Root/3#0' }, labelSlot = LABEL, extra = [] } = {} ) => ( {
	index: 0, name: 'sgs/counter', node: { attributes }, children: [],
	targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/2#0' }, scoped: false }, ...( label ? [ { id: `0:${ labelSlot }`, index: 0, slot: labelSlot, finder: label, scoped: true } ] : [] ), ...extra ],
} );
const run = ( n, m = model() ) => deriveSlotTargets( { nodes: [ n ], calFor: () => CAL, m } );

test( 'MUST FAIL: the number part is read at the node\'s own element, for text properties alone, once the label is read at an element of its own', () => {
	const n = node();
	const out = run( n );
	assert.deepEqual( out.derived, [ { index: 0, block: 'sgs/counter', slot: NUMBER, kind: 'own-part' } ] );
	const t = n.targets.find( ( x ) => NUMBER === x.slot );
	assert.deepEqual( t.finder, { tpl: 'Root/2#0' } );
	assert.deepEqual( t.only, TEXT_ONLY );
	assert.equal( t.derived, 'own-part' );
} );

test( 'a second pass over the same node adds nothing (negative control: the slot is taken)', () => {
	const n = node();
	run( n );
	assert.deepEqual( run( n ).derived, [] );
	assert.equal( n.targets.filter( ( x ) => NUMBER === x.slot ).length, 1 );
} );

test( 'no number part is read where the label has no element of its own (negative control: the own element may be the whole block)', () => {
	assert.deepEqual( run( node( { label: null } ) ).derived, [] );
} );

test( 'no number part is read where the label is read at the node\'s own element too (negative control: one element, not two parts)', () => {
	assert.deepEqual( run( node( { label: { tpl: 'Root/2#0' } } ) ).derived, [] );
} );

test( 'no number part is read where the element read for the label does not say the label\'s words (negative control)', () => {
	assert.deepEqual( run( node(), model( [ '1962', 'Something else' ] ) ).derived, [] );
} );

test( 'no part is read where the node\'s own element says no setting\'s words (negative control)', () => {
	assert.deepEqual( run( node(), model( [ '2024', 'Family-run since' ] ) ).derived, [] );
} );

test( 'no part is read where the block has one text setting alone (negative control: nothing to tell apart)', () => {
	assert.deepEqual( run( node( { attributes: { number: 1962 }, label: null } ) ).derived, [] );
} );

// A block with three text parts, as the framework DB would name them (a stand-in database: which setting names which part).
const PARTS = { aText: 'one', bText: 'two', cText: 'three' };
const fakeDb = { prepare: ( sql ) => ( /canonical_slot/.test( sql ) ? { get: ( block, attr ) => ( { canonical_slot: PARTS[ attr ] ?? null } ) } : { all: () => [ { attr_name: 'oneColour', css_element: 'one', css_state: null }, { attr_name: 'twoColour', css_element: 'two', css_state: null }, { attr_name: 'threeColour', css_element: 'three', css_state: null }, { attr_name: 'pickerColour', css_element: 'one', css_state: null } ] } ) };
const THREE = { block: 'x/three', elements: { '': at( 'div' ), '.x__one': at( 'span' ), '.x__two': at( 'span' ), '.x__three': at( 'span' ), '.x__picker-one': at( 'span' ) }, settings: { oneColour: { slot: '.x__one' }, twoColour: { slot: '.x__two' }, threeColour: { slot: '.x__three' }, pickerColour: { slot: '.x__picker-one' } } };
const three = ( attributes, readC = true ) => ( { index: 0, name: 'x/three', node: { attributes }, children: [], targets: [ { slot: '', finder: { tpl: 'Root/2#0' } }, ...( readC ? [ { slot: '.x__three', finder: { tpl: 'Root/3#0' } } ] : [] ) ] } );
const ownOf = ( n, m ) => ownTextParts( { n, cal: THREE, m, own: 'Root/2#0', taken: new Set(), db: fakeDb } ).map( ( p ) => p.slot );

test( 'MUST FAIL: an element saying the words of two settings that name different parts is no part\'s (negative control: one setting is)', () => {
	const m = model( [ 'Offer', 'Other' ] );
	assert.deepEqual( ownOf( three( { aText: 'Offer', cText: 'Other' } ), m ), [ '.x__one' ], 'one setting says the element\'s words: its part' );
	assert.deepEqual( ownOf( three( { aText: 'Offer', bText: 'Offer', cText: 'Other' } ), m ), [], 'two settings of two parts say them: it cannot tell which' );
} );

test( 'the part\'s slots are the elements the markup names for it (negative control: a setting of another part filed under the same name is not read)', () => {
	assert.deepEqual( ownOf( three( { aText: 'Offer', cText: 'Other' } ), model( [ 'Offer', 'Other' ] ) ), [ '.x__one' ], 'the picker\'s slot is not the one part\'s' );
} );

test( 'MUST FAIL: a number part the look draws as the root\'s own box is left to the root read (negative control: a part of its own is read)', () => {
	const sized = ( px ) => ( { 375: { height: px, width: px }, 768: { height: px, width: px }, 1440: { height: px, width: px } } );
	const same = { ...CAL, elements: { ...CAL.elements, '': sized( '40px' ), [ NUMBER ]: sized( '40px' ) } };
	const apart = { ...CAL, elements: { ...CAL.elements, '': sized( '40px' ), [ NUMBER ]: sized( '20px' ) } };
	const own = ( cal, taken = new Set() ) => ownTextParts( { n: node(), cal, m: model(), own: 'Root/2#0', taken } ).map( ( p ) => p.slot );
	assert.deepEqual( own( same ), [] );
	assert.deepEqual( own( apart ), [ NUMBER ] );
	assert.deepEqual( own( apart, new Set( [ NUMBER ] ) ), [], 'a slot a target already holds is not read twice' );
} );
