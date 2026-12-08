// When a site run and its stages ran (lib/site-run-timing.mjs, site-run.mjs::stageRecord and surfaceStepper): a stage's record names its start and
// the part of its time spent queuing for the run's lock, and run.json beside status.json is completed however the run ends. The clock is the
// test's own.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commitOf, exclusiveQueue, openRunRecord, recordedRun } from '../lib/site-run-timing.mjs';
import { runExit, stageProblems, stageRecord, surfaceStepper } from '../site-run.mjs';
import { failureCounts } from '../lib/failure-class.mjs';
import { mergeRetry, surfaceVerdict } from '../lib/clone-surface.mjs';

const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const tmp = () => {
	const d = fs.mkdtempSync( path.join( os.tmpdir(), 'run-timing-' ) );
	made.push( d );
	return d;
};
const T0 = Date.parse( '2026-01-02T03:04:05.000Z' );
const readRun = ( dir ) => JSON.parse( fs.readFileSync( path.join( dir, 'run.json' ), 'utf8' ) );

// Stages recorded as main's note records them, on a clock the tasks move.
const harness = () => {
	const clock = { t: T0 };
	const now = () => clock.t;
	const status = {};
	const note = ( key, stage, ok, ms, detail, skipped = null, na = false, failureClass = null, timing = {} ) => ( ( status[ key ] ||= {} )[ stage ] = stageRecord( { ok, ms, detail, skipped, na, failureClass, ...timing } ) );
	return { clock, status, exclusive: exclusiveQueue( now ), stepper: surfaceStepper( { stages: [ 'build', 'fill' ], note, now } ) };
};

test( 'MUST FAIL: two builds queuing on the lock: the second one\'s waitedSeconds is the first one\'s work, and its seconds still hold both', async () => {
	const h = harness();
	const work = ( s, fail = false ) => async () => {
		h.clock.t += s * 1000;
		if ( fail ) {
			throw new Error( 'exit 5' );
		}
		return 'built';
	};
	await Promise.all( [ h.stepper( 'a', null )( 'build', ( waits ) => h.exclusive( work( 40, true ), waits ) ), h.stepper( 'b', null )( 'build', ( waits ) => h.exclusive( work( 5 ), waits ) ) ] );
	assert.equal( h.status.a.build.waitedSeconds, 0 );
	assert.equal( h.status.a.build.ok, false, 'a failed stage is timed too, and lets the next one run' );
	assert.deepEqual( h.status.b.build, { ok: true, startedAt: '2026-01-02T03:04:05.000Z', seconds: 45, waitedSeconds: 40, detail: 'built' } );
} );

test( 'MUST FAIL: a task that pauses keeps the lock until it ends', async () => {
	const exclusive = exclusiveQueue();
	const events = [];
	const task = ( name ) => () => ( events.push( `${ name } in` ), new Promise( ( r ) => setImmediate( r ) ).then( () => events.push( `${ name } out` ) ) );
	await Promise.all( [ exclusive( task( 'a' ) ), exclusive( task( 'b' ) ) ] );
	assert.deepEqual( events, [ 'a in', 'a out', 'b in', 'b out' ] );
} );

test( 'MUST FAIL: a stage that takes no lock waited 0; a skipped stage and a record with no start keep their shape', async () => {
	const h = harness();
	await h.stepper( 'a', null )( 'fill', async () => ( h.clock.t += 3000, 'x' ) );
	assert.deepEqual( h.status.a.fill, { ok: true, startedAt: '2026-01-02T03:04:05.000Z', seconds: 3, waitedSeconds: 0, detail: 'x' } );
	await h.stepper( 'a', null )( 'walk', async () => 'never' );
	assert.deepEqual( h.status.a.walk, { ok: true, skipped: 'not in --stages', seconds: 0 } );
	assert.deepEqual( stageRecord( { ok: true, skipped: 'x', started: T0, waited: 9000 } ), { ok: true, skipped: 'x', seconds: 0 } );
	assert.deepEqual( stageRecord( { ok: true, ms: 4200 } ), { ok: true, seconds: 4 } );
} );

test( 'every reader of status.json takes the timed records as before', () => {
	const timed = { home: { build: stageRecord( { ok: false, ms: 9000, detail: 'timed out', started: T0, waited: 4000 } ), fill: stageRecord( { ok: true, ms: 1000, started: T0 } ) } };
	assert.deepEqual( stageProblems( timed ), { failed: [ 'home build: timed out' ], skipped: [] } );
	assert.equal( runExit( timed ), 1 );
	assert.deepEqual( failureCounts( timed ), { 'browser-timeout': 1 } );
	const again = { home: { build: stageRecord( { ok: true, ms: 1000, started: T0 + 60000 } ) } };
	const merged = mergeRetry( timed, again );
	assert.equal( merged.home.build.startedAt, '2026-01-02T03:05:05.000Z' );
	assert.equal( surfaceVerdict( { status: merged, keys: [ 'home' ] } ).ok, true );
} );

const FACTS = { client: 'acme', site: 'copy', jobs: 3, stages: [ 'fill', 'build' ], widths: '1440,375', surfaces: 12, commit: 'abc1234' };

test( 'MUST FAIL: run.json is written at the start with no end, and completed when the run returns or throws', async () => {
	for ( const fail of [ false, true ] ) {
		const dir = tmp();
		let t = T0;
		let during;
		const run = recordedRun( async ( open ) => {
			open( { dir, ...FACTS, now: () => t } );
			during = readRun( dir );
			t += 61000;
			if ( fail ) {
				throw new Error( 'the login failed' );
			}
			return 0;
		} );
		await ( fail ? assert.rejects( run, /the login failed/ ) : run.then( ( code ) => assert.equal( code, 0 ) ) );
		assert.deepEqual( during, { ...FACTS, startedAt: '2026-01-02T03:04:05.000Z', endedAt: null } );
		assert.deepEqual( readRun( dir ), { ...during, endedAt: '2026-01-02T03:05:06.000Z' } );
	}
} );

test( 'a run refused before it opened its record rejects with its own reason', async () => {
	await assert.rejects( recordedRun( async () => {
		throw new Error( 'usage' );
	} ), /usage/ );
	assert.equal( typeof openRunRecord, 'function' );
} );

test( 'the commit is git\'s short one, or null where git cannot say', () => {
	assert.equal( commitOf( 'x', () => 'abc1234\n' ), 'abc1234' );
	assert.equal( commitOf( 'x', () => {
		throw new Error( 'not a repository' );
	} ), null );
} );

test( 'MUST FAIL: site-run.mjs records its run, and its builds and applies hand the lock their stage\'s wait', () => {
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.match( source, /export const main = \( argv \) => recordedRun\( \( openRecord \) => siteRun\( argv, openRecord \) \);/ );
	assert.match( source, /openRecord\( \{ dir, client, site, jobs, stages, widths, surfaces: keys\.length, commit: commitOf\( REPO \) \} \);/ );
	for ( const stage of [ 'build', 'apply' ] ) {
		assert.ok( source.includes( `step( '${ stage }', ( waits ) => exclusive( async () => {` ) );
	}
	assert.equal( source.match( /\n\t\t\}, waits \) \)/g ).length, 2 );
	assert.match( source, /stageRecord\( \{ ok, ms, detail, skipped, na, failureClass, started, waited \} \)/ );
} );
