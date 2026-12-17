// lib/propose-apart.mjs: a site run's proposals run on their own thread, so a slow one never stalls the run's other surfaces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { proposeApart } from '../lib/propose-apart.mjs';

// The answer, or a failed test after 8 s: a proposal nobody answers must turn the test red, not leave it waiting.
const answered = ( promise ) => {
	let timer;
	return Promise.race( [ promise, new Promise( ( _, reject ) => ( timer = setTimeout( () => reject( new Error( 'no answer' ) ), 8000 ) ) ) ] ).finally( () => clearTimeout( timer ) );
};
const from = new URL( './fixtures/propose-apart-stub.mjs', import.meta.url ).href;

test( 'MUST FAIL: a proposal that blocks leaves the run\'s thread free, and two asked together run one after the other with the wait recorded', async ( t ) => {
	const p = proposeApart( { from } );
	t.after( () => p.close() );
	const first = { ms: 0 };
	const second = { ms: 0 };
	const [ a, b ] = await Promise.all( [ p.propose( { surface: 'a', runLedger: 'C:/x/run.jsonl' }, first ), p.propose( { surface: 'b', runLedger: null }, second ) ] );
	assert.deepEqual( a, { proposal: { counts: { skeletonNodes: 5, low: 1 } }, problems: [ 'a', 'true', 'C:/x/run.jsonl', 'true' ] } );
	assert.deepEqual( b.problems, [ 'b', 'true', 'null', 'true' ] );
	assert.ok( second.ms - first.ms >= 350, `the second waited for the first (${ first.ms } then ${ second.ms })` );
} );

test( 'MUST FAIL: a proposal that blocks its thread leaves the run\'s own thread free to run its timers', async ( t ) => {
	const p = proposeApart( { from } );
	t.after( () => p.close() );
	const flag = new SharedArrayBuffer( 4 );
	// The run's own timer sets the flag the blocked proposal waits on: with the proposal on its own thread the wait ends at once ('ok'),
	// or finds the flag already set ('not-equal') when the thread started after the timer; with the proposal on this thread the timer
	// could never run and the wait would end only by its 30 s limit ('timed-out'), whatever the machine's speed.
	setTimeout( () => {
		Atomics.store( new Int32Array( flag ), 0, 1 );
		Atomics.notify( new Int32Array( flag ), 0 );
	}, 20 );
	const answer = await p.propose( { surface: 'waits-for-main', flag } );
	assert.equal( answer.problems.length, 1 );
	assert.notEqual( answer.problems[ 0 ], 'timed-out', 'the run\'s own timer never ran while the proposal blocked' );
} );

test( 'a proposal that throws fails with its own message and class, and the next one still runs', async ( t ) => {
	const p = proposeApart( { from } );
	t.after( () => p.close() );
	await assert.rejects( p.propose( { surface: 'throws' } ), ( e ) => 'no look' === e.message && 'paint' === e.failureClass );
	assert.equal( ( await p.propose( { surface: 'a' } ) ).problems[ 0 ], 'a' );
} );

test( 'MUST FAIL: a thread that ends fails the proposals waiting on it instead of hanging the run, and the next proposal gets a new one', async ( t ) => {
	const p = proposeApart( { from } );
	t.after( () => p.close() );
	const said = await Promise.allSettled( [ answered( p.propose( { surface: 'dies' } ) ), answered( p.propose( { surface: 'a' } ) ) ] );
	assert.deepEqual( said.map( ( s ) => s.status ), [ 'rejected', 'rejected' ] );
	assert.match( said[ 0 ].reason.message, /the proposal thread stopped \(exit 3\)/ );
	assert.equal( ( await answered( p.propose( { surface: 'b' } ) ) ).problems[ 0 ], 'b' );
} );

test( 'MUST FAIL: the run\'s looks asked first are built before the first proposal, on the same thread, and the blocks left are answered', async ( t ) => {
	const p = proposeApart( { from } );
	t.after( () => p.close() );
	const [ left, a ] = await Promise.all( [ p.looks( { blocks: [ 'sgs/a', 'sgs/b' ], client: 'acme', jobs: 9 } ), p.propose( { surface: 'a' } ) ] );
	assert.deepEqual( left, [ 'sgs/b' ] );
	assert.equal( a.problems.at( -1 ), 'acme 2 9' );
} );

test( 'MUST FAIL: the site run proposes through the thread and closes it', () => {
	const src = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.doesNotMatch( src, /proposeSurface/ );
	assert.match( src, /await pairing\.propose\( key, p\.proposal, \(\) => proposer\.propose\( \{ client, surface: key, allowMissingPaint, site, runLedger: ledger\.file \}, waits \)/ );
	assert.match( src, /await proposer\.close\(\);/ );
	// The batch is asked for before the surfaces start, with the machine's own number of builders (read before the run lowers its children's).
	assert.ok( src.indexOf( '? looks().catch(' ) > 0 && src.indexOf( '? looks().catch(' ) < src.indexOf( 'await pool( hostsFirst( keys, hostOf )' ) );
	assert.ok( src.indexOf( 'const looksAtOnce = lookJobs();' ) > 0 && src.indexOf( 'const looksAtOnce = lookJobs();' ) < src.indexOf( 'process.env.SGS_LOOK_JOBS ||=' ) );
} );
