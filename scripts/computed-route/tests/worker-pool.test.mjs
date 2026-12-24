// lib/worker-pool.mjs: how many workers a run takes, set by the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { workerCeiling, siteCeiling, fullFloor, jobsFlag, workerPool, MIN_WORKERS, WORKER_BYTES } from '../lib/worker-pool.mjs';
import { parseArgs } from '../tools/route-sweep.mjs';

const GB = 1024 ** 3;
const ROOMY = { cpuBusy: 0.3, freeMem: 40 * GB, freeC: 50 * GB };
const tick = () => new Promise( ( r ) => setImmediate( r ) );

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

test( 'MUST FAIL: the ceiling is every logical processor, held back only by the memory free now, and is never under three', () => {
	assert.equal( workerCeiling( { cores: 32, freeMem: 40 * GB } ), 32 );
	assert.equal( workerCeiling( { cores: 32, freeMem: 14 * GB } ), 14 );
	assert.equal( workerCeiling( { cores: 8, freeMem: 40 * GB } ), 8 );
	assert.equal( workerCeiling( { cores: 2, freeMem: 40 * GB } ), MIN_WORKERS );
	assert.equal( workerCeiling( { cores: 32, freeMem: GB } ), MIN_WORKERS );
} );

test( 'MUST FAIL: with no argument the ceiling is derived from this machine, not a number chosen for one PC', () => {
	assert.equal( workerCeiling(), workerCeiling( { cores: os.availableParallelism(), freeMem: os.freemem() } ) );
	assert.equal( workerCeiling( { freeMem: 1000 * GB } ), Math.max( MIN_WORKERS, os.availableParallelism() ) );
	assert.equal( WORKER_BYTES, GB );
} );

test( 'MUST FAIL: only a local copy takes more than three; a hosted site blocks bursts of loads', () => {
	const machine = { cores: 32, freeMem: 40 * GB };
	assert.equal( siteCeiling( 'local-acme', machine ), 32 );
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

test( 'MUST FAIL: a run with the machine to itself doubles from three workers to the ceiling and does every item once', async () => {
	const { peak, results, added } = await peakOf( { items: 200, ticks: 12, ceiling: 20 } );
	assert.equal( peak, 20 );
	assert.deepEqual( added.slice( 0, 3 ), [ 6, 12, 20 ] );
	assert.deepEqual( [ ...results ].sort( ( a, b ) => a - b ), Array.from( { length: 200 }, ( _, i ) => i ) );
} );

test( 'MUST FAIL: a saturated processor or memory under the floor keeps a run at three', async () => {
	assert.equal( ( await peakOf( { ceiling: 8, loads: () => ( { ...ROOMY, cpuBusy: 0.97 } ) } ) ).peak, MIN_WORKERS );
	assert.equal( ( await peakOf( { ceiling: 8, loads: () => ( { ...ROOMY, freeMem: GB } ) } ) ).peak, MIN_WORKERS );
	assert.equal( ( await peakOf( { ceiling: 8, loads: () => ( { ...ROOMY, freeC: GB } ) } ) ).peak, MIN_WORKERS );
} );

test( 'MUST FAIL: a processor 90% busy or 4 GB of memory free is still room: only a crash floor holds a run back', async () => {
	assert.equal( ( await peakOf( { items: 200, ticks: 12, ceiling: 8, loads: () => ( { ...ROOMY, cpuBusy: 0.9 } ) } ) ).peak, 8 );
	assert.equal( ( await peakOf( { items: 200, ticks: 12, ceiling: 8, loads: () => ( { ...ROOMY, freeMem: 40 * GB } ) } ) ).peak, 8 );
} );

test( 'MUST FAIL: a growth step never takes more workers than the memory free beyond the floor holds', async () => {
	// 5 GB free is 3 GB above the 2 GB floor: three workers a sample (a real run sees its free memory fall as they start), not the doubling.
	const { added } = await peakOf( { items: 200, ticks: 12, ceiling: 32, loads: () => ( { ...ROOMY, freeMem: 5 * GB } ) } );
	assert.deepEqual( added.slice( 0, 3 ), [ 6, 9, 12 ] );
} );

test( 'MUST FAIL: when free memory runs short, workers beyond three end after their item', async () => {
	const { peak, seen, results } = await peakOf( { items: 200, ticks: 12, ceiling: 8, loads: ( n ) => ( n < 10 ? ROOMY : { ...ROOMY, freeMem: GB } ) } );
	assert.ok( peak > MIN_WORKERS, 'it had grown first' );
	assert.ok( seen.slice( -30 ).every( ( s ) => s.now <= MIN_WORKERS ), 'the last items ran three at a time' );
	assert.equal( results.length, 200 );
} );

test( 'MUST FAIL: a processor that stays full ends a quarter of the workers at a time, down to the floor, and one busy sample ends none', async () => {
	const filled = ( from ) => ( n ) => ( n < 10 || n >= from ? ROOMY : { ...ROOMY, cpuBusy: 0.99 } );
	const late = ( r ) => Math.max( ...r.seen.slice( -30 ).map( ( s ) => s.now ) );
	const held = await peakOf( { items: 400, ticks: 6, ceiling: 16, least: 8, loads: filled( Infinity ) } );
	assert.equal( held.peak, 16 );
	assert.equal( late( held ), 8, 'the last items ran at the floor' );
	assert.equal( held.results.length, 400, 'every item ran' );
	const once = await peakOf( { items: 300, ticks: 6, ceiling: 16, least: 8, loads: ( n ) => ( 0 === n % 4 ? { ...ROOMY, cpuBusy: 0.99 } : ROOMY ) } );
	assert.equal( Math.min( ...once.seen.slice( 100, 250 ).map( ( s ) => s.now ) ), 16, 'a full sample now and then ends none' );
	assert.deepEqual( [ fullFloor( 32 ), fullFloor( 4 ) ], [ 16, MIN_WORKERS ] );
} );

test( 'MUST FAIL: a growth step takes no more workers than the processor has left at the load of those running', async () => {
	// Three workers at 76% leave a quarter of their load, so one is added; at 30% the number doubles.
	const { added } = await peakOf( { items: 200, ticks: 12, ceiling: 32, loads: () => ( { ...ROOMY, cpuBusy: 0.76 } ) } );
	assert.deepEqual( added.slice( 0, 3 ), [ 4, 5, 6 ] );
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

test( 'MUST FAIL: the ledger run, the apply and the look builder default from the machine, not from a number', () => {
	const read = ( file ) => fs.readFileSync( new URL( file, import.meta.url ), 'utf8' );
	assert.match( read( '../tools/ledger-run-all.mjs' ), /Number\( flag\( '--pages' \) \) \|\| \( local \? pageCeiling\(\) : HOSTED_PAGES \)/ );
	assert.equal( ( read( '../apply.mjs' ).match( /flag\( '--jobs', workerCeiling\(\) \)/g ) ?? [] ).length, 2 );
	assert.match( read( '../lib/setting-record.mjs' ), /jobs = Math\.max\( 1, Math\.floor\( lookJobs\(\) \/ 2 \) \)/ );
} );
