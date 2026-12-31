// A saved list is read while it holds items (lib/part-look-made-data.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { emptyListAt, readMadeList } from '../lib/part-look-made-data.mjs';
import { madeViews } from '../part-look.mjs';

const json = ( file ) => JSON.parse( fs.readFileSync( new URL( `../data/${ file }`, import.meta.url ), 'utf8' ) );
const locators = json( 'part-locators.json' );

const steps = ( over = {} ) => {
	const done = [];
	const log = ( name, value = true ) => async ( ...a ) => {
		done.push( [ name, ...a ].join( ' ' ) );
		return value;
	};
	return {
		done, notes: [], width: 1440, count: 2,
		tabs: [ { list: true, empty: null }, { list: true, empty: [ 'Nothing saved', 'Keep one.', 'Shop' ] } ],
		open: log( 'open' ), leave: log( 'leave' ), keys: async () => [ 'a', 'b', 'c' ], press: log( 'press' ), back: log( 'back' ), read: log( 'read' ),
		...over,
	};
};

test( 'a saved list is read after two items are kept from its empty view', async () => {
	const s = steps();
	assert.equal( await readMadeList( s ), true );
	assert.deepEqual( s.done, [ 'open 1', 'leave Shop', 'press a', 'press b', 'back', 'open 1', 'read' ] );
} );

test( 'a view with no empty list is left alone, and one whose items cannot be kept is not read', async () => {
	const none = steps( { tabs: [ { list: true, empty: null }, { list: false, empty: [ '', 'No address', 'Add' ] } ] } );
	assert.equal( emptyListAt( none.tabs ), -1 );
	assert.equal( await readMadeList( none ), false );
	assert.deepEqual( none.done, [] );
	const bare = steps( { keys: async () => [] } );
	assert.equal( await readMadeList( bare ), false );
	assert.ok( ! bare.done.includes( 'read' ) );
	assert.match( bare.notes[ 0 ], /no control that keeps one/ );
} );

test( 'the account reads the line under its saved list and writes it on the live line', () => {
	const group = locators.groups.accountIn;
	const made = madeViews( group, locators ).saved;
	assert.ok( made.spec.parts[ made.press ], 'the control that keeps an item is a located part' );
	assert.equal( group.parts.savedHint.view, 'saved' );
	assert.equal( json( 'part-live-selectors.json' ).beyondSettings[ 'sgs/account' ].savedHint, '.sgs-account__saved-hint' );
} );
