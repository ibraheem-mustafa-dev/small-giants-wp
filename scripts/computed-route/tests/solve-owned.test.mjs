// Solve never writes over a setting the skeleton decided from the draft (a block's `decided`, carried to Solve in the
// surface's origin map): the edge strip a footer draws as its top border is no border on the draft's footer element, so a
// styling answer would otherwise take the border away again.
// Run: node --test tests/solve-owned.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRound } from '../solve.mjs';
import { decidedByRef } from '../lib/solve-loop-body.mjs';
import { originMap } from '../lib/fill-skeleton.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const BORDER = { top: '5px', right: '0px', bottom: '0px', left: '0px' };
const cal = () => ( { elements: { '': {} }, settings: { borderWidth: { slot: '', property: 'border-width', sides: [ 'flat', 'device' ] }, fontSize: { slot: '', property: 'font-size' } } } );
const tree = () => [ { name: 'sgs/site-footer', attributes: { className: 'cr-ref-f-0', borderWidth: structuredClone( BORDER ) } } ];
const rows = [ { kind: 'style', key: 'border-top-width', draft: '0px', live: '5px', ref: 'cr-ref-f-0', path: '' } ];
const runAt = ( width ) => ( { state: 'opening', width, pairs: { foot: { draft: { styles: { 'border-top-width': '0px' } }, diffs: rows.map( ( r ) => ( { ...r } ) ) } } } );
const report = () => ( { runs: [ runAt( 375 ), runAt( 768 ), runAt( 1440 ) ] } );
const opts = { db, snapshot, log: [], stateMap: { opening: null }, calFor: cal, round: 1 };

test( 'MUST FAIL: a decided border is not written over; with nothing decided the same row is written', () => {
	const kept = tree();
	const r = writeRound( report(), kept, { ...opts, owned: { 'cr-ref-f-0': { borderWidth: structuredClone( BORDER ) } } } );
	assert.deepEqual( r.writes, [], 'no write' );
	assert.deepEqual( kept[ 0 ].attributes.borderWidth, BORDER, 'the decided border stays' );
	assert.deepEqual( Object.values( r.gaps ).map( ( g ) => g.code ), [ 'owned' ], 'reported as a decided setting' );
	const free = tree();
	const w = writeRound( report(), free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'borderWidth' ], 'negative control: undecided, Solve writes it' );
	assert.equal( free[ 0 ].attributes.borderWidth.desktop.top, '0px' );
	const other = tree();
	writeRound( report(), other, { ...opts, owned: { 'cr-ref-f-9': { borderWidth: structuredClone( BORDER ) } } } );
	assert.equal( other[ 0 ].attributes.borderWidth.desktop.top, '0px', 'another block\'s decided setting does not hold this one' );
} );

test( 'MUST FAIL: the origin map carries each node\'s decided settings, and Solve reads them by ref', () => {
	const nodes = [ { index: 0, node: { draftRef: { tpl: 'Root/1#0' }, decided: { borderWidth: BORDER } } }, { index: 1, node: { draftRef: { tpl: 'Root/2#0' } } } ];
	const map = originMap( nodes, { 0: 'cr-ref-f-0', 1: 'cr-ref-f-1' } );
	assert.deepEqual( map[ 'cr-ref-f-0' ].decided, { borderWidth: BORDER } );
	assert.equal( Object.hasOwn( map[ 'cr-ref-f-1' ], 'decided' ), false, 'a node that decided nothing carries none' );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-owned-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'build', 'footer.origin.json' ), JSON.stringify( map ) );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'footer' } ), { 'cr-ref-f-0': { borderWidth: BORDER } } );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'header' } ), {}, 'no origin map, nothing decided' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );
