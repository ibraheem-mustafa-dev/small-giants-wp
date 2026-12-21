// The basket states of the group sweep (lib/ledger-cart.mjs): the cart answer is read-only, and a shop write is refused. Each case has a negative control.
import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import { basketFor, cartMock, isCartRead, isShopWrite, cartStates, CART_STATES, BASKET_CONTROL, mockCartOn } from '../lib/ledger-cart.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

test( 'only a GET of the cart itself is a cart read; items, add-item and a POST are not', () => {
	assert.equal( isCartRead( 'GET', 'http://x/wp-json/wc/store/v1/cart' ), true );
	assert.equal( isCartRead( 'get', 'http://x/?rest_route=/wc/store/v1/cart' ), true );
	assert.equal( isCartRead( 'GET', 'http://x/wp-json/wc/store/v1/cart/items' ), false );
	assert.equal( isCartRead( 'POST', 'http://x/wp-json/wc/store/v1/cart' ), false );
} );

test( 'every Store API call that is not a GET, and the ajax add, is a shop write; a GET of the cart is not', () => {
	assert.equal( isShopWrite( 'POST', 'http://x/wp-json/wc/store/v1/cart/add-item' ), true );
	assert.equal( isShopWrite( 'DELETE', 'http://x/?rest_route=/wc/store/v1/cart/items' ), true );
	assert.equal( isShopWrite( 'POST', 'http://x/?wc-ajax=add_to_cart' ), true );
	assert.equal( isShopWrite( 'GET', 'http://x/wp-json/wc/store/v1/cart' ), false );
	assert.equal( isShopWrite( 'POST', 'http://x/wp-json/wp/v2/pages' ), false, 'negative control: not a shop call' );
} );

test( 'the cart mock holds n items and their totals; the states press a control on each side', () => {
	const c = cartMock( 3 );
	assert.deepEqual( [ c.items.length, c.items_count, c.totals.total_price ], [ 3, 3, '1500' ] );
	assert.equal( cartMock( 0 ).items.length, 1, 'a filled basket has at least one item' );
	const st = cartStates( {} );
	assert.deepEqual( st.map( ( s ) => s.name ), CART_STATES );
	assert.equal( st[ 1 ].mockCart, 2 );
	assert.equal( st[ 0 ].mockCart, undefined, 'negative control: the opened-empty state mocks nothing' );
	assert.ok( st.every( ( s ) => s.draftSteps.some( ( x ) => x.clickName === BASKET_CONTROL ) ), 'the draft\'s basket control is found by its name, so an icon button labelled only by aria-label is pressed' );
	assert.ok( st.every( ( s ) => s.liveSteps.every( ( x ) => x.expect ) ), 'a click that finds nothing is reported, never passed over' );
	const re = new RegExp( BASKET_CONTROL, 'i' );
	assert.deepEqual( [ 'Basket', 'Bag 0', 'Open basket (0 items in cart)', 'View your cart' ].map( ( n ) => re.test( n ) ), [ true, true, true, true ] );
	assert.deepEqual( [ 'Add to basket', 'Account', 'Shop the basket range' ].map( ( n ) => re.test( n ) ), [ false, false, false ], 'negative control: an add control or another name is not the basket' );
} );

test( 'in Chromium: the cart read is answered with the mock and a write never reaches the server', async () => {
	const hits = [];
	const server = http.createServer( ( req, res ) => {
		hits.push( `${ req.method } ${ req.url }` );
		res.setHeader( 'access-control-allow-origin', '*' );
		res.end( req.url.endsWith( '/' ) ? '<!doctype html><title>x</title>' : 'passed through' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const base = `http://127.0.0.1:${ server.address().port }`;
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage();
		await mockCartOn( page, 2 );
		await page.goto( `${ base }/` );
		const get = await page.evaluate( ( b ) => fetch( `${ b }/wp-json/wc/store/v1/cart` ).then( ( r ) => r.json() ), base );
		const post = await page.evaluate( ( b ) => fetch( `${ b }/wp-json/wc/store/v1/cart/add-item`, { method: 'POST' } ).then( ( r ) => r.status ).catch( () => 'refused' ), base );
		const other = await page.evaluate( ( b ) => fetch( `${ b }/page` ).then( ( r ) => r.text() ), base );
		assert.equal( get.items_count, 2 );
		assert.equal( post, 'refused' );
		assert.equal( other, 'passed through', 'negative control: an ordinary request is let through' );
		assert.ok( ! hits.some( ( h ) => /add-item|wc\/store/.test( h ) ), `the cart read and the write were answered in the browser: ${ hits.join( ', ' ) }` );
	} finally {
		await browser.close();
		server.close();
	}
} );

test( '--mock-basket applies only to a surface whose walker config primes a product (negative control: a header, no flag, a flag that is not a number)', () => {
	const needs = { live: { prime: [ { product: 1 } ] } };
	assert.equal( basketFor( needs, '2' ), 2 );
	assert.equal( basketFor( { live: { prime: [] } }, '2' ), 0, 'a surface that primes nothing is read as it was' );
	assert.equal( basketFor( null, '2' ), 0, 'a surface with no walker config' );
	assert.equal( basketFor( needs, undefined ), 0, 'no flag, no basket' );
	assert.equal( basketFor( needs, 'x' ), 0 );
	assert.equal( basketFor( needs, '-3' ), 0 );
} );
