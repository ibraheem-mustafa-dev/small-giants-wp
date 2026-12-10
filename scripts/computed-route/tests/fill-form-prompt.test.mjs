// A draft select's prompt option (Spec 48 FR-48-57): lib/fill-form-prompt.mjs::promptOf names it, lib/fill-form.mjs::formFieldWrites
// writes it as the field's `placeholder` and leaves it out of `options`, because sgs/form-field-select prints its own empty-value
// first option. The first MUST FAIL tests fail on the code before this change: a draft's `<option>What can I help with?</option>`
// (no value attribute, so its value is its text) was written as an ordinary option and no placeholder was written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { promptOf } from '../lib/fill-form-prompt.mjs';
import { formFieldWrites } from '../lib/fill-form.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const opt = ( label, more = {} ) => ( { value: label, label, selected: false, explicit: false, disabled: false, hidden: false, ...more } );
const writes = ( options ) => Object.fromEntries( formFieldWrites( { db, block: 'sgs/form-field-select', el: { tag: 'select', options } } ).writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: a first option with no value attribute that asks a question is the placeholder, and leaves the options', () => {
	const w = writes( [ opt( 'What can I help with?' ), opt( 'Choosing a frame' ), opt( 'Booking an eye test' ) ] );
	assert.equal( w.placeholder, 'What can I help with?' );
	assert.deepEqual( w.options, [ { value: 'Choosing a frame', label: 'Choosing a frame' }, { value: 'Booking an eye test', label: 'Booking an eye test' } ] );
} );

test( 'MUST FAIL: a first option that calls for a choice is the placeholder (select, choose, pick, please, dashes, ellipsis)', () => {
	for ( const label of [ 'Select a size', 'Please choose one', 'Pick a date', '-- Choose --', 'Your topic…', 'Your topic...' ] ) {
		assert.equal( promptOf( [ opt( label ), opt( 'A' ) ] )?.label, label, label );
	}
} );

test( 'MUST FAIL: a first option that is disabled or hidden and shown at rest is the placeholder, even in plain words', () => {
	assert.equal( promptOf( [ opt( 'Topic', { disabled: true } ), opt( 'A' ) ] )?.label, 'Topic' );
	assert.equal( promptOf( [ opt( 'Topic', { hidden: true } ), opt( 'A' ) ] )?.label, 'Topic' );
} );

test( 'negative control: a first option that is a real choice stays an option (a sort box has no prompt)', () => {
	const w = writes( [ opt( 'Featured' ), opt( 'Price: low to high' ), opt( 'Brand A-Z' ) ] );
	assert.equal( w.placeholder, undefined );
	assert.equal( w.options.length, 3 );
	assert.equal( promptOf( [ opt( 'Featured' ), opt( 'Newest' ) ] ), null );
} );

test( 'negative control: a prompt-like word later in the list, or a second option, is never the prompt', () => {
	assert.equal( promptOf( [ opt( 'Featured' ), opt( 'Select a size' ) ] ), null );
	assert.equal( promptOf( [ opt( 'Choosing a frame' ), opt( 'Anything else?' ) ] ), null );
} );

test( 'negative control: a prompt-like first option with an explicit value stays an option, and so does one when a later option is ticked at rest', () => {
	assert.equal( promptOf( [ opt( 'Which one?', { explicit: true, value: 'x' } ), opt( 'A' ) ] ), null );
	assert.equal( promptOf( [ opt( 'Which one?' ), opt( 'A', { selected: true } ) ] ), null );
} );

test( 'an empty value is the placeholder as before', () => {
	const w = writes( [ { value: '', label: 'Please select', selected: false, explicit: true }, opt( 'A' ) ] );
	assert.equal( w.placeholder, 'Please select' );
	assert.deepEqual( w.options, [ { value: 'A', label: 'A' } ] );
	assert.equal( promptOf( [] ), null );
	assert.equal( promptOf( undefined ), null );
} );

test( 'a select whose prompt is empty writes no placeholder', () => {
	const w = writes( [ { value: '', label: '', selected: false, explicit: true }, opt( 'A' ) ] );
	assert.equal( w.placeholder, undefined );
	assert.deepEqual( w.options, [ { value: 'A', label: 'A' } ] );
} );
