// The applier's writing half (lib/apply-write.mjs) and the files appliers share (lib/apply-run-files.mjs): the writes, the re-read and the restores are
// one turn of the site, a failure frees it, and processes that record at the same time keep each other's rows. Nothing reaches a site.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { heldForWrite } from '../lib/apply-hold.mjs';
import { writeAndCheck } from '../lib/apply-write.mjs';
import { closePending, mergeVerify, openPending, pendingProblem, recordChecks, undoneOf } from '../lib/apply-run-files.mjs';

const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const tmp = () => {
	const d = fs.mkdtempSync( path.join( os.tmpdir(), 'apply-write-' ) );
	made.push( d );
	return d;
};
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const opOf = ( ref, value = 2 ) => ( { surface: 's', postId: 7, ref, block: 'sgs/text', family: 'f', prop: 'p', record: `R-${ ref }`, writes: [ { attr: 'a', value } ] } );
const turnOf = ( d ) => path.join( d, 'turn', '.build-turn-site' );

// One run of the writing half on `d`; `o` replaces any part of it. Resolves what it did, in order, and its verdicts or error.
async function half( d, o = {} ) {
	const did = [];
	const ops = o.ops ?? [ opOf( 'x' ) ];
	const step = ( what ) => did.push( `${ what }${ fs.existsSync( turnOf( d ) ) ? '' : ' (no turn)' }${ fs.existsSync( path.join( d, 'pending.json' ) ) ? ' pending' : '' }` );
	const out = await writeAndCheck( {
		site: 'site', label: 'test', outDir: d, stamp: 'now', ops, patches: [ [ 7, [ { match: 'x', set: { a: 2 } } ] ] ],
		blocks: { 7: { blocks: { x: { block: 'sgs/text', attrs: { a: 1 } }, y: { block: 'sgs/text', attrs: { a: 1 } } } } },
		patch: ( post, list, dry ) => {
			step( `${ dry ? 'dry' : 'patch' } ${ list[ 0 ].match }=${ list[ 0 ].set.a }` );
			o.patch?.( list, dry );
		},
		reread: async () => {
			step( 'reread' );
			return o.reread?.();
		},
		judge: ( all ) => all.map( ( op ) => ( { op, ok: ! o.fail?.includes( op.ref ), unchecked: false, results: [ { ok: true, got: 2, want: 2 } ] } ) ),
		keyOf: ( op ) => `key ${ op.ref }`, hold: async () => step( 'held' ), turn: { dir: path.join( d, 'turn' ), pollMs: 5 }, ...o.with,
	} ).catch( ( e ) => e );
	return { did, out };
}

test( 'MUST FAIL: the patch, the re-read and the restore are one turn of the site, taken after the surface\'s place came', async () => {
	const d = tmp();
	const { did, out } = await half( d, { ops: [ opOf( 'x' ), opOf( 'y' ) ], fail: [ 'x' ] } );
	assert.deepEqual( did, [ 'held (no turn)', 'dry x=2', 'patch x=2 pending', 'reread pending', 'patch x=1 pending' ] );
	assert.deepEqual( out.map( ( j ) => [ j.op.ref, j.ok ] ), [ [ 'x', false ], [ 'y', true ] ] );
	assert.ok( ! fs.existsSync( turnOf( d ) ) && ! fs.existsSync( path.join( d, 'pending.json' ) ) );
	assert.deepEqual( readJson( path.join( d, 'no-effect.json' ) ), { 'key x': 'now' } );
	assert.deepEqual( readJson( path.join( d, 'verify.json' ) ).rows.map( ( r ) => [ r.record, r.target, r.measured ] ), [ [ 'R-x', 'x', 2 ], [ 'R-y', 'y', 2 ] ] );
} );

test( 'MUST FAIL: a failed re-read restores every write; a failed patch or re-read frees the turn for the next applier', async () => {
	const d = tmp();
	const lost = await half( d, { reread: () => {
		throw new Error( 'the page did not load' );
	} } );
	assert.match( lost.out.message, /the re-read failed, so every write of this run was restored: the page did not load/ );
	assert.equal( lost.did.at( -1 ), 'patch x=1 pending' );
	assert.ok( ! fs.existsSync( turnOf( d ) ) && ! fs.existsSync( path.join( d, 'pending.json' ) ) );
	assert.ok( Array.isArray( ( await half( d ) ).out ), 'the next applier writes' );
	const refused = await half( d, { patch: ( list, dry ) => {
		if ( ! dry ) {
			throw new Error( 'patch refused' );
		}
	} } );
	assert.match( refused.out.message, /patch refused/ );
	assert.ok( ! fs.existsSync( turnOf( d ) ), 'the turn is free' );
	const after = await half( d );
	assert.match( after.out.message, /pending\.json exists: a previous write was never judged/ );
	assert.deepEqual( after.did, [ 'held (no turn) pending' ], 'nothing is written over a write no run judged' );
} );

test( 'MUST FAIL: appliers in separate processes never hold the turn together', async () => {
	const d = tmp();
	const child = path.join( d, 'child.mjs' );
	fs.writeFileSync( child, `import fs from 'node:fs';
import { writeAndCheck } from ${ JSON.stringify( new URL( '../lib/apply-write.mjs', import.meta.url ).href ) };
const [ , , dir, key ] = process.argv;
const say = ( what ) => fs.appendFileSync( dir + '/order.log', what + ' ' + key + '\\n' );
const op = { surface: key, postId: 1, ref: key, record: key, writes: [] };
for ( let i = 0; i < 3; i++ ) {
	await writeAndCheck( { site: 'site', label: key, outDir: dir, stamp: 'now', ops: [ op ], patches: [ [ 1, [] ] ], blocks: {}, keyOf: () => key,
		patch: ( post, list, dry ) => dry || say( 'in' ), reread: () => new Promise( ( r ) => setTimeout( r, 30 ) ).then( () => say( 'out' ) ),
		judge: () => [ { op, ok: true, results: [ { ok: true, got: 1, want: 1 } ] } ], turn: { dir: dir + '/turn', pollMs: 5 } } );
}
` );
	const codes = await Promise.all( [ 'a', 'b' ].map( ( k ) => new Promise( ( r ) => spawn( process.execPath, [ child, d, k ], { stdio: 'ignore' } ).on( 'close', r ) ) ) );
	assert.deepEqual( codes, [ 0, 0 ] );
	const lines = fs.readFileSync( path.join( d, 'order.log' ), 'utf8' ).trim().split( '\n' );
	assert.equal( lines.length, 12 );
	for ( let i = 0; i < lines.length; i += 2 ) {
		assert.equal( lines[ i + 1 ], lines[ i ].replace( 'in', 'out' ), lines.join( ', ' ) );
	}
	assert.deepEqual( readJson( path.join( d, 'verify.json' ) ).rows.map( ( r ) => r.record ).sort(), [ 'a', 'b' ] );
} );

test( 'MUST FAIL: two processes merging verify.json and no-effect.json at once keep every entry of both', async () => {
	const d = tmp();
	const child = path.join( d, 'child.mjs' );
	fs.writeFileSync( child, `import { recordChecks } from ${ JSON.stringify( new URL( '../lib/apply-run-files.mjs', import.meta.url ).href ) };
const [ , , outDir, key ] = process.argv;
for ( let i = 0; i < 25; i++ ) {
	recordChecks( { outDir, stamp: 'now', fresh: [ { record: key + i, target: 't', state: 'rest', ok: true } ], undone: [ key + i ] } );
}
` );
	const codes = await Promise.all( [ 'a', 'b', 'c' ].map( ( k ) => new Promise( ( r ) => spawn( process.execPath, [ child, d, k ], { stdio: 'ignore' } ).on( 'close', r ) ) ) );
	assert.deepEqual( codes, [ 0, 0, 0 ] );
	assert.equal( readJson( path.join( d, 'verify.json' ) ).rows.length, 75 );
	assert.equal( Object.keys( readJson( path.join( d, 'no-effect.json' ) ) ).length, 75 );
	assert.deepEqual( fs.readdirSync( d ).sort(), [ 'child.mjs', 'no-effect.json', 'verify.json' ], 'no lock or half-written file is left' );
} );

test( 'a run that measured nothing keeps every earlier verify row; a fresh row replaces its own earlier one', () => {
	const earlier = [ { record: 'A-1', target: 'a', state: 'rest', ok: true }, { record: 'A-2', target: 'b', state: 'rest', ok: true } ];
	assert.deepEqual( mergeVerify( earlier, [] ), earlier );
	const merged = mergeVerify( earlier, [ { record: 'A-1', target: 'a', state: 'rest', ok: false } ] );
	assert.equal( merged.length, 2 );
	assert.equal( merged.find( ( r ) => 'A-1' === r.record ).ok, false );
} );

test( 'MUST FAIL: a taken-back write is remembered only under the render stamp it was judged with', () => {
	const d = tmp();
	assert.deepEqual( undoneOf( d, 'old' ), {} );
	recordChecks( { outDir: d, stamp: 'old', undone: [ 'k1' ] } );
	assert.deepEqual( undoneOf( d, 'old' ), { k1: 'old' } );
	recordChecks( { outDir: d, stamp: 'new', undone: [ 'k2' ] } );
	assert.deepEqual( readJson( path.join( d, 'no-effect.json' ) ), { k2: 'new' } );
} );

test( 'MUST FAIL: the pending file of an applier still writing stops no other from reading; a crashed one\'s stops every run, and any stops a write', () => {
	const d = tmp();
	assert.equal( pendingProblem( d ), '' );
	openPending( d, [ opOf( 'x' ) ] );
	assert.deepEqual( readJson( path.join( d, 'pending.json' ) ).ops, [ { surface: 's', postId: 7, ref: 'x', family: 'f', prop: 'p' } ] );
	assert.equal( pendingProblem( d, { alive: () => true } ), '' );
	assert.match( pendingProblem( d, { alive: () => false } ), /a previous write was never judged/ );
	assert.match( pendingProblem( d, { inTurn: true, alive: () => true } ), /a previous write was never judged/ );
	closePending( d );
	fs.writeFileSync( path.join( d, 'pending.json' ), '{"ops":[]}' );
	assert.match( pendingProblem( d, { alive: () => true } ), /never judged/, 'a file that names no process is a crashed run\'s' );
} );

test( 'MUST FAIL: apply.mjs reads with one browser, closes it before it waits, and writes through the turn', () => {
	const source = fs.readFileSync( new URL( '../apply.mjs', import.meta.url ), 'utf8' );
	const closed = source.indexOf( 'await browser.close();' );
	const turn = source.indexOf( 'await writeAndCheck( {' );
	assert.ok( closed > 0 && closed < turn );
	assert.equal( source.match( /patch\( site, [^)]*false \)/g ), null, 'no post is patched outside the writing half' );
	assert.match( source, /write \? withBuildTurn\( \{ site, label: 'apply-options' \}, options \) : options\(\)/ );
} );

test( 'MUST FAIL: an applier that writes in two steps waits for its place once, and one whose run ended first still writes nothing', async () => {
	const channel = Object.assign( new EventEmitter(), { connected: true, said: [], disconnect() {
		this.connected = false;
		this.emit( 'disconnect' );
	}, send( what ) {
		this.said.push( what );
		setImmediate( () => this.emit( 'message', 'write' ) );
	} } );
	await heldForWrite( channel );
	await heldForWrite( channel );
	assert.deepEqual( channel.said, [ 'reads done' ] );
	const gone = Object.assign( new EventEmitter(), { connected: false, send: () => {} } );
	await assert.rejects( heldForWrite( gone ), /the site run ended before/ );
	await assert.rejects( heldForWrite( gone ), /the site run ended before/ );
} );
