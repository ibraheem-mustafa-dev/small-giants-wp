// A site run's own framework-database copy (lib/run-framework-db.mjs, R-47-11). site-run.mjs and clone-surface.mjs
// import it first, so every module that resolves the database at import (lib/db.mjs::DB_PATH) and every child step
// reads a copy taken when the run started; a reseed of the shared database then neither changes nor holds the run.
// Mutation list: tests/fixtures/run-framework-db/mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { useRunCopy, removeOrphanCopies, copyFrameworkDb, isRunCommand, removeCopy } from '../lib/run-framework-db.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const tmp = () => fs.mkdtempSync( path.join( os.tmpdir(), 'run-fw-test-' ) );

function sharedDb( dir, rows = 3 ) {
	const file = path.join( dir, 'shared.db' );
	const db = new DatabaseSync( file );
	db.exec( 'PRAGMA journal_mode=WAL; CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT)' );
	const put = db.prepare( 'INSERT INTO block_attributes VALUES (?, ?)' );
	for ( let i = 0; i < rows; i++ ) {
		put.run( 'sgs/hero', `a${ i }` );
	}
	db.close();
	return file;
}

const count = ( file ) => {
	const db = new DatabaseSync( file, { readOnly: true } );
	try {
		return db.prepare( 'SELECT count(*) AS n FROM block_attributes' ).get().n;
	} finally {
		db.close();
	}
};

test( 'MUST FAIL: a run command with no named copy gets its own copy, named in SGS_FRAMEWORK_DB', () => {
	const dir = tmp();
	const shared = sharedDb( dir );
	const env = {};
	const file = useRunCopy( { env, argv: [ 'node', path.join( ROUTE, 'site-run.mjs' ) ], dir, shared } );
	assert.ok( file, 'MUST FAIL: no copy is made' );
	assert.equal( env.SGS_FRAMEWORK_DB, file );
	assert.notEqual( path.resolve( file ), path.resolve( shared ) );
	assert.equal( path.dirname( file ), dir );
	assert.equal( count( file ), 3 );
	// A later write to the shared database does not reach the copy.
	const db = new DatabaseSync( shared );
	db.exec( "INSERT INTO block_attributes VALUES ('sgs/hero', 'late')" );
	db.close();
	assert.equal( count( file ), 3, 'the copy keeps the rows of the run start' );
	fs.rmSync( file, { force: true } );
} );

test( 'negative control: a named copy is kept, and a command that is not a run gets no copy', () => {
	const dir = tmp();
	const shared = sharedDb( dir );
	const env = { SGS_FRAMEWORK_DB: 'E:/x/own.db' };
	assert.equal( useRunCopy( { env, argv: [ 'node', 'site-run.mjs' ], dir, shared } ), null );
	assert.equal( env.SGS_FRAMEWORK_DB, 'E:/x/own.db' );
	const env2 = {};
	assert.equal( useRunCopy( { env: env2, argv: [ 'node', path.join( ROUTE, 'tools', 'run-tests.mjs' ) ], dir, shared } ), null );
	assert.equal( env2.SGS_FRAMEWORK_DB, undefined );
	assert.deepEqual( fs.readdirSync( dir ).filter( ( n ) => n.startsWith( 'sgs-run-fw-' ) ), [] );
	assert.ok( isRunCommand( [ 'node', String.raw`C:\repo\scripts\computed-route\clone-surface.mjs` ] ) );
	assert.ok( ! isRunCommand( [ 'node', 'solve.mjs' ] ), 'a child step inherits the copy rather than taking its own' );
	assert.ok( ! isRunCommand( [ 'node', 'E:/sgs-tmp/site-runs/clone-surface-x/solve.mjs' ] ), 'a folder named like a run command is not one' );
} );

test( 'MUST FAIL: copies whose run has ended are removed; a live run\'s copy and other files are kept', () => {
	const dir = tmp();
	for ( const n of [ 'sgs-run-fw-111.db', 'sgs-run-fw-111.db-wal', 'sgs-run-fw-222.db', 'other.db', 'sgs-run-fw-x.db' ] ) {
		fs.writeFileSync( path.join( dir, n ), '' );
	}
	const removed = removeOrphanCopies( dir, ( pid ) => 222 === pid );
	assert.deepEqual( removed.sort(), [ 'sgs-run-fw-111.db', 'sgs-run-fw-111.db-wal' ], 'MUST FAIL: an ended run\'s copy is left' );
	assert.deepEqual( fs.readdirSync( dir ).sort(), [ 'other.db', 'sgs-run-fw-222.db', 'sgs-run-fw-x.db' ] );
} );

test( 'a copy is consistent while the shared database holds unmerged WAL pages', () => {
	const dir = tmp();
	const shared = sharedDb( dir, 0 );
	const writer = new DatabaseSync( shared );
	writer.exec( 'PRAGMA wal_autocheckpoint=0' );
	writer.exec( "INSERT INTO block_attributes VALUES ('sgs/hero', 'in-wal')" );
	const file = copyFrameworkDb( shared, dir, 999 );
	writer.close();
	assert.equal( count( file ), 1, 'a byte copy of the main file alone would hold none' );
} );

test( 'MUST FAIL: site-run.mjs and clone-surface.mjs load the copy before any module that resolves the database', () => {
	for ( const entry of [ 'site-run.mjs', 'clone-surface.mjs' ] ) {
		const first = fs.readFileSync( path.join( ROUTE, entry ), 'utf8' ).split( '\n' ).find( ( l ) => /^import\s/.test( l ) );
		assert.match( first, /^import '\.\/lib\/run-framework-db\.mjs';/, `MUST FAIL: ${ entry }'s first import is ${ first }` );
	}
} );

test( 'end to end: a run command resolves lib/db.mjs::DB_PATH to its copy, and the copy is gone when it exits', () => {
	const home = tmp();
	const skill = path.join( home, '.claude', 'skills', 'sgs-wp-engine' );
	fs.mkdirSync( skill, { recursive: true } );
	fs.renameSync( sharedDb( home ), path.join( skill, 'sgs-framework.db' ) );
	const runDir = tmp();
	const script = path.join( runDir, 'site-run.mjs' );
	fs.writeFileSync( script, [
		`import ${ JSON.stringify( pathToFileURL( path.join( ROUTE, 'lib', 'run-framework-db.mjs' ) ).href ) };`,
		`import { DB_PATH, openDb } from ${ JSON.stringify( pathToFileURL( path.join( ROUTE, 'lib', 'db.mjs' ) ).href ) };`,
		'const db = openDb();',
		"console.log( JSON.stringify( { DB_PATH, env: process.env.SGS_FRAMEWORK_DB, n: db.prepare( 'SELECT count(*) AS n FROM block_attributes' ).get().n } ) );",
		'db.close();',
	].join( '\n' ) );
	const temp = tmp();
	const env = { ...process.env, HOME: home, USERPROFILE: home, TEMP: temp, TMP: temp, TMPDIR: temp };
	delete env.SGS_FRAMEWORK_DB;
	const r = spawnSync( process.execPath, [ script ], { env, encoding: 'utf8' } );
	assert.equal( r.status, 0, r.stderr );
	const out = JSON.parse( r.stdout.trim().split( '\n' ).pop() );
	assert.equal( out.DB_PATH, out.env );
	assert.equal( path.dirname( out.DB_PATH ), temp );
	assert.equal( out.n, 3 );
	assert.equal( fs.existsSync( out.DB_PATH ), false, 'the copy is removed at exit' );
} );

test( 'MUST FAIL: a copy the run still holds at exit (EPERM on Windows) is kept and reported, never thrown, and the other files go', () => {
	const tried = [];
	const rm = ( f ) => {
		tried.push( path.basename( f ) );
		if ( f.endsWith( '.db' ) ) {
			throw Object.assign( new Error( `EPERM, Permission denied: '${ f }'` ), { code: 'EPERM' } );
		}
	};
	const file = path.join( os.tmpdir(), 'sgs-run-fw-1.db' );
	assert.deepEqual( removeCopy( file, rm ), [ file ] );
	assert.deepEqual( tried, [ 'sgs-run-fw-1.db', 'sgs-run-fw-1.db-wal', 'sgs-run-fw-1.db-shm', 'sgs-run-fw-1.db-journal' ] );
	assert.deepEqual( removeCopy( file, () => {} ), [], 'negative control: a free copy is removed with nothing kept' );
} );
