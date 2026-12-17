// Appliers side by side (lib/apply-lanes.mjs, lib/apply-hold.mjs): the reads of a wave overlap, no surface writes while another reads or writes, a
// page is read after the shared parts are written, and a surface that stops holds nobody up. The appliers are real processes that log what they do
// instead of reaching a site.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { applyWave } from '../lib/apply-lanes.mjs';
import { heldForWrite, writeInPlace } from '../lib/apply-hold.mjs';
import { runPasses, solveWaves } from '../lib/site-run-solve.mjs';
import { workerPool } from '../lib/worker-pool.mjs';

const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'apply-lanes-' ) );
const children = [];
after( () => {
	children.forEach( ( c ) => c.kill() );
	fs.rmSync( dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 } );
} );
// What `work` resolves, or an error when it is still waiting after 2 minutes: a wait that never ends is a failed test, not a stopped one.
// The appliers are real node processes, which a machine kept busy by builds takes many seconds to start, so the limit only catches a hang.
const within = ( work ) => {
	let timer;
	return Promise.race( [ work, new Promise( ( _, reject ) => ( timer = setTimeout( () => reject( new Error( 'still waiting' ) ), 120000 ) ) ) ] ).finally( () => clearTimeout( timer ) );
};

// An applier: it reads for a while, waits for its place, then patches, re-reads and records in the site's turn. `quiet` has nothing to
// write, `fails` stops while reading.
const APPLIER = path.join( dir, 'applier.mjs' );
fs.writeFileSync( APPLIER, `import fs from 'node:fs';
import { writeAndCheck } from ${ JSON.stringify( new URL( '../lib/apply-write.mjs', import.meta.url ).href ) };
const [ , , dir, key, kind, together = '[]' ] = process.argv;
const say = ( what ) => fs.appendFileSync( dir + '/events.log', what + ' ' + key + '\\n' );
const pause = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );
say( 'read' );
await pause( 400 );
// The appliers of a wave that must read side by side wait until each has started its read, so they overlap at any machine speed (read
// one after another, the first would wait out its minute for a start that never comes and stop).
for ( const end = Date.now() + 60000; Date.now() < end && JSON.parse( together ).some( ( k ) => ! fs.readFileSync( dir + '/events.log', 'utf8' ).includes( 'read ' + k + '\\n' ) ); ) {
	await pause( 20 );
}
if ( 'fails' === kind ) {
	throw new Error( 'the draft did not load' );
}
say( 'decided' );
const op = { surface: key, postId: 1, ref: key, block: 'sgs/text', family: 'f', prop: 'p', writes: [ { attr: 'a', value: 1 } ] };
'quiet' === kind || await writeAndCheck( {
	site: 's', label: key, outDir: dir, stamp: 'x', ops: [ op ], patches: [ [ 1, [ {} ] ] ], blocks: {}, keyOf: () => key,
	patch: ( post, list, dry ) => dry || say( 'write' ),
	reread: () => pause( 60 ).then( () => say( 'checked' ) ),
	judge: ( ops ) => ops.map( ( o ) => ( { op: o, ok: true, results: [] } ) ), turn: { dir: dir + '/turn', pollMs: 5 },
} );
` );

let worlds = 0;
// A run over appliers of `kinds` ({ key: kind }): its events, what stopped, and an `apply` that takes its place as the site run's stage does.
function world( kinds = {}, together = [] ) {
	const at = path.join( dir, `w${ ++worlds }` );
	fs.mkdirSync( at );
	const failed = [];
	const waits = {};
	const apply = async ( item, readsDone ) => {
		const own = ( waits[ item.key ] = { ms: 0 } );
		const code = await new Promise( ( resolve ) => {
			const child = spawn( process.execPath, [ APPLIER, at, item.key, kinds[ item.key ] ?? 'writes', JSON.stringify( together ) ], { stdio: [ 'ignore', 'ignore', 'ignore', 'ipc' ] } );
			children.push( child );
			writeInPlace( child, () => readsDone( own ) );
			child.on( 'close', resolve );
		} );
		if ( code ) {
			throw new Error( `exit ${ code }` );
		}
		await readsDone( own );
		fs.appendFileSync( path.join( at, 'events.log' ), `marked ${ item.key }\n` );
		return item;
	};
	const poolOf = ( jobs ) => ( list, fn ) => workerPool( list, fn, { jobs, failed: ( item, e ) => failed.push( `${ item.key }: ${ e.message }` ) } );
	return { apply, poolOf, failed, waits, events: () => fs.readFileSync( path.join( at, 'events.log' ), 'utf8' ).trim().split( '\n' ) };
}
const items = ( ...keys ) => keys.map( ( key ) => ( { key } ) );
const write = ( key ) => [ `write ${ key }`, `checked ${ key }`, `marked ${ key }` ];

test( 'MUST FAIL: two appliers of a wave read at the same time, and write one after the other in the wave\'s order once both have read', async () => {
	const w = world( {}, [ 'a', 'b' ] );
	const done = await within( applyWave( items( 'a', 'b' ), { pool: w.poolOf( 2 ), apply: w.apply } ) );
	const events = w.events();
	assert.deepEqual( events.slice( 0, 2 ).sort(), [ 'read a', 'read b' ], 'the second read starts before the first ends' );
	assert.deepEqual( events.slice( 2, 4 ).sort(), [ 'decided a', 'decided b' ] );
	assert.deepEqual( events.slice( 4 ), [ ...write( 'a' ), ...write( 'b' ) ] );
	assert.deepEqual( done.map( ( d ) => d.key ), [ 'a', 'b' ] );
} );

test( 'MUST FAIL: an applier waiting for its place gives its worker back, so a wave longer than the pool still reads to the end', async () => {
	const w = world();
	await within( applyWave( items( 'a', 'b', 'c' ), { pool: w.poolOf( 1 ), apply: w.apply } ) );
	assert.deepEqual( w.events(), [ ...[ 'a', 'b', 'c' ].flatMap( ( k ) => [ `read ${ k }`, `decided ${ k }` ] ), ...write( 'a' ), ...write( 'b' ), ...write( 'c' ) ] );
} );

test( 'MUST FAIL: a page is read only after the shared parts it shows are written and checked', async () => {
	const w = world();
	const rank = ( c ) => ( 'home' === c.key ? 2 : 1 );
	const same = async ( c ) => c;
	const verified = [];
	await within( runPasses( { ready: items( 'home', 'header', 'menu' ), pool: w.poolOf( 3 ), waves: ( list ) => solveWaves( list, rank ), build: same, solve: same, apply: w.apply, verify: async ( c ) => ( verified.push( w.events().length ), c ), shopLook: async () => {}, walk: same } ) );
	const events = w.events();
	for ( const key of [ 'header', 'menu' ] ) {
		assert.ok( events.indexOf( `marked ${ key }` ) < events.indexOf( 'read home' ), events.join( ', ' ) );
	}
	assert.deepEqual( verified, [ events.length, events.length, events.length ], 'the verify stage reads the pages when no applier is left to write' );
} );

test( 'MUST FAIL: a surface that stops while reading holds nobody up and is recorded; one with nothing to write still takes its place for the marker', async () => {
	const w = world( { a: 'fails', b: 'quiet' } );
	const done = await within( applyWave( items( 'a', 'b', 'c' ), { pool: w.poolOf( 3 ), apply: w.apply } ) );
	assert.deepEqual( w.failed, [ 'a: exit 1' ] );
	assert.deepEqual( done.map( ( d ) => d.key ), [ 'b', 'c' ] );
	const events = w.events();
	assert.ok( events.indexOf( 'decided c' ) < events.indexOf( 'marked b' ), events.join( ', ' ) );
	assert.deepEqual( events.slice( -4 ), [ 'marked b', ...write( 'c' ) ] );
} );

test( 'MUST FAIL: the time between the end of a surface\'s reads and its place is its wait', async () => {
	let t = 0;
	const waits = { a: { ms: 0 }, b: { ms: 0 } };
	await within( applyWave( items( 'a', 'b' ), { now: () => t, pool: ( list, fn ) => Promise.all( list.map( fn ) ), apply: async ( { key }, readsDone ) => {
		await readsDone( waits[ key ] );
		await readsDone( waits[ key ] );
		t += 1000;
	} } ) );
	assert.deepEqual( waits, { a: { ms: 0 }, b: { ms: 1000 } } );
} );

test( 'MUST FAIL: an applier whose run is gone does not write; one started by hand does not wait', async () => {
	const channel = () => Object.assign( new EventEmitter(), { connected: true, said: [], send( m ) {
		this.said.push( m );
	}, disconnect() {
		this.connected = false;
		this.emit( 'disconnect' );
	} } );
	const gone = channel();
	const held = heldForWrite( gone );
	gone.disconnect();
	await assert.rejects( within( held ), /the site run ended before this surface's place to write/ );
	const closed = Object.assign( channel(), { connected: false } );
	await assert.rejects( within( heldForWrite( closed ) ), /the site run ended/ );
	const told = channel();
	const going = heldForWrite( told );
	assert.deepEqual( told.said, [ 'reads done' ] );
	told.emit( 'message', 'write' );
	await going;
	assert.equal( told.connected, false, 'the channel no longer keeps the process open' );
	await heldForWrite( {} );
} );

test( 'MUST FAIL: site-run.mjs starts each applier on a channel, writes its marker in its place, and builds in the site\'s turn', () => {
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	const stage = source.slice( source.indexOf( 'async function applyStage(' ), source.indexOf( 'async function shopLookStage(' ) );
	assert.match( stage, /\( child \) => writeInPlace\( child, \(\) => readsDone\( waits \) \)/ );
	assert.ok( stage.indexOf( 'await readsDone( waits );' ) > 0 && stage.indexOf( 'await readsDone( waits );' ) < stage.indexOf( 'markPost(' ) );
	assert.match( source, /stdio: \[ 'ignore', 'pipe', 'pipe', \.\.\.\( onChild \? \[ 'ipc' \] : \[\] \) \]/ );
	assert.match( source, /step\( 'build', \( waits \) => exclusive\( \(\) => withBuildTurn\( \{ site, label: `site-run-\$\{ key \}`, waits \}, async \(\) => \{/ );
	assert.match( source, /apply: applyPass, verify: verifyPass,/ );
} );
