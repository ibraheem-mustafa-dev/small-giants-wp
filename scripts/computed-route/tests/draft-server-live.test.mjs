// lib/draft.mjs::draftServerPool: the site run asks for its draft server when each stage that reads the draft starts,
// and gets a live one. On 2026-12-09 another process stopped the run's draft-server children after pass 1, and three site runs then
// failed every walk with ERR_CONNECTION_REFUSED at the address pass 1 had recorded. Here the real serveDraftApart child is stopped
// by its own PID, as that was; the next lookup must start a new server, the stage's URL must move onto it, and the death must be noted.
// lib/draft.mjs::requestHandler: one bad request never ends the draft server's process.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { draftServerPool, requestHandler, serveDraftApart } from '../lib/draft.mjs';
import { rebaseDraftUrl } from '../lib/solve-draft.mjs';

const folder = () => {
	const d = fs.mkdtempSync( path.join( os.tmpdir(), 'draft-live-' ) );
	fs.writeFileSync( path.join( d, 'index.html' ), '<!doctype html><p>draft</p>' );
	return d;
};
const body = async ( url ) => ( await fetch( url, { signal: AbortSignal.timeout( 3000 ) } ) ).text();

test( 'MUST FAIL: a draft server whose child stopped is replaced at the next stage lookup, its URL moved onto it, and the death noted once', async () => {
	const d = folder();
	const lines = [];
	const pool = draftServerPool( { start: () => serveDraftApart( d ), log: ( line ) => lines.push( line ) } );
	try {
		const first = await pool.live( 'drafts/home|index.html' );
		assert.equal( first.alive(), true );
		assert.equal( await body( first.url ), '<!doctype html><p>draft</p>' );
		assert.equal( await pool.live( 'drafts/home|index.html' ), first, 'one server per draft folder while it lives' );
		assert.deepEqual( lines, [], 'a live server is not noted' );

		process.kill( first.pid );
		await first.exited;
		assert.equal( first.alive(), false, 'the stopped child reads as not alive' );

		const second = await pool.live( 'drafts/home|index.html' );
		assert.notEqual( second.pid, first.pid, 'a new child serves the draft' );
		assert.equal( second.alive(), true );
		// As site-run.mjs::liveDraftUrl builds a stage's address from the one pass 1 recorded.
		const stageUrl = rebaseDraftUrl( `${ first.url }#/about`, new URL( second.url ).origin );
		assert.equal( stageUrl, `${ second.url }#/about`, 'the stage URL keeps its route on the live server' );
		assert.equal( await body( stageUrl ), '<!doctype html><p>draft</p>', 'the stage URL answers' );

		assert.equal( lines.length, 1, 'the death is noted once' );
		assert.match( lines[ 0 ], /drafts\/home\|index\.html/, 'the note names the server' );
		assert.ok( lines[ 0 ].includes( first.url ), 'the note names the address that stopped answering' );
		assert.match( lines[ 0 ], /noticed at \d{4}-\d\d-\d\dT/, 'the note says when it was noticed' );
		assert.match( lines[ 0 ], /\(exit (?!null\)|undefined\))[^)]+\)/, 'the note gives the exit code or signal' );
		assert.equal( await pool.live( 'drafts/home|index.html' ), second, 'the replacement is kept' );
		assert.equal( lines.length, 1, 'a live replacement is not noted again' );
	} finally {
		await pool.close();
	}
} );

test( 'two stages noticing the same dead server at once share one replacement', async () => {
	const d = folder();
	const lines = [];
	const started = [];
	const pool = draftServerPool( { start: () => started[ started.push( serveDraftApart( d ) ) - 1 ], log: ( line ) => lines.push( line ) } );
	try {
		const first = await pool.live( 'k' );
		process.kill( first.pid );
		await first.exited;
		const [ a, b ] = await Promise.all( [ pool.live( 'k' ), pool.live( 'k' ) ] );
		assert.equal( a, b );
		assert.equal( started.length, 2 );
		assert.equal( lines.length, 1 );
	} finally {
		// Every server started, the pool's or not, so a double start cannot leave a child running.
		await Promise.all( started.map( ( p ) => p.then( ( s ) => s.close() ) ) );
	}
} );

test( 'a draft that cannot be served keeps rejecting and is not restarted', async () => {
	let started = 0;
	const pool = draftServerPool( { start: () => ( started++, Promise.reject( new Error( 'no page' ) ) ), log: () => {} } );
	await assert.rejects( pool.live( 'k' ), /no page/ );
	await assert.rejects( pool.live( 'k' ), /no page/ );
	assert.equal( started, 1 );
	await pool.close();
} );

test( 'MUST FAIL: a request for a folder named outside Latin-1 is redirected and the draft server keeps serving', async () => {
	const d = folder();
	fs.mkdirSync( path.join( d, '€' ) );
	const served = await serveDraftApart( d );
	try {
		const r = await fetch( `${ served.url }%E2%82%AC`, { redirect: 'manual', signal: AbortSignal.timeout( 3000 ) } ).catch( ( e ) => e );
		assert.equal( r.status, 301, `the folder is redirected (${ r.message || r.status })` );
		assert.equal( r.headers.get( 'location' ), '/%E2%82%AC/' );
		assert.equal( served.alive(), true, 'the draft server is still running' );
		assert.equal( await body( served.url ), '<!doctype html><p>draft</p>' );
	} finally {
		await served.close();
	}
} );

test( 'a request whose handling throws is answered 500 instead of ending the process', () => {
	const said = {};
	const res = { headersSent: false, writeHead( status ) {
		said.status = status;
		return this;
	}, end() {
		said.ended = true;
	}, destroy() {
		said.destroyed = true;
	} };
	const req = { method: 'GET', headers: {}, get url() {
		throw new Error( 'bad request' );
	} };
	requestHandler( fs.realpathSync( folder() ), null )( req, res );
	assert.deepEqual( said, { status: 500, ended: true } );
	const sent = { ...res, headersSent: true };
	requestHandler( fs.realpathSync( folder() ), null )( req, sent );
	assert.equal( said.destroyed, true, 'a response already started is cut off' );
} );
