// EC-REST-7: a flow field's own drawn parts stand beside its input in the draft: the column heading over a box of a
// prescription table, the row heading that leads its row and the drop area's button. Each is read as its own slot
// (skeleton-decisions.json rules.choiceFlow.slots.field), so Fill judges its look against the draft element that draws it.
// Synthetic fact records in the readers' shapes; tests marked MUST FAIL fail on the writer that paired a field's input only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { E, FLOW, R0, run } from './fixtures/choice-flow-fixture.mjs';

const PANEL = [ 38, 39, 40 ];
const without = () => FLOW.filter( ( x ) => ! PANEL.includes( x.n ) );
// An element the draft draws: rendered, so the inventory holds it.
const D = ( n, tag, parent, o = {} ) => E( n, tag, parent, { rendered: R0, ...o } );
const box = ( n, parent, label ) => D( n, 'input', parent, { attrs: { 'aria-label': label, inputMode: 'decimal' } } );
const TABLE = [
	...without(),
	D( 38, 'div', 37 ),
	D( 80, 'div', 38 ), D( 81, 'span', 80 ), D( 82, 'span', 80, { words: 'SPH' } ), D( 83, 'span', 80, { words: 'CYL' } ),
	D( 90, 'div', 38 ), D( 91, 'span', 90 ), D( 92, 'strong', 91, { words: 'R' } ), box( 93, 90, 'Right sphere' ), box( 94, 90, 'Right cylinder' ),
];
const DROP = [
	...without(),
	D( 38, 'label', 37, { style: [ [ 'border-top-style', 'dashed' ] ] } ),
	D( 39, 'span', 38, { words: 'Drop it here' } ),
	D( 120, 'span', 38, { words: 'Choose file', style: [ [ 'border-top-style', 'solid' ], [ 'padding-top', '10px' ] ] } ),
	D( 40, 'input', 38, { attrs: { type: 'file' } } ),
];
const fieldsOf = ( list ) => {
	const step = run( list ).skeleton[ 0 ].innerBlocks.find( ( s ) => s.innerBlocks.some( ( n ) => /^sgs\/form-field-/.test( n.name ) ) );
	return step.innerBlocks.filter( ( n ) => /^sgs\/form-field-/.test( n.name ) );
};
// The template element each part slot of a field is read from, its input's own slot left out.
const parts = ( node ) => Object.fromEntries( Object.entries( node.draftSlots ?? {} ).filter( ( [ slot ] ) => /heading|file-button/.test( slot ) ).map( ( [ slot, f ] ) => [ slot, f.tpl.split( '#' )[ 0 ] ] ) );

test( 'MUST FAIL: each box of a prescription table reads its column heading from the heading cell and its row heading from the leading cell', () => {
	assert.deepEqual( fieldsOf( TABLE ).map( parts ), [
		{ '.sgs-form-field__column-heading': 'Root/82', '.sgs-form-field__row-heading': 'Root/91' },
		{ '.sgs-form-field__column-heading': 'Root/83' },
	] );
} );

test( 'MUST FAIL: a drop area reads the file field\'s button from the draft element that says its words', () => {
	const [ field ] = fieldsOf( DROP );
	assert.equal( field.name, 'sgs/form-field-file' );
	assert.equal( field.attributes.buttonLabel, 'Choose file' );
	assert.deepEqual( parts( field ), { '.sgs-form-field__file-zone > .sgs-form-field__file-label > .sgs-form-field__file-button': 'Root/120' } );
} );

test( 'a field with no drawn part of its own is read by its input alone', () => {
	assert.deepEqual( fieldsOf( FLOW ).map( parts ), [ {} ] );
} );
