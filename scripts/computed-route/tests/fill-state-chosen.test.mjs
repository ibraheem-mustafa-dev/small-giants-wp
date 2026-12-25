// A chosen element's own look (a picked pill, read at rest and marked `current`): a draft transform that only shifts is
// written to the block's two shift lengths (lib/resolve.mjs::offsetPair), and the side paints a written chosen setting
// repaints (border, words) are held at the draft's chosen read (lib/fill-state.mjs::holdDefaults).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const cal = JSON.parse( readFileSync( new URL( './fixtures/fill-state-chosen/option-picker-cal.json', import.meta.url ), 'utf8' ) );
const PILL = ( n ) => `.sgs-option-picker__options > .sgs-option-picker__option:nth-of-type(${ n }) > .sgs-option-picker__pill`;
const at = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const writesOf = ( perWidth, state = 'current' ) => {
	const r = resolve( { block: 'sgs/option-picker', prop: 'transform', state, slot: PILL( 2 ), perWidth }, { db, calibration: cal, snapshot, log: [] } );
	return r.writes ? Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) ) : r.gap;
};

test( 'MUST FAIL: a chosen pill the draft shifts writes both shift lengths', () => {
	assert.deepEqual( writesOf( at( 'matrix(1, 0, 0, 1, -2, -2)' ) ), { pillSelectedOffsetX: '-2px', pillSelectedOffsetY: '-2px' } );
	assert.deepEqual( writesOf( at( 'translateY(-3px)' ) ), { pillSelectedOffsetX: '0px', pillSelectedOffsetY: '-3px' } );
} );

test( 'negative control: a transform that also scales, or differs by width, is written to neither', () => {
	assert.equal( writesOf( at( 'matrix(1.05, 0, 0, 1.05, -2, -2)' ) ), 'no-setting' );
	assert.equal( writesOf( { 375: 'none', 768: 'matrix(1, 0, 0, 1, -2, -2)', 1440: 'matrix(1, 0, 0, 1, -2, -2)' } ), 'no-setting' );
} );

const COCOA = 'rgb(58, 42, 34)';
const YELLOW = 'rgb(249, 207, 110)';
const look = ( border, words ) => ( { color: words, 'background-color': YELLOW, 'border-top-width': '2px', 'border-top-style': 'solid', 'border-top-color': border, 'border-right-color': border, 'border-bottom-color': border, 'border-left-color': border } );
const hold = ( { styles, state = 'current', attributes = { pillSelectedBgColour: '#F9CF6E' } } ) => {
	const node = { name: 'sgs/option-picker', attributes: { ...attributes } };
	const chosen = { id: 'chosen', slot: PILL( 2 ), state };
	const other = { id: 'other', slot: PILL( 1 ), state: null };
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { chosen: { tag: 'label', styles }, other: { tag: 'label', styles: look( COCOA, COCOA ) } } ] ) ) };
	const rec = { index: 0, name: 'sgs/option-picker', targets: [ other, chosen ] };
	holdDefaults( { node, ref: 'cr-ref-x-0', rec, target: chosen, cal, db, snapshot, reads, drafts: new Map(), held: new Set( [ 'hover', 'current' ] ), interaction: new Set( [ 'hover' ] ) } );
	return node.attributes;
};

test( 'MUST FAIL: the border and words a written chosen ground repaints are held at the chosen read', () => {
	const got = hold( { styles: look( COCOA, COCOA ) } );
	assert.ok( got.pillSelectedBorderColour, JSON.stringify( got ) );
	assert.ok( got.pillSelectedTextColour, JSON.stringify( got ) );
} );

test( 'negative control: a border the draft draws in the chosen ground follows it, and an element with no chosen state holds nothing', () => {
	assert.equal( hold( { styles: look( YELLOW, COCOA ) } ).pillSelectedBorderColour, undefined );
	assert.deepEqual( hold( { styles: look( COCOA, COCOA ), state: null } ), { pillSelectedBgColour: '#F9CF6E' } );
	assert.deepEqual( hold( { styles: look( COCOA, COCOA ), attributes: {} } ), {} );
} );
