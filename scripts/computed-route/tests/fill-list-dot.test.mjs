// A bullet list whose draft paints each item's mark as a small round box (a dot) writes the dot's size and fill to the block's dot
// settings, found in the setting record as the settings that paint an item's `::before` (never by name). Before, the dot's fill
// went to the icon part's background setting and its text colour to the icon colour, so the clone showed the native disc.
// The record rows are stood in so the test needs no reseed; the rest is the real framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { listMarkerDecisions, dotOf, dotOffset, dotSettings, dotAlignSetting } from '../lib/fill-list-marker.mjs';

const real = openDb();
const BEFORE = 'sgs-icon-list__item::before';
const row = ( setting, props, extra = {} ) => ( { setting, part: BEFORE, props: JSON.stringify( props ), state: '', tiers: '[]', kind: 'value', unproved: null, accepted: null, selector: '', setting_values: '[]', symbolic: null, ...extra } );
const RECORD = [ row( 'borderColourGradient', [ 'background-color', 'background-image' ], { part: 'ROOT::before' } ), row( 'markerSize', [ 'background-color' ] ), row( 'markerSize', [ 'width' ] ), row( 'markerSize', [ 'height' ] ), row( 'markerSize', [ 'margin' ] ), row( 'markerOffset', [ 'margin' ] ), row( 'iconColour', [ 'background-color' ] ), row( 'markerType', [ 'background-color' ], { kind: 'switched-on' } ), row( 'iconColour', [ 'color' ], { part: 'sgs-icon-list__icon' } ) ];
const withRecord = ( rows ) => ( { prepare: ( sql ) => ( /setting_placements/.test( sql ) ? { all: () => rows } : /setting_record_blocks/.test( sql ) ? { get: () => ( { tested_no_paint: '[]', replaces_block: '[]', unvalued: '[]' } ) } : real.prepare( sql ) ) } );
const db = withRecord( RECORD );

const ITEM = ( k ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ k })`;
const MARK = ( k ) => `${ ITEM( k ) } > .sgs-icon-list__icon`;
const cal = { block: 'sgs/icon-list', settings: { iconColour: { slot: MARK( 1 ), slots: [ MARK( 1 ) ] }, iconColourGradient: { slot: `${ MARK( 1 ) } > svg`, slots: [ `${ MARK( 1 ) } > svg` ] } } };
const items = [ { text: 'A', url: '/a/' }, { text: 'B', url: '/b/' } ];
const GOLD = 'rgb(216, 202, 80)';
const dot = ( over = {}, rect = { w: 6, h: 6 } ) => ( { styles: { 'background-color': GOLD, 'border-top-left-radius': '50%', color: 'rgb(255, 255, 255)', ...over }, pseudo: {}, rect, words: '' } );
const snapshot = { palette: [ { slug: 'brand-gold', colour: { r: 216, g: 202, b: 80, a: 1 } }, { slug: 'surface-white', colour: { r: 255, g: 255, b: 255, a: 1 } } ] };
const run = ( reads, attributes = { items }, d = db ) => listMarkerDecisions( { db: d, block: 'sgs/icon-list', cal, attributes, reads, snapshot } );
const val = ( r, attr ) => r.writes.find( ( w ) => w.attr === attr )?.value;

test( 'MUST FAIL: the dot settings are the ones painting an item\'s ::before: width and height together, and the background', () => {
	assert.deepEqual( dotSettings( db, 'sgs/icon-list' ), { size: 'markerSize', colour: 'iconColour', offset: 'markerOffset' } );
	assert.equal( dotSettings( withRecord( RECORD.filter( ( r ) => ! r.props.includes( 'margin' ) ) ), 'sgs/icon-list' ).offset, null, 'a block with no offset setting' );
	assert.equal( dotSettings( withRecord( RECORD.filter( ( r ) => ! r.props.includes( 'height' ) ) ), 'sgs/icon-list' ), null, 'a setting that sets only a width is no dot size' );
	assert.equal( dotSettings( withRecord( RECORD.filter( ( r ) => ! r.props.includes( 'width' ) && ! r.props.includes( 'height' ) ) ), 'sgs/icon-list' ), null );
	assert.equal( dotSettings( withRecord( RECORD.map( ( r ) => ( { ...r, kind: 'switched-on' } ) ) ), 'sgs/icon-list' ), null, 'a setting that only switches the pseudo-element on takes no value' );
	assert.equal( dotSettings( withRecord( RECORD.map( ( r ) => ( { ...r, unproved: 'part-not-rendered' } ) ) ), 'sgs/icon-list' ), null, 'an unproved placement is not acted on' );
} );

test( 'MUST FAIL: a 6px round gold dot at every item writes the size and the palette colour of its fill, and owns both', () => {
	const r = run( { [ MARK( 1 ) ]: dot(), [ MARK( 2 ) ]: dot() } );
	assert.equal( val( r, 'markerType' ), 'bullet' );
	assert.equal( val( r, 'markerSize' ), '6px' );
	assert.equal( val( r, 'iconColour' ), 'brand-gold' );
	assert.deepEqual( r.decided, { markerType: 'bullet', markerSize: '6px', iconColour: 'brand-gold' } );
} );

test( 'MUST FAIL: a dot drawn by the item\'s own ::before is read there', () => {
	const css = { styles: {}, pseudo: { '::before': { content: '""', width: '8px', height: '8px', 'background-color': GOLD, 'border-top-left-radius': '50%' } }, rect: { w: 200, h: 30 }, words: 'A' };
	const r = run( { [ ITEM( 1 ) ]: css, [ ITEM( 2 ) ]: css } );
	assert.equal( val( r, 'markerSize' ), '8px' );
	assert.equal( val( r, 'iconColour' ), 'brand-gold' );
} );

test( 'negative control: a square, a non-square, an unpainted, a big or an uneven mark writes no dot', () => {
	const two = ( d ) => run( { [ MARK( 1 ) ]: d, [ MARK( 2 ) ]: d } );
	for ( const [ why, d ] of [ [ 'square', dot( { 'border-top-left-radius': '0px' } ) ], [ 'wide', dot( {}, { w: 12, h: 4 } ) ], [ 'unpainted', dot( { 'background-color': 'rgba(0, 0, 0, 0)' } ) ], [ 'big', dot( {}, { w: 40, h: 40 } ) ] ] ) {
		const r = two( d );
		assert.equal( val( r, 'markerType' ), 'bullet', why );
		assert.equal( val( r, 'markerSize' ), undefined, why );
		assert.equal( val( r, 'iconColour' ), undefined, why );
	}
	const uneven = run( { [ MARK( 1 ) ]: dot(), [ MARK( 2 ) ]: dot( {}, { w: 9, h: 9 } ) } );
	assert.equal( val( uneven, 'markerSize' ), undefined, 'items that draw different dots choose none' );
	assert.equal( dotOf( [ null ] ), null );
} );

test( 'negative control: a block whose record has no dot placements, and a list that is not bullet, write no dot', () => {
	assert.equal( val( run( { [ MARK( 1 ) ]: dot(), [ MARK( 2 ) ]: dot() }, { items }, withRecord( [] ) ), 'markerSize' ), undefined );
	const numbered = run( { [ MARK( 1 ) ]: { words: '1', styles: {}, pseudo: {}, rect: { w: 6, h: 6 } }, [ MARK( 2 ) ]: { words: '2', styles: {}, pseudo: {}, rect: { w: 6, h: 6 } } } );
	assert.equal( val( numbered, 'markerSize' ), undefined );
	assert.equal( val( run( { [ MARK( 1 ) ]: dot(), [ MARK( 2 ) ]: dot() }, { items, markerSize: '6px', iconColour: 'brand-gold' } ), 'markerSize' ), undefined, 'a value the node already holds is not written again' );
} );

test( 'MUST FAIL: the text starts at the dot\'s place, its size and the row\'s gap from the row\'s edge (a 6px dot and a 10px gap: 16px)', () => {
	const row = ( gap, over = {} ) => ( { styles: { display: 'flex', 'column-gap': gap, ...over }, pseudo: {}, rect: { x: 619, w: 131, h: 45 }, words: 'A' } );
	const mark = ( x ) => dot( {}, { x, w: 6, h: 6 } );
	const both = ( item, x = 619 ) => run( { [ ITEM( 1 ) ]: item, [ ITEM( 2 ) ]: item, [ MARK( 1 ) ]: mark( x ), [ MARK( 2 ) ]: mark( x ) } );
	assert.equal( val( both( row( '10px' ) ), 'markerOffset' ), '16px' );
	assert.equal( val( both( row( '10px' ), 623 ), 'markerOffset' ), '20px', 'a dot set in from the edge' );
	assert.equal( val( both( row( '10px', { 'padding-left': '4px' } ), 623 ), 'markerOffset' ), '16px', 'the row\'s own padding is not part of the distance' );
	assert.equal( val( both( row( '10px', { display: 'block' } ) ), 'markerOffset' ), undefined, 'a row that lays nothing out beside the dot states no distance' );
	assert.equal( dotOffset( [ null ], {} ), null );
	const uneven = run( { [ ITEM( 1 ) ]: row( '10px' ), [ ITEM( 2 ) ]: row( '20px' ), [ MARK( 1 ) ]: mark( 619 ), [ MARK( 2 ) ]: mark( 619 ) } );
	assert.equal( val( uneven, 'markerOffset' ), undefined, 'rows that differ choose none' );
} );

test( 'MUST FAIL: the distance is judged on the rows the draft read holds, where only the first item\'s row was read (a footer\'s list read item by item for its icons)', () => {
	const row = { styles: { display: 'flex', 'column-gap': '10px' }, pseudo: {}, rect: { x: 619, w: 131, h: 45 }, words: 'A' };
	const mark = dot( {}, { x: 619, w: 6, h: 6 } );
	assert.equal( val( run( { [ ITEM( 1 ) ]: row, [ MARK( 1 ) ]: mark, [ MARK( 2 ) ]: mark } ), 'markerOffset' ), '16px' );
} );

// The framework DB as it stands once the marker's row alignment and its "first-line" value are seeded from the block's own
// attribute map and enum.
const withFirstLine = ( r ) => ( 'markerAlign' === r.attr_name ? { ...r, enum_values: JSON.stringify( [ '', 'center', 'first-line' ] ) } : r );
const aligned = ( d, seeded = true ) => ( { prepare: ( sql ) => {
	const q = d.prepare( sql );
	if ( /^SELECT enum_values FROM block_attributes/.test( sql ) ) {
		return { get: ( ...a ) => ( seeded ? withFirstLine( { attr_name: a[ 1 ], ...q.get( ...a ) } ) : q.get( ...a ) ) };
	}
	return /css_element, css_property FROM block_attributes/.test( sql ) ? { all: ( b ) => [ ...q.all( b ).filter( ( r ) => 'markerAlign' !== r.attr_name ), { attr_name: 'markerAlign', css_element: 'marker', css_property: 'align-items' } ], get: ( ...a ) => q.get( ...a ) } : q;
} } );

test( 'MUST FAIL: a dot the draft centres on its whole row writes the row alignment; a top-aligned or block row starts it on the first line', () => {
	assert.equal( dotAlignSetting( aligned( db ), 'sgs/icon-list' ), 'markerAlign' );
	const at = ( styles, d = aligned( db ) ) => {
		const item = { styles, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 44 }, words: 'A' };
		return run( { [ ITEM( 1 ) ]: item, [ ITEM( 2 ) ]: item, [ MARK( 1 ) ]: dot(), [ MARK( 2 ) ]: dot() }, { items }, d );
	};
	assert.equal( val( at( { display: 'flex', 'align-items': 'center' } ), 'markerAlign' ), 'center' );
	assert.equal( val( at( { display: 'grid', 'align-items': 'center' } ), 'markerAlign' ), 'center', 'a grid row' );
	assert.equal( val( at( { display: 'flex', 'align-items': 'flex-start' } ), 'markerAlign' ), 'first-line' );
	assert.equal( val( at( { display: 'block', 'align-items': 'center' } ), 'markerAlign' ), 'first-line', 'a block row lays the dot in the text\'s flow' );
	assert.equal( val( at( { display: 'flex', 'flex-direction': 'column', 'align-items': 'center' } ), 'markerAlign' ), undefined, 'a column centres sideways' );
	const early = at( { display: 'flex', 'align-items': 'flex-start' }, aligned( db, false ) );
	assert.equal( val( early, 'markerAlign' ), undefined );
	assert.ok( early.unmapped.some( ( u ) => 'first-line' === u.value ), 'a value the DB does not list yet is a named row' );
} );

test( 'MUST FAIL: typed marks the draft starts at the top or on the baseline are written level with the first line; centred ones keep the default', () => {
	const at = ( align, self = 'auto', d = aligned( db ) ) => {
		const item = { styles: { display: 'flex', 'align-items': align }, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 44 }, words: '✓ A' };
		const mark = { words: '✓', styles: { 'align-self': self }, pseudo: {}, rect: { x: 0, y: 0, w: 14, h: 18 } };
		return run( { [ ITEM( 1 ) ]: item, [ ITEM( 2 ) ]: item, [ MARK( 1 ) ]: mark, [ MARK( 2 ) ]: mark }, { items }, d );
	};
	assert.equal( val( at( 'flex-start' ), 'markerAlign' ), 'first-line' );
	assert.equal( val( at( 'baseline' ), 'markerAlign' ), 'first-line' );
	assert.equal( val( at( 'normal' ), 'markerAlign' ), 'first-line' );
	assert.equal( val( at( 'center' ), 'markerAlign' ), undefined, 'a centred row keeps the block\'s own look' );
	assert.equal( val( at( 'flex-start', 'center' ), 'markerAlign' ), undefined, 'a mark that centres itself' );
	assert.equal( val( at( 'center', 'flex-start' ), 'markerAlign' ), 'first-line', 'a mark that starts itself at the top' );
} );
