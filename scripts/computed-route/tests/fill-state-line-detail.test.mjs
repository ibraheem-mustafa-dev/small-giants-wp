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
import { lineDetailAtRest, restLineOf, lineOf, LINE_STATE_ORDER } from '../lib/fill-state-line-detail.mjs';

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

// Review of fix/looks, finding 3: two states giving one resting setting different values (hover 2px, focus 3px) is a
// conflict row, never a silent overwrite; the same value twice is no conflict.
test( 'MUST FAIL: two states that give one resting line setting different values raise a conflict and keep the first', () => {
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const look = ( state, thickness ) => ( { states: [ state ], declared: { ...HOVER, 'text-decoration-thickness': thickness }, rendered: { ...HOVER, 'text-decoration-thickness': thickness }, read: 'entered' } );
	const pass = ( second ) => {
		const t = JSON.parse( JSON.stringify( tree ) );
		const reads = {
			states: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { looks: { t: [ look( 'hover', '2px' ), look( 'current', second ) ] } } ] ) ),
			widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t: { tag: 'a', href: '/x', styles: REST } } ] ) ),
		};
		return { out: fillStates( { tree: t, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], reads, calFor: () => CAL, db, snapshot } ), attrs: t[ 0 ].attributes };
	};
	const clash = pass( '3px' );
	assert.equal( clash.attrs.linkUnderlineThickness, '2px', 'the first state keeps the setting' );
	assert.ok( clash.out.unmapped.some( ( u ) => 'text-decoration-thickness' === u.property && 'current' === u.state && /^conflict: linkUnderlineThickness already holds "2px" from the hover look/.test( u.reason ) ), JSON.stringify( clash.out.unmapped.map( ( u ) => [ u.property, u.state, u.reason ] ) ) );
	const same = pass( '2px' );
	assert.equal( same.attrs.linkUnderlineThickness, '2px' );
	assert.ok( ! same.out.unmapped.some( ( u ) => /^conflict/.test( u.reason ) ), 'the same value twice is no conflict' );
	// A value the setting already holds from another writer (the resting pass, another element) is a conflict too.
	const held = statePass( { attributes: { linkUnderlineThickness: '5px' } } );
	assert.equal( held.attrs.linkUnderlineThickness, '5px' );
	assert.ok( held.out.unmapped.some( ( u ) => 'text-decoration-thickness' === u.property && /^conflict: linkUnderlineThickness already holds "5px"/.test( u.reason ) ) );
} );

// Finding 4: a draft underlined at rest through the `text-decoration` shorthand, its longhand unread, draws a line at rest;
// a width with no resting read at all says nothing about the line, so the detail is not moved.
test( 'MUST FAIL: a resting underline read only as the text-decoration shorthand, or not read at all, keeps the detail off the resting setting', () => {
	const { 'text-decoration-line': _line, ...noLonghand } = REST;
	const shorthand = statePass( { rest: { ...noLonghand, 'text-decoration': 'underline solid rgb(58, 42, 34)' } } );
	assert.equal( shorthand.attrs.linkUnderlineThickness, undefined, 'an underline at rest through the shorthand' );
	const plainShort = statePass( { rest: { ...noLonghand, 'text-decoration': 'none solid rgb(58, 42, 34)' } } );
	assert.equal( plainShort.attrs.linkUnderlineThickness, '2px', 'the shorthand reading no line counts as no line' );
	const unread = statePass( { rest: noLonghand } );
	assert.equal( unread.attrs.linkUnderlineThickness, undefined, 'no resting line read: nothing is known about the rest' );
	assert.deepEqual( restLineOf( { widths: { 375: { t: { styles: { 'text-decoration-line': 'none' } } }, 768: { t: { missing: true } }, 1440: { t: { styles: {} } } }, declared: { 768: { t: { 'text-decoration-line': 'underline' } }, 1440: { t: { 'text-decoration': 'underline' } } } }, 't' ), { 375: 'none', 1440: 'underline' }, 'a width the element is missing at is not read, whatever a rule declares there' );
	assert.equal( lineDetailAtRest( { db, block: 'sgs/button', prop: 'text-decoration-thickness', state: 'hover', rest: every( 'auto' ), restLine: { 375: 'none' }, stateLine: every( 'underline' ) } ), false, 'a state width with no resting read' );
} );

// Second review of fix/looks: findings 3, 5, 6 and 7.
test( 'MUST FAIL: a resting setting holding its initial value is unset, and the hover look wins a clash whatever order the states are read in', () => {
	const initial = statePass( { attributes: { linkUnderlineThickness: 'auto' } } );
	assert.equal( initial.attrs.linkUnderlineThickness, '2px', JSON.stringify( initial.out.unmapped.map( ( u ) => u.reason ) ) );
	assert.ok( ! initial.out.unmapped.some( ( u ) => /^conflict/.test( u.reason ) ), 'auto is the property\'s initial value, so the setting is unset' );
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const look = ( state, thickness ) => ( { states: [ state ], declared: { ...HOVER, 'text-decoration-thickness': thickness }, rendered: { ...HOVER, 'text-decoration-thickness': thickness }, read: 'entered' } );
	const reads = {
		states: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { looks: { t: [ look( 'current', '3px' ), look( 'hover', '2px' ) ] } } ] ) ),
		widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t: { tag: 'a', href: '/x', styles: REST } } ] ) ),
	};
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], reads, calFor: () => CAL, db, snapshot } );
	assert.equal( tree[ 0 ].attributes.linkUnderlineThickness, '2px', 'hover is first in LINE_STATE_ORDER, though the current look was read first' );
	assert.ok( out.unmapped.some( ( u ) => 'current' === u.state && /from the hover look/.test( u.reason ) ) );
	assert.deepEqual( LINE_STATE_ORDER.slice( 0, 4 ), [ 'hover', 'focus', 'active', 'current' ] );
} );

test( 'MUST FAIL: a width with no snapshot is not read for the resting line, and a shorthand naming no known line is unknown, not none', () => {
	assert.deepEqual( restLineOf( { widths: { 375: { t: { styles: { 'text-decoration-line': 'none' } } } }, declared: { 768: { t: { 'text-decoration-line': 'none' } } } }, 't' ), { 375: 'none' }, 'no snapshot at 768' );
	assert.equal( lineOf( 'text-decoration', 'none solid rgb(1, 2, 3)' ), 'none' );
	assert.equal( lineOf( 'text-decoration', 'spelling-error solid rgb(1, 2, 3)' ), 'spelling-error', 'a line keyword' );
	assert.equal( lineOf( 'text-decoration', 'solid rgb(1, 2, 3)' ), null, 'no line keyword and no none: unknown' );
	assert.equal( lineOf( 'text-decoration', 'wavy-whatever' ), null );
	assert.deepEqual( restLineOf( { widths: { 375: { t: { styles: { 'text-decoration': 'solid rgb(1, 2, 3)' } } } } }, 't' ), {}, 'an unknown resting line is left out' );
	const { 'text-decoration-line': _l, ...noLonghand } = REST;
	const unknownRest = statePass( { rest: { ...noLonghand, 'text-decoration': 'grammar-error solid rgb(1, 2, 3)' } } );
	assert.equal( unknownRest.attrs.linkUnderlineThickness, undefined, 'a resting grammar-error line is a line' );
	const unknownState = statePass( { hover: { 'text-decoration': 'solid rgb(1, 2, 3)', 'text-decoration-thickness': '2px', 'text-underline-offset': '4px' } } );
	assert.equal( unknownState.attrs.linkUnderlineThickness, undefined, 'a state whose line is unknown is not known to draw one' );
	const knownState = statePass( { hover: { 'text-decoration': 'underline solid rgb(1, 2, 3)', 'text-decoration-thickness': '2px', 'text-underline-offset': '4px' } } );
	assert.equal( knownState.attrs.linkUnderlineThickness, '2px', 'the same look with its line named through the shorthand' );
} );

// The draft reader's own record of a footer link: at rest it reads every underline property as 'none'.
const READ = JSON.parse( fs.readFileSync( new URL( './fixtures/rest-line-none/footer-link.json', import.meta.url ), 'utf8' ) );
const recordPass = ( id, change = ( r ) => r ) => {
	const reads = change( JSON.parse( JSON.stringify( READ ) ) );
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id, slot: '' } ] } ], reads, calFor: () => CAL, db, snapshot } );
	return { out, attrs: tree[ 0 ].attributes };
};
const details = ( attrs ) => [ attrs.linkUnderlineThickness, attrs.linkUnderlineOffset ];

test( 'MUST FAIL: the reader\'s own record of a plain link underlined on hover writes the thickness and offset to the resting settings', () => {
	for ( const id of [ '20:', '23:' ] ) {
		assert.deepEqual( details( recordPass( id ).attrs ), [ '2px', '4px' ], id );
	}
} );

test( 'the same record with the link underlined at rest writes neither', () => {
	const { attrs } = recordPass( '20:', ( reads ) => {
		for ( const w of WIDTHS ) {
			Object.assign( reads.widths[ w ][ '20:' ].styles, { 'text-decoration-line': 'underline', 'text-decoration-thickness': '1px', 'text-underline-offset': '2px' } );
		}
		return reads;
	} );
	assert.deepEqual( details( attrs ), [ undefined, undefined ] );
} );

test( 'an invented draft: a dotted line drawn only on focus, at another offset, over a rest read as none', () => {
	const focus = { 'text-decoration-line': 'underline', 'text-decoration-style': 'dotted', 'text-underline-offset': '7px' };
	const { attrs } = recordPass( '23:', ( reads ) => {
		for ( const w of WIDTHS ) {
			reads.states[ w ].looks[ '23:' ] = [ { states: [ 'focus' ], declared: focus, rendered: focus, read: 'entered' } ];
		}
		return reads;
	} );
	assert.equal( attrs.linkUnderlineOffset, '7px' );
	assert.equal( attrs.linkUnderlineThickness, undefined, 'no thickness set in the state' );
} );
