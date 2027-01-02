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
// A run reads the rulings for every site too; these tests are about the client's own file.
const own = ( entries ) => entries.filter( ( e ) => 'every page' !== e.scope );

test( 'MUST FAIL: an earlier run\'s own entries are not read until this run writes them again, under the number they had', () => {
	const file = fileWith( [ entry( 'D-1' ), entry( 'D-2', { decided: '2026-12-01 Bean', reason: 'chosen' } ), entry( 'D-3', { scope: 'shop' } ) ] );
	const run = fillLedger( file, 'help' );
	assert.deepEqual( ids( own( run.entries() ) ), [ 'D-2', 'D-3' ], 'the person\'s and the other surface\'s are read' );
	run.add( [ entry( 'D-4', { decided: '2026-12-23 FR-48-8' } ) ] );
	assert.deepEqual( ids( own( run.entries() ) ), [ 'D-1', 'D-2', 'D-3' ] );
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

test( 'MUST FAIL: an entry Fill marks as its own is worked out again and needs no known date line', () => {
	assert.deepEqual( fillLedger( fileWith( [ entry( 'D-2', { decided: '2026-12-01 other', by: 'fill', node: 'n2' } ) ] ), 'help' ).entries().filter( ( e ) => 'every page' !== e.scope ), [] );
} );

test( 'MUST FAIL: an entry Fill wrote under a rule the ledger does not hold is left out on reading; a person\'s entry under one fails the run', () => {
	const raised = { decided: '2026-12-01 Bean', expected: { rule: 'touch-target' } };
	const onDisk = ( entries ) => {
		const file = fileWith( [] );
		fs.writeFileSync( file, JSON.stringify( entries ) );
		return file;
	};
	assert.deepEqual( ids( load( onDisk( [ entry( 'D-1' ), entry( 'D-2', { ...raised, by: 'fill' } ) ] ) ) ), [ 'D-1' ] );
	assert.throws( () => load( onDisk( [ entry( 'D-2', raised ) ] ) ), /unknown rule "touch-target"/ );
} );

test( 'MUST FAIL: entries that differ only in value, widths, path or state are all kept', () => {
	const file = fileWith( [] );
	const rows = [ entry( 'D-1' ), entry( 'D-2', { expected: { value: '6px' }, widths: [ 375 ] } ), entry( 'D-3', { widths: [ 768 ] } ), entry( 'D-4', { path: '.a' } ), entry( 'D-5', { state: 'open' } ) ];
	assert.equal( addEntries( file, rows ).length, 5 );
	assert.equal( addEntries( file, rows ).length, 0, 'a repeat adds nothing' );
} );

test( 'MUST FAIL: a later pass\'s value for one fact takes those widths from an earlier pass\'s entry, on a repeat run too', () => {
	const file = fileWith( [ entry( 'D-9', { decided: '2026-12-01 Bean', reason: 'chosen', widths: [ 1440 ], expected: { value: '9px' } } ) ] );
	const first = () => entry( 'D-10', { path: '.row', widths: [ 1024, 1440 ], expected: { value: '36px' } } );
	const later = () => entry( 'D-11', { path: '.row', widths: [ 1440 ], expected: { value: '46px' }, reason: 'margin and padding' } );
	const saved = () => load( file ).filter( ( e ) => '.row' === e.path ).map( ( e ) => [ e.id, e.expected.value, e.widths ] );
	for ( const turn of [ 1, 2 ] ) {
		const run = fillLedger( file, 'help' );
		run.add( [ first() ] );
		run.add( [ later() ] );
		run.finish();
		assert.deepEqual( saved(), [ [ 'D-10', '36px', [ 1024 ] ], [ 'D-11', '46px', [ 1440 ] ] ], `run ${ turn }` );
	}
	assert.equal( load( file ).find( ( e ) => 'D-9' === e.id ).expected.value, '9px', 'a person\'s entry is never narrowed' );
} );
