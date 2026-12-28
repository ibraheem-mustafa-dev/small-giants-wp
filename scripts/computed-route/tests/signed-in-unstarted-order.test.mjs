// The unreached look of an order's steps (lib/signed-in-unstarted-order.mjs): which parts it is read for, the draft's own first
// state, the stored orders set to it, and the looks the joined copies give.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { loadDraft } from '../lib/intake-ast.mjs';
import { beyondLooks } from '../lib/part-look-beyond.mjs';
import { orderStates, reachedParts, restateStoredInPage, withUnstarted } from '../lib/signed-in-unstarted-order.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const DATA = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-live-selectors.json' ), 'utf8' ) );
const step = ( ground ) => ( { text: '', styles: {}, box: { x: 0, y: 0, w: 100, h: 30 }, looks: { 'background-color': ground } } );
// A reader that gives the planted looks, the first instance's standing for the part.
const read = ( part, instances ) => [ { property: 'background-color', draft: Object.fromEntries( Object.entries( instances ).filter( ( [ , l ] ) => l.length ).map( ( [ w, l ] ) => [ w, l[ 0 ].looks[ 'background-color' ] ] ) ) } ];
const grounds = ( reads ) => beyondLooks( { part: 'orderStep', entry: DATA.beyondSettings[ 'sgs/account' ].orderStep, reads, read } ).map( ( l ) => [ l.selector, l.draft[ 1440 ] ] ).sort();

test( 'MUST FAIL: delivered orders alone give no base step look; the unstarted order\'s steps give it, and no other selector', () => {
	const delivered = { orderStep: { 1440: [ step( 'gold' ), step( 'gold' ), step( 'gold' ), step( 'gold' ) ] } };
	assert.deepEqual( grounds( delivered ), [ [ '.sgs-account__od-step--done', 'gold' ] ] );
	const joined = withUnstarted( delivered, { 1440: { orderStep: [ step( 'gold' ), step( 'white' ), step( 'white' ), step( 'white' ) ] } } );
	assert.deepEqual( grounds( joined ), [ [ '.sgs-account__od-step', 'white' ], [ '.sgs-account__od-step--done', 'gold' ] ] );
} );

test( 'MUST FAIL: a lone unreached step is not taken for the step the draft draws apart', () => {
	const delivered = { orderStep: { 1440: [ step( 'gold' ), step( 'gold' ) ] } };
	const joined = withUnstarted( delivered, { 1440: { orderStep: [ step( 'gold' ), step( 'white' ) ] } } );
	assert.deepEqual( grounds( joined ), [ [ '.sgs-account__od-step', 'white' ], [ '.sgs-account__od-step--done', 'gold' ] ] );
} );

test( 'a part or width the first read did not locate, and an order of one step, add nothing', () => {
	const reads = { orderStep: { 1440: [ step( 'gold' ) ] } };
	assert.deepEqual( withUnstarted( reads, { 375: { orderStep: [ step( 'gold' ), step( 'white' ) ] }, 1440: { orderStepLabel: [ step( 'a' ), step( 'b' ) ], orderStep: [ step( 'gold' ) ] } } ), reads );
	assert.deepEqual( withUnstarted( reads, null ), reads );
} );

test( 'MUST FAIL: only a part whose own copies say which are reached is read', () => {
	assert.deepEqual( reachedParts( DATA.beyondSettings[ 'sgs/account' ] ).sort(), [ 'orderStep', 'orderStepLabel' ] );
	assert.deepEqual( reachedParts( undefined ), [] );
} );

test( 'MUST FAIL: the first state and every state\'s key come from the draft\'s status table', () => {
	const idx = loadDraft( path.join( REPO, 'sites', 'mamas-munches-redesign', 'handoff' ), 'Account.dc.html' ).idx;
	const reads = { orderStep: { 1440: [] }, 'order-status': { 1440: [ { text: 'Delivered', styles: {}, box: { x: 0, y: 0, w: 1, h: 1 } } ] } };
	assert.deepEqual( orderStates( { idx, reads } ), { first: 'placed', keys: [ 'placed', 'posted', 'delivered' ] } );
} );

test( 'MUST FAIL: every stored order in another state goes back to the first, and nothing else changes', () => {
	const store = { orders: JSON.stringify( [ { id: 'a', status: 'delivered', items: [ 'posted' ] }, { id: 'b', status: 'placed' } ] ), account: JSON.stringify( { name: 'delivery' } ), note: 'not JSON' };
	const keys = Object.keys( store );
	globalThis.window = { localStorage: Object.assign( Object.create( { getItem: ( k ) => store[ k ], setItem: ( k, v ) => ( store[ k ] = v ) } ), Object.fromEntries( keys.map( ( k ) => [ k, store[ k ] ] ) ) ) };
	try {
		assert.equal( restateStoredInPage( { keys: [ 'placed', 'posted', 'delivered' ], first: 'placed' } ), 1 );
		assert.deepEqual( JSON.parse( store.orders ), [ { id: 'a', status: 'placed', items: [ 'posted' ] }, { id: 'b', status: 'placed' } ] );
		assert.equal( store.account, JSON.stringify( { name: 'delivery' } ) );
		assert.equal( store.note, 'not JSON' );
	} finally {
		delete globalThis.window;
	}
} );
