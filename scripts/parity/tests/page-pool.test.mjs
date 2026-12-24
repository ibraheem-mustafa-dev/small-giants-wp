// The page budget walkers share (lib/page-pool.mjs): extra pages only while the budget and the machine allow, the walker
// with the most work first, loads a few at a time, and results in order whatever the pages did.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pagePool, inPool, untilRoom, PAGE_MB, SPARE_MB, RETRY_MB } from '../lib/page-pool.mjs';

const folder = () => fs.mkdtempSync( path.join( os.tmpdir(), 'page-pool-' ) );
const roomy = async () => ( { ram: 32000, commit: 32000 } );
const noRam = async () => ( { ram: 1000, commit: 32000 } );
// Memory another process holds without using: plenty of RAM, no commit left.
const noCommit = async () => ( { ram: 32000, commit: 4000 } );
// Runs `n` items of `ms` each through inPool and returns how many ran at once at most, with the results.
const run = async ( pool, n = 6, ms = 60 ) => {
	let now = 0;
	let most = 0;
	const out = await inPool( [ ...Array( n ).keys() ], async ( i ) => {
		most = Math.max( most, ++now );
		await delay( ms * ( 1 + ( i % 2 ) ) );
		now--;
		return i * 10;
	}, pool, { poll: 10 } );
	return { most, out };
};

test( 'items run on as many pages as the budget gives beyond the caller\'s own, and resolve in order', async () => {
	const dir = folder();
	const { most, out } = await run( pagePool( { dir, pages: 2, memory: roomy } ) );
	assert.equal( most, 3 );
	assert.deepEqual( out, [ 0, 10, 20, 30, 40, 50 ] );
	assert.deepEqual( fs.readdirSync( dir ), [], 'every page and want is given back' );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a machine short of RAM or of commit gives no page, and the items run one at a time', async () => {
	for ( const memory of [ noRam, noCommit ] ) {
		const dir = folder();
		const { most, out } = await run( pagePool( { dir, pages: 9, memory } ) );
		assert.equal( most, 1 );
		assert.equal( out.length, 6 );
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

test( 'MUST FAIL: another walker that takes its waiting note away while the folder is read waits for nothing, and stops no walk', async ( t ) => {
	const dir = folder();
	const note = path.join( dir, `want-${ process.ppid }` );
	fs.writeFileSync( note, '900' );
	const pool = pagePool( { dir, pages: 2, memory: roomy } );
	assert.equal( await pool.tryPage( 'a', 5 ), null, 'while its note stands, the walker with more work goes first' );
	const read = fs.readFileSync;
	t.mock.method( fs, 'readFileSync', ( file, ...rest ) => {
		file === note && fs.rmSync( note );
		return read( file, ...rest );
	} );
	const release = await pool.tryPage( 'a', 5 );
	assert.ok( release );
	release();
	pool.done( 'a' );
	t.mock.restoreAll();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a page just granted still counts against what is free, until it has had time to take its memory', async () => {
	const dir = folder();
	const tight = async () => ( { ram: SPARE_MB.ram + PAGE_MB + 10, commit: 32000 } );
	const pool = pagePool( { dir, pages: 9, memory: tight } );
	const first = await pool.tryPage( 'a', 1 );
	assert.ok( first );
	assert.equal( await pool.tryPage( 'a', 1 ), null );
	const [ name ] = fs.readdirSync( dir ).filter( ( n ) => n.startsWith( 'page-' ) );
	const old = new Date( Date.now() - 120000 );
	fs.utimesSync( path.join( dir, name ), old, old );
	const second = await pool.tryPage( 'a', 1 );
	assert.ok( second, 'once the first has taken its memory, what is free says so itself' );
	second();
	first();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'a refused page is granted once another closes', async () => {
	const dir = folder();
	const pool = pagePool( { dir, pages: 1, memory: roomy } );
	const first = await pool.tryPage( 'a', 1 );
	assert.equal( await pool.tryPage( 'b', 1 ), null );
	first();
	const next = await pool.tryPage( 'b', 1 );
	assert.ok( next );
	next();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: the budget is shared, and the walker with more work waiting goes first', async () => {
	const dir = folder();
	// A second live process stands for another walker: this test runner's parent.
	const other = process.ppid;
	const a = pagePool( { dir, pages: 1, memory: roomy } );
	const b = pagePool( { dir, pid: other, pages: 1, memory: roomy } );
	const first = await a.tryPage( 'a', 5 );
	assert.ok( first );
	assert.equal( await b.tryPage( 'b', 50 ), null, 'spent' );
	first();
	assert.equal( await a.tryPage( 'a', 5 ), null, 'the longer walk waits' );
	const longer = await b.tryPage( 'b', 50 );
	assert.ok( longer );
	longer();
	b.done( 'b' );
	const again = await a.tryPage( 'a', 5 );
	assert.ok( again );
	again();
	a.done( 'a' );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'a stopped walker holds nothing', async () => {
	const dir = folder();
	fs.writeFileSync( path.join( dir, 'page-999999-0' ), '' );
	const release = await pagePool( { dir, pages: 1, memory: roomy } ).tryPage( 'a', 1 );
	assert.ok( release );
	release();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'a failing item starts no further one and is thrown once the started ones ended', async () => {
	const dir = folder();
	const started = [];
	let ended = 0;
	await assert.rejects( inPool( [ 0, 1, 2, 3, 4 ], async ( i ) => {
		started.push( i );
		await delay( 20 );
		if ( 1 === i ) {
			throw new Error( 'no' );
		}
		await delay( 40 );
		ended++;
	}, pagePool( { dir, pages: 1, memory: roomy } ), { poll: 5 } ), /no/ );
	assert.deepEqual( started, [ 0, 1 ] );
	assert.equal( ended, 1 );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a page that failed to load is opened again only once it fits in what is free', async () => {
	const short = { ram: 32000, commit: PAGE_MB + RETRY_MB - 1 };
	const room = { ram: 32000, commit: PAGE_MB + RETRY_MB };
	let reads = 0;
	await untilRoom( { memory: async () => ( ++reads < 3 ? short : room ), poll: 5 } );
	assert.equal( reads, 3 );
	// A machine that never frees it holds nobody for ever: the page is opened, and a second failure fails the walk.
	const from = Date.now();
	await untilRoom( { memory: async () => short, ms: 40, poll: 5 } );
	assert.ok( Date.now() - from >= 40 );
} );
