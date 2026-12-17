// lib/file-lock.mjs and lib/ledger.mjs::addEntries: several surfaces Fill at once into the client's one accepted-differences file,
// each a process of its own, and every entry is kept under its own number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { addEntries, load } from '../lib/ledger.mjs';
import { replaceFile, withFileLock } from '../lib/file-lock.mjs';

const LEDGER = new URL( '../lib/ledger.mjs', import.meta.url ).href;
const temp = ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'file-lock-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	return dir;
};
const entry = ( id, node ) => ( { id, scope: 's', node, state: '*', property: 'breakpoint', expected: { rule: 'breakpoint-snap' }, reason: 'r', decided: '2026-12-09 FR-48-50' } );

test( 'MUST FAIL: six processes each adding twenty entries they all number from D-1 keep every entry, each under its own number', async ( t ) => {
	const file = path.join( temp( t ), 'qa', 'divergences.json' );
	const code = `const { addEntries } = await import( process.argv[ 1 ] ); const e = ( n ) => ( { id: 'D-' + ( n + 1 ), scope: 's', node: process.argv[ 3 ] + '-' + n, state: '*', property: 'breakpoint', expected: { rule: 'breakpoint-snap' }, reason: 'r', decided: '2026-12-09 FR-48-50' } ); for ( let n = 0; n < 20; n++ ) { addEntries( process.argv[ 2 ], [ e( n ) ] ); }`;
	const codes = await Promise.all( [ 'a', 'b', 'c', 'd', 'e', 'f' ].map( ( who ) => new Promise( ( done ) => {
		let err = '';
		const child = spawn( process.execPath, [ '--input-type=module', '-e', code, LEDGER, file, who ] );
		child.stderr.on( 'data', ( d ) => ( err += d ) );
		child.on( 'exit', ( c ) => done( c ? err : 0 ) );
	} ) ) );
	assert.deepEqual( codes, [ 0, 0, 0, 0, 0, 0 ] );
	const held = load( file );
	assert.equal( held.length, 120 );
	assert.equal( new Set( held.map( ( e ) => e.id ) ).size, 120 );
	assert.deepEqual( fs.readdirSync( path.dirname( file ) ), [ 'divergences.json' ], 'no lock or half-written file is left' );
} );

test( 'MUST FAIL: an entry whose number is taken gets the next free one, and one whose number is free keeps it', ( t ) => {
	const file = path.join( temp( t ), 'divergences.json' );
	addEntries( file, [ entry( 'D-1', 'a' ), entry( 'D-7', 'b' ) ] );
	assert.deepEqual( addEntries( file, [ entry( 'D-1', 'c' ), entry( 'D-3', 'd' ) ] ).map( ( e ) => e.id ), [ 'D-8', 'D-3' ] );
} );

test( 'MUST FAIL: a file another process is reading is replaced once it is free, and any other refusal is an error at once', () => {
	const refuse = ( code, times ) => {
		let left = times;
		let tries = 0;
		return { tries: () => tries, rename: () => {
			tries++;
			if ( left-- > 0 ) {
				throw Object.assign( new Error( code ), { code } );
			}
		} };
	};
	const busy = refuse( 'EPERM', 3 );
	replaceFile( 'a', 'b', { rename: busy.rename, sleep: () => {} } );
	assert.equal( busy.tries(), 4 );
	const gone = refuse( 'ENOENT', 1 );
	assert.throws( () => replaceFile( 'a', 'b', { rename: gone.rename, sleep: () => {} } ), /ENOENT/ );
	assert.equal( gone.tries(), 1 );
	const stuck = refuse( 'EBUSY', Infinity );
	assert.throws( () => replaceFile( 'a', 'b', { rename: stuck.rename, sleep: () => {} } ), /EBUSY/ );
} );

test( 'the lock is freed when the work throws', ( t ) => {
	const lock = path.join( temp( t ), 'x.lock' );
	assert.throws( () => withFileLock( lock, () => {
		throw new Error( 'work' );
	} ), /work/ );
	assert.equal( fs.existsSync( lock ), false );
} );

test( 'MUST FAIL: a lock is broken at once when its holder is gone, and waited out (not given up) while a live holder is slow', ( t ) => {
	const lock = path.join( temp( t ), 'x.lock' );
	fs.writeFileSync( lock, '999999' );
	assert.equal( withFileLock( lock, () => 'ran', { alive: () => false, sleep: () => assert.fail( 'a dead holder is never waited for' ) } ), 'ran' );
	fs.writeFileSync( lock, String( process.pid ) );
	let clock = Date.now();
	let sleeps = 0;
	const out = withFileLock( lock, () => 'ran', { alive: () => true, now: () => clock, sleep: ( ms ) => {
		sleeps++;
		clock += ms;
		20 === sleeps && fs.rmSync( lock );
	} } );
	assert.equal( out, 'ran', 'a live holder stalled for a second is waited out' );
	assert.equal( sleeps, 20 );
} );

test( 'MUST FAIL: a lock another process took after the dead holder released it is never removed as the dead holder\'s', ( t ) => {
	const lock = path.join( temp( t ), 'x.lock' );
	fs.writeFileSync( lock, '111' );
	let otherHolds = false;
	// The interleaving a busy machine makes likely: this process has read holder 111 and is about to test it, 111 releases and exits,
	// and process 222 takes the lock before this one acts on what it read.
	const alive = ( pid ) => {
		if ( 111 === pid ) {
			fs.rmSync( lock );
			fs.writeFileSync( lock, '222' );
			otherHolds = true;
			return false;
		}
		return true;
	};
	let ranWhileOtherHolds = null;
	const out = withFileLock( lock, () => {
		ranWhileOtherHolds = otherHolds;
		return 'ran';
	}, { alive, sleep: () => {
		otherHolds = false;
		fs.rmSync( lock );
	} } );
	assert.equal( out, 'ran' );
	assert.equal( ranWhileOtherHolds, false, 'the work ran while process 222 held the lock' );
	assert.deepEqual( fs.readdirSync( path.dirname( lock ) ), [], 'no lock or breaker guard is left' );
} );

test( 'a breaker guard a crashed process left is removed after 30 s, and the lock is then broken as before', ( t ) => {
	const lock = path.join( temp( t ), 'x.lock' );
	fs.writeFileSync( lock, '999999' );
	fs.writeFileSync( `${ lock }.break`, '999998' );
	const clock = Date.now();
	fs.utimesSync( `${ lock }.break`, new Date( clock - 60000 ), new Date( clock - 60000 ) );
	let sleeps = 0;
	assert.equal( withFileLock( lock, () => 'ran', { alive: () => false, sleep: () => sleeps++ } ), 'ran' );
	assert.equal( sleeps, 1, 'one wait while the old guard was cleared' );
	assert.deepEqual( fs.readdirSync( path.dirname( lock ) ), [] );
} );
