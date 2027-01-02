import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { INTERNET_HOSTS, answerFromCopy, routesInternet } from '../lib/draft-internet.mjs';
import { loadDraft } from '../lib/draft-boot.mjs';

// A browser's request as the route sees it, over an internet that counts what it is asked and can be taken away.
const net = () => {
	const state = { asked: 0, down: false, status: 200, body: 'one', browserGot: 'sheet' };
	state.route = ( url, out, agent = 'a' ) => ( {
		request: () => ( {
			url: () => url, method: () => 'GET', headers: () => ( { 'user-agent': agent, accept: '*/*' } ),
			response: async () => ( state.down ? null : { status: () => state.status, headers: () => ( { 'content-type': 'text/css' } ), body: async () => Buffer.from( state.browserGot ) } ),
		} ),
		fetch: async () => {
			state.asked++;
			if ( state.down ) {
				throw new Error( 'no network' );
			}
			const { status, body } = state;
			return { status: () => status, headers: () => ( { 'content-type': 'text/javascript', 'access-control-allow-origin': '*', 'content-encoding': 'br' } ), body: async () => Buffer.from( body ) };
		},
		fulfill: async ( o ) => {
			out.push( o.response ? { status: o.response.status(), body: String( await o.response.body() ) } : { status: o.status, headers: o.headers, body: String( o.body ) } );
		},
		abort: async ( why ) => out.push( { aborted: why } ),
		continue: async () => out.push( { continued: true } ),
	} );
	return state;
};
const scratch = ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'draft-internet-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	return dir;
};
const RUNTIME = 'https://unpkg.com/react@18.3.1/umd/react.production.min.js';
const STYLES = 'https://fonts.googleapis.com/css2?family=Inter';

test( 'MUST FAIL: a file read once is served from the copy, with no network, and keeps its CORS header', async ( t ) => {
	const dir = scratch( t );
	const n = net();
	const out = [];
	await answerFromCopy( n.route( RUNTIME, out ), dir );
	n.down = true;
	await answerFromCopy( n.route( RUNTIME, out ), dir );
	assert.equal( n.asked, 1 );
	assert.equal( out[ 1 ].body, 'one' );
	assert.equal( out[ 1 ].headers[ 'access-control-allow-origin' ], '*' );
	assert.equal( out[ 1 ].headers[ 'content-encoding' ], undefined );
} );

test( 'MUST FAIL: a failed answer is never kept, and another browser gets its own copy', async ( t ) => {
	const dir = scratch( t );
	const n = net();
	const out = [];
	n.status = 503;
	await answerFromCopy( n.route( RUNTIME, out ), dir );
	n.status = 200;
	await answerFromCopy( n.route( RUNTIME, out ), dir );
	await answerFromCopy( n.route( RUNTIME, out, 'phone' ), dir );
	assert.equal( n.asked, 3 );
} );

test( 'MUST FAIL: a file that cannot be fetched for the copy is left to the browser, not failed', async ( t ) => {
	const dir = scratch( t );
	const n = net();
	const out = [];
	n.down = true;
	await answerFromCopy( n.route( 'https://unpkg.com/never-read.js', out ), dir );
	assert.deepEqual( out, [ { continued: true } ] );
	assert.deepEqual( fs.readdirSync( dir ), [] );
} );

test( 'MUST FAIL: only the internet files of a draft are served from the copy', () => {
	assert.ok( [ RUNTIME, 'https://fonts.gstatic.com/s/inter/v1/a.woff2', 'https://images.unsplash.com/photo-1?w=400' ].every( ( u ) => INTERNET_HOSTS.test( u ) ) );
	assert.ok( INTERNET_HOSTS.test( STYLES ) );
	assert.ok( ! INTERNET_HOSTS.test( 'http://localhost:5390/Home.dc.html' ) );
	assert.ok( ! INTERNET_HOSTS.test( 'https://unpkg.com.example.org/x.js' ) );
} );

test( 'MUST FAIL: the font stylesheet is kept from the browser\'s own answer, never fetched from here, and then served with no network', async ( t ) => {
	const dir = scratch( t );
	const n = net();
	const out = [];
	n.down = true;
	await answerFromCopy( n.route( STYLES, out ), dir );
	assert.deepEqual( fs.readdirSync( dir ), [], 'a stylesheet that never arrived is not kept' );
	n.down = false;
	await answerFromCopy( n.route( STYLES, out ), dir );
	n.down = true;
	await answerFromCopy( n.route( STYLES, out ), dir );
	await answerFromCopy( n.route( STYLES, out, 'phone' ), dir );
	assert.equal( n.asked, 0 );
	assert.deepEqual( out.map( ( o ) => o.body ?? 'browser' ), [ 'browser', 'browser', 'sheet', 'browser' ] );
} );

// A page that loads at once, in a context that lists the rules it is given.
const pageIn = ( context ) => ( { context: () => context, on() {}, off() {}, clock: { install: async () => {} }, addInitScript: async () => {}, evaluate: async () => {}, waitForFunction: async () => true, goto: async () => {} } );
const contextOf = () => {
	const rules = [];
	return { rules, route: async ( hosts ) => rules.push( hosts ) };
};

test( 'MUST FAIL: every page loadDraft loads takes its internet files from the copy, with one rule for a context however often it loads', async () => {
	const context = contextOf();
	await loadDraft( pageIn( context ), async () => {}, { what: 'a draft' } );
	await loadDraft( pageIn( context ), async () => {}, { what: 'a draft' } );
	assert.deepEqual( context.rules, [ INTERNET_HOSTS ] );
} );

test( 'MUST FAIL: a reader with its own rule for the internet keeps it, so a file it refuses stays refused', async () => {
	const context = contextOf();
	routesInternet( context );
	await loadDraft( pageIn( context ), async () => {}, { what: 'a draft' } );
	assert.deepEqual( context.rules, [] );
} );
