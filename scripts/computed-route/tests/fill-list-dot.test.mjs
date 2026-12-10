// A bullet list whose draft paints each item's mark as a small round box (a dot) writes the dot's size and fill to the block's dot
// settings, found in the setting record as the settings that paint an item's `::before` (never by name). Before, the dot's fill
// went to the icon part's background setting and its text colour to the icon colour, so the clone showed the native disc.
// The record rows are stood in so the test needs no reseed; the rest is the real framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { listMarkerDecisions, dotOf, dotSettings } from '../lib/fill-list-marker.mjs';

const real = openDb();
const BEFORE = 'sgs-icon-list__item::before';
const row = ( setting, props, extra = {} ) => ( { setting, part: BEFORE, props: JSON.stringify( props ), state: '', tiers: '[]', kind: 'value', unproved: null, accepted: null, selector: '', setting_values: '[]', symbolic: null, ...extra } );
const RECORD = [ row( 'borderColourGradient', [ 'background-color', 'background-image' ], { part: 'ROOT::before' } ), row( 'markerSize', [ 'background-color' ] ), row( 'markerSize', [ 'width' ] ), row( 'markerSize', [ 'height' ] ), row( 'markerOffset', [ 'inset' ] ), row( 'iconColour', [ 'background-color' ] ), row( 'markerType', [ 'background-color' ], { kind: 'switched-on' } ), row( 'iconColour', [ 'color' ], { part: 'sgs-icon-list__icon' } ) ];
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
	assert.deepEqual( dotSettings( db, 'sgs/icon-list' ), { size: 'markerSize', colour: 'iconColour' } );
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
