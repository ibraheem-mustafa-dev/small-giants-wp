// A draft property that another setting of the block writes on the same part is no evidence for or against a discovered value, in the
// equivalence path (lib/css-equivalence/effect.mjs::discoveredWrite) as in lib/resolve.mjs::resolveDiscovered (both ask
// lib/discovered-layout.mjs::heldElsewhere, and shownThrough). A mode value `a` records the colour the draft draws and also flex-wrap
// wrap and row-gap 8px; another setting's enumReads paint flex-wrap nowrap and row-gap 0px on the same part and the draft draws those,
// so the two recorded properties are that setting's, and `a` is the answer (it was outvoted: 0 matched, 2 contradicted).
import test from 'node:test';
import assert from 'node:assert/strict';
import { consult } from '../lib/css-equivalence/index.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { openDb } from '../lib/db.mjs';

const PART = '.sgs-mega-panel__content';
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const cal = ( held ) => ( {
	elements: { [ PART ]: every( { display: 'flex', 'flex-wrap': 'wrap', 'row-gap': '8px', color: 'rgb(0, 0, 0)' } ) },
	settings: held ? { wrapMode: { slot: PART, slots: [ PART ], property: 'flex-wrap', enumReads: { nowrap: { 'flex-wrap': every( 'nowrap' ), 'row-gap': every( '0px' ) } } } } : {},
	discovered: { style: {
		color: { slots: [ PART ], values: { a: every( 'rgb(200, 0, 0)' ) } },
		'flex-wrap': { slots: [ PART ], values: { a: every( 'wrap' ) } },
		'row-gap': { slots: [ PART ], values: { a: every( '8px' ) } },
	} },
} );
const db = openDb();
const siblings = { display: every( 'flex' ), 'flex-wrap': every( 'nowrap' ), 'row-gap': every( '0px' ) };
const ask = ( held ) => consult( { slot: PART, prop: 'color', perWidth: every( 'rgb(200, 0, 0)' ), siblings, parent: null }, { calibration: cal( held ), db } );

test( 'a value whose other recorded properties are another setting\'s on the part is not outvoted by them', () => {
	const r = ask( true );
	assert.equal( r.verdict, 'write', `${ r.detail }` );
	assert.deepEqual( r.writes.map( ( w ) => `${ w.attr }=${ w.value }` ), [ 'style=a' ] );
} );

test( 'negative control: with no other setting writing those properties the draft contradicts the value twice and outvotes it', () => {
	assert.notEqual( ask( false ).verdict, 'write' );
} );

test( 'the resolver\'s own judgement agrees: the same value answers the row where the other setting holds the properties', () => {
	const res = resolveProperty( { node: { attributes: {} }, block: 'sgs/mega-panel', prop: 'color', draft: every( 'rgb(200, 0, 0)' ), baseline: () => 'rgb(0, 0, 0)', slots: [ PART ], calibration: cal( true ), db, snapshot: null, log: [], fontPx: {}, siblings, initials: {} } );
	assert.deepEqual( ( res.writes || [] ).map( ( w ) => `${ w.attr }=${ w.value }` ), [ 'style=a' ], JSON.stringify( res ).slice( 0, 300 ) );
} );

// The same for a layout mode: `b` records justify-content center and flex-direction column, which would stack a row the draft draws, but another setting of the block
// writes the part's flex-direction row and the draft draws that, so the recorded direction is that setting's and does not reshape the layout.
const modeCal = ( held ) => ( {
	elements: { [ PART ]: every( { display: 'flex', 'flex-direction': 'row', 'justify-content': 'normal' } ) },
	settings: held ? { direction: { slot: PART, slots: [ PART ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } } } : {},
	discovered: { style: {
		'justify-content': { slots: [ PART ], values: { b: every( 'center' ) } },
		'flex-direction': { slots: [ PART ], values: { b: every( 'column' ) } },
	} },
} );
const askMode = ( held ) => consult( { slot: PART, prop: 'justify-content', perWidth: every( 'center' ), siblings: { display: every( 'flex' ), 'flex-direction': every( 'row' ) }, parent: null }, { calibration: modeCal( held ), db } );

test( 'a mode value\'s recorded direction that another setting of the part writes at the draft\'s value does not reshape the layout', () => {
	assert.equal( askMode( true ).verdict, 'write' );
} );

test( 'negative control: with no other setting writing the direction the value that stacks the row still does not answer', () => {
	assert.notEqual( askMode( false ).verdict, 'write' );
} );
