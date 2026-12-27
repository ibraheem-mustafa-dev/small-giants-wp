// lib/read-logic.mjs::{copyValue, answersAt, holeAnswers}: a list with no scope at rest (a closed panel, a page state not
// set) is answered by the state read that draws it, by position. Then every reader of those values.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyValue, answersAt, holeAnswers, drawsCopies } from '../lib/read-logic.mjs';
import { addDefectLooks } from '../lib/fill-state-defect.mjs';

const loop = ( values, off ) => {
	const v = [ ...new Set( values ) ];
	return { v: v.map( ( x ) => ( { t: 'string', v: x } ) ), n: values.length, loop: true, at: values.map( ( x ) => v.indexOf( x ) ), ...( off ? { off } : {} ) };
};
const EMPTY = { v: [], n: 0, loop: true, at: [] };
const logicOf = ( rest, states ) => ( { holes: { h: { 1440: rest } }, holesByState: Object.fromEntries( Object.entries( states ).map( ( [ job, a ] ) => [ job, { h: { 1440: a } } ] ) ) } );
const read = ( logic, copy, surfaces ) => copyValue( logic, 'h', 1440, copy, { surfaces } );

test( 'MUST FAIL: a card list empty until its panel opens reads each card from the open state, into the look Fill adds', () => {
	const facts = { elements: { 'Page/87': { template: { holes: [ { id: 'h', where: 'style-hover:color' } ] }, logic: logicOf( EMPTY, { 'S-01:open': loop( [ 'red', 'red', 'red' ] ), 'S-05:open': loop( [ '#2c3e50', '#ffffff', '#2c3e50' ] ) } ) } } };
	const reads = { states: { 1440: { looks: {} } } };
	const jobs = [ 0, 1, 2 ].map( ( i ) => ( { id: `${ i }:`, finder: { tpl: `Page/87#${ i }` } } ) );
	const defects = [ { draftId: 'Page:87', test: 'unresolved-binding', evidence: { pseudo: 'hover', decls: [ { prop: 'color', declared: '{{ c.colour }}', state: 'dropped' } ] } } ];
	const got = addDefectLooks( { reads, jobs, facts, draftDefects: defects, rootComponent: 'Page', surfaces: [ 'S-05' ] } );
	assert.deepEqual( got.gaps, [] );
	assert.deepEqual( jobs.map( ( j ) => reads.states[ 1440 ].looks[ j.id ][ 0 ].declared.color ), [ '#2c3e50', '#ffffff', '#2c3e50' ] );
} );

test( 'MUST FAIL: the surface being filled picks among states that disagree; with no surface the copy is a gap', () => {
	const logic = logicOf( EMPTY, { 'S-17:default': loop( [ 'gold', 'white' ] ), 'S-25:default': loop( [ 'navy', 'white' ] ) } );
	assert.equal( read( logic, 0, [ 'S-25' ] ).v, 'navy' );
	assert.equal( read( logic, 0, [ 'S-99', 'S-17' ] ).v, 'gold', 'the parent surface where the surface itself draws nothing' );
	assert.equal( read( logic, 1 ).v, 'white', 'a copy every state agrees on needs no surface' );
	assert.match( read( logic, 0 ).gap, /different values \(S-17:default, S-25:default\)/ );
} );

test( 'MUST FAIL: items every one hidden at rest are read by position from the states that show them, a state showing fewer included', () => {
	const rest = loop( [ 'a', 'b', 'c' ], [ 0, 1, 2 ] );
	const logic = logicOf( rest, { 'S-22:item open': loop( [ 'a', 'b', 'c' ] ), 'S-22:all closed': loop( [ 'a', 'b', 'c' ], [ 2 ] ) } );
	assert.deepEqual( [ 0, 1, 2 ].map( ( i ) => read( logic, i ).v ), [ 'a', 'b', 'c' ] );
} );

// Indus's page banner: every page draws the element, the resting answer is the first page's, and two pages record their own.
test( 'MUST FAIL: a page whose own default state records a value reads that value, not the first page\'s', () => {
	const one = ( v ) => ( { v: [ { t: 'string', v } ], n: 1, loop: false } );
	const logic = logicOf( one( 'slate' ), { 'S-25:default': one( 'white' ), 'S-25:open': one( 'gold' ), 'S-05:default': EMPTY } );
	assert.equal( read( logic, 0, [ 'S-25' ] ).v, 'white' );
	assert.equal( read( logic, 0, [ 'S-99', 'S-25' ] ).v, 'white', 'a part of the page reads the page\'s value' );
	assert.equal( read( logic, 0, [ 'S-17' ] ).v, 'slate', 'a page that records nothing has the resting value' );
	assert.equal( read( logic, 0, [ 'S-05' ] ).v, 'slate', 'a default state that draws no copy answers nothing' );
	assert.equal( read( logic, 0 ).v, 'slate' );
} );

test( 'a list empty in every state stays a gap, and a list drawn at rest is never taken from a state', () => {
	const never = logicOf( EMPTY, { 'S-01:open': EMPTY } );
	assert.match( read( never, 0 ).gap, /no value for copy 0/ );
	assert.deepEqual( answersAt( never, 'h', 1440 ), [ EMPTY ] );
	const shown = logicOf( loop( [ 'rest' ] ), { 'S-01:open': loop( [ 'open', 'open' ] ) } );
	assert.equal( read( shown, 0 ).v, 'rest' );
	assert.match( read( shown, 1 ).gap, /no value for copy 1/, 'a copy the resting list does not draw is not borrowed' );
	assert.equal( drawsCopies( loop( [ 'x' ], [ 0 ] ) ), false );
} );

test( 'MUST FAIL: the set of values a binding takes includes a list only a state draws, instance by instance', () => {
	const logic = logicOf( EMPTY, { 'S-05:open': loop( [ 'one', 'two' ] ) } );
	assert.deepEqual( holeAnswers( logic, 'h' ).flatMap( ( a ) => a.v.map( ( x ) => x.v ) ), [ 'one', 'two' ] );
	const hosted = logicOf( { ...EMPTY, byHost: { 'Tile#0': EMPTY, 'Tile#1': loop( [ 'here' ] ) } }, { 'S-05:open': { ...EMPTY, byHost: { 'Tile#0': loop( [ 'opened' ] ) } } } );
	assert.equal( copyValue( hosted, 'h', 1440, 0, { chain: 'Page>Tile#0' } ).v, 'opened' );
	assert.equal( copyValue( hosted, 'h', 1440, 0, { chain: 'Page>Tile#1' } ).v, 'here' );
} );

// The class of fault: a reader that takes `logic.holes` alone sees nothing of a list that is empty at rest.
test( 'MUST FAIL: no reader takes a hole\'s values from the resting answers alone, save those listed with the reason', () => {
	const RESTING_ONLY = {
		'read-logic.mjs': 'the accessors themselves',
		'fact-record.mjs': 'writes the record',
		'fill-motion-bound.mjs': 'compares the resting value with each state',
		'motion-behaviour-settings.mjs': 'compares the resting value with each state',
		'fill-header-sticky.mjs': 'the header\'s own position, outside any list',
		'fill-form-buttons.mjs': 'a form button outside any list',
		'fill-buybox-tick.mjs': 'the colour shown at rest, taken away from every colour the logic can give',
		'skeleton-data-branches.mjs': 'which data a branch lacks at rest',
	};
	const lib = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'lib' );
	// Listing the hole ids reads no value.
	const reads = ( l ) => ! l.trim().startsWith( '//' ) && /logic\??\.holes\b/.test( l.replace( /Object\.keys\( [\w.?]*logic\??\.holes/g, '' ) );
	const readers = fs.readdirSync( lib ).filter( ( f ) => f.endsWith( '.mjs' ) && fs.readFileSync( path.join( lib, f ), 'utf8' ).split( '\n' ).some( reads ) );
	assert.deepEqual( readers.filter( ( f ) => ! RESTING_ONLY[ f ] ), [] );
} );
