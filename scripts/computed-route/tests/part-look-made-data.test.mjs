// What the draft draws only for some of the visitor's data: a saved list while it holds items, and a basket offer while the item is not in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conditionalParts, emptiedNames, emptyListAt, readMadeList, renameItemsInPage, sameLines } from '../lib/part-look-made-data.mjs';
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

test( 'a part of a filled basket is read with the items renamed, never from the emptied basket', () => {
	const { conditional, parts } = locators.groups.drawer;
	assert.ok( conditional.parts.every( ( p ) => parts[ p ] ) && parts[ conditional.keeps ] );
	const names = [ 'item', 'upsell', 'upsellTitle', 'panelEmpty' ];
	assert.deepEqual( conditionalParts( conditional, names, { item: 'x' } ), [ 'upsell', 'upsellTitle' ] );
	assert.deepEqual( conditionalParts( conditional, names, { upsell: 'x', upsellTitle: 'x' } ), [] );
	assert.deepEqual( emptiedNames( names, { item: 'x' }, conditional ), [ 'panelEmpty' ] );
	assert.deepEqual( emptiedNames( names, {}, undefined ), names );
} );

test( 'the renamed page is taken only while it holds the same lines', () => {
	const lines = [ { text: 'One 4' }, { text: 'Two 5' } ];
	assert.equal( sameLines( lines, [ { text: 'One 4' }, { text: 'Two 5' } ] ), true );
	assert.equal( sameLines( lines, [ { text: 'One 4' } ] ), false );
	assert.equal( sameLines( lines, undefined ), false );
	assert.equal( sameLines( undefined, undefined ), false );
} );

test( 'every stored line takes another id and keeps its words; what is not a list stays', () => {
	const store = ( entries ) => ( { ...entries, getItem( k ) { return this[ k ]; }, setItem( k, v ) { this[ k ] = v; } } );
	const local = store( { cart: JSON.stringify( [ { id: 'trial', name: 'Trio' } ] ), account: JSON.stringify( { id: 'me' } ), flag: '1', word: 'plain' } );
	Object.defineProperties( local, { getItem: { enumerable: false }, setItem: { enumerable: false } } );
	const saved = globalThis.window;
	globalThis.window = { localStorage: local, sessionStorage: {} };
	try {
		assert.equal( renameItemsInPage(), 1 );
	} finally {
		globalThis.window = saved;
	}
	assert.deepEqual( JSON.parse( local.cart ), [ { id: 'trial-renamed', name: 'Trio' } ] );
	assert.equal( local.account, JSON.stringify( { id: 'me' } ) );
	assert.equal( local.word, 'plain' );
} );
