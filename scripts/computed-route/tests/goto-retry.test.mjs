// lib/goto-retry.mjs::gotoRetrying: a page load made again after a timeout or a failed connection, never after any other failure; used by
// the inventory read (lib/skeleton-inventory.mjs::readInventory) and the toast read (toast-read.mjs::readToast), which opened the draft with
// one bare goto. Each test MUST FAIL when its rule breaks (tests/goto-retry.mutations.json). The page is a stub that fails as told.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gotoRetrying, TRANSIENT } from '../lib/goto-retry.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

// A page whose goto to the draft fails with `fails` in turn, then loads; every call is recorded.
const page = ( fails ) => {
	const calls = [];
	return { calls, goto: async ( url, options ) => {
		calls.push( url );
		if ( 'about:blank' !== url && fails.length ) {
			throw new Error( fails.shift() );
		}
		return { url, options };
	} };
};
const TIMEOUT = 'page.goto: Timeout 90000ms exceeded.\nCall log:\n  - navigating';
const CONNECTION = 'page.goto: net::ERR_CONNECTION_FAILED at http://127.0.0.1:60726/';
const slept = [];
const sleep = async ( ms ) => slept.push( ms );

test( 'MUST FAIL: a load that timed out, or whose connection failed, is made again once and its result returned', async () => {
	for ( const message of [ TIMEOUT, CONNECTION, 'page.goto: net::ERR_CONNECTION_RESET at x', 'page.goto: net::ERR_CONNECTION_REFUSED at x', 'page.goto: net::ERR_EMPTY_RESPONSE at x' ] ) {
		const p = page( [ message ] );
		const heard = [];
		const r = await gotoRetrying( p, 'http://d/', { timeout: 5 }, { sleep, onRetry: ( e, n ) => heard.push( [ e.message === message, n ] ) } );
		assert.deepEqual( p.calls, [ 'http://d/', 'about:blank', 'http://d/' ], message );
		assert.deepEqual( r.options, { timeout: 5 }, 'the options reach the second load' );
		assert.deepEqual( heard, [ [ true, 1 ] ] );
	}
} );

test( 'MUST FAIL: the retry waits longer each time and the last failure is thrown after the last attempt', async () => {
	slept.length = 0;
	const p = page( [ TIMEOUT, TIMEOUT, CONNECTION ] );
	await assert.rejects( gotoRetrying( p, 'http://d/', {}, { tries: 3, backoffMs: 100, sleep } ), /ERR_CONNECTION_FAILED/ );
	assert.deepEqual( slept, [ 100, 200 ] );
	assert.equal( p.calls.filter( ( u ) => 'http://d/' === u ).length, 3 );
	const two = page( [ TIMEOUT, TIMEOUT ] );
	await assert.rejects( gotoRetrying( two, 'http://d/', {}, { sleep } ), /Timeout 90000ms/ );
	assert.equal( two.calls.filter( ( u ) => 'http://d/' === u ).length, 2, 'two attempts by default' );
} );

test( 'MUST FAIL: a failure that is not the machine\'s (a 404 page, an aborted navigation, a bad URL) is thrown at the first attempt', async () => {
	for ( const message of [ 'page.goto: net::ERR_ABORTED at x', 'page.goto: net::ERR_NAME_NOT_RESOLVED at x', 'page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL', 'page.goto: net::ERR_CONNECTION_FAILEDX at x' ] ) {
		const p = page( [ message ] );
		await assert.rejects( gotoRetrying( p, 'http://d/', {}, { sleep } ), ( e ) => e.message === message );
		assert.deepEqual( p.calls, [ 'http://d/' ], message );
	}
	assert.ok( ! TRANSIENT.test( 'Timeout' ) && TRANSIENT.test( 'Timeout 30000ms exceeded' ) );
} );

test( 'MUST FAIL: a page that loads but is not ready in time is loaded again, and one that is ready is not', async () => {
	const p = page( [] );
	const waits = [ 'page.waitForFunction: Timeout 30000ms exceeded.', null ];
	const seen = [];
	const ready = async ( q ) => {
		seen.push( q === p );
		const e = waits.shift();
		if ( e ) {
			throw new Error( e );
		}
	};
	assert.equal( ( await gotoRetrying( p, 'http://d/', {}, { sleep, ready } ) ).url, 'http://d/' );
	assert.deepEqual( p.calls, [ 'http://d/', 'about:blank', 'http://d/' ] );
	assert.deepEqual( seen, [ true, true ] );
} );

test( 'MUST FAIL: the page builder opens the editor, and the leftovers check the built page, through it', () => {
	const builder = fs.readFileSync( path.join( HERE, '..', '..', 'wp-build-page.js' ), 'utf8' );
	assert.doesNotMatch( builder, /page\.goto\( (editorUrl|`\$\{ url \}\/wp-admin\/post\.php)/ );
	assert.equal( builder.match( /await openEditor\(/g ).length, 2 );
	assert.doesNotMatch( fs.readFileSync( path.join( HERE, '..', 'lib', 'leftovers-paint.mjs' ), 'utf8' ), /page\.goto\(/ );
} );

test( 'a load that works is made once, and a page that cannot go to about:blank still retries', async () => {
	const ok = page( [] );
	await gotoRetrying( ok, 'http://d/', {}, { sleep } );
	assert.deepEqual( ok.calls, [ 'http://d/' ] );
	const broken = page( [ TIMEOUT ] );
	const goto = broken.goto;
	broken.goto = async ( url, o ) => ( 'about:blank' === url ? Promise.reject( new Error( 'closed' ) ) : goto( url, o ) );
	assert.ok( await gotoRetrying( broken, 'http://d/', {}, { sleep } ) );
} );

test( 'MUST FAIL: the inventory read and the toast read open the draft through it', () => {
	const read = ( f ) => fs.readFileSync( path.join( HERE, '..', f ), 'utf8' );
	assert.match( read( 'lib/skeleton-inventory.mjs' ), /\(\) => gotoRetrying\( page, target, \{ waitUntil: 'networkidle', timeout: 90000 \}/ );
	assert.match( read( 'toast-read.mjs' ), /await gotoRetrying\( page, draft, \{ waitUntil: 'load' \} \)/ );
	assert.doesNotMatch( read( 'toast-read.mjs' ), /await page\.goto\( draft/ );
} );
