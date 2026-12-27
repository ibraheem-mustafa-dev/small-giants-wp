// The visitor's-eye comparison: what it pairs, and that no difference past the browser's rounding is dropped, however many there are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { diffReadings, groupRows, reads } from '../lib/visitor-diff.mjs';

const word = ( name, y, more = {} ) => ( { kind: 'words', name, region: 'page', x: 20, y, w: 100, h: 20, size: '16px', cut: '0 0 0 0', ...more } );
const box = ( y, more = {} ) => ( { kind: 'box', name: '', region: 'page', x: 10, y, w: 200, h: 60, ground: 'rgb(1, 2, 3)', corners: '4 4 4 4', cut: '0 0 0 0', ...more } );
const page = ( ...items ) => ( { items, sideways: 0 } );
const rows = ( a, b ) => diffReadings( page( ...a ), page( ...b ) ).rows;

test( 'two readings that agree give no row', () => {
	assert.deepEqual( rows( [ word( 'One', 0 ), box( 40 ) ], [ word( 'One', 0.5 ), box( 40.5 ) ] ), [] );
} );

test( 'a gap of one pixel is a row, and what follows it is not counted again', () => {
	const got = rows( [ word( 'One', 0 ), word( 'Two', 40 ), word( 'Three', 80 ) ], [ word( 'One', 0 ), word( 'Two', 41 ), word( 'Three', 81 ) ] );
	assert.deepEqual( got.map( ( r ) => [ r.name, r.what, r.draft, r.clone ] ), [ [ 'Two', 'space above', 40, 41 ] ] );
} );

test( 'every difference is kept, past any number of them', () => {
	const many = Array.from( { length: 300 }, ( _, i ) => `Line ${ i }` );
	const got = rows( many.map( ( t, i ) => word( t, i * 30 ) ), many.map( ( t, i ) => word( t, i * 30, { size: `${ 17 + i }px` } ) ) );
	assert.equal( got.length, 300 );
	assert.equal( groupRows( got ).length, 300 );
} );

test( 'a box is paired by its place once the page has moved down', () => {
	const got = rows( [ word( 'One', 0 ), word( 'Two', 200 ), box( 190 ) ], [ word( 'One', 0 ), word( 'Two', 500 ), box( 490, { corners: '30 30 30 30' } ) ] );
	assert.deepEqual( got.filter( ( r ) => 'box' === r.kind ).map( ( r ) => [ r.what, r.draft, r.clone ] ), [ [ 'corners', '4 4 4 4', '30 30 30 30' ] ] );
} );

test( 'a cut-off edge is a row; words kept for a screen reader are not', () => {
	const got = rows( [ word( 'Card', 0 ) ], [ word( 'Card', 0, { cut: '0 0 0 12' } ), word( 'Skip to content', 0, { cut: 'all' } ) ] );
	assert.deepEqual( got.map( ( r ) => r.what ), [ 'cut' ] );
} );

test( 'a thing only one side draws is a row on either side', () => {
	assert.deepEqual( rows( [ word( 'One', 0 ), word( 'Gone', 40 ), box( 90 ) ], [ word( 'One', 0 ), word( 'New', 40 ) ] ).map( ( r ) => [ r.kind, r.what ] ).sort(), [ [ 'box', 'only in the draft' ], [ 'words', 'only in the draft' ], [ 'words', 'only on the clone' ] ] );
} );

test( 'a place inside a box is compared in the same box only', () => {
	const at = ( around, inX ) => word( 'One', 0, { around, inX, inY: 0 } );
	assert.equal( rows( [ at( [ 200, 40 ], 10 ) ], [ at( [ 200, 40 ], 14 ) ] ).length, 1 );
	assert.equal( rows( [ at( [ 200, 40 ], 10 ) ], [ at( [ 600, 400 ], 14 ) ] ).length, 0 );
} );

test( 'a colour differs at any distance, a size past the rounding', () => {
	assert.equal( reads( 'colour', 'rgb(1, 2, 3)', 'rgb(1, 2, 4)' ), false );
	assert.equal( reads( 'size', '16px', '16.05px' ), true );
	assert.equal( reads( 'size', '16px', '16.5px' ), false );
	assert.equal( reads( 'border', '1 solid rgb(1, 2, 3)', '1 dashed rgb(1, 2, 3)' ), false );
} );
