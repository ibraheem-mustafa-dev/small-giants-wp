// Spec 48 FR-48-7, lib/read-logic.mjs: a loop's value is recorded by position, so each drawn copy reads its own
// (tests/fixtures/read-positions/export/: cards whose colours repeat, a loop inside a loop, an item a condition leaves
// undrawn, a list longer than the value cap, and a component drawn three times). The real in-page reader feeds the
// consumers. Each MUST FAIL test fails on a reader that keeps only the distinct values.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { recheckManifest } from '../lib/intake-sandbox.mjs';
import { recordExport } from '../lib/intake-record.mjs';
import { draftSources } from '../lib/intake-census-template.mjs';
import { buildFactRecord, factsProblems } from '../lib/fact-record.mjs';
import { summaryAt } from '../lib/read-logic.mjs';
import { holeValue } from '../lib/fill-state-defect.mjs';

const EXPORT = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'read-positions', 'export' );
const ENTRY = 'Home.dc.html';
let record;

test.before( async () => {
	const { manifestHash } = recheckManifest( EXPORT );
	const harPath = path.join( os.tmpdir(), 'sgs-read-positions-replay', `${ manifestHash }.har` );
	fs.existsSync( harPath ) || await recordExport( { folder: EXPORT, index: ENTRY, harPath } );
	const sources = await draftSources( { folder: EXPORT, entry: ENTRY, harPath } );
	record = ( await buildFactRecord( { folder: EXPORT, client: 'fixture', entry: ENTRY, harPath, sources } ) ).record;
} );

// The 1440px answer of the hole that reads `expr`.
const answerOf = ( expr ) => {
	for ( const e of Object.values( record.elements ) ) {
		const hole = e.template.holes.find( ( h ) => h.expr === expr );
		if ( hole ) {
			return e.logic.holes[ hole.id ][ 1440 ];
		}
	}
	throw new Error( `no hole reads ${ expr }` );
};
const perCopy = ( answer, n, chain = '' ) => Array.from( { length: n }, ( _, i ) => summaryAt( answer, i, chain ).v ?? null );

test( 'MUST FAIL: cards that share a colour each read their own (A, B, A, C)', () => {
	const a = answerOf( 'card.textColor' );
	assert.deepEqual( perCopy( a, 4 ), [ '#111111', '#ffffff', '#111111', '#00aa00' ] );
	assert.deepEqual( [ 0, 1, 2, 3 ].map( ( i ) => holeValue( a, i ).value ), [ '#111111', '#ffffff', '#111111', '#00aa00' ], 'the consumer reads the same' );
} );

test( 'MUST FAIL: a loop inside a loop reads each drawn copy', () => {
	assert.deepEqual( perCopy( answerOf( 'letter' ), 5 ), [ 'A', 'B', 'A', 'B', 'B' ] );
} );

test( 'MUST FAIL: an item a condition on the loop item leaves undrawn takes no copy number', () => {
	const a = answerOf( 'row.letter' );
	assert.deepEqual( a.off, [ 1 ] );
	assert.deepEqual( perCopy( a, 3 ), [ 'A', 'C', null ] );
} );

test( 'MUST FAIL: a loop longer than the cap keeps every value', () => {
	assert.equal( summaryAt( answerOf( 'one' ), 10 ).v, 'n11' );
} );

test( 'MUST FAIL: a component drawn three times is read instance by instance', () => {
	const a = answerOf( 'label' );
	const chains = Object.keys( a.byHost || {} );
	assert.equal( chains.length, 3 );
	assert.deepEqual( chains.map( ( c ) => summaryAt( a, 0, `Home>${ c }` ).v ), [ 'first', 'second', 'third' ] );
	assert.match( summaryAt( a, 0, 'Home>Tile@99#0' ).gap, /no answer for the instance/ );
} );

test( 'a record without positions is refused; a value outside a loop needs none', () => {
	const legacy = { v: [ { t: 'string', v: 'x' }, { t: 'string', v: 'y' } ], n: 4, loop: true };
	assert.match( summaryAt( legacy, 1 ).gap, /no positions/ );
	assert.match( holeValue( legacy, 1 ).gap, /intake --facts/ );
	assert.equal( summaryAt( { v: [ { t: 'string', v: 'x' } ], n: 1, loop: false }, 3 ).v, 'x' );
} );

test( 'MUST FAIL: an element the read state draws no copy of still reads a value every item shares, and no value of several', () => {
	const undrawn = ( values ) => ( { v: values.map( ( v ) => ( { t: 'string', v } ) ), n: 3, loop: true, at: [ 0, values.length - 1, 0 ], off: [ 0, 1, 2 ] } );
	assert.equal( summaryAt( undrawn( [ '#dce3e9' ] ), 0 ).v, '#dce3e9' );
	assert.match( summaryAt( undrawn( [ 'x', 'y' ] ), 0 ).gap, /no value for copy 0/ );
} );

test( 'the record validates', () => assert.deepEqual( factsProblems( record ), [] ) );
