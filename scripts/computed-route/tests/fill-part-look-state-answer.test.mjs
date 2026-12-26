// A value read for a state is dealt with only by a saved value or a row about that same state, and a row that only warns the block moves
// by itself never deals with it (lib/fill-part-look-modes.mjs::answersOf, pairedByFill).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answersOf, pairedByFill } from '../lib/fill-part-look-modes.mjs';

const cal = { settings: { liftDistance: { slots: [ 'button' ], properties: [ 'translate' ] } } };
const calOf = () => cal;
const read = { node: 'n', block: 'x/y', setting: 'liftDistance', of: 'liftDistance', property: 'translate (hover)' };
const row = ( x ) => ( { node: 'n', slot: 'button', property: 'translate', ...x } );
const answered = ( rows, writes = [], k = read ) => answersOf( { writes, rows, calOf } )( k );

test( 'a row about the part at rest does not answer its hover read; a row about the hover does', () => {
	assert.equal( answered( [ row() ] ), false );
	assert.equal( answered( [ row( { state: 'hover' } ) ] ), true );
	assert.equal( answered( [ row( { property: 'translate (hover)' } ) ] ), true );
	assert.equal( answered( [ row( { state: 'hover' } ) ], [], { ...read, property: 'translate' } ), false );
	assert.equal( answered( [ row( { state: null } ) ], [], { ...read, property: 'translate' } ), true );
} );

test( 'a warning that the block moves by itself is never an answer; a saved value is', () => {
	assert.equal( answered( [ row( { state: 'hover', warnsOnly: true } ) ] ), false );
	assert.equal( answered( [], [ { node: 'n', attr: 'liftDistance' } ] ), true );
} );

test( 'a hover read nothing answered is not left to Fill\'s own pairing', () => {
	const w = { attr: 'liftDistance', property: 'transform (hover)' };
	assert.equal( pairedByFill( 'x/y', cal, w, [ 'button' ], () => false ), false );
	assert.equal( pairedByFill( 'x/y', cal, w, [ 'button' ], () => true ), true );
	assert.equal( pairedByFill( 'x/y', cal, { attr: 'liftDistance', property: 'transform' }, [ 'button' ], () => false ), true );
} );
