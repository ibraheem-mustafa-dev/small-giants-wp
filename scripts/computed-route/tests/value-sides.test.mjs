// The laid-out sides of the check before a clone (lib/value-run.mjs): a check at work never loses its side to another's tidy-up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readOwner, tryTake } from '../lib/process-lock.mjs';
import { CODE, REPO, copyClientData, fillCode, fillSides, holdSide, isCode, pruneSides, removeSide, rereadSide, ROOTS, seedReadings, movingIn, keptSide, readAfresh, sideEnv, sitesOf, takeTurn, WORKER } from '../lib/value-run.mjs';
import { MASTER_SCHEMAS } from '../lib/handoff.mjs';

const storeOf = ( ids ) => {
	const store = fs.mkdtempSync( path.join( os.tmpdir(), 'value-sides-' ) );
	ids.forEach( ( id, i ) => {
		fs.mkdirSync( path.join( store, 'sides', id ), { recursive: true } );
		const file = path.join( store, 'sides', id, 'SIDE.json' );
		fs.writeFileSync( file, '{}' );
		fs.utimesSync( file, 1000 + i, 1000 + i );
	} );
	return store;
};
const left = ( store ) => fs.readdirSync( path.join( store, 'sides' ) ).filter( ( d ) => fs.existsSync( path.join( store, 'sides', d, 'SIDE.json' ) ) ).sort();
const gonePid = () => spawnSync( process.execPath, [ '-e', '' ] ).pid;

test( 'the oldest sides go, and one a check still at work holds stays', () => {
	const store = storeOf( [ 'a', 'b', 'c', 'd' ] );
	holdSide( store, 'a' );
	holdSide( store, 'b', gonePid() );
	pruneSides( store, 2 );
	assert.deepEqual( left( store ), [ 'a', 'c', 'd' ] );
	assert.doesNotThrow( () => removeSide( path.join( store, 'sides' ), 'b' ), 'a side another check removed first is no crash' );
	fs.rmSync( store, { recursive: true, force: true } );
} );

test( 'a turn left by a check that died is taken over, and a released one is free again', () => {
	const store = storeOf( [ 'a' ] );
	const root = path.join( store, 'sides' );
	tryTake( root, 'a.turn', { label: 'gone', pid: gonePid() } );
	const release = takeTurn( root, 'a.turn' );
	assert.equal( readOwner( path.join( root, 'a.turn' ) ).pid, process.pid );
	release();
	assert.equal( fs.existsSync( path.join( root, 'a.turn' ) ), false );
	fs.rmSync( store, { recursive: true, force: true } );
} );

const targets = { copy: { kind: 'mirror', base: 'x', mirrorOf: 'shop', container: 'c' }, scratch: { scratchOf: 'copy', base: 'y' }, shop: { kind: 'live', base: 'z', envKey: 'K' } };
const clonedTo = ( ...sites ) => {
	const src = fs.mkdtempSync( path.join( os.tmpdir(), 'value-sites-' ) );
	sites.forEach( ( site, i ) => {
		const run = path.join( src, 'build', 'qa', 'site-run', `2026-01-0${ i + 1 }` );
		fs.mkdirSync( run, { recursive: true } );
		fs.writeFileSync( path.join( run, 'run.json' ), JSON.stringify( { site } ) );
	} );
	return src;
};

test( 'the frozen records name the sites whose pictures a Fill finds, and nothing else of them', () => {
	const kept = sitesOf( { from: '.', src: clonedTo( 'shop', 'scratch' ), targets } );
	assert.equal( kept.site, 'scratch' );
	assert.equal( kept.sites.scratch.scratchOf, 'copy' );
	assert.ok( Object.values( kept.sites ).every( ( e ) => Object.keys( e ).every( ( k ) => [ 'mirrorOf', 'scratchOf' ].includes( k ) ) ), JSON.stringify( kept ) );
	assert.throws( () => sitesOf( { from: '.', src: clonedTo( 'unknown' ), targets } ), /no picture/ );
} );

test( 'a statement outside every declaration changes the code a Fill runs, and a comment does not', () => {
	const route = fs.mkdtempSync( path.join( os.tmpdir(), 'value-code-' ) );
	for ( const [ f, text ] of Object.entries( {
		'fill.mjs': "import { WIDTHS } from './lib/widths.mjs';\nexport function fillSurface() {\n\treturn WIDTHS;\n}\n",
		'skeleton.mjs': 'export function proposeSurface() {}\n', 'site-run.mjs': 'export function surfaceReach() {}\n',
		'lib/draft.mjs': 'export function serveDraft() {}\nexport function assertDraftPage() {}\n', 'lib/widths.mjs': 'export const WIDTHS = [ 1, 2, 3 ];\n',
	} ) ) {
		fs.mkdirSync( path.dirname( path.join( route, f ) ), { recursive: true } );
		fs.writeFileSync( path.join( route, f ), text );
	}
	const code = () => fillCode( { files: {}, route, readRoots: { read: ROOTS.slice( -1 ) } } ).hash;
	const before = code();
	fs.appendFileSync( path.join( route, 'lib', 'widths.mjs' ), '// a note\n' );
	assert.equal( code(), before );
	fs.appendFileSync( path.join( route, 'lib', 'widths.mjs' ), 'WIDTHS.splice( 2, 1 );\n' );
	assert.notEqual( code(), before );
} );

test( 'MUST FAIL: a script the Fill loads by its name is part of the code, with the scripts it names in turn', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'value-named-' ) );
	const route = path.join( repo, 'scripts', 'computed-route' );
	for ( const [ f, text ] of Object.entries( {
		'fill.mjs': "import { createRequire } from 'node:module';\nexport function fillSurface() {\n\treturn createRequire( import.meta.url )( '../lib/one.js' );\n}\n// '../lib/said.js' is only a note\n",
		'skeleton.mjs': 'export function proposeSurface() {}\n', 'site-run.mjs': 'export function surfaceReach() {}\n',
		'lib/draft.mjs': 'export function serveDraft() {}\nexport function assertDraftPage() {}\n',
		'../lib/one.js': "module.exports = require( './two.js' );\n", '../lib/two.js': '', '../lib/said.js': '',
	} ) ) {
		fs.mkdirSync( path.dirname( path.join( route, f ) ), { recursive: true } );
		fs.writeFileSync( path.join( route, f ), text );
	}
	const files = { 'scripts/lib/one.js': '1', 'scripts/lib/two.js': '2', 'scripts/lib/said.js': '3' };
	const code = ( more = {} ) => fillCode( { files: { ...files, ...more }, route, readRoots: { read: ROOTS.slice( -1 ) } } );
	assert.deepEqual( code().loaded, [ 'scripts/lib/one.js', 'scripts/lib/two.js' ] );
	assert.notEqual( code( { 'scripts/lib/two.js': '9' } ).hash, code().hash );
	assert.equal( code( { 'scripts/lib/said.js': '9' } ).hash, code().hash );
} );

test( 'MUST FAIL: a side takes the readings another took with the same reading code, and never those of another code', () => {
	const store = fs.mkdtempSync( path.join( os.tmpdir(), 'value-seed-' ) );
	const [ client, surface ] = [ 'a', 'home' ];
	const one = { reads: 'r1', kinds: { 'motion sample': 'm', 'draft read': 'd1' } };
	assert.equal( seedReadings( { store, code: one, client, surface } ), false );
	const dir = ( id ) => path.join( store, 'steady-reads', id, client, surface );
	fs.mkdirSync( dir( 'r1' ), { recursive: true } );
	[ 'motion-sample.k.json', 'draft-read.k.json' ].forEach( ( f ) => fs.writeFileSync( path.join( dir( 'r1' ), f ), f ) );
	assert.equal( seedReadings( { store, code: { reads: 'r2', kinds: { 'motion sample': 'm', 'draft read': 'd2' } }, client, surface } ), true );
	assert.deepEqual( fs.readdirSync( dir( 'r2' ) ), [ 'motion-sample.k.json' ] );
	assert.equal( seedReadings( { store, code: { reads: 'r3', kinds: { 'motion sample': 'n', 'draft read': 'd3' } }, client, surface } ), false );
	fs.rmSync( store, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a side whose drafts of one client were read again reads the next client\'s too', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'value-reread-' ) );
	const read = [];
	const run = async ( [ , , client ] ) => ( read.push( client ), { code: 0, out: `x\n${ JSON.stringify( { kept: [ `${ client }/one` ] } ) }\n` } );
	const go = ( clients ) => rereadSide( { store: dir, side: { dir, id: 's', db: 'x.db', code: { reads: 'r' } }, clients, run } );
	await go( [ 'a' ] );
	assert.deepEqual( await go( [ 'a', 'b' ] ), [ 'a/one', 'b/one' ] );
	assert.deepEqual( read, [ 'a', 'b' ] );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: what an endless animation was moving is taken from the newest draft reading of the surface, by element, part and property', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'value-moving-' ) );
	const save = ( name, widths, at ) => ( fs.writeFileSync( path.join( dir, name ), JSON.stringify( { result: { widths } } ) ), fs.utimesSync( path.join( dir, name ), at, at ) );
	save( 'draft-read.new.json', { 375: { 9: { moving: [ 'transform' ] }, '9:.set > .x': { moving: [ 'opacity' ] }, 8: {} }, 1440: { 9: { moving: [ 'transform' ] } } }, 2e9 );
	save( 'draft-read.old.json', { 375: { 1: { moving: [ 'filter' ] } } }, 1e9 );
	save( 'motion-sample.k.json', { 375: { 2: { moving: [ 'filter' ] } } }, 2.1e9 );
	assert.deepEqual( movingIn( dir ), [ [ '9', '', 'transform' ], [ '9', '.set > .x', 'opacity' ] ] );
	assert.deepEqual( [ movingIn( path.join( dir, 'none' ) ), movingIn( null ) ], [ [], [] ] );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

// A store holding one client `a` with the surfaces named, and a side to Fill them with; `values` finds the results it saved.
const smallStore = ( surfaces ) => {
	const store = fs.mkdtempSync( path.join( os.tmpdir(), 'value-fills-' ) );
	const build = path.join( store, 'records', 'a', 'build' );
	fs.mkdirSync( path.join( build, 'skeleton' ), { recursive: true } );
	fs.writeFileSync( path.join( store, 'records', 'a', 'FROZEN.json' ), JSON.stringify( { hash: 'h', commit: 'c' } ) );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( Object.fromEntries( surfaces.map( ( s ) => [ s, {} ] ) ) ) );
	surfaces.forEach( ( s ) => fs.writeFileSync( path.join( build, 'skeleton', `${ s }.inventory.json` ), '{}' ) );
	const side = { dir: path.join( store, 'side' ), db: path.join( store, 'none.db' ), variant: '', code: { hash: 'code', reads: 'r', kinds: {} } };
	fs.mkdirSync( side.dir );
	return { store, side, go: ( run, more = {} ) => fillSides( { store, sides: [ { name: 'one', side } ], items: { a: surfaces }, jobs: 1, run, ...more } ) };
};

test( 'MUST FAIL: a surface whose Fill was stopped half way is Filled again by the next run, never reported from what the stopped one left', async () => {
	const { store, go } = smallStore( [ 'home' ] );
	let file;
	const filled = async ( [ , , , , out ] ) => ( file = out, fs.writeFileSync( `${ out }.tmp`, '{"ok":true}' ), { code: 0, out: '' } );
	assert.deepEqual( ( await go( filled ) ).results.one, { 'a/home': { ok: true } } );
	assert.equal( ( await go( filled ) ).stats.filled, 0 );
	fs.writeFileSync( file, JSON.stringify( { ok: false, error: 'ended with code 143 and no words' } ) );
	assert.deepEqual( ( await go( filled ) ).results.one, { 'a/home': { ok: true } } );
	fs.rmSync( file );
	fs.writeFileSync( `${ file }.tmp`, '{"ok":true}' );
	assert.deepEqual( ( await go( async () => ( { code: 1, out: 'closed' } ) ) ).results.one, { 'a/home': { ok: false, error: 'closed' } } );
	fs.rmSync( store, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a clone Filled again takes the readings its own last Fill used, never an older run\'s nor one this check took, and leaves the clone\'s own alone', async () => {
	const { store, side, go } = smallStore( [ 'home', 'about' ] );
	const from = path.join( store, 'clone-reads' );
	const save = ( surface, name, at ) => ( fs.mkdirSync( path.join( from, 'a', surface ), { recursive: true } ), fs.writeFileSync( path.join( from, 'a', surface, name ), name ), fs.utimesSync( path.join( from, 'a', surface, name ), new Date( at ), new Date( at ) ) );
	save( 'home', 'draft-read.old.json', '2026-01-02T09:00:00Z' );
	save( 'home', 'draft-read.used.json', '2026-01-02T10:05:00Z' );
	save( 'about', 'draft-read.old.json', '2026-01-02T09:00:00Z' );
	const made = path.join( store, 'steady-reads', 'r', 'a', 'home' );
	fs.mkdirSync( made, { recursive: true } );
	fs.writeFileSync( path.join( made, 'motion-sample.mine.json' ), 'mine' );
	const kept = keptSide( { store, side, from, runOf: () => '2026-01-02T10-00-00' } );
	const seen = {};
	const run = async ( [ , , , surface, out ], { env } ) => {
		seen[ surface ] = fs.readdirSync( path.join( env.SGS_DRAFT_READS_DIR, 'a', surface ) );
		fs.writeFileSync( path.join( env.SGS_DRAFT_READS_DIR, 'a', surface, 'new.json' ), 'x' );
		fs.writeFileSync( `${ out }.tmp`, JSON.stringify( { ok: true, reads: 'home' === surface ? [ 'draft read: reused the read saved x' ] : [ 'draft read: read fresh (no saved read) and saved' ] } ) );
		return { code: 0, out: '' };
	};
	const { results } = await go( run, { sides: [ { name: 'one', side: kept } ] } );
	assert.deepEqual( seen, { home: [ 'draft-read.used.json' ], about: [] } );
	assert.deepEqual( [ readAfresh( results.one[ 'a/home' ] ), readAfresh( results.one[ 'a/about' ] ) ], [ [], [ 'draft read' ] ] );
	assert.deepEqual( fs.readdirSync( path.join( from, 'a', 'home' ) ).sort(), [ 'draft-read.old.json', 'draft-read.used.json' ] );
	assert.equal( ( await go( run ) ).stats.filled, 2, 'a side that reads for itself never takes these results' );
	assert.deepEqual( [ kept, side ].map( ( x ) => sideEnv( { store, side: x, env: {} } ).SGS_VALUE_SAME_READS ), [ '1', undefined ] );
	fs.rmSync( store, { recursive: true, force: true } );
} );

test( 'a freeze takes every data file of the client folder, so the skeleton chooses the blocks the clone chose', () => {
	const [ src, dest ] = [ 'value-from-', 'value-to-' ].map( ( n ) => fs.mkdtempSync( path.join( os.tmpdir(), n ) ) );
	[ 'theme-snapshot.json', 'site-info-placeholder-map.json', 'notes.md' ].forEach( ( f ) => fs.writeFileSync( path.join( src, f ), '{}' ) );
	fs.mkdirSync( path.join( src, 'old.json' ) );
	copyClientData( src, dest );
	assert.deepEqual( fs.readdirSync( dest ).sort(), [ 'site-info-placeholder-map.json', 'theme-snapshot.json' ] );
	[ src, dest ].forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) );
} );

test( 'a surface is proposed on the site its clone was built on, whose menu and post ids are its own', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'value-propose-' ) );
	const put = ( f, text ) => ( fs.mkdirSync( path.dirname( path.join( dir, f ) ), { recursive: true } ), fs.writeFileSync( path.join( dir, f ), text ) );
	Object.entries( {
		'fill.mjs': 'export function fillSurface() {}\n', 'site-run.mjs': 'export function surfaceReach() {}\n', 'lib/draft.mjs': 'export function serveDraft() {}\nexport function assertDraftPage() {}\n',
		'skeleton.mjs': 'export function proposeSurface( { site } ) {\n\tconsole.log( `proposed on ${ site }` );\n\tprocess.exit( 0 );\n}\n',
	} ).forEach( ( [ f, text ] ) => put( `scripts/computed-route/${ f }`, text ) );
	put( 'sites/shop/build/surfaces.json', '{"page":{"site":"mirror"}}' );
	put( 'sites/shop/build/intake/intake.json', '{}' );
	put( 'sites/shop/SITES.json', '{"site":"scratch"}' );
	const r = spawnSync( process.execPath, [ WORKER, 'fill', dir, 'shop', 'page', path.join( dir, 'out' ) ], { encoding: 'utf8', env: { ...process.env, SGS_VALUE_STEADY: '' } } );
	assert.match( r.stdout, /proposed on scratch/, r.stderr );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a side holds the handoff schemas its own intake checks a draft\'s records against, so a draft read again keeps its menus, drawers and pop-ups', () => {
	const at = path.relative( REPO, MASTER_SCHEMAS ).replace( /\\/g, '/' );
	assert.ok( CODE.some( ( c ) => `${ at }/`.startsWith( `${ c }/` ) ), `${ at } is in no folder a side is laid out from` );
	assert.ok( isCode( `${ at }/animations.schema.json` ) );
} );
