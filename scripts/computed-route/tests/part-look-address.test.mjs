// The address each part-look surface is read at on the finished site (lib/part-look-address.mjs, Spec 48 FR-48-87), the selectors the shop's
// WooCommerce controls are read by (data/part-live-selectors.json) and the opening a site run asks part-look for. No browser, no site.
// Run: node --test tests/part-look-address.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { livePathOf } from '../lib/part-look-address.mjs';
import { liveSelectorsFor, readLiveSurface } from '../lib/part-look-verify.mjs';
import { shopLookArgs } from '../lib/site-run-shop-look.mjs';

const json = ( f ) => JSON.parse( fs.readFileSync( new URL( f, import.meta.url ), 'utf8' ) );
const LOC = json( '../data/part-locators.json' );
const ROWS = [ { id: 7, slug: 'cart', postType: 'page', template: 'cart' }, { id: 6, slug: 'range', postType: 'shop', template: 'archive-product' }, { id: 40, slug: 'plain', postType: 'page', template: 'odd' }, { id: 137, postType: 'sgs_header' } ];
const at = ( surface, o = {} ) => livePathOf( { surface, loc: LOC.surfaces[ surface ] ?? {}, rows: ROWS, postId: 99, productPath: () => '/item/one/', ...o } );

test( 'MUST FAIL WITHOUT THE RULE: the header is read on the home page, where the basket button opens a panel, never on the basket page', () => {
	assert.equal( at( 'header' ), '/' );
} );

test( 'every other surface is read at its own page', () => {
	assert.equal( at( 'my-account-in' ), '/?page_id=99' );
	assert.equal( at( 'product' ), '/item/one/' );
	assert.equal( at( 'shop' ), '/range/', 'a shop archive by its address, not its id' );
	assert.equal( at( 'checkout' ), '/?page_id=99', 'a surface with no template of its own is its own post: the header row, which has none either, is not it' );
	assert.equal( at( 'other', { loc: { template: 'odd' } } ), '/?page_id=40' );
} );

test( 'MUST FAIL WITHOUT THE RULE: every part the shop\'s chips, count and sort settings paint has a selector on the live page', () => {
	for ( const surface of [ 'shop-chips', 'shop-count', 'shop-sort' ] ) {
		const { block, group } = LOC.surfaces[ surface ];
		const parts = { 'shop-chips': [ 'chip-list', 'chip', 'chip-selected', 'chip-count' ], 'shop-count': [ 'results-count' ], 'shop-sort': [ 'sort-select' ] }[ surface ];
		assert.ok( parts.every( ( p ) => LOC.groups[ group ].parts[ p ] ), 'the parts are the locators\' own' );
		const r = liveSelectorsFor( { parts, blockKey: null, table: { rows: {} }, map: json( '../data/part-live-selectors.json' ), elements: {}, short: block.split( '/' )[ 1 ], block } );
		assert.deepEqual( r.none, {}, surface );
		assert.deepEqual( Object.keys( r.selectors ), parts );
	}
} );

test( 'MUST FAIL WITHOUT THE RULE: a site run asks part-look to open a draft page by what intake read, so a client with no part-look.json is not refused', () => {
	assert.ok( shopLookArgs( { client: 'acme', site: 's', out: 'o', item: { surface: 'alpha', verify: false } } ).includes( '--derive' ) );
	assert.match( fs.readFileSync( new URL( '../part-look.mjs', import.meta.url ), 'utf8' ), /derive: argv\.includes\( '--derive' \)/ );
} );

// A fake browser that records what the read waits for, in order with the click that opens the panel.
function recorder() {
	const steps = [];
	const page = {
		goto: async () => {}, waitForLoadState: async () => {}, waitForTimeout: async () => {},
		locator: () => ( { first: () => ( { click: async () => steps.push( 'click' ) } ) } ),
		waitForSelector: async ( s ) => steps.push( /sgs-cart__item/.test( s ) ? 'items' : 'panel' ),
		evaluate: async ( fn, args ) => ( args?.selectors ? {} : args?.fields ? { items: 1 } : undefined ),
	};
	return { steps, launch: async () => ( { newContext: async () => ( { newPage: async () => page, close: async () => {} } ), close: async () => {} } ) };
}

test( 'MUST FAIL WITHOUT THE RULE: the basket\'s items are waited for only where the read filled a basket, and after the panel that draws them is open', async () => {
	const args = { base: 'http://x', pagePath: '/', selectors: {}, props: [] };
	const product = { path: '/p/', addFields: {} };
	const steps = async ( o ) => {
		const chromium = recorder();
		await readLiveSurface( { ...args, ...o, chromium } );
		return chromium.steps.slice( 0, chromium.steps.length / 3 );
	};
	assert.deepEqual( await steps( {} ), [], 'a shop page has no basket items to wait 20 seconds for' );
	assert.deepEqual( await steps( { product } ), [ 'items' ] );
	assert.deepEqual( await steps( { product, openDrawer: true } ), [ 'click', 'panel', 'items' ] );
} );
