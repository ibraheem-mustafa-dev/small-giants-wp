// A part with no words is paired by the name it carries before where it stands.
import test from 'node:test';
import assert from 'node:assert';
import { partners } from '../lib/apply-partners.mjs';

const dot = ( i, x, label, more = {} ) => ( { i, no: i, kind: 'box', name: 'box:', x, y: 100, w: 17, h: 17, ...( label ? { label } : {} ), ...more } );
const got = ( d, c ) => partners( d, c ).pairs.map( ( [ a, b ] ) => `${ a.i }-${ b.i }` ).sort();

test( 'a swatch row that starts further left is paired by colour name, not by place', () => {
	const draft = [ 'Black', 'Havana', 'Tortoise' ].map( ( l, i ) => dot( i, 86 + 22 * i, l ) );
	const clone = [ 'Black', 'Havana', 'Tortoise' ].map( ( l, i ) => dot( i, 52 + 22 * i, l ) );
	assert.deepStrictEqual( got( draft, clone ), [ '0-0', '1-1', '2-2' ] );
} );

test( 'two cards each with a Black keep their own order', () => {
	const draft = [ dot( 0, 86, 'Black' ), dot( 1, 400, 'Black' ) ];
	const clone = [ dot( 0, 52, 'Black' ), dot( 1, 366, 'Black' ) ];
	assert.deepStrictEqual( got( draft, clone ), [ '0-0', '1-1' ] );
} );

test( 'a part with no name is still paired by place, and a far one has no partner', () => {
	assert.deepStrictEqual( got( [ dot( 0, 86 ), dot( 1, 500 ) ], [ dot( 0, 90 ), dot( 1, 900 ) ] ), [ '0-0' ] );
} );

test( 'names that differ between the sides fall back to place', () => {
	assert.deepStrictEqual( got( [ dot( 0, 86, 'Photo 1' ) ], [ dot( 0, 86, 'Image 1' ) ] ), [ '0-0' ] );
} );
