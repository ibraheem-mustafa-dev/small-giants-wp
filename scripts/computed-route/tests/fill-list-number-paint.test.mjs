// A numbered list carries its typed ordinals' own paint: each item's number element (or its CSS `::marker`) is read, and the number's colour, size
// and weight go to the block's number settings (found in the framework DB by what each paints, lib/fill-list-marker.mjs::numberSettings). Indus
// terms contents: ordinals "01" "02" "03", 14px, weight 800, #0A7EA8, beside item text in another colour (IN-182).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { listMarkerDecisions, numberSettings } from '../lib/fill-list-marker.mjs';

const db = openDb();
const ITEM = ( k ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ k })`;
const MARK = ( k ) => `${ ITEM( k ) } > .sgs-icon-list__icon`;
const cal = { block: 'sgs/icon-list', settings: {
	iconColour: { slot: MARK( 1 ), slots: [ MARK( 1 ) ] }, iconColourGradient: { slot: `${ MARK( 1 ) } > svg`, slots: [ `${ MARK( 1 ) } > svg` ] },
	itemFontSize: { slot: ITEM( 1 ), slots: [ ITEM( 1 ) ] }, gap: { slot: '.sgs-icon-list' },
	markerColour: { slot: `${ ITEM( 1 ) }::marker`, slots: [ `${ ITEM( 1 ) }::marker`, `${ ITEM( 1 ) }::marker > svg` ] },
} };
const items = () => [ { text: 'Trade accounts' }, { text: 'Orders' }, { text: 'Pricing' } ];
const NUMBER = { color: 'rgb(10, 126, 168)', 'font-size': '14px', 'font-weight': '800', 'font-family': 'Montserrat' };
const TEXT = { color: 'rgb(30, 42, 60)', 'font-size': '14.5px', 'font-weight': '600' };
const ordinals = ( look = NUMBER, text = TEXT, words = [ '01', '02', '03' ] ) => Object.fromEntries( words.flatMap( ( w, i ) => [
	[ MARK( i + 1 ), { words: w, styles: look } ], ...( text ? [ [ ITEM( i + 1 ), { styles: text } ] ] : [] ) ] ) );
const run = ( reads, attributes = { items: items() }, snapshot = null ) => listMarkerDecisions( { db, block: 'sgs/icon-list', cal, attributes, reads, snapshot } );
const write = ( r, attr ) => r.writes.find( ( x ) => attr === x.attr )?.value;
const numberWrites = ( r ) => r.writes.filter( ( w ) => /^number(Colour|FontSize|FontWeight)$/.test( w.attr ) ).map( ( w ) => [ w.attr, w.value ] );

test( 'the number settings are found in the framework DB by what each paints', () => {
	assert.deepEqual( numberSettings( db, 'sgs/icon-list' ), { colour: 'numberColour', size: 'numberFontSize', weight: 'numberFontWeight' } );
	assert.deepEqual( numberSettings( db, 'sgs/text' ), { colour: null, size: null, weight: null } );
} );

test( 'MUST FAIL: typed ordinals in their own colour, size and weight write the draft\'s values', () => {
	const r = run( ordinals() );
	assert.equal( write( r, 'markerType' ), 'numbered' );
	assert.deepEqual( numberWrites( r ), [ [ 'numberColour', '#0A7EA8' ], [ 'numberFontSize', '14px' ], [ 'numberFontWeight', '800' ] ] );
	assert.equal( r.decided.numberColour, '#0A7EA8' );
} );

test( 'the colour is the palette slug that holds it when the site has one', () => {
	const snapshot = { palette: [ { slug: 'brand-blue', colour: { r: 10, g: 126, b: 168, a: 1 } }, { slug: 'ink', colour: { r: 30, g: 42, b: 60, a: 1 } } ] };
	assert.equal( write( run( ordinals(), { items: items() }, snapshot ), 'numberColour' ), 'brand-blue' );
} );

test( 'a different list: other values and a keyword weight', () => {
	const r = run( ordinals( { color: 'rgb(200, 30, 30)', 'font-size': '18px', 'font-weight': 'bold' }, { color: 'rgb(0, 0, 0)', 'font-size': '16px', 'font-weight': '400' }, [ '1.', '2.', '3.' ] ) );
	assert.deepEqual( numberWrites( r ), [ [ 'numberColour', '#C81E1E' ], [ 'numberFontSize', '18px' ], [ 'numberFontWeight', '700' ] ] );
} );

test( 'control: a number that looks like its item text writes nothing for that look (it inherits it)', () => {
	const same = { color: 'rgb(30, 42, 60)', 'font-size': '14.5px', 'font-weight': '600' };
	assert.deepEqual( numberWrites( run( ordinals( same ) ) ), [] );
	// A size half a pixel off is a different size, so it is written.
	assert.deepEqual( numberWrites( run( ordinals( { ...same, 'font-size': '14px' } ) ) ), [ [ 'numberFontSize', '14px' ] ] );
	// Only the look that differs is written.
	assert.deepEqual( numberWrites( run( ordinals( { ...same, color: 'rgb(10, 126, 168)' } ) ) ), [ [ 'numberColour', '#0A7EA8' ] ] );
} );

test( 'control: with no read of the item text, the number\'s look is written as it is', () => {
	assert.deepEqual( numberWrites( run( ordinals( NUMBER, null ) ) ).map( ( w ) => w[ 0 ] ), [ 'numberColour', 'numberFontSize', 'numberFontWeight' ] );
} );

test( 'control: items whose numbers differ in a look write that look for none of them', () => {
	const reads = ordinals();
	reads[ MARK( 2 ) ] = { words: '02', styles: { ...NUMBER, color: 'rgb(200, 30, 30)' } };
	assert.deepEqual( numberWrites( run( reads ) ), [ [ 'numberFontSize', '14px' ], [ 'numberFontWeight', '800' ] ] );
} );

test( 'control: a bullet list or an icon list writes no number setting', () => {
	const dots = Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ MARK( k ), { words: '', styles: NUMBER, rect: { w: 6, h: 6 } } ] ) );
	assert.deepEqual( numberWrites( run( dots ) ), [] );
	const glyphs = Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ MARK( k ), { words: '✓', styles: NUMBER } ] ) );
	assert.deepEqual( numberWrites( run( glyphs ) ), [] );
} );

test( 'control: numbers that do not count up from 1 are no numbered list, so no number setting is written', () => {
	assert.deepEqual( numberWrites( run( ordinals( NUMBER, TEXT, [ '01', '03', '04' ] ) ) ), [] );
} );

test( 'a number drawn by the item\'s CSS marker gives its colour and size, and no weight it was not read with', () => {
	const reads = Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ ITEM( k ), { marker: { type: 'decimal', image: 'none', content: 'normal', color: 'rgb(10, 126, 168)', fontSize: '14px' }, styles: TEXT } ] ) );
	const r = run( reads );
	assert.equal( write( r, 'markerType' ), 'numbered' );
	assert.deepEqual( numberWrites( r ), [ [ 'numberColour', '#0A7EA8' ], [ 'numberFontSize', '14px' ] ] );
} );

test( 'control: a setting already holding the value is not written again', () => {
	const r = run( ordinals(), { items: items(), numberColour: '#0A7EA8', numberFontSize: '14px', numberFontWeight: '800' } );
	assert.deepEqual( numberWrites( r ), [] );
	assert.equal( r.decided.numberColour, '#0A7EA8' );
} );
