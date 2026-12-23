// A child surface inherits from its parent only the keys that OPEN the parent (lib/state-openers.mjs::withParentKeys), never a
// screen width the parent's states describe, and a surface the draft puts at a width but Fill never read there is held
// (lib/fill-partial-read.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { withParentKeys } from '../lib/state-openers.mjs';
import { widthStateKeys } from '../lib/state-reach.mjs';
import { stateOpener, waysAt } from '../lib/fill-open.mjs';
import { partialRead } from '../lib/fill-partial-read.mjs';

const rec = ( id, kind, extra ) => ( { id, kind, name: id, dc: 'Site', route: '*', states: [], ...extra } );
const W = new Map( [ [ 'Site', new Set( [ 'w' ] ) ] ] );
const FACTS = { state: { Site: { keys: [ 'w', 'bp', 'modal', 'menuOpen', 'nav', 'acc', 'page', 'user' ], widthKeys: [ 'bp' ] } } };
// The shell: its states are its three layouts, so nothing in them opens it.
const SHELL = rec( 'S-01', 'global', { states: [ { name: 'mobile', state_keys: { w: '< 768' } }, { name: 'tablet', state_keys: { w: '768–1023' } }, { name: 'desktop', state_keys: { w: '>= 1024' } } ] } );
const SIZE = rec( 'S-25', 'modal', { parent: 'S-01', states: [ { name: 'open', state_keys: { modal: 'size' } } ] } );
const open = ( record, parent, widthKeys = W, facts = FACTS ) => stateOpener( { entry: { states: { open: null } }, skeleton: { id: record.id, root: { viaState: true } }, record, facts, parent, widthKeys } );

test( 'a modal under a shell whose states are screen widths is opened at every width', () => {
	const o = open( SIZE, SHELL );
	assert.deepEqual( o.keys, { modal: 'size' } );
	for ( const width of [ 375, 768, 1440 ] ) {
		assert.equal( waysAt( o, width ).length, 1, `offered at ${ width }` );
	}
} );

test( 'a child of an open-able parent still opens inside it, without the parent\'s width bound', () => {
	const drawer = rec( 'S-05', 'drawer', { states: [ { name: 'closed', state_keys: { menuOpen: false } }, { name: 'open', state_keys: { menuOpen: true, w: '< 1060' } } ] } );
	const row = rec( 'S-06', 'accordion', { parent: 'S-05', states: [ { name: 'open', state_keys: { acc: 2 } } ] } );
	assert.deepEqual( withParentKeys( row.states, drawer, new Set( [ 'w' ] ) )[ 0 ].state_keys, { menuOpen: true, acc: 2 } );
} );

test( 'a width key the logic derives (a breakpoint name) is never inherited', () => {
	const header = rec( 'S-01', 'header', { states: [ { name: 'phone', state_keys: { bp: 'm|t' } }, { name: 'desktop', state_keys: { bp: 'd' } } ] } );
	const drawer = rec( 'S-02', 'drawer', { parent: 'S-01', states: [ { name: 'open', state_keys: { nav: true } } ] } );
	const keys = widthStateKeys( [ { draft: 'Site.dc.html', thresholds: [ { variable: 'w (window.innerWidth)' } ] } ], FACTS.state );
	assert.deepEqual( [ ...keys.get( 'Site' ) ], [ 'bp' ] );
	assert.deepEqual( open( drawer, header, keys ).keys, { nav: true } );
} );

test( 'only the parent\'s first open state is a precondition: a later state of the parent (the header once scrolled) is not laid under', () => {
	const header = rec( 'S-03', 'header', { states: [ { name: 'top', state_keys: { scrolled: false } }, { name: 'scrolled', state_keys: { scrolled: true } } ] } );
	assert.deepEqual( withParentKeys( [ { name: 'open', state_keys: { menuOpen: true } } ], header )[ 0 ].state_keys, { menuOpen: true } );
} );

test( 'the opposite case: a parent key that navigates to the page holding the child is still inherited', () => {
	const account = rec( 'S-42', 'page', { states: [ { name: 'signed in', state_keys: { page: 'account', user: '{…}' } } ] } );
	assert.deepEqual( withParentKeys( [ { name: 'orders', state_keys: { acc: 1 } } ], account )[ 0 ].state_keys, { page: 'account', user: '{…}', acc: 1 } );
} );

test( 'a surface the draft puts at a width and Fill did not read there is held; a width the draft or its controls leave out is not', () => {
	const widths = { 375: { ok: true }, 768: { ok: false, reason: 'no state holds at 768px' }, 1440: { ok: false } };
	assert.match( partialRead( { state: 'open', widths, ownBounds: [ [] ] } ), /read at 375 only, not at 768, 1440/ );
	assert.equal( partialRead( { state: 'open', widths, ownBounds: [ [] ], notOffered: { 768: 'no control', 1440: 'no control' } } ), null );
	assert.equal( partialRead( { state: 'open', widths, ownBounds: [ [ { key: 'w', min: null, max: 767 } ] ] } ), null, 'the draft itself holds this surface below 768 only' );
	assert.equal( partialRead( { state: 'open', widths: { 375: { ok: true } }, ownBounds: [ [] ] } ), null );
	assert.equal( partialRead( null ), null, 'a surface nothing opens' );
} );

test( 'the opener records the draft\'s own width bounds, without the parent\'s', () => {
	assert.deepEqual( open( SIZE, SHELL ).ownBounds, [ [] ] );
} );
