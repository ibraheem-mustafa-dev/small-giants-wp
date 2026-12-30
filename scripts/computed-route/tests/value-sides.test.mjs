// The laid-out sides of the check before a clone (lib/value-run.mjs): a check at work never loses its side to another's tidy-up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { holdSide, pruneSides, takeTurn } from '../lib/value-run.mjs';

const storeOf = ( ids ) => {
	const store = fs.mkdtempSync( path.join( os.tmpdir(), 'value-sides-' ) );
	ids.forEach( ( id, i ) => {
		fs.mkdirSync( path.join( store, 'sides', id ), { recursive: true } );
		const file = path.join( store, 'sides', id, 'SIDE.json' );
		fs.writeFileSync( file, '{}' );
		fs.utimesSync( file, 1000 + i, 1000 + i );
	} );
	return store;
};
const left = ( store ) => fs.readdirSync( path.join( store, 'sides' ) ).filter( ( d ) => fs.existsSync( path.join( store, 'sides', d, 'SIDE.json' ) ) ).sort();
const gonePid = () => spawnSync( process.execPath, [ '-e', '' ] ).pid;

test( 'the oldest sides go, and one a check still at work holds stays', () => {
	const store = storeOf( [ 'a', 'b', 'c', 'd' ] );
	holdSide( store, 'a' );
	holdSide( store, 'b', gonePid() );
	pruneSides( store, 2 );
	assert.deepEqual( left( store ), [ 'a', 'c', 'd' ] );
	fs.rmSync( store, { recursive: true, force: true } );
} );

test( 'a turn left by a check that died is taken over, and a released one is free again', () => {
	const store = storeOf( [ 'a' ] );
	const file = path.join( store, 'sides', 'a.turn' );
	fs.writeFileSync( file, String( gonePid() ) );
	const release = takeTurn( file );
	assert.equal( fs.readFileSync( file, 'utf8' ), String( process.pid ) );
	release();
	assert.equal( fs.existsSync( file ), false );
	fs.rmSync( store, { recursive: true, force: true } );
} );
