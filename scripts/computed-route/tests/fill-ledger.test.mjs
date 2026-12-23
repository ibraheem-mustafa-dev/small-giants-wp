// lib/ledger.mjs::fillLedger: what an earlier Fill of a surface wrote into the divergence ledger never decides a later Fill of it
// (Spec 48 FR-48-8). An entry Fill reaches again keeps its number, one it no longer reaches is dropped, and a person's stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addEntries, fillLedger, load, save } from '../lib/ledger.mjs';

const entry = ( id, over = {} ) => ( { id, scope: 'help', node: 'n1', state: '*', property: 'padding-bottom', expected: { value: '0px' }, reason: 'the band draws it', decided: '2026-12-01 FR-48-8', ...over } );
const fileWith = ( entries ) => {
	const file = path.join( fs.mkdtempSync( path.join( os.tmpdir(), 'fill-ledger-' ) ), 'divergences.json' );
	save( file, entries );
	return file;
};
const ids = ( entries ) => entries.map( ( e ) => e.id );

test( 'MUST FAIL: an earlier run\'s own entries are not read until this run writes them again, under the number they had', () => {
	const file = fileWith( [ entry( 'D-1' ), entry( 'D-2', { decided: '2026-12-01 Bean', reason: 'chosen' } ), entry( 'D-3', { scope: 'shop' } ) ] );
	const run = fillLedger( file, 'help' );
	assert.deepEqual( ids( run.entries() ), [ 'D-2', 'D-3' ], 'the person\'s and the other surface\'s are read' );
	run.add( [ entry( 'D-4', { decided: '2026-12-23 FR-48-8' } ) ] );
	assert.deepEqual( ids( run.entries() ), [ 'D-1', 'D-2', 'D-3' ] );
	assert.equal( run.finish(), 0 );
	assert.deepEqual( ids( load( file ) ), [ 'D-1', 'D-2', 'D-3' ] );
} );

test( 'MUST FAIL: an entry this run does not reach is dropped, and one whose value changed is replaced', () => {
	const file = fileWith( [ entry( 'D-1' ), entry( 'D-2', { property: 'padding-top' } ) ] );
	const run = fillLedger( file, 'help' );
	run.add( [ entry( 'D-1', { expected: { value: '4px' } } ) ] );
	assert.equal( run.finish(), 2 );
	assert.deepEqual( load( file ).map( ( e ) => [ e.property, e.expected.value, e.by ] ), [ [ 'padding-bottom', '4px', 'fill' ] ] );
	assert.equal( new Set( ids( load( file ) ) ).size, 1 );
} );

test( 'MUST FAIL: a target size Fill raised is worked out again too, and an entry Fill marks as its own needs no known date line', () => {
	const file = fileWith( [ entry( 'D-1', { decided: '2026-12-01 Bean ruling (24px target size)', expected: { rule: 'touch-target' } } ), entry( 'D-2', { decided: '2026-12-01 other', by: 'fill', node: 'n2' } ) ] );
	assert.deepEqual( fillLedger( file, 'help' ).entries(), [] );
} );

test( 'MUST FAIL: entries that differ only in value, widths, path or state are all kept', () => {
	const file = fileWith( [] );
	const rows = [ entry( 'D-1' ), entry( 'D-2', { expected: { value: '6px' }, widths: [ 375 ] } ), entry( 'D-3', { widths: [ 768 ] } ), entry( 'D-4', { path: '.a' } ), entry( 'D-5', { state: 'open' } ) ];
	assert.equal( addEntries( file, rows ).length, 5 );
	assert.equal( addEntries( file, rows ).length, 0, 'a repeat adds nothing' );
} );
