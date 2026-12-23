// lib/sweep-verdict.mjs, lib/sweep-files.mjs and what tools/sweep-matrix.mjs --check gives: a difference outside the client's accepted list fails the
// check, and a run that stopped partway is marked so.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { acceptedSeen, splitAccepted, motionRows, openDifferences, verdict } from '../lib/sweep-verdict.mjs';
import { beginSweep, setAsideLedgers, NOT_COMPLETE } from '../lib/sweep-files.mjs';
import { ledgerIndex } from '../lib/apply-ledger.mjs';

const tmp = () => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sweep-verdict-' ) );
const hover = { surface: 'header', state: 'hover', ref: 'cr-ref-header-3', slot: 'root', key: 'color', draft: 'no change', live: 'rgb(111, 97, 82)' };
const noticed = ( more = {} ) => ( { surface: 'header', state: 'rest', label: 'WhatsApp', what: 'differs', type: 'control', prop: 'hover color', draft: 'no change', live: 'rgb(111, 97, 82)', widths: [ 1440 ], ...more } );
const entry = ( more = {} ) => ( { id: 'whatsapp-hover', scope: 'header', node: 'seen', seen: 'WhatsApp', state: '*', property: 'hover color', expected: { value: 'rgb(111, 97, 82)' }, reason: 'ruled', decided: '2026-12-23', ...more } );

test( 'MUST FAIL: a noticed difference, a hover difference or a movement difference outside the accepted list fails the check', () => {
	for ( const reading of [ { noticed: [ noticed() ] }, { hover: [ hover ] }, { motion: [ { surface: 'header', label: 'entrance "x"', draft: '0-300ms', live: 'static', widths: [ 375 ] } ] } ] ) {
		const v = verdict( splitAccepted( reading, [] ), 0 );
		assert.equal( v.passed, false, JSON.stringify( reading ) );
		assert.match( v.line, /CHECK FAILED: 1 difference not on the accepted list/ );
	}
} );

test( 'negative control: an accepted row, a technical one and one outside the surface read pass; a missing cell alone fails', () => {
	const reading = { noticed: [ noticed(), noticed( { label: 'ring', technical: 'focus-ring' } ), noticed( { label: 'body words', outside: true } ) ] };
	const judged = splitAccepted( reading, [ entry() ] );
	assert.equal( verdict( judged, 0 ).passed, true );
	assert.equal( judged.accepted.length, 1, 'only the row a ruling names is listed as accepted' );
	assert.match( judged.accepted[ 0 ].ruling, /whatsapp-hover/ );
	assert.equal( verdict( judged, 1 ).passed, false );
} );

test( 'an accepted entry holds only what it names: its surface, value and widths', () => {
	assert.ok( acceptedSeen( [ entry() ], noticed() ) );
	assert.ok( ! acceptedSeen( [ entry() ], noticed( { surface: 'footer' } ) ) );
	assert.ok( ! acceptedSeen( [ entry() ], noticed( { live: 'rgb(0, 0, 0)' } ) ) );
	assert.ok( ! acceptedSeen( [ entry( { widths: [ 375 ] } ) ], noticed() ) );
	assert.ok( acceptedSeen( [ entry( { expected: { rule: 'RULE-X' } } ) ], noticed( { live: 'anything' } ) ) );
} );

test( 'a difference seen on two surfaces counts once, and movement rows carry every width', () => {
	assert.equal( openDifferences( { noticed: [ noticed(), noticed( { surface: 'drawer' } ) ] } ).length, 1 );
	const rows = motionRows( 'header', { motion: { 375: { rows: [ { key: 'entrance "a"', draft: '0-300ms', live: 'static' } ] }, 1440: { rows: [ { key: 'entrance "a"', draft: '0-300ms', live: 'static' } ] } } } );
	assert.deepEqual( rows.map( ( r ) => r.widths ), [ [ 375, 1440 ] ] );
} );

test( 'an accepted entry about what the sweep saw rules no write of Apply\'s', () => {
	assert.equal( ledgerIndex( [ entry(), { id: 'a', node: 'cr-ref-header-1', scope: 'header', property: 'color', state: '*' } ] ).length, 1 );
} );

test( 'MUST FAIL: a run that has started is marked not complete, and the finished result before it is kept', () => {
	const out = tmp();
	fs.writeFileSync( path.join( out, 'MATRIX.md' ), '# Matrix\nfinished' );
	fs.writeFileSync( path.join( out, 'matrix.json' ), '{ "complete": true }' );
	beginSweep( out, 'acme header' );
	assert.ok( fs.readFileSync( path.join( out, 'MATRIX.md' ), 'utf8' ).includes( NOT_COMPLETE ) );
	assert.equal( JSON.parse( fs.readFileSync( path.join( out, 'matrix.json' ), 'utf8' ) ).complete, false );
	assert.equal( fs.readFileSync( path.join( out, 'MATRIX.previous.md' ), 'utf8' ), '# Matrix\nfinished' );
	// A second run that stops partway keeps the finished result, and a later finished one writes over neither.
	beginSweep( out, 'acme header' );
	assert.equal( fs.readFileSync( path.join( out, 'MATRIX.previous.md' ), 'utf8' ), '# Matrix\nfinished' );
	fs.writeFileSync( path.join( out, 'MATRIX.md' ), '# Matrix\nsecond' );
	beginSweep( out, 'acme header' );
	assert.equal( fs.readdirSync( out ).filter( ( f ) => /^MATRIX\.previous/.test( f ) ).length, 2 );
	fs.rmSync( out, { recursive: true, force: true } );
} );

test( 'an earlier run\'s ledgers are set aside, not read as this run\'s', () => {
	const out = tmp();
	fs.mkdirSync( path.join( out, 'ledger', 'header' ), { recursive: true } );
	fs.writeFileSync( path.join( out, 'ledger', 'header', 'ledger.json' ), '{}' );
	setAsideLedgers( [ path.join( out, 'ledger' ) ], [ 'header', 'drawer' ] );
	assert.deepEqual( fs.readdirSync( path.join( out, 'ledger', 'header' ) ), [ 'ledger.previous.json' ] );
	fs.rmSync( out, { recursive: true, force: true } );
} );

// The tool over records and ledgers written by hand (--no-run: no site is read).
const TOOL = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'tools', 'sweep-matrix.mjs' );
function fixture( { acts, divergences = [] } ) {
	const dir = tmp();
	const w = ( rel, data ) => {
		fs.mkdirSync( path.dirname( path.join( dir, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( dir, rel ), JSON.stringify( data ) );
	};
	const widths = [ 375, 768, 1024, 1440, 1920 ];
	const pw = { targets: 2, draftShown: 2, liveShown: 2, hover: { items: 0 }, focus: { items: 0 }, active: { items: 0 }, missed: [], expander: null, signature: { draft: [], live: [] } };
	w( 'build/surfaces.json', { 'site-header': { tree: 'trees/sgs_header/site-header', draftIndex: 'Home.dc.html', states: {} } } );
	w( 'build/skeleton/site-header.inventory.json', { elements: [] } );
	w( 'build/intake/intake.json', { breakpoints: [], inventory: { surfaces: { records: [] }, animations: { records: [] } }, census: [] } );
	w( 'build/qa/divergences.json', divergences );
	w( 'out/ledger/site-header/ledger.json', { visible: { rest: Object.fromEntries( widths.map( ( x ) => [ x, { rows: [], things: { draft: 2, live: 2 }, loose: { draft: 0, live: 0 }, compared: 2 } ] ) ) }, reads: [ { state: 'rest', widths, closed: [], perWidth: Object.fromEntries( widths.map( ( x ) => [ x, pw ] ) ) } ], rows: [], options: { hover: true, focusActive: true }, paired: [], unpaired: [], motion: {}, propsList: [ 'color' ], propsRead: 1, run: { coverage: { byProperty: {}, covered: 0, pairs: 0, elements: 0 } } } );
	acts && w( 'out/act/act.json', acts );
	const out = path.join( dir, 'out' );
	const r = spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', path.join( dir, 'build' ), '--out', out, '--no-run', '--group', 'header', '--check' ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	const md = fs.readFileSync( path.join( out, 'MATRIX.md' ), 'utf8' );
	fs.rmSync( dir, { recursive: true, force: true } );
	return { ...r, md };
}
const bar = { surface: 'header', state: 'stays', label: 'drawer foot "Become a customer" after scrolling', prop: 'stays', draft: 'stays at the foot (top 545)', live: 'scrolled off the screen', widths: [ 375 ] };

test( 'MUST FAIL: the header sweep\'s --check fails on a drawer bar that scrolls away with every cell read', () => {
	const r = fixture( { acts: { complete: true, rows: [ bar ], unread: [] } } );
	assert.equal( r.status, 1, r.stdout + r.stderr );
	assert.match( r.md, /CHECK FAILED: 1 difference not on the accepted list, 0 cells not read/ );
	assert.match( r.md, /drawer foot "Become a customer"/ );
	assert.doesNotMatch( r.md, new RegExp( NOT_COMPLETE ) );
} );

test( 'negative control: the same row on the accepted list passes, and no press-and-scroll read at all does not', () => {
	const accepted = entry( { id: 'bar', seen: bar.label, property: 'stays', expected: { rule: 'RULE-BAR' } } );
	const ok = fixture( { acts: { complete: true, rows: [ bar ], unread: [] }, divergences: [ accepted ] } );
	assert.equal( ok.status, 0, ok.stdout + ok.stderr );
	const none = fixture( {} );
	assert.equal( none.status, 1 );
	assert.match( none.md, /press, scroll, paint and lines/ );
} );
