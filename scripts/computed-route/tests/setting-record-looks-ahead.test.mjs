// Spec 48 FR-48-28, lib/setting-record.mjs::prepareLooksAhead: the intake command builds the skeleton blocks' site looks
// beside its draft-defect pass. It asks the builder for exactly what prepareLooks would (each SGS block once, the client's
// snapshot, the shop flag) with a capped worker count, starts nothing when prepareLooks would start nothing, and never rejects.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { EventEmitter } from 'node:events';
import { prepareLooksAhead } from '../lib/setting-record.mjs';

function site( { shop = false, snapshot = true } = {} ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-looks-ahead-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'acme', 'build' ), { recursive: true } );
	snapshot && fs.writeFileSync( path.join( repo, 'sites', 'acme', 'theme-snapshot.json' ), '{}' );
	shop && fs.writeFileSync( path.join( repo, 'sites', 'acme', 'build', 'page-map.json' ), JSON.stringify( [ { postType: 'shop' } ] ) );
	return { repo, dir: fs.mkdtempSync( path.join( os.tmpdir(), 'cr-looks-ahead-out-' ) ) };
}
// A builder that ends with `code` (or fails to start with `error`), recording its calls.
function fakeStart( { code = 0, error = false, throws = false } = {} ) {
	const calls = [];
	const start = ( cmd, args, opts ) => {
		if ( throws ) {
			throw new Error( 'no python' );
		}
		calls.push( { cmd, args, opts } );
		const child = new EventEmitter();
		setImmediate( () => ( error ? child.emit( 'error', new Error( 'ENOENT' ) ) : child.emit( 'close', code ) ) );
		return child;
	};
	return { start, calls };
}

test( 'MUST FAIL: the builder is asked for each SGS block once, with the client snapshot, its own folder and at most 4 workers', async () => {
	const { repo, dir } = site();
	const f = fakeStart();
	const code = await prepareLooksAhead( [ 'sgs/heading', 'core/paragraph', 'sgs/button', 'sgs/heading' ], 'acme', { repo, dir, build: true, start: f.start, jobs: 4 } );
	assert.equal( code, 0 );
	assert.equal( f.calls.length, 1 );
	const a = f.calls[ 0 ].args;
	assert.equal( f.calls[ 0 ].cmd, 'python' );
	assert.equal( a[ a.indexOf( '--blocks' ) + 1 ], 'sgs/heading,sgs/button' );
	assert.equal( a[ a.indexOf( '--snapshot' ) + 1 ], path.join( repo, 'sites', 'acme', 'theme-snapshot.json' ) );
	assert.equal( a[ a.indexOf( '--site' ) + 1 ], 'acme' );
	assert.equal( a[ a.indexOf( '--out' ) + 1 ], dir );
	assert.equal( a[ a.indexOf( '--jobs' ) + 1 ], '2', 'no more workers than blocks' );
	assert.ok( ! a.includes( '--woocommerce' ) );
	const many = fakeStart();
	await prepareLooksAhead( Array.from( { length: 20 }, ( _, i ) => `sgs/b${ i }` ), 'acme', { repo, dir, build: true, start: many.start, jobs: 9 } );
	assert.equal( many.calls[ 0 ].args[ many.calls[ 0 ].args.indexOf( '--jobs' ) + 1 ], '9' );
	// By default the builder beside the browsers takes half the workers the machine has room for (SGS_LOOK_JOBS or the worker ceiling).
	const was = process.env.SGS_LOOK_JOBS;
	process.env.SGS_LOOK_JOBS = '12';
	const dflt = fakeStart();
	try {
		await prepareLooksAhead( Array.from( { length: 20 }, ( _, i ) => `sgs/b${ i }` ), 'acme', { repo, dir, build: true, start: dflt.start } );
	} finally {
		undefined === was ? delete process.env.SGS_LOOK_JOBS : ( process.env.SGS_LOOK_JOBS = was );
	}
	assert.equal( dflt.calls[ 0 ].args[ dflt.calls[ 0 ].args.indexOf( '--jobs' ) + 1 ], '6' );
} );

test( 'a client that runs a shop gets the shop flag, as prepareLooks gives it', async () => {
	const { repo, dir } = site( { shop: true } );
	const f = fakeStart();
	await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo, dir, build: true, start: f.start } );
	assert.ok( f.calls[ 0 ].args.includes( '--woocommerce' ) );
} );

test( 'MUST FAIL: with the build off, no snapshot, no client or no SGS block, nothing is started and the answer is null', async () => {
	const f = fakeStart();
	const on = site();
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo: on.repo, dir: on.dir, build: false, start: f.start } ), null );
	const bare = site( { snapshot: false } );
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo: bare.repo, dir: bare.dir, build: true, start: f.start } ), null );
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], '', { repo: on.repo, dir: on.dir, build: true, start: f.start } ), null );
	assert.equal( await prepareLooksAhead( [ 'core/paragraph' ], 'acme', { repo: on.repo, dir: on.dir, build: true, start: f.start } ), null );
	assert.equal( f.calls.length, 0 );
} );

test( 'a builder that fails to start, throws or exits non-zero still resolves, never rejects', async () => {
	const { repo, dir } = site();
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo, dir, build: true, start: fakeStart( { error: true } ).start } ), null );
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo, dir, build: true, start: fakeStart( { throws: true } ).start } ), null );
	assert.equal( await prepareLooksAhead( [ 'sgs/heading' ], 'acme', { repo, dir, build: true, start: fakeStart( { code: 3 } ).start } ), 3 );
} );
