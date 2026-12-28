// A line the draft leaves to its font at every read width is written as the Automatic unit alone, never as a ratio measured
// at one size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { loneUnit } from '../lib/fill-resolve-element.mjs';
import { openDb } from '../lib/db.mjs';
import { answersOf } from '../lib/fill-part-look-modes.mjs';

const db = openDb();
const cal = { elements: { '': {} }, settings: { lineHeight: { slot: '', slots: [ '' ], reaches: [ '' ], property: 'line-height', state: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } } };
const draft = { 375: '19px', 768: '19px', 1440: '19px' };
const run = ( extra = {} ) => resolveProperty( { node: { attributes: {} }, block: 'sgs/heading', prop: 'line-height', draft, declared: { 375: '1.188', 768: '1.188', 1440: '1.188' }, baseline: () => '25.6px', slots: [ '' ], calibration: cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [], fontPx: { 375: 16, 768: 16, 1440: 16 }, ...extra } );

test( 'MUST FAIL WITHOUT THE RULE: a natural line is written as the unit normal and no number', () => {
	const r = run( { natural: true } );
	assert.equal( r.status, 'written', JSON.stringify( r ).slice( 0, 300 ) );
	assert.deepEqual( r.writes, [ { attr: 'lineHeightUnit', value: 'normal', merge: 'replace', unit: true } ] );
	assert.equal( loneUnit( r.writes[ 0 ], r.writes, {} ), false, 'the unit is a value by itself' );
} );

test( 'negative control: a stated line height keeps its number, and a lone unit with no value is still dropped', () => {
	const r = run();
	assert.ok( r.writes.some( ( w ) => 'lineHeight' === w.attr ), JSON.stringify( r.writes ) );
	assert.equal( loneUnit( { attr: 'lineHeightUnit', value: 'px', unit: true }, [], {} ), true );
} );

test( 'MUST FAIL WITHOUT THE RULE: the Automatic unit written for a line answers a part read of its number', () => {
	const answers = answersOf( { writes: [ { node: 'n0', attr: 'buttonLineHeightUnit', after: 'normal' } ], rows: [], calOf: () => null } );
	const read = ( setting ) => ( { node: 'n0', block: 'sgs/buybox', setting, of: setting, value: '{"desktop":1.231}' } );
	assert.equal( answers( read( 'buttonLineHeight' ) ), true );
	assert.equal( answers( read( 'titleLineHeight' ) ), false, 'another line is not answered' );
} );
