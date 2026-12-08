// Rule: a stage's time is its work apart from its queuing, two runs are compared on the surfaces they share, and what a record does not hold
// reads as unknown, never as zero (lib/run-timings.mjs, tools/run-timings.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clock, compareShared, covered, loadDuring, median, othersDuring, stageRows, summarise } from '../lib/run-timings.mjs';
import { pairOf, parseSamples, report } from '../tools/run-timings.mjs';

const T = Date.parse( '2026-01-01T10:00:00.000Z' );
const at = ( s ) => new Date( T + s * 1000 ).toISOString();
const rec = ( start, seconds, waitedSeconds = 0, ok = true ) => ( { ok, seconds, startedAt: at( start ), waitedSeconds } );

test( 'MUST FAIL if queuing counts as work: a build that waited 40 of its 60 seconds did 20 seconds of work', () => {
	const s = summarise( { label: 'r', status: { one: { build: rec( 0, 40 ) }, two: { build: rec( 0, 60, 40 ) } } } ).stages[ 0 ];
	assert.deepEqual( [ s.work, s.waited, s.elapsed ], [ 60, 40, 60 ] );
	assert.deepEqual( s.slowest, { surface: 'one', work: 40 } );
} );

test( 'a skipped stage is no row, and a record with no start or wait gives null for both', () => {
	assert.deepEqual( stageRows( { a: { walk: { ok: true, skipped: 'x', seconds: 0 } } } ), [] );
	const s = summarise( { label: 'old', status: { a: { fill: { ok: true, seconds: 30 } } } } ).stages[ 0 ];
	assert.deepEqual( [ s.work, s.waited, s.elapsed, s.load, s.others ], [ 30, null, null, null, null ] );
} );

test( 'overlapping windows are counted once and a gap is not counted', () => {
	assert.equal( covered( [ [ 0, 10 ], [ 5, 12 ], [ 20, 25 ], [ 6, 8 ] ] ), 17 );
} );

test( 'the load is read only from samples taken while the stage ran', () => {
	const samples = [ { at: 5, cpuBusy: 0.2, freeMemGb: 40 }, { at: 8, cpuBusy: 0.6, freeMemGb: 30 }, { at: 50, cpuBusy: 1, freeMemGb: 1 } ];
	assert.deepEqual( loadDuring( samples, [ [ 0, 10 ] ] ), { cpuBusy: 0.4, cpuPeak: 0.6, freeMemGb: 30, samples: 2 } );
	assert.equal( loadDuring( samples, [ [ 60, 70 ] ] ), null );
} );

test( 'two other runs for half the stage each are one other run on average', () => {
	assert.equal( othersDuring( [ [ 0, 10 ] ], [ [ 0, 5 ], [ 5, 20 ] ] ), 1 );
	assert.equal( othersDuring( [ [ 0, 10 ] ], [] ), 0 );
} );

test( 'MUST FAIL if runs are compared on all their surfaces: only the surface and stage both passed count', () => {
	const a = { home: { fill: rec( 0, 100 ) }, only: { fill: rec( 0, 900 ) }, broke: { fill: rec( 0, 10 ) } };
	const b = { home: { fill: rec( 0, 60, 10 ) }, broke: { fill: rec( 0, 500, 0, false ) } };
	assert.deepEqual( compareShared( a, b ), [ { stage: 'fill', pairs: 1, a: 100, b: 50, ratio: 0.5 } ] );
} );

test( 'the stages come in the order the run takes them and failures are counted', () => {
	const s = summarise( { label: 'r', run: { startedAt: at( 0 ), endedAt: at( 90 ), jobs: 3 }, status: { a: { walk: rec( 5, 1 ), solve: rec( 3, 1, 0, false ), fill: rec( 0, 1 ) } } } );
	assert.deepEqual( s.stages.map( ( x ) => [ x.stage, x.failed ] ), [ [ 'fill', 0 ], [ 'solve', 1 ], [ 'walk', 0 ] ] );
	assert.deepEqual( [ s.wall, s.jobs ], [ 90, 3 ] );
	assert.equal( summarise( { label: 'r', run: { startedAt: at( 0 ), endedAt: null }, status: {} } ).wall, null );
} );

test( 'medians, clock text and the argument and samples readers', () => {
	assert.deepEqual( [ median( [ 3, 1, 2 ] ), median( [ 4, 1, 2, 3 ] ), median( [] ) ], [ 2, 2.5, null ] );
	assert.deepEqual( [ clock( 45 ), clock( 725 ), clock( 7620 ), clock( null ) ], [ '45s', '12m 05s', '2h 07m', '-' ] );
	assert.deepEqual( [ pairOf( 'a b=C:/x=y' ), pairOf( '=x' ), pairOf( 'x' ) ], [ [ 'a b', 'C:/x=y' ], null, null ] );
	assert.deepEqual( parseSamples( '{"at":1}\n\n{"at":2}\n{"at":' ), [ { at: 1 }, { at: 2 } ] );
} );

test( 'the report command writes one table per run and one per comparison, and refuses an unknown label', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'run-timings-' ) );
	try {
		for ( const [ name, seconds ] of [ [ 'a', 100 ], [ 'b', 50 ] ] ) {
			fs.mkdirSync( path.join( dir, name ) );
			fs.writeFileSync( path.join( dir, name, 'status.json' ), JSON.stringify( { home: { fill: rec( 0, seconds ) } } ) );
			fs.writeFileSync( path.join( dir, name, 'run.json' ), JSON.stringify( { startedAt: at( 0 ), endedAt: at( seconds ), jobs: 3 } ) );
		}
		const args = [ 'report', '--run', `alone=${ path.join( dir, 'a' ) }`, '--run', `together=${ path.join( dir, 'b' ) }` ];
		const out = path.join( dir, 'out.md' );
		assert.equal( report( [ ...args, '--compare', 'alone=together', '--out', out ] ), 0 );
		const text = fs.readFileSync( out, 'utf8' );
		assert.match( text, /## alone\n\nStart to finish: 1m 40s/ );
		assert.match( text, /\| fill \| 1 \| 1m 40s \| 50s \| 0\.50 times as long \|/ );
		assert.equal( report( [ ...args, '--compare', 'alone=nobody' ] ), 2 );
		assert.equal( report( [ 'report' ] ), 2 );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
