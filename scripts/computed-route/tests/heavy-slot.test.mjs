import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GROWING_MS, GROWTH_BYTES, ROOM, acquire, growingOf, hasRoom, holders, isStale, keepAlive, readOwner, releaseLabel, slotCount, tryTake } from '../lib/heavy-slot.mjs';
import { parseArgv, runCommand } from '../tools/heavy-slot.mjs';
import { tempOnC, assertTempOffC } from '../lib/temp-guard.mjs';
import { readQueue, queuePlace, withQueueLock } from '../lib/heavy-queue.mjs';

const tmp = () => fs.mkdtempSync( path.join( os.tmpdir(), 'heavy-slot-' ) );
const room = { cpuBusy: 0.1, freeMem: ROOM.freeMemBytes * 2, freeC: ROOM.freeCBytes * 2 };
const busy = { cpuBusy: 0.95, freeMem: ROOM.freeMemBytes * 2, freeC: ROOM.freeCBytes * 2 };

test( 'a slot held by a dead process is freed and taken; one held by a live process is not', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	assert.ok( tryTake( dir, 'slot-1', { label: 'gone', pid: 999999 } ) );
	assert.equal( isStale( path.join( dir, 'slot-1' ), Date.now(), () => false ), true );
	assert.ok( tryTake( dir, 'slot-1', { label: 'me', pid: process.pid }, { alive: () => false } ), 'the dead owner\'s slot is reclaimed' );
	assert.equal( tryTake( dir, 'slot-1', { label: 'other', pid: process.pid } ), null, 'a live owner keeps it' );
} );

test( 'a leased slot is freed once its lease runs out, and release frees only the named label', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	tryTake( dir, 'slot-1', { label: 'a', expires: Date.now() + 1000 } );
	assert.equal( tryTake( dir, 'slot-1', { label: 'b', expires: Date.now() + 1000 } ), null );
	assert.ok( tryTake( dir, 'slot-1', { label: 'b', expires: Date.now() + 1000 }, { now: Date.now() + 5000 } ), 'an expired lease is reclaimed' );
	tryTake( dir, 'slot-2', { label: 'c', expires: Date.now() + 60000 } );
	assert.equal( releaseLabel( dir, 'b' ), 1 );
	assert.equal( fs.existsSync( path.join( dir, 'slot-1' ) ), false );
	assert.equal( fs.existsSync( path.join( dir, 'slot-2' ) ), true, 'another label\'s slot stays' );
} );

const GB = 1024 ** 3;

test( 'the number of slots follows the machine: cores, then memory, and never fewer than two', () => {
	assert.deepEqual( [ [ 8, 16 ], [ 32, 61.6 ], [ 32, 256 ], [ 64, 16 ], [ 2, 4 ] ].map( ( [ cores, mem ] ) => slotCount( { cores, totalMem: mem * GB } ) ), [ 2, 7, 8, 2, 2 ] );
} );

test( 'MUST FAIL if a run waits while the machine has room: every free slot is taken at once, and with none free it waits for one', async ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const slots = [ 'slot-1', 'slot-2', 'slot-3' ];
	const go = ( label, extra = {} ) => acquire( { dir, slots, owner: { label, pid: process.pid }, load: async () => ( { ...room, freeMem: 60 * GB } ), wait: async () => assert.fail( `${ label } waited` ), ...extra } );
	assert.deepEqual( [ await go( 'a' ), await go( 'b' ), await go( 'c' ) ].map( ( g ) => path.basename( g.path ) ), slots );
	assert.deepEqual( holders( dir, { slots } ).map( ( o ) => o.label ), [ 'a', 'b', 'c' ] );
	const said = [];
	const got = await go( 'd', { log: ( m ) => said.push( m ), wait: async () => fs.rmSync( path.join( dir, 'slot-2' ), { recursive: true, force: true } ) } );
	assert.equal( path.basename( got.path ), 'slot-2' );
	assert.match( said[ 0 ], /all 3 slots are taken \(a, b, c\)/ );
} );

test( 'MUST FAIL if a busy machine takes a second run, or if a lone run waits for room', async ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const first = await acquire( { dir, owner: { label: 'lone', pid: process.pid }, load: async () => busy, wait: async () => assert.fail( 'a lone run never waits' ) } );
	assert.equal( path.basename( first.path ), 'slot-1' );
	let polls = 0;
	await acquire( { dir, owner: { label: 'beside', pid: process.pid }, load: async () => ( polls < 2 ? busy : { ...room, freeMem: 60 * GB } ), wait: async () => {
		assert.ok( ++polls < 9, 'it starts once there is room' );
	} } );
	assert.equal( polls, 2, 'refused while the machine was busy' );
	await assert.rejects( acquire( { dir, owner: { label: 'late', pid: process.pid }, maxWaitMs: 0, wait: async () => {}, load: async () => busy } ), /no heavy slot/ );
} );

test( 'MUST FAIL if a run that has just started counts as having taken its memory', ( t ) => {
	const now = Date.now();
	const growing = growingOf( [ { since: now - 1000 }, { since: now - GROWING_MS - 1 }, { label: 'no start recorded' } ], now );
	assert.equal( growing, 1 );
	const load = { ...room, freeMem: ROOM.freeMemBytes + GROWTH_BYTES - 1 };
	assert.deepEqual( [ hasRoom( load, 0 ), hasRoom( load, 1 ) ], [ true, false ] );
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const p = tryTake( dir, 'slot-1', { label: 'x', pid: process.pid, since: now } );
	keepAlive( [ p ], { label: 'x', pid: process.pid } )();
	assert.equal( readOwner( p ).since, now, 'the heartbeat keeps the start time' );
	assert.ok( readOwner( p ).beat >= now );
} );

test( 'MUST FAIL: the queue is first come, first served: a later waiter cannot take the free slot while an earlier one waits', async ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const file = path.join( dir, 'queue.md' );
	fs.writeFileSync( file, 'A note about the queue.' );
	tryTake( dir, 'slot-1', { label: 'busy', pid: process.pid } );
	const alive = ( pid ) => pid === process.pid || 4242 === pid;
	queuePlace( { file, lockDir: dir, me: { label: 'first', pid: 4242 }, alive } );
	let polls = 0;
	const got = await acquire( { dir, owner: { label: 'second', pid: process.pid }, alive, queueFile: file, load: async () => ( { ...room, freeMem: 60 * GB } ), wait: async () => {
		assert.ok( ++polls < 9, 'it starts once the earlier waiter has gone' );
		assert.equal( fs.existsSync( path.join( dir, 'slot-2' ) ), false, 'the free slot is left for the earlier waiter' );
		assert.deepEqual( readQueue( file ).entries.map( ( e ) => e.label ), [ 'first', 'second' ] );
		const q = fs.readFileSync( file, 'utf8' ).split( /\r?\n/ ).filter( ( l ) => ! l.includes( 'first' ) ).join( '\n' );
		fs.writeFileSync( file, q );
	} } );
	assert.equal( polls, 1 );
	assert.equal( path.basename( got.path ), 'slot-2' );
	assert.deepEqual( readQueue( file ).entries, [], 'the job leaves the queue once it holds a slot' );
	assert.match( fs.readFileSync( file, 'utf8' ), /^A note about the queue./, 'the text above the list is kept' );
} );

test( 'MUST FAIL: a waiter whose process is gone or whose beat is old is dropped, so it holds nobody up', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const file = path.join( dir, 'queue.md' );
	const alive = ( pid ) => pid === process.pid || 4242 === pid;
	queuePlace( { file, lockDir: dir, me: { label: 'first', pid: 4242 }, alive } );
	queuePlace( { file, lockDir: dir, me: { label: 'gone', pid: 999999 }, alive: () => true } );
	assert.equal( queuePlace( { file, lockDir: dir, me: { label: 'late', pid: process.pid }, alive } ), 1, 'the dead waiter is dropped; first stays ahead' );
	const old = fs.readFileSync( file, 'utf8' ).replace( /beat (\d+)/, () => `beat ${ Date.now() - 10 * 60 * 1000 }` );
	fs.writeFileSync( file, old );
	assert.equal( queuePlace( { file, lockDir: dir, me: { label: 'late', pid: process.pid }, alive } ), 0, 'a waiter silent for ten minutes is dropped' );
} );

test( 'MUST FAIL: a --front run joins the queue at the top, ahead of earlier waiters; a routine run still joins at the bottom', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const file = path.join( dir, 'queue.md' );
	const alive = () => true;
	queuePlace( { file, lockDir: dir, me: { label: 'first', pid: 4242 }, alive } );
	queuePlace( { file, lockDir: dir, me: { label: 'second', pid: 4343 }, alive } );
	assert.equal( queuePlace( { file, lockDir: dir, me: { label: 'deploy', pid: 4444 }, alive, front: true } ), 0 );
	assert.equal( queuePlace( { file, lockDir: dir, me: { label: 'routine', pid: 4545 }, alive } ), 3 );
	assert.deepEqual( readQueue( file ).entries.map( ( e ) => e.label ), [ 'deploy', 'first', 'second', 'routine' ] );
	assert.equal( queuePlace( { file, lockDir: dir, me: { label: 'deploy', pid: 4444 }, alive, front: true } ), 0, 'a listed front run keeps its place' );
	assert.deepEqual( parseArgv( [ '--front', 'run', 'x', '--', 'cmd' ] ).front, true );
	assert.deepEqual( parseArgv( [ 'run', 'x', '--', '--front' ] ).front, false, 'an option after -- belongs to the command' );
	assert.equal( parseArgv( [ '--front', 'run', 'x', '--', 'cmd' ] ).label, 'x' );
} );

test( 'acquire run outside the real slot folder never touches the shared queue', async ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	await acquire( { dir, owner: { label: 'me', pid: process.pid } } );
	assert.equal( fs.existsSync( path.join( dir, 'queue.md' ) ), true );
} );

test( 'the temp guard refuses a temp folder on C: and allows one on E:', () => {
	assert.equal( tempOnC( 'C:\\Users\\Bean\\AppData\\Local\\Temp' ), true );
	assert.equal( tempOnC( 'E:\\sgs-tmp\\tmp-a' ), false );
	assert.throws( () => assertTempOffC( 'run-tests', 'c:\\temp' ), /on C:/ );
	assert.doesNotThrow( () => assertTempOffC( 'run-tests', 'E:\\sgs-tmp\\tmp-a' ) );
} );

test( 'a process-held slot whose heartbeat is five minutes old is stale even if its process id is alive again', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	tryTake( dir, 'slot-1', { label: 'old', pid: process.pid, beat: Date.now() - 6 * 60 * 1000 } );
	assert.equal( isStale( path.join( dir, 'slot-1' ) ), true, 'a reused pid with an old beat is stale' );
	tryTake( dir, 'slot-2', { label: 'fresh', pid: process.pid, beat: Date.now() } );
	assert.equal( isStale( path.join( dir, 'slot-2' ) ), false );
} );

test( 'a stale slot is reclaimed under a lock: while another process holds the reclaim lock it is left alone', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	tryTake( dir, 'slot-1', { label: 'dead', pid: 999999 } );
	fs.writeFileSync( path.join( dir, 'slot-1.reclaim' ), '1' );
	assert.equal( tryTake( dir, 'slot-1', { label: 'b', pid: process.pid }, { alive: () => false } ), null, 'a live reclaim lock blocks the second taker' );
	fs.rmSync( path.join( dir, 'slot-1.reclaim' ) );
	assert.ok( tryTake( dir, 'slot-1', { label: 'b', pid: process.pid }, { alive: ( pid ) => pid === process.pid } ) );
	assert.equal( readOwner( path.join( dir, 'slot-1' ) ).label, 'b' );
	assert.equal( fs.existsSync( path.join( dir, 'slot-1.reclaim' ) ), false, 'the lock is removed after the reclaim' );
} );

test( 'heavy-slot reads its options only before --, refuses a --dir with no folder, and runs several words without a shell', async () => {
	assert.deepEqual( parseArgv( [ 'run', 'x', '--', 'node', 'sweep.mjs', '--dir', 'out' ] ).command, [ 'node', 'sweep.mjs', '--dir', 'out' ] );
	assert.equal( parseArgv( [ 'run', 'x', '--', 'node', '--dir', 'out' ] ).dir.endsWith( 'heavy' ), true );
	assert.equal( parseArgv( [ '--dir', 'E:/x', 'status' ] ).dir, 'E:/x' );
	assert.match( parseArgv( [ 'run', 'x', '--dir' ] ).error, /needs a folder/ );
	assert.equal( await runCommand( [ process.execPath, '-e', 'process.exit(process.argv[1] === "a b&c" ? 0 : 3)', 'a b&c' ] ), 0 );
} );

test( 'MUST FAIL: the queue lock is broken at once when its holder is gone, and waited out (not given up) while a live holder is slow', ( t ) => {
	const dir = tmp();
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const lock = path.join( dir, 'queue.lock' );
	fs.writeFileSync( lock, '999999' );
	assert.equal( withQueueLock( dir, () => 'ran', { alive: () => false, sleep: () => assert.fail( 'a dead holder is never waited for' ) } ), 'ran' );
	fs.writeFileSync( lock, String( process.pid ) );
	let clock = Date.now();
	let sleeps = 0;
	const out = withQueueLock( dir, () => 'ran', { alive: () => true, now: () => clock, sleep: ( ms ) => {
		sleeps++;
		clock += ms;
		20 === sleeps && fs.rmSync( lock );
	} } );
	assert.equal( out, 'ran', 'a live holder stalled for a second is waited out' );
	assert.equal( sleeps, 20 );
} );
