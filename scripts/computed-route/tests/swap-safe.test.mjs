// A page with product filters changes its list in place only when every block inside the list states it can be swapped in (lib/swap-safe.mjs).
// fixtures/swap-safe: the block names of a shop page as Fill wrote them, and the filters element and router setting of two shop pages as a server
// sent them, one that reloads on a filter press and one that does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reloadsPage, statementsOf, swapSafe, unsafeInLists } from '../lib/swap-safe.mjs';
import { judge } from '../lib/value-judge.mjs';
import { checkStage } from '../lib/after-clone-stage.mjs';
import { stoppedBy } from '../after-clone.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const fixture = ( name ) => fs.readFileSync( path.join( HERE, 'fixtures', 'swap-safe', name ), 'utf8' );
const shop = () => JSON.parse( fixture( 'shop.tree.json' ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const YES = { clientNavigation: true };

test( 'a filled shop page passes on the blocks as they are declared, and stops when one in its list says nothing', () => {
	const statements = statementsOf( REPO );
	assert.deepEqual( unsafeInLists( shop(), statements ), [] );
	assert.deepEqual( unsafeInLists( shop(), { ...statements, 'sgs/product-card': undefined } ), [ 'sgs/product-card' ] );
} );

test( 'a page as served is told apart by the off mark', () => {
	assert.equal( reloadsPage( fixture( 'shop-reloads.html' ) ), true );
	assert.equal( reloadsPage( fixture( 'shop-swaps.html' ) ), false );
	// The mark on a page with no filters costs a visitor nothing.
	assert.equal( reloadsPage( fixture( 'shop-reloads.html' ).replace( /wp-block-woocommerce-product-filters/g, 'x' ) ), false );
} );

test( 'a list with no filters beside it may hold any block', () => {
	const drop = ( list ) => list.filter( ( n ) => 'woocommerce/product-filters' !== n.name ).map( ( n ) => ( { ...n, innerBlocks: drop( n.innerBlocks ?? [] ) } ) );
	assert.deepEqual( unsafeInLists( drop( shop() ), {} ), [] );
} );

test( 'a block deep inside a list counts, the same block beside the list does not', () => {
	const statements = { 'sgs/container': true, 'sgs/product-card': YES, 'sgs/tabs': { clientNavigation: false, why: 'x' } };
	const filters = { name: 'woocommerce/product-filters' };
	const card = { name: 'sgs/container', innerBlocks: [ { name: 'sgs/tabs' }, { name: 'sgs/product-card' } ] };
	assert.deepEqual( unsafeInLists( [ filters, { name: 'woocommerce/product-collection', innerBlocks: [ card ] } ], statements ), [ 'sgs/tabs' ] );
	assert.deepEqual( unsafeInLists( [ filters, card, { name: 'woocommerce/product-collection' } ], statements ), [] );
	assert.deepEqual( [ true, YES, undefined, false, { interactive: true }, { clientNavigation: false } ].map( swapSafe ), [ true, true, false, false, false, false ] );
} );

test( 'the check before a clone fails such a surface', () => {
	const record = ( swapOff ) => ( { ok: true, counted: 0, swapOff, values: { nodes: [], values: {}, problems: [] } } );
	const judged = judge( { before: { 'c/shop': record( [] ) }, after: { 'c/shop': record( [ 'sgs/tabs' ] ) } } );
	assert.equal( judged.ok, false );
	assert.match( judged.failed[ 0 ].error, /reload the page: sgs\/tabs/ );
} );

test( 'the check after a clone stops the run on such a page', async ( t ) => {
	assert.equal( stoppedBy( { swapOff: [] } ), null );
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'swap-safe-' ) );
	t.after( () => fs.rmSync( build, { recursive: true, force: true } ) );
	const stamp = '2027-01-02T00-00-00';
	const run = async () => {
		const out = path.join( build, 'qa', 'after-clone', stamp );
		fs.mkdirSync( out, { recursive: true } );
		fs.writeFileSync( path.join( out, 'after-clone.json' ), JSON.stringify( { broken: null, stopped: stoppedBy( { swapOff: [ 'shop' ] } ), counts: { faults: 0, notChecked: 0 }, unseen: [] } ) );
		return { code: 2, tail: '' };
	};
	const got = await checkStage( { repo: build, client: 'c', build, stamp, base: 'http://127.0.0.1/', keys: [ 'shop' ], run, logFile: path.join( build, 'log' ) } );
	assert.equal( got.ok, false );
	assert.match( got.detail, /reloads the whole page on shop/ );
} );
