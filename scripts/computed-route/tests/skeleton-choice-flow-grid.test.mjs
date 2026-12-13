// R162 (EC-LF-11): the lens flow's typed prescription is a small table in the draft: a row of column headings (sphere, cylinder, axis)
// above one row of three boxes for each eye, each row led by its eye's letter, the boxes named for screen readers only (an aria-label).
// The flow's panel fields carried a label only, so the clone stacked six full-width boxes with their labels. A panel's fields that
// share one row element are that row's half or third boxes, the row of cells above that holds no field and has a cell for each of
// the row's is the column headings (on the first row under it), a cell with words that holds no field leads the row (its first box),
// and a label only an aria-label gives is hidden (lib/skeleton-choice-flow.mjs::fieldGrid); they are settings the form field number
// block already has (columnHeading, rowHeading, labelStyle, width). Synthetic fact records in the readers' shapes
// (tests/fixtures/choice-flow-fixture.mjs); tests marked MUST FAIL fail on the writer that gave a field its label only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { E, FLOW, facts, run } from './fixtures/choice-flow-fixture.mjs';

// FLOW with the second question's upload panel (37) holding a table: a header row, then one row per eye.
const box = ( n, parent, label, extra = {} ) => E( n, 'input', parent, { attrs: { 'aria-label': label, inputMode: 'decimal', ...extra } } );
const row = ( n, parent, letter, labels ) => [ E( n, 'div', parent ), E( n + 1, 'span', n ), E( n + 2, 'strong', n + 1, { words: letter } ), ...labels.map( ( l, i ) => box( n + 3 + i, n, l ) ) ];
const header = ( n, parent, heads ) => [ E( n, 'div', parent ), E( n + 1, 'span', n ), ...heads.map( ( h, i ) => E( n + 2 + i, 'span', n, { words: h } ) ) ];
const PANEL = [ 38, 39, 40 ];
const TABLE = ( { heads = [ 'SPH', 'CYL', 'AXIS' ], letters = [ 'R', 'L' ], rows = 2 } = {} ) => [
	...FLOW.filter( ( x ) => ! PANEL.includes( x.n ) ),
	E( 38, 'div', 37 ),
	...( heads ? header( 80, 38, heads ) : [] ),
	...row( 90, 38, letters[ 0 ], [ 'Right sphere', 'Right cylinder', 'Right axis' ] ),
	...( rows > 1 ? row( 100, 38, letters[ 1 ], [ 'Left sphere', 'Left cylinder', 'Left axis' ] ) : [] ),
];
const fieldsOf = ( list ) => {
	const flow = run( list ).skeleton[ 0 ];
	const step = flow.innerBlocks.find( ( s ) => s.innerBlocks.some( ( n ) => /^sgs\/form-field-/.test( n.name ) ) );
	return step.innerBlocks.filter( ( n ) => /^sgs\/form-field-/.test( n.name ) );
};
const grid = ( fields ) => fields.map( ( f ) => f.attributes );

test( 'MUST FAIL: the two rows of three boxes are third-width number fields, hidden labels, column headings on the first row and each eye\'s letter on its row\'s first box', () => {
	const fields = fieldsOf( TABLE() );
	assert.deepEqual( fields.map( ( f ) => f.name ), Array( 6 ).fill( 'sgs/form-field-number' ) );
	assert.deepEqual( grid( fields ), [
		{ label: 'Right sphere', labelStyle: 'hidden', width: 'third', columnHeading: 'SPH', rowHeading: 'R' },
		{ label: 'Right cylinder', labelStyle: 'hidden', width: 'third', columnHeading: 'CYL' },
		{ label: 'Right axis', labelStyle: 'hidden', width: 'third', columnHeading: 'AXIS' },
		{ label: 'Left sphere', labelStyle: 'hidden', width: 'third', rowHeading: 'L' },
		{ label: 'Left cylinder', labelStyle: 'hidden', width: 'third' },
		{ label: 'Left axis', labelStyle: 'hidden', width: 'third' },
	] );
} );

test( 'negative controls: no heading row, a different cell count, one row, one box or four boxes in a row each leave out what they do not hold', () => {
	// No header row: widths and eye letters only.
	assert.deepEqual( grid( fieldsOf( TABLE( { heads: null } ) ) ).map( ( a ) => a.columnHeading ), Array( 6 ).fill( undefined ) );
	assert.deepEqual( grid( fieldsOf( TABLE( { heads: null } ) ) ).map( ( a ) => a.rowHeading ), [ 'R', undefined, undefined, 'L', undefined, undefined ] );
	// A header row with a cell more than the rows have is no heading row for them.
	assert.deepEqual( grid( fieldsOf( TABLE( { heads: [ 'SPH', 'CYL', 'AXIS', 'PD' ] } ) ) ).map( ( a ) => a.columnHeading ), Array( 6 ).fill( undefined ) );
	// One row: its boxes still head under the header.
	assert.deepEqual( grid( fieldsOf( TABLE( { rows: 1 } ) ) ).map( ( a ) => a.columnHeading ), [ 'SPH', 'CYL', 'AXIS' ] );
	// A row with no letter has no row heading.
	assert.deepEqual( grid( fieldsOf( TABLE( { letters: [ '', '' ] } ) ) ).map( ( a ) => a.rowHeading ), Array( 6 ).fill( undefined ) );
	// A lone box in its panel is no grid: the label only, as before.
	const lone = [ ...FLOW.filter( ( x ) => ! PANEL.includes( x.n ) ), E( 38, 'div', 37 ), box( 39, 38, 'Postcode' ) ];
	assert.deepEqual( grid( fieldsOf( lone ) ), [ { label: 'Postcode', labelStyle: 'hidden' } ] );
	// Four boxes in one row: the field's width has no fourth.
	const four = [ ...FLOW.filter( ( x ) => ! PANEL.includes( x.n ) ), E( 38, 'div', 37 ), E( 120, 'div', 38 ), ...[ 'a', 'b', 'c', 'd' ].map( ( l, i ) => box( 121 + i, 120, l ) ) ];
	assert.deepEqual( grid( fieldsOf( four ) ).map( ( a ) => a.width ), Array( 4 ).fill( undefined ) );
} );

test( 'a field named by a visible label keeps it, and a field of a block with no such setting is given none', () => {
	// The label element wraps the box: its words show.
	const labelled = [ ...FLOW.filter( ( x ) => ! PANEL.includes( x.n ) ), E( 38, 'label', 37 ), E( 39, 'span', 38, { words: 'Your postcode' } ), E( 40, 'input', 38, { attrs: { 'aria-label': 'Postcode', type: 'text' } } ) ];
	assert.deepEqual( grid( fieldsOf( labelled ) ), [ { label: 'Postcode' } ] );
	// A text box has a width but no column heading, row heading or label style.
	const text = TABLE().map( ( x ) => ( 'input' === x.tag ? { ...x, attrs: { ...x.attrs, inputMode: undefined, type: 'text' } } : x ) );
	const fields = fieldsOf( text );
	assert.deepEqual( fields.map( ( f ) => f.name ), Array( 6 ).fill( 'sgs/form-field-text' ) );
	assert.deepEqual( grid( fields ).map( ( a ) => Object.keys( a ).sort().join() ), Array( 6 ).fill( 'label,width' ) );
} );

// Three boxes in one row, each drawing a unit word ("mm") of its own: a cell that holds a box never leads its row or heads the rows below.
const unitRow = ( n, parent ) => [ E( n, 'div', parent ), ...[ 0, 1, 2 ].map( ( i ) => E( n + 1 + i, 'input', n, { words: 'mm', attrs: { 'aria-label': `Box ${ n + i }`, inputMode: 'decimal' } } ) ) ];
const base = () => FLOW.filter( ( x ) => ! PANEL.includes( x.n ) );

test( 'a row of two boxes is a half, and a box whose label is its aria-label alone is the only one hidden', () => {
	const two = [ ...base(), E( 38, 'div', 37 ), E( 120, 'div', 38 ), ...[ 'a', 'b' ].map( ( l, i ) => box( 121 + i, 120, l ) ) ];
	assert.deepEqual( grid( fieldsOf( two ) ).map( ( a ) => a.width ), [ 'half', 'half' ] );
	// A number box a visible <label> wraps shows that label.
	const wrapped = [ ...base(), E( 38, 'label', 37 ), E( 39, 'span', 38, { words: 'Your dose' } ), E( 40, 'input', 38, { attrs: { 'aria-label': 'Dose', inputMode: 'decimal' } } ) ];
	assert.deepEqual( grid( fieldsOf( wrapped ) ), [ { label: 'Dose' } ] );
	// A number box with no aria-label has no label of its own to hide.
	const bare = [ ...base(), E( 38, 'div', 37 ), E( 39, 'span', 38, { words: 'Your dose' } ), E( 40, 'input', 38, { attrs: { inputMode: 'decimal' } } ) ];
	assert.equal( grid( fieldsOf( bare ) )[ 0 ].labelStyle, undefined );
} );

test( 'a cell that holds a box never leads its row or heads the rows below it, whatever words sit beside the box', () => {
	const list = [ ...base(), E( 38, 'div', 37 ), ...unitRow( 130, 38 ), ...unitRow( 150, 38 ) ];
	const fields = grid( fieldsOf( list ) );
	assert.equal( fields.length, 6 );
	assert.deepEqual( fields.map( ( a ) => a.width ), Array( 6 ).fill( 'third' ) );
	assert.deepEqual( fields.map( ( a ) => a.rowHeading ), Array( 6 ).fill( undefined ) );
	assert.deepEqual( fields.map( ( a ) => a.columnHeading ), Array( 6 ).fill( undefined ) );
} );

test( 'a block with no width setting is given no width, however many boxes share the row', () => {
	const f = facts();
	const had = f.attr;
	f.attr = ( block, name ) => 'width' !== name && had( block, name );
	const fields = run( TABLE(), { facts: f } ).skeleton[ 0 ].innerBlocks.flatMap( ( s ) => s.innerBlocks ).filter( ( n ) => /^sgs\/form-field-/.test( n.name ) );
	assert.equal( fields.length, 6 );
	assert.deepEqual( fields.map( ( n ) => n.attributes.width ), Array( 6 ).fill( undefined ) );
} );
