// One build at a time on a site, across processes (lib/build-turn.mjs): two holders never overlap, another site is not held up, a failed build and
// a dead process free the turn, and the wait is logged and summed. Nothing runs a site: the turn is a folder in a temporary directory.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { turnWaitIn, withBuildTurn } from '../lib/build-turn.mjs';

const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'build-turn-' ) );
after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
const pause = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );

test( 'MUST FAIL: separate processes building on one site never overlap', async () => {
	const log = path.join( dir, 'order.log' );
	const child = path.join( dir, 'child.mjs' );
	fs.writeFileSync( child, `import fs from 'node:fs';
import { withBuildTurn } from ${ JSON.stringify( new URL( '../lib/build-turn.mjs', import.meta.url ).href ) };
const [ , , dir, log, name ] = process.argv;
for ( let i = 0; i < 3; i++ ) {
	await withBuildTurn( { site: 's', label: name, dir, pollMs: 5 }, async () => {
		fs.appendFileSync( log, 'in\\n' );
		await new Promise( ( r ) => setTimeout( r, 30 ) );
		fs.appendFileSync( log, 'out\\n' );
	} );
}
` );
	const codes = await Promise.all( [ 'a', 'b', 'c' ].map( ( name ) => new Promise( ( done ) => spawn( process.execPath, [ child, dir, log, name ], { stdio: 'inherit' } ).on( 'close', done ) ) ) );
	assert.deepEqual( codes, [ 0, 0, 0 ] );
	assert.equal( fs.readFileSync( log, 'utf8' ), 'in\nout\n'.repeat( 9 ) );
} );

test( 'MUST FAIL: the wait is added to the stage\'s and logged as the line the stage sums; a failed build frees the turn', async () => {
	const lines = [];
	const waits = { ms: 0 };
	let t = 0;
	const opts = { site: 'w', label: 'x', dir, now: () => t, wait: async ( ms ) => ( t += ms, pause( 1 ) ), pollMs: 100, log: ( l ) => lines.push( l ), waits };
	let free;
	const held = withBuildTurn( { site: 'w', label: 'first', dir }, () => new Promise( ( done, fail ) => ( free = () => fail( new Error( 'exit 5' ) ) ) ) );
	const second = withBuildTurn( opts, async () => 'built' );
	let away = 0;
	const other = await withBuildTurn( { site: 'elsewhere', label: 'z', dir, maxWaitMs: 1000, now: () => away, wait: async ( ms ) => ( away += ms ) }, async () => 'built elsewhere' ).catch( ( e ) => e.message );
	await pause( 20 );
	free();
	await assert.rejects( held, /exit 5/ );
	assert.equal( await second, 'built' );
	assert.equal( other, 'built elsewhere', 'negative control: another site is not held up' );
	assert.ok( waits.ms >= 100 );
	assert.equal( turnWaitIn( lines.join( '\n' ) ), waits.ms );
	assert.equal( turnWaitIn( 'round 1: 3 writes' ), 0 );
} );

test( 'a turn held by a process that is gone is taken; one that is never freed is given up with its site named', async () => {
	const stale = path.join( dir, '.build-turn-dead' );
	fs.mkdirSync( stale );
	fs.writeFileSync( path.join( stale, 'owner.json' ), JSON.stringify( { label: 'x', pid: 2 ** 30 } ) );
	assert.equal( await withBuildTurn( { site: 'dead', label: 'y', dir }, async () => 1 ), 1 );
	let t = 0;
	let free;
	const held = withBuildTurn( { site: 'busy', label: 'x', dir }, () => new Promise( ( done ) => ( free = done ) ) );
	await assert.rejects( withBuildTurn( { site: 'busy', label: 'y', dir, maxWaitMs: 1000, now: () => t, wait: async ( ms ) => ( t += ms ) }, async () => 1 ), /no build turn on busy/ );
	free();
	await held;
} );
