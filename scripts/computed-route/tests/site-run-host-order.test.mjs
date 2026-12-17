// FR-48-117: a header's mega panel is Filled after the header, which saves what reaches a panel mounted in its menu. The pool
// takes its list in order, so the hosts go first (a panel waiting on its host never holds the worker the host needs), and a gate
// holds each panel until its host's pass has ended.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostsFirst, fillGate } from '../lib/site-run-order.mjs';
import { workerPool } from '../lib/worker-pool.mjs';

const HOSTS = { 'mega-a': 'header', 'mega-b': 'header' };
// A gate that never opens fails the test (a rejected promise), it does not hang it.
const within = ( promise, ms = 30000 ) => Promise.race( [ promise, new Promise( ( _, reject ) => setTimeout( () => reject( new Error( `still waiting after ${ ms } ms` ) ), ms ).unref() ) ] );
const hostOf = ( k ) => HOSTS[ k ] ?? null;

test( 'MUST FAIL before the fix: hostsFirst puts every surface that hosts another ahead of the rest, keeping each group\'s order', () => {
	assert.deepEqual( hostsFirst( [ 'mega-a', 'home', 'mega-b', 'header', 'footer' ], hostOf ), [ 'header', 'mega-a', 'home', 'mega-b', 'footer' ] );
	// Negative controls: nothing hosts, a host the run does not hold, an empty run.
	assert.deepEqual( hostsFirst( [ 'b', 'a' ], () => null ), [ 'b', 'a' ] );
	assert.deepEqual( hostsFirst( [ 'mega-a', 'home' ], hostOf ), [ 'mega-a', 'home' ] );
	assert.deepEqual( hostsFirst( [], hostOf ), [] );
} );

test( 'fillGate holds a waiter until the key is done, and never holds one for a key the run does not hold', async () => {
	const gate = fillGate( [ 'header', 'mega-a' ] );
	let released = false;
	const waiting = gate.wait( 'header' ).then( () => ( released = true ) );
	await new Promise( ( r ) => setTimeout( r, 10 ) );
	assert.equal( released, false, 'still held while the host runs' );
	gate.done( 'header' );
	await within( waiting );
	assert.equal( released, true );
	await gate.wait( 'header' );
	assert.equal( await gate.wait( 'not-in-this-run' ), undefined );
	assert.equal( await gate.wait( null ), undefined );
	assert.doesNotThrow( () => gate.done( 'not-in-this-run' ) );
} );

test( 'a pool of one worker finishes every host before its panels with hosts first, and cannot deadlock a smaller pool than the panels', async () => {
	const keys = [ 'mega-a', 'mega-b', 'header' ];
	const gate = fillGate( keys );
	const order = [];
	const prepare = async ( key ) => {
		try {
			await gate.wait( hostOf( key ) );
			await new Promise( ( r ) => setTimeout( r, 5 ) );
			order.push( key );
		} finally {
			gate.done( key );
		}
	};
	await within( workerPool( hostsFirst( keys, hostOf ), prepare, { jobs: 1 } ) );
	assert.deepEqual( order, [ 'header', 'mega-a', 'mega-b' ] );
	// Negative control: the list as given, with the panels first and one worker, would hold the only worker on a host that never starts.
	const stuck = fillGate( keys );
	const ran = [];
	const timeout = new Promise( ( r ) => setTimeout( () => r( 'stuck' ), 150 ) );
	const done = workerPool( keys, async ( key ) => {
		try {
			await stuck.wait( hostOf( key ) );
			ran.push( key );
		} finally {
			stuck.done( key );
		}
	}, { jobs: 1 } ).then( () => 'done' );
	assert.equal( await Promise.race( [ done, timeout ] ), 'stuck' );
} );
