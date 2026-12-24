// lib/state-lanes.mjs and the walker's use of it: the draft and live sides walk together and each side's states take pages of
// their own, and the report equals the one a walk of one page per side, in turn, writes. The end-to-end case runs the walker on
// two pages served on this machine.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LANES, enterWalk, inLanes, laneCount, otherWalkers, stateBoard, stateChains } from '../lib/state-lanes.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

test( 'lanes apply only to a headless walk of a site on this machine', () => {
	const gb = 1024 ** 3;
	const on = { liveOrigin: 'http://localhost:8000', headless: true, env: {}, freeMem: 32 * gb };
	assert.equal( laneCount( on ), DEFAULT_LANES );
	assert.equal( laneCount( { ...on, env: { SGS_WALK_LANES: '2' } } ), 2 );
	assert.equal( laneCount( { ...on, env: { SGS_WALK_LANES: '0' } } ), DEFAULT_LANES );
	assert.equal( laneCount( { ...on, freeMem: 5 * gb } ), 2 );
	assert.equal( laneCount( { ...on, freeMem: gb } ), 1 );
	assert.equal( laneCount( { ...on, headless: false } ), 1 );
	assert.equal( laneCount( { ...on, liveOrigin: 'https://example.com' } ), 1 );
} );

test( 'a walk beside other walkers takes one lane, unless told how many', () => {
	const on = { liveOrigin: 'http://localhost:8000', headless: true, env: {}, freeMem: 32 * 1024 ** 3 };
	assert.equal( laneCount( { ...on, others: 2 } ), 1 );
	assert.equal( laneCount( { ...on, others: 2, env: { SGS_WALK_LANES: '4' } } ), 4 );
	const running = fs.mkdtempSync( path.join( os.tmpdir(), 'walkers-' ) );
	enterWalk( { dir: running, pid: process.pid } );
	// This process's own file does not count; another live one does; a file left by a walker since stopped is removed.
	assert.equal( otherWalkers( { dir: running } ), 0 );
	fs.writeFileSync( path.join( running, String( process.ppid ) ), '' );
	fs.writeFileSync( path.join( running, '999999999' ), '' );
	assert.equal( otherWalkers( { dir: running } ), 1 );
	assert.equal( fs.existsSync( path.join( running, '999999999' ) ), false );
	fs.rmSync( running, { recursive: true, force: true } );
} );

test( 'MUST FAIL: only a state that loads afresh takes a page of its own; any other stays on the page before it', () => {
	const states = [ { name: 'a' }, { name: 'b', from: 'previous' }, { name: 'c' }, { name: 'd', from: 'rest' }, { name: 'e' }, { name: 'f', from: 'rest' } ];
	const names = ( chains ) => chains.map( ( chain ) => chain.map( ( s ) => s.name ).join( '+' ) );
	assert.deepEqual( names( stateChains( states, 4 ) ), [ 'a+b+c', 'd+e', 'f' ] );
	assert.deepEqual( names( stateChains( states, 1 ) ), [ 'a+b+c+d+e+f' ] );
	assert.deepEqual( stateChains( [], 1 ), [] );
} );

test( 'a board hands a state over when it is posted, and ends every wait when its side ends', async () => {
	const board = stateBoard();
	const early = board.get( 'a' );
	const unposted = board.get( 'b' );
	board.set( 'a', 1 );
	board.end();
	assert.equal( await early, 1 );
	assert.equal( await unposted, undefined );
	assert.equal( await board.get( 'c' ), undefined );
	const failed = stateBoard();
	const waiting = failed.get( 'a' );
	failed.end( new Error( 'the draft did not load' ) );
	await assert.rejects( waiting, /the draft did not load/ );
	await assert.rejects( failed.get( 'b' ), /the draft did not load/ );
} );

test( 'inLanes holds its limit, keeps item order, and waits for what it started before throwing', async () => {
	let running = 0;
	let most = 0;
	const out = await inLanes( [ 30, 10, 20, 5 ], 2, async ( ms ) => {
		most = Math.max( most, ++running );
		await new Promise( ( r ) => setTimeout( r, ms ) );
		running--;
		return ms;
	} );
	assert.deepEqual( out, [ 30, 10, 20, 5 ] );
	assert.equal( most, 2 );
	const ended = [];
	await assert.rejects( inLanes( [ 'bad', 'slow', 'never' ], 2, async ( item ) => {
		if ( 'bad' === item ) {
			throw new Error( 'bad' );
		}
		await new Promise( ( r ) => setTimeout( r, 30 ) );
		ended.push( item );
	} ), /bad/ );
	assert.deepEqual( ended, [ 'slow' ] );
} );

let server;
let origin;
let dir;
// Every document request, in order, with its side.
const loads = [];
const pageOf = ( colour ) => `<!doctype html><meta name="viewport" content="width=device-width"><style>
body{margin:0;font-family:Arial}h1{color:${ colour };font-size:32px}button{padding:8px 16px;transition:background-color .2s}
button:hover{background-color:#ccc}#panel,#more{display:none}#panel.on,#more.on{display:block}</style>
<script src="/slow.js"></script><main><h1>Title</h1><button id="open">Open</button><div id="panel">Panel words <a href="/other" id="more-link">More words</a></div>
<button id="next">Next</button><div id="more">Second panel</div></main><script>
for(const [b,p] of [['open','panel'],['next','more']])document.getElementById(b).addEventListener('click',()=>setTimeout(()=>document.getElementById(p).classList.add('on'),150));</script>`;

before( async () => {
	server = http.createServer( ( req, res ) => {
		const side = req.url.startsWith( '/draft' ) ? 'draft' : 'live';
		if ( /^\/(draft|live)/.test( req.url ) ) {
			loads.push( side );
		}
		if ( req.url.startsWith( '/slow.js' ) ) {
			// A file every page asks for, slow to arrive: noted once the live page's copy is sent.
			const live = /\/live/.test( req.headers.referer || '' );
			setTimeout( () => {
				live && loads.push( 'live-file' );
				res.writeHead( 200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=60' } ).end( '' );
			}, 500 );
			return;
		}
		res.writeHead( 200, { 'content-type': 'text/html' } ).end( pageOf( 'draft' === side ? '#111' : '#222' ) );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'state-lanes-' ) );
	const click = ( id ) => `async ( h ) => h.click( '#${ id }' )`;
	fs.writeFileSync( path.join( dir, 'walk.mjs' ), `export default { name: 'lanes', widths: [ 1440 ],
		draft: { url: '${ origin }/draft' }, live: { url: '${ origin }/live' },
		states: [
			{ name: 'default', fullPage: true },
			{ name: 'open', from: 'rest', draft: ${ click( 'open' ) }, live: ${ click( 'open' ) } },
			{ name: 'open-then-next', from: 'previous', draft: ${ click( 'next' ) }, live: ${ click( 'next' ) } },
			{ name: 'next', from: 'rest', draft: ${ click( 'next' ) }, live: ${ click( 'next' ) } },
		],
		pairs: [
			{ name: 'title', draft: 'h1', live: 'h1', hover: true },
			{ name: 'open', draft: '#open', live: '#open', hover: true },
			{ name: 'panel', draft: '#panel', live: '#panel', states: [ 'open', 'open-then-next' ] },
			{ name: 'more', draft: '#more', live: '#more', states: [ 'open-then-next', 'next' ] },
		] };
` );
} );

after( () => {
	server.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

const walk = async ( lanes ) => {
	const out = path.join( dir, `out-${ lanes }` );
	loads.length = 0;
	const log = [];
	const env = { ...process.env, SGS_WALK_LANES: String( lanes ), SGS_LIVE_ORIGIN: '' };
	'' === lanes && delete env.SGS_WALK_LANES;
	await new Promise( ( done ) => {
		const child = spawn( process.execPath, [ path.join( HERE, '../draft-live-walk.mjs' ), path.join( dir, 'walk.mjs' ), '--headless', '--no-review', '--lean', '--out', out ], { env } );
		child.stdout.on( 'data', ( d ) => log.push( String( d ) ) );
		child.stderr.on( 'data', ( d ) => log.push( String( d ) ) );
		child.on( 'close', done );
	} );
	assert.ok( fs.existsSync( path.join( out, 'report.json' ) ), log.join( '' ) );
	const report = JSON.parse( fs.readFileSync( path.join( out, 'report.json' ), 'utf8' ) );
	delete report.when;
	return { report, order: [ ...loads ] };
};

// One page per side, in turn: the report every other way of walking is held to.
let inTurn;
const oneByOne = () => ( inTurn ||= walk( 1 ) );

test( 'side by side and a page per state, the walker writes the report a walk in turn writes', async () => {
	const turn = await oneByOne();
	const together = await walk( 4 );
	assert.equal( turn.report.runs.length, 4 );
	assert.ok( turn.report.runs.some( ( r ) => r.pairs.title.diffs.length ), 'the planted colour difference is reported' );
	assert.deepEqual( together.report, turn.report );
	// In turn, every draft page is loaded before the first live one; together, a live page is asked for before the draft
	// side has loaded all of its pages.
	assert.ok( turn.order.indexOf( 'live' ) > turn.order.lastIndexOf( 'draft' ), turn.order.join( ' ' ) );
	assert.ok( together.order.indexOf( 'live' ) < together.order.lastIndexOf( 'draft' ), `live pages wait for the draft: ${ together.order.join( ' ' ) }` );
	// The other live pages are asked for once the first one has its files, never beside it on an empty cache.
	const second = together.order.indexOf( 'live', together.order.indexOf( 'live' ) + 1 );
	assert.ok( together.order.indexOf( 'live-file' ) < second, together.order.join( ' ' ) );
} );
