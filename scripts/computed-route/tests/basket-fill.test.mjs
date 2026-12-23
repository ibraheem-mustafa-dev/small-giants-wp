// A surface that holds a basket control is read again with the basket filled by the page's own add control, and what the
// control draws only then (a count badge, a total beside it) joins the inventory, marked (lib/skeleton-data-branches.mjs::
// addFilledBasket); Fill's read fills the basket the same way (lib/fill-data-branches.mjs).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveDraft } from '../lib/draft.mjs';
import { readInventory } from '../lib/skeleton-inventory.mjs';
import { branchesShown, showBranches } from '../lib/fill-data-branches.mjs';
import { drawnByBasket, fillBasket } from '../lib/ledger-cart.mjs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';

const DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'basket-fill', 'export' );
let served;
let browser;
before( async () => {
	served = await serveDraft( DIR, { index: 'Home.dc.html' } );
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
	await served?.close();
} );

const open = async () => {
	const page = await browser.newPage();
	await page.goto( served.url, { waitUntil: 'networkidle' } );
	await page.waitForSelector( 'header button' );
	return page;
};
const settle = ( page ) => settleAnimations( page, { floor: 300 } );
const tags = ( elements ) => elements.filter( ( e ) => e.branch ).map( ( e ) => [ e.tag, e.branch.basket, e.words ] );

test( 'MUST FAIL: the header inventory holds the badge and the total a filled basket draws beside the control, not the basket\'s lines', async () => {
	const inventory = await readInventory( { url: served.url, root: 'header', shotsDir: path.join( process.env.TEMP, 'basket-shots' ) } );
	assert.deepEqual( tags( inventory.elements ), [ [ 'span', 'filled', '2' ], [ 'b', 'filled', '£10' ] ] );
	assert.ok( ! inventory.elements.some( ( e ) => 'li' === e.tag ) );
} );

test( 'on a page the caller holds, the same elements are read and the basket is left as it was', async () => {
	const page = await open();
	const inventory = await readInventory( { page, root: 'header', shotsDir: null, settle: ( p ) => settle( p ) } );
	assert.deepEqual( tags( inventory.elements ), [ [ 'span', 'filled', '2' ], [ 'b', 'filled', '£10' ] ] );
	assert.equal( await page.evaluate( () => window.localStorage.getItem( 'shop_items' ) ), null );
	assert.equal( await page.locator( 'header span[style]' ).count(), 0 );
	await page.close();
} );

test( 'on a caller\'s page, a press that fills nothing is put back too', async () => {
	const page = await open();
	await page.evaluate( () => [ ...document.querySelectorAll( 'main button' ) ].at( -1 ).remove() );
	await page.evaluate( () => ( window.__pressed = true ) );
	const lines = [];
	const inventory = await readInventory( { page, root: 'header', shotsDir: null, settle: ( p ) => settle( p ), log: ( l ) => lines.push( l ) } );
	assert.deepEqual( tags( inventory.elements ), [] );
	assert.ok( lines.some( ( l ) => /no add control on this page changes it/.test( l ) ) );
	assert.equal( await page.evaluate( () => window.__pressed ?? null ), null, 'the page was loaded again' );
	await page.close();
} );

test( 'Fill fills the basket for a surface whose inventory marks it, and only then', async () => {
	const marked = { elements: [ { key: 'a' }, { key: 'b', branch: { basket: 'filled' } } ] };
	assert.deepEqual( branchesShown( marked ), [ { basket: 'filled' } ] );
	assert.deepEqual( branchesShown( { elements: [ { key: 'a' } ] } ), [] );
	const page = await open();
	assert.equal( await showBranches( page, branchesShown( marked ) ), 1 );
	assert.equal( await page.locator( 'header button span[style]' ).textContent(), '2' );
	await page.close();
} );

test( 'a surface with no basket control presses nothing', async () => {
	const page = await open();
	assert.deepEqual( await fillBasket( page, { root: 'main', settle: () => settle( page ) } ), { holds: false } );
	assert.equal( await page.evaluate( () => window.localStorage.getItem( 'shop_items' ) ), null );
	await page.close();
} );

test( 'an add control that changes nothing is passed over; with none that does, the basket is said to be unfilled', async () => {
	const page = await open();
	const got = await fillBasket( page, { root: 'header', settle: () => settle( page ) } );
	assert.deepEqual( [ got.filled, got.by ], [ true, 'Add a Trio · £5' ] );
	await page.close();
	const dry = await open();
	await dry.evaluate( () => [ ...document.querySelectorAll( 'main button' ) ].at( -1 ).remove() );
	const none = await fillBasket( dry, { root: 'header', settle: () => settle( dry ) } );
	assert.deepEqual( [ none.filled, none.tried ], [ false, [ 'Add your prescription' ] ] );
	await dry.close();
} );

test( 'drawnByBasket takes what is in or beside the control, with what is under it, and nothing further off', () => {
	const r = ( key, parentKey ) => ( { key, parentKey } );
	const base = [ r( 'h', null ), r( 'bar', 'h' ), r( 'group', 'bar' ), r( 'btn', 'group' ) ];
	const filled = [ ...base, r( 'badge', 'btn' ), r( 'digit', 'badge' ), r( 'sum', 'group' ), r( 'pence', 'sum' ), r( 'banner', 'bar' ), r( 'list', 'h' ), r( 'line', 'list' ) ];
	assert.deepEqual( drawnByBasket( base, filled, [ 'btn' ] ).map( ( x ) => x.key ), [ 'badge', 'digit', 'sum', 'pence' ] );
	assert.deepEqual( drawnByBasket( base, base, [ 'btn' ] ), [] );
} );
