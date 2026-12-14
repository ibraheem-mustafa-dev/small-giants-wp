// A saved intake inventory read before the inventory reader last changed is never cloned from (lib/skeleton-saved-inventory.mjs::
// staleInventoryReason; site-run.mjs reads that surface again, tests/saved-inventory-reread.test.mjs). Indus's 9 December rerun took the
// mega menus' inventories intake saved the night before (route a21fb9ead), so the shell rooting (c529bbd84) and the image
// placeholder's name (1909876ff) never reached Fill: every panel was read from its inner flex box (maxWidth none, no border, no
// ground) and the brand tiles were written with links and no names.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { staleInventoryReason, gitChangesSince, INVENTORY_WRITERS } from '../lib/skeleton-saved-inventory.mjs';
import { REPO } from '../lib/skeleton-facts.mjs';

const inv = ( commit ) => ( { sources: { files: {}, route: commit ? { commit } : {} }, elements: [] } );
const label = 'brands-mega-menu';

test( 'MUST FAIL: an inventory read before a commit that changes an inventory writer is stale, naming the commits', () => {
	const asked = [];
	const reason = staleInventoryReason( { inventory: inv( 'a21fb9ead5f7574640c65b8790b18fec1e1b6f49' ), label, changesSince: ( from, files ) => {
		asked.push( { from, files } );
		return [ 'c529bbd84 fix(intake skeletons): a menu the header opens is rooted at its shell' ];
	} } );
	assert.match( reason, /brands-mega-menu was read at a21fb9ead and the inventory reader changed since \(c529bbd84 fix\(intake skeletons\)/ );
	assert.match( reason, /rooted at its shell\)$/ );
	assert.deepEqual( asked, [ { from: 'a21fb9ead5f7574640c65b8790b18fec1e1b6f49', files: INVENTORY_WRITERS } ] );
} );

test( 'negative control: an inventory no writer changed since is current', () => {
	assert.equal( staleInventoryReason( { inventory: inv( 'abc1234' ), label, changesSince: () => [] } ), null );
} );

test( 'MUST FAIL: an inventory with no route commit, or one this history cannot compare, is never taken as current', () => {
	assert.match( staleInventoryReason( { inventory: inv( null ), label, changesSince: () => [] } ), /records no route commit, so whether today's reader would read it the same is unknown$/ );
	assert.match( staleInventoryReason( { inventory: inv( 'feedface' ), label, changesSince: () => {
		throw new Error( 'fatal: bad revision\nmore' );
	} } ), /read at feedface, which this checkout's history cannot compare \(fatal: bad revision\)$/ );
} );

test( 'MUST FAIL: the writers are the modules that write a saved inventory and read its elements', () => {
	assert.equal( INVENTORY_WRITERS.length, 2 );
	for ( const f of INVENTORY_WRITERS ) {
		assert.ok( fs.existsSync( f ), f );
	}
	// intake's skeleton step writes the file from the element reader it imports.
	const skeletons = fs.readFileSync( INVENTORY_WRITERS[ 0 ], 'utf8' );
	assert.match( skeletons, /from '\.\/skeleton-inventory\.mjs'/ );
	assert.match( skeletons, /inventoriesDir && fs\.writeFileSync\(/ );
	assert.match( fs.readFileSync( INVENTORY_WRITERS[ 1 ], 'utf8' ), /export async function readInventory\(/ );
} );

test( 'gitChangesSince reads this checkout: the shell rooting commit changed an inventory writer after a21fb9ead', () => {
	let lines;
	try {
		lines = gitChangesSince( REPO, 'a21fb9ead5f7574640c65b8790b18fec1e1b6f49', INVENTORY_WRITERS );
	} catch {
		return; // a shallow checkout without that commit: the range rule above is what is proved
	}
	assert.ok( lines.some( ( l ) => l.startsWith( 'c529bbd84' ) ), lines.join( '\n' ) );
	assert.deepEqual( gitChangesSince( REPO, 'HEAD', INVENTORY_WRITERS ), [] );
} );
