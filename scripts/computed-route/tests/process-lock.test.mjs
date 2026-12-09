// A lock held by a running process (lib/process-lock.mjs): freed once its process is gone or when a crash left it half made, kept while
// its process runs, and reclaimed under a lock so two processes that both find it stale cannot both take it. Temporary folders only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isStale, pidAlive, readOwner, tryTake } from '../lib/process-lock.mjs';

const tmp = ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'process-lock-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	return dir;
};

test( 'MUST FAIL: a lock held by a dead process is freed and taken; one held by a live process is not', ( t ) => {
	const dir = tmp( t );
	assert.ok( tryTake( dir, 'lock', { label: 'gone', pid: 999999 } ) );
	assert.equal( isStale( path.join( dir, 'lock' ), Date.now(), () => false ), true );
	assert.ok( tryTake( dir, 'lock', { label: 'me', pid: process.pid }, { alive: () => false } ), 'the dead owner\'s lock is reclaimed' );
	assert.equal( readOwner( path.join( dir, 'lock' ) ).label, 'me' );
	assert.equal( tryTake( dir, 'lock', { label: 'other', pid: process.pid } ), null, 'a live owner keeps it' );
} );

test( 'MUST FAIL: whether a process runs is read from the process table', () => {
	assert.equal( pidAlive( process.pid ), true );
	assert.equal( pidAlive( 0 ), false );
	assert.equal( pidAlive( undefined ), false );
	assert.equal( pidAlive( 2 ** 30 ), false, 'no process has this id' );
} );

test( 'MUST FAIL: a lock folder a crash left with no owner is freed after ten minutes, not before', ( t ) => {
	const dir = tmp( t );
	const p = path.join( dir, 'lock' );
	fs.mkdirSync( p );
	const made = fs.statSync( p ).mtimeMs;
	assert.equal( isStale( p, made + 60 * 1000 ), false, 'a lock being made is left alone' );
	assert.equal( isStale( p, made + 11 * 60 * 1000 ), true );
	assert.ok( tryTake( dir, 'lock', { label: 'b', pid: process.pid }, { now: made + 11 * 60 * 1000 } ) );
} );

test( 'MUST FAIL: a stale lock is reclaimed under a lock: while another process holds the reclaim lock it is left alone', ( t ) => {
	const dir = tmp( t );
	tryTake( dir, 'lock', { label: 'dead', pid: 999999 } );
	fs.writeFileSync( path.join( dir, 'lock.reclaim' ), '1' );
	assert.equal( tryTake( dir, 'lock', { label: 'b', pid: process.pid }, { alive: () => false } ), null, 'a live reclaim lock blocks the second taker' );
	fs.rmSync( path.join( dir, 'lock.reclaim' ) );
	assert.ok( tryTake( dir, 'lock', { label: 'b', pid: process.pid }, { alive: ( pid ) => pid === process.pid } ) );
	assert.equal( readOwner( path.join( dir, 'lock' ) ).label, 'b' );
	assert.equal( fs.existsSync( path.join( dir, 'lock.reclaim' ) ), false, 'the reclaim lock is removed after the reclaim' );
} );
