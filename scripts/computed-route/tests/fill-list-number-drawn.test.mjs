// A draft number typed as its own element sits inside its item (Indus terms contents, IN-182: "01" in brand colour, 10px before
// the item text, row padding 8px 0 8px 16px). Fill writes the settings that draw the number inside the item:
// lib/fill-list-marker.mjs::drawnNumberSettings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { listMarkerDecisions } from '../lib/fill-list-marker.mjs';

const real = openDb();
// The framework DB as it stands once the two settings are seeded from the block's own attribute map.
const SEEDED = [ { attr_name: 'numberGap', tier_shape: 'tier_object', css_element: 'item-number', css_property: 'margin-inline-end' }, { attr_name: 'numberSuffix', css_element: 'item-number', css_property: 'content' } ];
const db = { prepare: ( sql ) => {
	const q = real.prepare( sql );
	return { all: ( ...a ) => {
		const rows = q.all( ...a );
		const extra = /css_element, css_property FROM block_attributes/.test( sql ) && 'sgs/icon-list' === a[ 0 ] ? SEEDED.filter( ( s ) => ! rows.some( ( r ) => r.attr_name === s.attr_name ) ) : [];
		return [ ...rows, ...extra ];
	}, get: ( ...a ) => q.get( ...a ) };
} };
const ITEM = ( k ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ k })`;
const MARK = ( k ) => `${ ITEM( k ) } > .sgs-icon-list__icon`;
const cal = { block: 'sgs/icon-list', settings: {
	iconColour: { slot: MARK( 1 ), slots: [ MARK( 1 ) ] }, iconColourGradient: { slot: `${ MARK( 1 ) } > svg`, slots: [ `${ MARK( 1 ) } > svg` ] },
	itemFontSize: { slot: ITEM( 1 ), slots: [ ITEM( 1 ) ] },
} };
const items = () => [ { text: 'Trade accounts' }, { text: 'Orders' }, { text: 'Pricing' } ];
const row = ( extra = {} ) => ( { display: 'block', 'padding-left': '16px', 'padding-right': '0px', color: 'rgb(74, 85, 99)', ...extra } );
const reads = ( { words = [ '01', '02', '03' ], margin = '10px', item = row() } = {} ) => Object.fromEntries( words.flatMap( ( w, i ) => [
	[ MARK( i + 1 ), { words: w, styles: { color: 'rgb(10, 126, 168)', 'margin-right': margin } } ], [ ITEM( i + 1 ), { styles: item } ] ] ) );
const run = ( r, attributes = { items: items() } ) => listMarkerDecisions( { db, block: 'sgs/icon-list', cal, attributes, reads: r } );
const got = ( r ) => Object.fromEntries( r.writes.filter( ( w ) => /^(numberGap|numberSuffix|itemPaddingInline)$/.test( w.attr ) ).map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: typed ordinals inside their rows are drawn inside, with the draft\'s space and side padding', () => {
	const r = run( reads() );
	assert.deepEqual( got( r ), { numberGap: { desktop: '10px' }, itemPaddingInline: '16px 0px' } );
	// The bare number is a decision too, so no styling answer may add a mark.
	assert.equal( r.decided.numberSuffix, '' );
} );

test( 'a second list: a mark after the digits, a flex row\'s gap, equal side padding', () => {
	const r = run( reads( { words: [ '1)', '2)', '3)' ], margin: '0px', item: row( { display: 'flex', 'column-gap': '12px', 'padding-left': '8px', 'padding-right': '8px' } ) } ) );
	assert.deepEqual( got( r ), { numberGap: { desktop: '12px' }, numberSuffix: ')', itemPaddingInline: '8px' } );
} );

test( 'control: the item\'s own CSS marker stays the block\'s own number', () => {
	const css = Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ ITEM( k ), { marker: { type: 'decimal', image: 'none', content: 'normal', color: 'rgb(0, 0, 0)', fontSize: '14px' }, styles: row() } ] ) );
	assert.deepEqual( got( run( css ) ), {} );
} );

test( 'control: no space of its own, an unequal space, or a bracketed number keep the block\'s own number', () => {
	assert.deepEqual( got( run( reads( { margin: '0px' } ) ) ), {} );
	const uneven = reads();
	uneven[ MARK( 2 ) ].styles = { 'margin-right': '20px' };
	assert.deepEqual( got( run( uneven ) ), {} );
	assert.deepEqual( got( run( reads( { words: [ '(1)', '(2)', '(3)' ] } ) ) ), {} );
} );

test( 'invented: rows with no side padding write the space alone', () => {
	assert.deepEqual( got( run( reads( { words: [ '1.', '2.', '3.' ], margin: '6px', item: row( { 'padding-left': '0px' } ) } ) ) ), { numberGap: { desktop: '6px' }, numberSuffix: '.' } );
} );
