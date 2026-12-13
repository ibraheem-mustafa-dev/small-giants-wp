// The shorthand tie rule of lib/resolve-shorthand.mjs, inside lib/resolve.mjs::resolve: a longhand setting and a shorthand setting that
// both paint one property on one element (a row gap setting and a gap setting, a side padding box and a gap that paints padding-inline) go
// by the draft's other longhands. Another longhand that differs leaves the longhand setting; every one that agrees leaves the shorthand
// setting; none stated leaves the tie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { shorthandTie } from '../lib/resolve-shorthand.mjs';
import { listedProperties } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
// sgs/process-steps holds a longhand setting (stepRowGap, row-gap) and a shorthand setting (stepGap, gap) on its wrapper: the framework's one
// block where the tie rule's gap case still runs through resolve. sgs/icon-list used to be the example; its row gap setting moved onto the one
// `gap` setting (a per-device "row column" pair, SgsGapControl, as sgs/container's `gap`), so it has nothing to tie, and the pair a draft
// whose row and column gaps differ takes there is written by Fill (tests/fill-gap-second-axis.test.mjs, sgs/icon-list case), not by resolve,
// which sees one property at a time.
const calibration = { settings: {
	stepGap: { slot: '', slots: [ '' ], property: 'gap', state: null, effects: [] },
	stepRowGap: { slot: '', slots: [ '' ], property: 'row-gap', state: null, effects: [] },
} };
const run = ( perWidth, siblings ) => resolve( { block: 'sgs/process-steps', slot: '', prop: 'row-gap', perWidth, siblings }, { db, snapshot, calibration } );
const iconCalibration = { settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, effects: [] } } };

test( 'MUST FAIL: a 4px row gap beside a 24px column gap is the row gap setting, not the gap that paints both', () => {
	const r = run( at( '4px' ), { 'column-gap': at( '24px' ) } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'stepRowGap' ] );
} );

test( 'MUST FAIL: a row gap equal to the column gap is the one gap setting that paints both', () => {
	const r = run( at( '24px' ), { 'column-gap': at( '24px' ) } );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'stepGap' ] );
} );

test( 'a row gap whose column gap the draft does not state stays ambiguous', () => {
	assert.equal( run( at( '24px' ), {} ).gap, 'ambiguous' );
} );

test( 'a column gap that differs only at one width still leaves the longhand setting', () => {
	const r = run( at( '4px' ), { 'column-gap': { 375: '4px', 768: '4px', 1440: '24px' } } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'stepRowGap' ] );
} );

test( 'MUST FAIL: sgs/icon-list holds no row gap setting beside its gap, so its row gap resolves to the one gap setting whatever the column gap is', () => {
	const icon = db.prepare( "select attr_name, css_property from block_attributes where block_slug = 'sgs/icon-list' and attr_name in ( 'gap', 'rowGap' )" ).all();
	assert.deepEqual( icon.map( ( r ) => [ r.attr_name, r.css_property ] ), [ [ 'gap', 'gap' ] ] );
	for ( const siblings of [ { 'column-gap': at( '24px' ) }, {} ] ) {
		const r = resolve( { block: 'sgs/icon-list', slot: '', prop: 'row-gap', perWidth: at( '4px' ), siblings }, { db, snapshot, calibration: iconCalibration } );
		assert.equal( r.gap, undefined, r.detail );
		assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'gap' ] );
	}
} );

const row = ( attr, css_property ) => ( { attr_name: attr, css_property } );
const same = ( p, a, b ) => String( a ) === String( b );
const tie = ( rows, siblings ) => shorthandTie( rows, { prop: 'row-gap', perWidth: at( '4px' ), siblings, equal: same, listed: listedProperties } ).map( ( r ) => r.attr_name );

test( 'a column gap that differs from the row gap leaves the longhand setting, not the gap that paints both', () => {
	assert.deepEqual( tie( [ row( 'rowGap', 'row-gap' ), row( 'gap', 'gap' ) ], { 'column-gap': at( '24px' ) } ), [ 'rowGap' ] );
} );

test( 'a column gap equal to the row gap leaves the one shorthand setting that paints both', () => {
	const r = shorthandTie( [ row( 'rowGap', 'row-gap' ), row( 'gap', 'gap' ) ], { prop: 'row-gap', perWidth: at( '24px' ), siblings: { 'column-gap': at( '24px' ) }, equal: same, listed: listedProperties } );
	assert.deepEqual( r.map( ( x ) => x.attr_name ), [ 'gap' ] );
} );

test( 'a column gap the draft does not state decides nothing: both settings stay tied', () => {
	assert.deepEqual( tie( [ row( 'rowGap', 'row-gap' ), row( 'gap', 'gap' ) ], {} ), [ 'rowGap', 'gap' ] );
} );

test( 'a column gap that differs at one width only still leaves the longhand setting', () => {
	assert.deepEqual( tie( [ row( 'rowGap', 'row-gap' ), row( 'gap', 'gap' ) ], { 'column-gap': { 375: '4px', 768: '4px', 1440: '24px' } } ), [ 'rowGap' ] );
} );

test( 'a column gap read at a width the row gap was not is no disagreement', () => {
	assert.deepEqual( tie( [ row( 'rowGap', 'row-gap' ), row( 'gap', 'gap' ) ], { 'column-gap': { 2000: '24px' } } ), [ 'rowGap', 'gap' ] );
} );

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

const rowBox = ( attr, css_property, box_family = null ) => ( { attr_name: attr, css_property, box_family } );
const sideTie = ( rows, siblings, prop = 'padding-left' ) => shorthandTie( rows, { prop, perWidth: at( '15px' ), siblings, equal: same, listed: listedProperties } ).map( ( r ) => r.attr_name );
const NAV = [ rowBox( 'itemPadding', 'padding', 'itemPadding' ), rowBox( 'submenuCaretGap', 'gap,padding-inline' ) ];

test( 'a nav link\'s 15px side padding beside a 6px gap is the item padding box, not the caret gap that paints padding-inline and gap', () => {
	assert.deepEqual( sideTie( NAV, { 'column-gap': at( '6px' ), 'padding-right': at( '15px' ) } ), [ 'itemPadding' ] );
	assert.deepEqual( sideTie( NAV, { 'column-gap': at( '6px' ) }, 'padding-right' ), [ 'itemPadding' ] );
} );

test( 'negative control: a box-object setting is a longhand only for one side: for the whole shorthand it stays wide, and without a box family nothing changes', () => {
	assert.deepEqual( sideTie( NAV, { 'column-gap': at( '6px' ) }, 'padding' ), NAV.map( ( r ) => r.attr_name ) );
	assert.deepEqual( sideTie( [ rowBox( 'itemPadding', 'padding' ), rowBox( 'submenuCaretGap', 'gap,padding-inline' ) ], { 'column-gap': at( '6px' ) } ), [ 'itemPadding', 'submenuCaretGap' ] );
	assert.deepEqual( sideTie( NAV, {} ), [ 'itemPadding', 'submenuCaretGap' ], 'a gap the draft does not state decides nothing' );
} );

const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__link';
const navCalibration = { settings: {
	itemPadding: { slot: LINK, slots: [ LINK ], property: 'padding', state: null, effects: [] },
	submenuCaretGap: { slot: LINK, slots: [ LINK ], property: 'padding-inline', state: null, effects: [] },
} };

test( 'resolve: Indus\'s 15px link side padding with the 6px label-to-caret gap is written to itemPadding on sgs/nav-bar-menu', () => {
	for ( const prop of [ 'padding-left', 'padding-right' ] ) {
		const r = resolve( { block: 'sgs/nav-bar-menu', slot: LINK, prop, perWidth: at( '15px' ), siblings: { 'column-gap': at( '6px' ), 'padding-left': at( '15px' ), 'padding-right': at( '15px' ) } }, { db, snapshot, calibration: navCalibration } );
		assert.equal( r.gap, undefined, r.detail );
		assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'itemPadding' ] );
	}
} );
