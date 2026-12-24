// A page whose load fails every time (lib/helpers.mjs::LOAD_TRIES) gets one fresh page (draft-live-walk.mjs walkChain): the states not yet read are walked
// there and the report is the one a walk with no failure writes; a page that still cannot load fails the walk.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOAD_TRIES } from '../lib/helpers.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const page = ( colour, extra = '' ) => `<!doctype html><style>h1{color:${ colour }}</style><main><h1>Title</h1><p>Words</p></main>${ extra }`;

let server;
let origin;
let dir;
// How many more loads of each address are held: its picture never arrives, so the load event never fires.
let held = {};

before( async () => {
	server = http.createServer( ( req, res ) => {
		const at = req.url.split( '?' )[ 0 ];
		if ( at.startsWith( '/held' ) ) {
			return;
		}
		const hold = held[ at ] > 0 ? held[ at ]-- : 0;
		res.writeHead( 200, { 'content-type': 'text/html' } ).end( page( at.startsWith( '/draft' ) ? '#111' : '#222', hold ? `<img src="/held${ at }" alt="">` : '' ) );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'load-retry-page-' ) );
	const to = ( at ) => `async ( h ) => h.goto( '${ origin }${ at }' )`;
	fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'retry', widths: [ 1440 ], links: false,
		draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' },
		states: [ { name: 'default' }, { name: 'other', from: 'rest', draft: ${ to( '/draft-other' ) }, live: ${ to( '/live-other' ) } } ],
		pairs: [ { name: 'title', draft: 'h1', live: 'h1' }, { name: 'words', draft: 'p', live: 'p', states: [ 'other' ] } ] };
` );
} );

after( () => {
	server.closeAllConnections();
	server.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

const walk = async ( name, holds ) => {
	held = { ...holds };
	const out = path.join( dir, `out-${ name }` );
	const log = [];
	const code = await new Promise( ( done ) => {
		const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--lean', '--out', out ], { env: { ...process.env, SGS_LIVE_ORIGIN: '', SGS_WALK_LANES: '1', SGS_WALK_LOAD_MS: '2000' } } );
		child.stdout.on( 'data', ( d ) => log.push( String( d ) ) );
		child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
		child.on( 'close', done );
	} );
	const file = path.join( out, 'report.json' );
	const report = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null;
	return { code, log: log.join( '' ), runs: report?.runs.map( ( r ) => ( { state: r.state, refused: r.refused, pairs: Object.fromEntries( Object.entries( r.pairs ).map( ( [ k, v ] ) => [ k, v.diffs ] ) ) } ) ) };
};

test( 'a page whose load failed every time is walked on a fresh page, and reports what a walk with no failure does', async () => {
	const clean = await walk( 'clean', {} );
	assert.equal( clean.runs.length, 2, clean.log );
	// The first load of the first state, then the load a later state's action makes.
	for ( const [ name, address ] of [ [ 'first', '/live' ], [ 'later', '/live-other' ] ] ) {
		const run = await walk( name, { [ address ]: LOAD_TRIES } );
		assert.match( run.log, /walking from state (default|other) on a fresh page/ );
		assert.deepEqual( run.runs, clean.runs, run.log );
	}
} );

test( 'a page that cannot load on the fresh page either fails the walk', async () => {
	const run = await walk( 'never', { '/live': 3 * LOAD_TRIES } );
	assert.notEqual( run.code, 0 );
	assert.match( run.log, /page\.goto: Timeout/ );
	assert.equal( run.runs, undefined );
} );
