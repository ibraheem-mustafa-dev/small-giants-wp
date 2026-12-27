// What an earlier clone had right and a newer one has not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, lostSince } from '../lib/visitor-lost.mjs';

const row = ( name, what, draft, clone, more = {} ) => ( { kind: 'words', region: 'page', name, at: 0, what, draft, clone, ...more } );
const page = ( rows, more = {} ) => ( { page: 'home', width: 1440, step: 1, paired: 9, rows, ...more } );

test( 'a difference the earlier clone did not have is a detail that matched and was lost', () => {
	const got = lostSince( [ page( [] ) ], [ page( [ row( 'Sort', 'w', 183, 163 ) ] ) ] );
	assert.deepEqual( got.lost.map( ( r ) => [ r.page, r.width, r.name, r.what ] ), [ [ 'home', 1440, 'Sort', 'w' ] ] );
	assert.deepEqual( got.further, [] );
} );

test( 'a difference that was there already is not called lost', () => {
	const same = page( [ row( 'Sort', 'w', 183, 163 ) ] );
	assert.deepEqual( lostSince( [ same ], [ same ] ), { lost: [], further: [], unread: [] } );
} );

test( 'a difference that grew is listed with its earlier value, one that shrank is not', () => {
	const was = [ page( [ row( 'Tape', 'turn', 1, 0 ), row( 'Size', 'size', '11px', '9.5px' ) ] ) ];
	const got = lostSince( was, [ page( [ row( 'Tape', 'turn', 1, 4 ), row( 'Size', 'size', '11px', '10.8px' ) ] ) ] );
	assert.deepEqual( got.further.map( ( r ) => [ r.name, r.was, r.clone ] ), [ [ 'Tape', 0, 4 ] ] );
	assert.deepEqual( got.lost, [] );
} );

test( 'a part the earlier clone did not have never matched', () => {
	const was = [ page( [ row( 'Note', 'only in the draft', 'Note', '' ) ] ) ];
	assert.deepEqual( lostSince( was, [ page( [ row( 'Note', 'space above', 2, 0 ) ] ) ] ).lost, [] );
} );

test( 'two parts of one name answer one earlier row each', () => {
	const was = [ page( [ row( 'Add', 'h', 44, 40 ) ] ) ];
	assert.equal( lostSince( was, [ page( [ row( 'Add', 'h', 44, 40 ), row( 'Add', 'h', 44, 40 ) ] ) ] ).lost.length, 1 );
} );

test( 'parts with no words are told apart by the draft\'s value', () => {
	const box = ( draft, clone ) => row( '', 'corners', draft, clone, { kind: 'box' } );
	assert.equal( lostSince( [ page( [ box( '4 4 4 4', '0 0 0 0' ) ] ) ], [ page( [ box( '30 30 30 30', '0 0 0 0' ) ] ) ] ).lost.length, 1 );
} );

test( 'a page with no earlier reading, or an unread one, is named and never passes in silence', () => {
	const now = [ page( [ row( 'A', 'w', 1, 9 ) ] ), page( [], { width: 375 } ) ];
	assert.deepEqual( lostSince( [ page( [], { width: 375, error: 'timeout', paired: 0 } ) ], now ), { lost: [], further: [], unread: [ 'home 1440 1', 'home 375 1' ] } );
} );

test( 'distance counts every number and answers null for words', () => {
	assert.equal( distance( { draft: '4 4 4 4', clone: '6 4 4 3' } ), 3 );
	assert.equal( distance( { draft: 'none', clone: 'solid' } ), null );
} );
