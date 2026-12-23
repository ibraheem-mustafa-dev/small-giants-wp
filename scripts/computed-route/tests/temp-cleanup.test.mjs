// tools/temp-cleanup.mjs: a test process leaves no temporary folder behind, whether it passes or fails, unless SGS_KEEP_TEST_TEMP
// says so; a folder at a fixed name and a folder outside the system temp folder are left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CEILINGS_ARGS } from '../tools/run-tests.mjs';

// Runs a process preloaded as a test process is, which makes folders each way there is, then exits 1. Returns what is left.
function left( env = {} ) {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-temp-cleanup-' ) );
	const tmp = path.join( root, 'tmp' );
	const outside = path.join( root, 'outside' );
	fs.mkdirSync( tmp );
	fs.mkdirSync( outside );
	const script = `
		import fs, { mkdtempSync } from 'node:fs';
		import { mkdtemp } from 'node:fs/promises';
		import os from 'node:os';
		import path from 'node:path';
		const at = ( name ) => path.join( os.tmpdir(), name );
		const { DatabaseSync } = await import( 'node:sqlite' );
		const held = new DatabaseSync( path.join( fs.mkdtempSync( at( 'default-' ) ), 'open.db' ) );
		held.exec( 'CREATE TABLE t ( a )' );
		mkdtempSync( at( 'named-' ) );
		await mkdtemp( at( 'promise-' ) );
		await new Promise( ( done ) => fs.mkdtemp( at( 'callback-' ), done ) );
		fs.mkdirSync( at( 'fixed-cache' ) );
		fs.mkdtempSync( path.join( ${ JSON.stringify( outside ) }, 'kept-' ) );
		process.exitCode = 1;
	`;
	const base = Object.fromEntries( Object.entries( process.env ).filter( ( [ k ] ) => 'SGS_KEEP_TEST_TEMP' !== k ) );
	const r = spawnSync( process.execPath, [ ...CEILINGS_ARGS, '--input-type=module', '-e', script ], { encoding: 'utf8', env: { ...base, TEMP: tmp, TMP: tmp, TMPDIR: tmp, ...env } } );
	assert.equal( r.status, 1, r.stderr );
	const kinds = ( dir ) => fs.readdirSync( dir ).map( ( f ) => f.replace( /-[^-]{6}$/, '' ) ).sort();
	return { tmp: kinds( tmp ), outside: kinds( outside ) };
}

test( 'MUST FAIL: a failing test process removes the temporary folders it made and keeps fixed names and folders elsewhere', () => {
	assert.deepEqual( left(), { tmp: [ 'fixed-cache' ], outside: [ 'kept' ] } );
} );

test( 'SGS_KEEP_TEST_TEMP keeps them', () => {
	assert.deepEqual( left( { SGS_KEEP_TEST_TEMP: '1' } ).tmp, [ 'callback', 'default', 'fixed-cache', 'named', 'promise' ] );
} );
