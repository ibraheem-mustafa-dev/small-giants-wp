// lib/fill-state-line-detail.mjs through Fill's state pass (lib/fill-state.mjs::fillStates): an underline's thickness, offset or
// style the draft sets only in the state that draws the line is written to the block's resting setting for it, which paints
// the line in every mode that draws one (sgs_link_underline_css: the `hover` mode's thickness and offset sit in its resting
// rule). Real case: the 2026-11-28 Mama's Munches footer link lists (sgs/icon-list) underline on hover at 2px, 4px below the
// words; the clone wrote linkUnderline "hover" and the hover colour but neither the thickness nor the offset ("no-setting:
// sgs/icon-list has no setting for text-decoration-thickness (hover)"), so the clone drew the browser's thin line close to
// the words. The settings' records are the shape the site look writes; the reads are the shape Fill's readDraft returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { lineDetailAtRest } from '../lib/fill-state-line-detail.mjs';

const db = openDb();
const BASE = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-carried-width/calibration.json', import.meta.url ), 'utf8' ) );
const WIDTHS = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
const line = ( v ) => ( { 'text-decoration-line': every( v ) } );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], property, state: null, forms: [], reachedAt: WIDTHS, effects: [], tiers: [ [] ], ...extra } );
const CAL = { ...BASE, settings: { ...BASE.settings,
	linkUnderline: setting( 'text-decoration-line', {
		enumReads: { none: line( 'none' ), always: line( 'underline' ), hover: line( 'none' ), sweep: line( 'none' ) },
		enumStateReads: { hover: { always: line( 'underline' ), hover: line( 'underline' ), none: line( 'none' ), sweep: line( 'none' ) } },
	} ),
	linkUnderlineThickness: setting( 'text-decoration-thickness' ),
	linkUnderlineOffset: setting( 'text-underline-offset' ),
} };
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const REST = { 'text-decoration-line': 'none', 'text-decoration-thickness': 'auto', 'text-underline-offset': 'auto', 'text-decoration-style': 'solid' };
const HOVER = { 'text-decoration-line': 'underline', 'text-decoration-thickness': '2px', 'text-underline-offset': '4px' };

const statePass = ( { rest = REST, hover = HOVER, attributes = {}, cal = CAL } = {} ) => {
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0', ...attributes }, innerBlocks: [] } ];
	const reads = {
		states: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { looks: { t: [ { states: [ 'hover' ], declared: hover, rendered: hover, read: 'entered' } ] } } ] ) ),
		widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t: { tag: 'a', href: '/x', styles: rest } } ] ) ),
	};
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], reads, calFor: () => cal, db, snapshot } );
	return { out, attrs: tree[ 0 ].attributes };
};
const written = ( out, attr ) => out.writes.filter( ( w ) => w.attr === attr ).map( ( w ) => w.after );
const gapFor = ( out, prop ) => out.unmapped.filter( ( u ) => u.property === prop );

test( 'MUST FAIL: a link plain at rest and underlined on hover at a set thickness and offset writes both to the resting settings', () => {
	const { out, attrs } = statePass();
	assert.equal( attrs.linkUnderline, 'hover' );
	assert.deepEqual( [ attrs.linkUnderlineThickness, attrs.linkUnderlineOffset ], [ '2px', '4px' ], JSON.stringify( out.unmapped.filter( ( u ) => /decoration|underline/.test( u.property ) ) ) );
	assert.deepEqual( gapFor( out, 'text-decoration-thickness' ), [], 'no gap row for the thickness' );
	assert.deepEqual( gapFor( out, 'text-underline-offset' ), [], 'no gap row for the offset' );
	const row = out.writes.find( ( w ) => 'linkUnderlineThickness' === w.attr );
	assert.equal( row.state, 'hover', 'the write names the state it answers' );
	assert.match( row.via, /line-detail/ );
} );

test( 'negative control: a line drawn at rest, a detail set at rest, or a detail a hover setting holds, is not moved to the resting setting', () => {
	// Underlined at rest too: the resting thickness is the rest's, and the hover's differs from it.
	const drawn = statePass( { rest: { ...REST, 'text-decoration-line': 'underline', 'text-decoration-thickness': '1px' } } );
	assert.deepEqual( written( drawn.out, 'linkUnderlineThickness' ), [], 'a line at rest keeps its own thickness' );
	// A thickness the draft sets at rest (painting nothing, since no line is drawn) is not the initial value: never overwritten.
	const restSet = statePass( { rest: { ...REST, 'text-decoration-thickness': '3px' } } );
	assert.deepEqual( written( restSet.out, 'linkUnderlineThickness' ), [], 'a resting value of its own' );
	// No line in the state either: the detail paints nothing there.
	const noLine = statePass( { hover: { 'text-decoration-thickness': '2px' } } );
	assert.deepEqual( written( noLine.out, 'linkUnderlineThickness' ), [], 'a state that draws no line' );
	// A property that is no line detail.
	assert.equal( lineDetailAtRest( { db, block: 'sgs/button', prop: 'letter-spacing', state: 'hover', rest: every( 'normal' ), restLine: every( 'none' ), stateLine: every( 'underline' ) } ), false );
	// The block holds a hover setting for the detail: that setting is the state pass's own answer.
	const ask = ( over ) => lineDetailAtRest( { db, block: 'sgs/button', prop: 'text-decoration-thickness', state: 'hover', rest: every( 'auto' ), restLine: every( 'none' ), stateLine: every( 'underline' ), ...over } );
	assert.equal( ask( { settingsIn: ( s ) => ( s ? [ { attr_name: 'thicknessHover' } ] : [ { attr_name: 'thickness' } ] ) } ), false, 'a hover setting of its own' );
	assert.equal( ask( { stateLine: every( 'none' ) } ), false, 'the state draws no line' );
	assert.equal( ask( { stateLine: { ...every( 'underline' ), 375: 'none' } } ), false, 'the state draws no line at one width' );
	assert.equal( ask( { rest: { ...every( 'auto' ), 768: '3px' } } ), false, 'a resting value of its own at one width' );
	assert.equal( ask( { restLine: {} } ), false, 'no resting line read' );
	// A block with no resting setting for the detail.
	assert.equal( lineDetailAtRest( { db, block: 'sgs/container', prop: 'text-decoration-thickness', state: 'hover', rest: every( 'auto' ), restLine: every( 'none' ), stateLine: every( 'underline' ) } ), false );
	// A line drawn at one width at rest.
	assert.equal( lineDetailAtRest( { db, block: 'sgs/button', prop: 'text-decoration-thickness', state: 'hover', rest: every( 'auto' ), restLine: { ...every( 'none' ), 768: 'underline' }, stateLine: every( 'underline' ) } ), false );
	// No resting read at all.
	assert.equal( lineDetailAtRest( { db, block: 'sgs/button', prop: 'text-decoration-thickness', state: 'hover', rest: {}, restLine: {}, stateLine: every( 'underline' ) } ), false );
	assert.equal( lineDetailAtRest( { db, block: 'sgs/button', prop: 'text-decoration-thickness', state: 'hover', rest: every( 'auto' ), restLine: every( 'none' ), stateLine: every( 'underline' ) } ), true, 'the positive case' );
} );

test( 'MUST FAIL: a state no setting of the block holds (a current link) still gives the detail to the resting setting', () => {
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const reads = {
		states: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { looks: { t: [ { states: [ 'current' ], declared: HOVER, rendered: HOVER, read: 'entered' } ] } } ] ) ),
		widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t: { tag: 'a', href: '/x', styles: REST } } ] ) ),
	};
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], reads, calFor: () => CAL, db, snapshot } );
	assert.equal( tree[ 0 ].attributes.linkUnderlineThickness, '2px', JSON.stringify( out.unmapped.filter( ( u ) => 'text-decoration-thickness' === u.property ) ) );
} );
