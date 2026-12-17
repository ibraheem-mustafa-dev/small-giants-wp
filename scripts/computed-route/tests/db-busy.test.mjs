// lib/db.mjs::openDb waits for a writer that holds the database instead of failing with "database is locked": the shared framework
// database is rewritten by reseeds and publishes while other sessions' tests read it, and every such read failed for as long as a
// commit lasted. A child process holds an exclusive write lock on a scratch database for 3 s; the read starts while it is held.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../lib/db.mjs';

test( 'MUST FAIL: a read that arrives while a writer holds the database waits for it and answers', async ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'db-busy-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	const file = path.join( dir, 'x.db' );
	const seed = new DatabaseSync( file );
	seed.exec( 'CREATE TABLE t (a TEXT); INSERT INTO t VALUES (\'kept\')' );
	seed.close();
	const holder = spawn( process.execPath, [ '-e', `
		const { DatabaseSync } = require( 'node:sqlite' );
		const db = new DatabaseSync( process.argv[ 1 ] );
		db.exec( "BEGIN EXCLUSIVE; INSERT INTO t VALUES ('written')" );
		console.log( 'held' );
		setTimeout( () => { db.exec( 'COMMIT' ); db.close(); }, 3000 );
	`, file ], { stdio: [ 'ignore', 'pipe', 'inherit' ] } );
	t.after( () => holder.kill() );
	await new Promise( ( resolve, reject ) => {
		holder.stdout.once( 'data', resolve );
		holder.once( 'exit', ( c ) => reject( new Error( `the holder ended (${ c }) before it held the lock` ) ) );
	} );
	// DatabaseSync is synchronous, so this call blocks this thread until the writer commits: the answer comes after the commit.
	const db = openDb( file );
	try {
		assert.deepEqual( db.prepare( 'SELECT a FROM t ORDER BY rowid' ).all().map( ( r ) => r.a ), [ 'kept', 'written' ] );
	} finally {
		db.close();
	}
} );
