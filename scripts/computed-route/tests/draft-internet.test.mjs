import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { INTERNET_HOSTS, answerFromCopy } from '../lib/draft-internet.mjs';

// A browser's request as the route sees it, over an internet that counts what it is asked and can be taken away.
const net = () => {
	const state = { asked: 0, down: false, status: 200, body: 'one' };
	state.route = ( url, out, agent = 'a' ) => ( {
		request: () => ( { url: () => url, method: () => 'GET', headers: () => ( { 'user-agent': agent, accept: '*/*' } ) } ),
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
	n.down = true;
	await answerFromCopy( n.route( 'https://unpkg.com/never-read.js', out ), dir );
	assert.deepEqual( out.at( -1 ), { aborted: 'failed' } );
} );

test( 'MUST FAIL: the font stylesheet is fetched again after a day, and the old one stands when the network does not', async ( t ) => {
	const dir = scratch( t );
	const n = net();
	const out = [];
	const age = () => fs.readdirSync( dir ).forEach( ( f ) => fs.utimesSync( path.join( dir, f ), new Date( Date.now() - 2 * 86400000 ), new Date( Date.now() - 2 * 86400000 ) ) );
	await answerFromCopy( n.route( STYLES, out ), dir );
	age();
	n.body = 'two';
	await answerFromCopy( n.route( STYLES, out ), dir );
	assert.equal( out.at( -1 ).body, 'two' );
	age();
	n.down = true;
	await answerFromCopy( n.route( STYLES, out ), dir );
	assert.equal( out.at( -1 ).body, 'two' );
	assert.equal( n.asked, 3 );
} );

test( 'only the hosts a draft takes files from are served from the copy', () => {
	assert.ok( [ RUNTIME, STYLES, 'https://fonts.gstatic.com/s/inter/v1/a.woff2', 'https://images.unsplash.com/photo-1?w=400' ].every( ( u ) => INTERNET_HOSTS.test( u ) ) );
	assert.ok( ! INTERNET_HOSTS.test( 'http://localhost:5390/Home.dc.html' ) );
	assert.ok( ! INTERNET_HOSTS.test( 'https://unpkg.com.example.org/x.js' ) );
} );
