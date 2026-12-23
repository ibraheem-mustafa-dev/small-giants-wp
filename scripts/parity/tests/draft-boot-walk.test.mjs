// The walker against a draft that does not come up (lib/draft-guard.mjs): a Claude Design draft whose runtime file fails is
// refused by name, a file that fails when a state asks for it refuses the walk, and neither is written to --draft-cache; a
// draft with a picture missing is compared and not cached. What an embedded frame fails to load does not count, and a file
// the kept copy cannot fetch is left to the browser. A live side that is not a Claude Design page passes as before.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serveDraftInternet } from '../lib/draft-guard.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const BODY = `<main><h1>Title</h1><button id="open">Open</button><img src="/picture.png" width="20" height="20" alt=""></main>`;
// What the draft's runtime does: draws the page, and on the button asks for one more script.
const RUNTIME = `const root = document.getElementById( 'dc-root' );
root.innerHTML = ${ JSON.stringify( BODY ) };
root.append( Object.assign( document.createElement( 'iframe' ), { src: location.origin.replace( '127.0.0.1', 'localhost' ) + '/embed' } ) );
root.querySelector( '#open' ).addEventListener( 'click', () => document.head.append( Object.assign( document.createElement( 'script' ), { src: '/late.js' } ) ) );`;
const PICTURE = Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64' );

let server;
let origin;
let dir;
// The paths the server answers with a 500.
let broken = [];

before( async () => {
	server = http.createServer( ( req, res ) => {
		const at = req.url.split( '?' )[ 0 ];
		const send = ( type, body ) => res.writeHead( 200, { 'content-type': type, 'cache-control': 'no-store' } ).end( body );
		if ( broken.includes( at ) ) {
			res.writeHead( 500 ).end();
		} else if ( '/draft' === at ) {
			send( 'text/html', '<!doctype html><x-dc></x-dc><div id="dc-root"></div><script src="/support.js"></script>' );
		} else if ( '/live' === at ) {
			send( 'text/html', `<!doctype html>${ BODY }` );
		} else if ( '/support.js' === at ) {
			send( 'text/javascript', RUNTIME );
		} else if ( '/late.js' === at ) {
			send( 'text/javascript', '' );
		} else if ( '/embed' === at ) {
			send( 'text/html', '<!doctype html><p>map</p><script src="/map.js"></script>' );
		} else if ( '/map.js' === at ) {
			send( 'text/javascript', '' );
		} else if ( '/picture.png' === at ) {
			send( 'image/png', PICTURE );
		} else {
			res.writeHead( 404 ).end();
		}
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'draft-boot-walk-' ) );
	const click = `async ( h ) => h.click( '#open' )`;
	fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'boot', widths: [ 1440 ], links: false,
		draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' },
		states: [ { name: 'default' }, { name: 'open', from: 'rest', draft: ${ click }, live: ${ click } } ],
		pairs: [ { name: 'title', draft: 'h1', live: 'h1' }, { name: 'button', draft: '#open', live: '#open', states: [ 'open' ] } ] };
` );
} );

after( () => {
	server.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

const walk = async ( name, fails, extra = [ '--lean' ] ) => {
	broken = [ fails ].flat();
	const out = path.join( dir, `out-${ name }` );
	const cache = path.join( dir, `cache-${ name }.json` );
	const log = [];
	const code = await new Promise( ( done ) => {
		const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--draft-cache', cache, '--out', out, ...extra ], { env: { ...process.env, SGS_LIVE_ORIGIN: '', SGS_WALK_LANES: '1' } } );
		child.stdout.on( 'data', ( d ) => log.push( String( d ) ) );
		child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
		child.on( 'close', done );
	} );
	return { code, log: log.join( '' ), reported: fs.existsSync( path.join( out, 'report.json' ) ), cached: fs.existsSync( cache ) };
};

test( 'a draft that came up is walked, its load entrances too, and kept for a later run', async () => {
	const run = await walk( 'whole', null, [ '--states', 'default' ] );
	assert.ok( run.reported && run.cached, run.log );
	assert.doesNotMatch( run.log, /did not load|did not arrive/ );
} );

test( 'a draft whose runtime file fails is refused by name, and nothing is reported or cached', async () => {
	const run = await walk( 'runtime', '/support.js' );
	assert.notEqual( run.code, 0 );
	assert.match( run.log, /boot 1440px draft: the draft did not load after 2 tries \(the draft's runtime never drew the page: http:\/\/127\.0\.0\.1:\d+\/support\.js \(HTTP 500\)\)/ );
	assert.deepEqual( [ run.reported, run.cached ], [ false, false ] );
} );

test( 'a file that fails when a state asks for it refuses the walk', async () => {
	const run = await walk( 'late', '/late.js' );
	assert.notEqual( run.code, 0 );
	assert.match( run.log, /boot 1440px draft: files the page runs on did not arrive \(http:\/\/127\.0\.0\.1:\d+\/late\.js \(HTTP 500\)\)/ );
	assert.deepEqual( [ run.reported, run.cached ], [ false, false ] );
} );

test( 'a draft with a picture missing is compared and not cached; an embedded map\'s failed script refuses nothing', async () => {
	const run = await walk( 'picture', [ '/picture.png', '/map.js' ], [ '--lean', '--states', 'default' ] );
	assert.match( run.log, /draft: not cached, 1 picture\(s\) did not arrive: http:\/\/127\.0\.0\.1:\d+\/picture\.png/ );
	assert.deepEqual( [ run.reported, run.cached ], [ true, false ] );
} );

test( 'a file the kept copy cannot fetch is left to the browser, not failed', async () => {
	const kept = process.env.SGS_DRAFT_INTERNET_DIR;
	process.env.SGS_DRAFT_INTERNET_DIR = path.join( dir, 'internet' );
	let handler;
	await serveDraftInternet( { route: ( hosts, fn ) => ( handler = fn ) } );
	const did = [];
	await handler( {
		request: () => ( { method: () => 'GET', url: () => 'https://unpkg.com/x.js', headers: () => ( {} ) } ),
		fetch: async () => {
			throw new Error( 'route.fetch: read ECONNRESET' );
		},
		continue: async () => did.push( 'continue' ),
		abort: async () => did.push( 'abort' ),
		fulfill: async () => did.push( 'fulfill' ),
	} );
	if ( undefined === kept ) {
		delete process.env.SGS_DRAFT_INTERNET_DIR;
	} else {
		process.env.SGS_DRAFT_INTERNET_DIR = kept;
	}
	assert.deepEqual( did, [ 'continue' ] );
} );
