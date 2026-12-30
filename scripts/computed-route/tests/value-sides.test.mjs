// The laid-out sides of the check before a clone (lib/value-run.mjs): a check at work never loses its side to another's tidy-up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readOwner, tryTake } from '../lib/process-lock.mjs';
import { fillCode, holdSide, pruneSides, ROOTS, sitesOf, takeTurn } from '../lib/value-run.mjs';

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
	const code = () => fillCode( { files: {}, route, readRoots: ROOTS.slice( -1 ) } ).hash;
	const before = code();
	fs.appendFileSync( path.join( route, 'lib', 'widths.mjs' ), '// a note\n' );
	assert.equal( code(), before );
	fs.appendFileSync( path.join( route, 'lib', 'widths.mjs' ), 'WIDTHS.splice( 2, 1 );\n' );
	assert.notEqual( code(), before );
} );
