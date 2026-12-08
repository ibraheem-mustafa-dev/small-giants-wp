// lib/worker-pool.mjs: how many workers a run takes, set by the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workerCeiling, siteCeiling, jobsFlag, workerPool, MIN_WORKERS } from '../lib/worker-pool.mjs';
import { parseArgs } from '../tools/route-sweep.mjs';

const GB = 1024 ** 3;
const ROOMY = { cpuBusy: 0.3, freeMem: 40 * GB, freeC: 50 * GB };
const tick = () => new Promise( ( r ) => setTimeout( r, 1 ) );

// Runs `items` jobs that each take `ticks` load samples; resolves the most that ran at once, the results and the workers added.
async function peakOf( { items = 60, ticks = 4, loads = () => ROOMY, ...options } ) {
	let now = 0;
	let peak = 0;
	let sample = 0;
	const seen = [];
	const added = [];
	const results = await workerPool( Array.from( { length: items }, ( _, i ) => i ), async ( i ) => {
		peak = Math.max( peak, ++now );
		for ( let t = 0; t < ticks; t++ ) {
			await tick();
		}
		seen.push( { sample, now } );
		now--;
		return i;
	}, { load: async () => {
		await tick();
		return loads( sample++ );
	}, grew: ( n ) => added.push( n ), ...options } );
	return { peak, results, added, seen };
}

test( 'MUST FAIL: the ceiling follows the processors and the memory free now, and is never under three', () => {
	assert.equal( workerCeiling( { cores: 32, freeMem: 40 * GB } ), 12 );
	assert.equal( workerCeiling( { cores: 32, freeMem: 14 * GB } ), 7 );
	assert.equal( workerCeiling( { cores: 4, freeMem: 40 * GB } ), MIN_WORKERS );
	assert.equal( workerCeiling( { cores: 32, freeMem: GB } ), MIN_WORKERS );
} );

test( 'MUST FAIL: only a local copy takes more than three; a hosted site blocks bursts of loads', () => {
	const machine = { cores: 32, freeMem: 40 * GB };
	assert.equal( siteCeiling( 'local-acme', machine ), 12 );
	assert.equal( siteCeiling( 'acme-test', machine ), MIN_WORKERS );
} );

test( 'MUST FAIL: --jobs is a whole number of workers, and absent means the machine decides', () => {
	assert.equal( jobsFlag( undefined ), null );
	assert.equal( jobsFlag( null ), null );
	assert.equal( jobsFlag( '8' ), 8 );
	for ( const bad of [ '0', 'x', '2.5', '-1' ] ) {
		assert.throws( () => jobsFlag( bad ), /--jobs takes a whole number/ );
	}
} );

test( 'MUST FAIL: a run with the machine to itself climbs from three workers to the ceiling, one at a time, and does every item once', async () => {
	const { peak, results, added } = await peakOf( { items: 200, ticks: 12, ceiling: 8 } );
	assert.equal( peak, 8 );
	assert.deepEqual( added.slice( 0, 5 ), [ 4, 5, 6, 7, 8 ] );
	assert.deepEqual( [ ...results ].sort( ( a, b ) => a - b ), Array.from( { length: 200 }, ( _, i ) => i ) );
} );

test( 'MUST FAIL: a busy processor or little free memory keeps a run at three', async () => {
	assert.equal( ( await peakOf( { ceiling: 8, loads: () => ( { ...ROOMY, cpuBusy: 0.95 } ) } ) ).peak, MIN_WORKERS );
	assert.equal( ( await peakOf( { ceiling: 8, loads: () => ( { ...ROOMY, freeMem: 4 * GB } ) } ) ).peak, MIN_WORKERS );
} );

test( 'MUST FAIL: when free memory runs short, workers beyond three end after their item', async () => {
	const { peak, seen, results } = await peakOf( { items: 200, ticks: 12, ceiling: 8, loads: ( n ) => ( n < 10 ? ROOMY : { ...ROOMY, freeMem: 4 * GB } ) } );
	assert.ok( peak > MIN_WORKERS, 'it had grown first' );
	assert.ok( seen.slice( -30 ).every( ( s ) => s.now <= MIN_WORKERS ), 'the last items ran three at a time' );
	assert.equal( results.length, 200 );
} );

test( 'MUST FAIL: --jobs is exact: no load is read and no worker is added', async () => {
	let read = 0;
	const { peak, added } = await peakOf( { jobs: 2, ceiling: 8, loads: () => {
		read++;
		return ROOMY;
	} } );
	assert.deepEqual( [ peak, added.length, read ], [ 2, 0, 0 ] );
} );

test( 'MUST FAIL: an item that throws is reported and the rest still run', async () => {
	const bad = [];
	const results = await workerPool( [ 1, 2, 3, 4, 5 ], async ( x ) => {
		if ( 2 === x ) {
			throw new Error( 'no' );
		}
		return x;
	}, { failed: ( item, e ) => bad.push( [ item, e.message ] ), load: async () => ROOMY } );
	assert.deepEqual( [ bad, results.length ], [ [ [ 2, 'no' ] ], 4 ] );
} );

test( 'MUST FAIL: the site run and the sweep take their workers from here', () => {
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.match( source, /const asked = jobsFlag\( flag\( '--jobs' \) \);/ );
	assert.match( source, /const ceiling = siteCeiling\( site \);/ );
	assert.match( source, /workerPool\( list, fn, \{\s*jobs: asked, ceiling,/ );
	assert.ok( parseArgs( [ '--records', 'r', '--out', 'o' ] ).jobs >= MIN_WORKERS );
	assert.equal( parseArgs( [ '--records', 'r', '--out', 'o', '--jobs', '2' ] ).jobs, 2 );
} );
