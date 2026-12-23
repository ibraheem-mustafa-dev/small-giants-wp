// parity/lib/entrances.mjs::compareEntrances: a block that moves in the draft and that the live sample does not hold is a row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareEntrances } from '../../parity/lib/entrances.mjs';

const NOT_HELD = 'not on the clone';

const side = ( blocks ) => ( { blocks, loops: [] } );
const rows = ( draft, live, elsewhere ) => compareEntrances( side( draft ), side( live ), 150, elsewhere && side( elsewhere ) );

test( 'MUST FAIL: blocks the draft moves and the clone does not hold are one row for each timing', () => {
	const got = rows( { heading: [ 0, 300 ], 'trade card': [ 200, 600 ], 'about card': [ 200, 600 ] }, { heading: [ 0, 300 ] } );
	assert.deepEqual( got.map( ( r ) => [ r.key, r.draft, r.live ] ), [ [ 'entrance "trade card" and 1 more', '200-600ms', NOT_HELD ] ] );
	assert.equal( rows( { heading: [ 0, 300 ], cta: [ 500, 900 ] }, {} ).length, 2 );
} );

test( 'negative control: a block that stands still and is not held, and one that rides a panel both sides move alike, are no row', () => {
	assert.deepEqual( rows( { heading: [ 0, 300 ], 'body words': null }, { heading: [ 0, 300 ] } ), [] );
	assert.deepEqual( rows( { panel: [ 0, 300 ], '01': [ 20, 300 ] }, { panel: [ 0, 300 ] } ), [] );
} );

test( 'a block the surface\'s own root does not hold is compared where the whole page has it', () => {
	assert.deepEqual( rows( { bar: null, hero: [ 0, 700 ] }, { bar: null }, { bar: null, hero: [ 0, 700 ] } ), [] );
	assert.deepEqual( rows( { bar: null, hero: [ 0, 700 ] }, { bar: null }, { bar: null, hero: null } ).map( ( r ) => r.live ), [ 'static' ] );
} );
