// Copies of a near-first part the draft spaces apart take their own lengths on the block's mark for that copy (lib/fill-part-copy-marks.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { copyRules, markOf } from '../lib/fill-part-copy-marks.mjs';
import { readPart } from '../lib/fill-part-look.mjs';

const locators = { row: { copyMark: { on: '.row', attr: 'data-sgs-attribute', words: 'words' } } };
const box = ( y ) => ( { x: 0, y, w: 300, h: 20 } );
const WIDTHS = [ 1440, 768, 375 ];
const at = ( list ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, list ] ) );
const reads = {
	row: at( [ { key: 'r1', box: box( 100 ) }, { key: 'r2', box: box( 200 ) } ] ),
	words: at( [ { key: 'w1', text: 'Colour', box: box( 100 ) }, { key: 'w2', text: 'Lens size', box: box( 200 ) } ] ),
};
const minority = ( widths ) => [ { part: 'row', property: 'margin-bottom', perWidth: { 1440: 12, 768: 12, 375: 12 }, minority: widths.map( ( width ) => ( { width, key: 'r2', value: 10 } ) ) } ];

test( 'MUST FAIL: the copy that differs takes its own length on its own mark, never by its place', () => {
	const rules = copyRules( { minority: minority( WIDTHS ), locators, reads } );
	assert.deepEqual( rules, [ { sel: '.row[data-sgs-attribute="lens-size"]', css: at( { 'margin-bottom': '10px' } ) } ] );
} );

test( 'MUST FAIL: a width where the copy agrees states the first copy\'s length', () => {
	const [ rule ] = copyRules( { minority: minority( [ 1440 ] ), locators, reads } );
	assert.equal( rule.css[ 1440 ][ 'margin-bottom' ], '10px' );
	assert.equal( rule.css[ 375 ][ 'margin-bottom' ], '12px' );
} );

test( 'MUST FAIL: a length read off the box round the copy lands on the same mark', () => {
	const groups = at( [ { key: 'g2', box: { x: 0, y: 200, w: 300, h: 90 } } ] );
	const top = { part: 'row', property: 'margin-top', perWidth: { 1440: 26, 768: 26, 375: 26 }, minority: WIDTHS.map( ( width ) => ( { width, key: 'g2', value: 24 } ) ) };
	const rules = copyRules( { minority: [ ...minority( WIDTHS ), top ], locators, reads: { ...reads, group: groups } } );
	assert.deepEqual( rules, [ { sel: '.row[data-sgs-attribute="lens-size"]', css: at( { 'margin-bottom': '10px', 'margin-top': '24px' } ) } ] );
} );

test( 'a part with no mark, a copy with no words, and copies that agree get no rule', () => {
	assert.deepEqual( copyRules( { minority: minority( WIDTHS ), locators: { row: {} }, reads } ), [] );
	assert.deepEqual( copyRules( { minority: minority( WIDTHS ), locators, reads: { row: reads.row } } ), [] );
	assert.deepEqual( copyRules( { minority: [], locators, reads } ), [] );
} );

test( 'MUST FAIL: a near-first reading names each differing copy by its key', () => {
	const inst = ( key, v ) => ( { key, styles: { 'margin-bottom': v } } );
	const got = readPart( 'margin-bottom', at( [ inst( 'r1', '12px' ), inst( 'r2', '10px' ) ] ), { css_property: 'margin-bottom' }, false, 'near-first' );
	assert.equal( got.perWidth[ 1440 ], 12 );
	assert.equal( got.minority[ 0 ].key, 'r2' );
} );

test( 'the mark is the label slugged as the block prints it', () => {
	assert.equal( markOf( 'Lens colour' ), 'lens-colour' );
	assert.equal( markOf( 'Size (mm)' ), 'size-mm' );
	assert.equal( markOf( 'Crème/brûlée' ), 'cremebrulee' );
} );

test( 'MUST FAIL: the buy box prints the mark on every label row the locator names', () => {
	const mark = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
	const found = JSON.stringify( mark ).match( /"copyMark":\{[^}]*\}/g );
	assert.equal( found.length, 1 );
	const render = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/buybox/render.php', import.meta.url ), 'utf8' );
	assert.equal( render.match( /class="sgs-buybox__picker-label-row"/g ).length, render.match( /class="sgs-buybox__picker-label-row" data-sgs-attribute="%s"/g ).length );
} );
