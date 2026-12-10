// The shorthand tie rule of lib/resolve-shorthand.mjs inside lib/resolve.mjs::resolve: a longhand setting (rowGap) and a shorthand
// setting (gap) that both paint row-gap on one element go by the draft's other longhands. A column gap that differs from the row
// gap leaves the longhand setting; a column gap that agrees leaves the shorthand setting; a column gap the draft does not state
// leaves the tie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { shorthandTie } from '../lib/resolve-shorthand.mjs';
import { listedProperties } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
// Calibration as it records sgs/icon-list's two gap settings: both paint the root.
const calibration = { settings: {
	gap: { slot: '', slots: [ '' ], property: 'gap', state: null, effects: [] },
	rowGap: { slot: '', slots: [ '' ], property: 'row-gap', state: null, effects: [] },
} };
const run = ( perWidth, siblings ) => resolve( { block: 'sgs/icon-list', slot: '', prop: 'row-gap', perWidth, siblings }, { db, snapshot, calibration } );

test( 'MUST FAIL: a 4px row gap beside a 24px column gap is the row gap setting, not the gap that paints both', () => {
	const r = run( at( '4px' ), { 'column-gap': at( '24px' ) } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'rowGap' ] );
} );

test( 'MUST FAIL: a row gap equal to the column gap is the one gap setting that paints both', () => {
	const r = run( at( '24px' ), { 'column-gap': at( '24px' ) } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'gap' ] );
} );

test( 'a row gap whose column gap the draft does not state stays ambiguous', () => {
	const r = run( at( '24px' ), {} );
	assert.equal( r.gap, 'ambiguous' );
} );

test( 'a column gap that differs only at one width still leaves the longhand setting', () => {
	const r = run( at( '4px' ), { 'column-gap': { 375: '4px', 768: '4px', 1440: '24px' } } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'rowGap' ] );
} );

const row = ( attr, css_property ) => ( { attr_name: attr, css_property } );
const same = ( p, a, b ) => String( a ) === String( b );
const tie = ( rows, siblings ) => shorthandTie( rows, { prop: 'row-gap', perWidth: at( '4px' ), siblings, equal: same, listed: listedProperties } ).map( ( r ) => r.attr_name );

test( 'negative control: two longhand settings, or two shorthand settings, are never split by the rule', () => {
	assert.deepEqual( tie( [ row( 'a', 'row-gap' ), row( 'b', 'row-gap' ) ], { 'column-gap': at( '24px' ) } ), [ 'a', 'b' ] );
	assert.deepEqual( tie( [ row( 'a', 'gap' ), row( 'b', 'gap' ) ], { 'column-gap': at( '24px' ) } ), [ 'a', 'b' ] );
} );

test( 'negative control: a longhand setting of another axis is not the longhand of the property', () => {
	assert.deepEqual( tie( [ row( 'a', 'gap' ), row( 'b', 'column-gap' ) ], { 'column-gap': at( '24px' ) } ), [ 'a', 'b' ] );
} );

test( 'negative control: a tie that holds a setting of another axis is left whole', () => {
	assert.deepEqual( tie( [ row( 'a', 'gap' ), row( 'b', 'row-gap' ), row( 'c', 'column-gap' ) ], { 'column-gap': at( '24px' ) } ), [ 'a', 'b', 'c' ] );
} );

test( 'one shorthand setting the draft contradicts does not drop another it does not', () => {
	const rows = [ row( 'blockPad', 'padding-block' ), row( 'allPad', 'padding' ), row( 'topPad', 'padding-top' ) ];
	const ids = shorthandTie( rows, { prop: 'padding-top', perWidth: at( '9px' ), siblings: { 'padding-bottom': at( '9px' ), 'padding-left': at( '0px' ) }, equal: same, listed: listedProperties } ).map( ( r ) => r.attr_name );
	assert.deepEqual( ids, [ 'blockPad' ] );
} );
